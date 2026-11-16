/**
 * สภาพแวดล้อมจำลองแบบ mock (ใน Node ล้วน ไม่มีเครือข่าย/ฐานข้อมูล/Supabase):
 *  - เวลาจำลอง (VirtualClock) → คาบ ~55 นาทีรันจบในไม่กี่สิบวินาที แต่ทุกอัตราคำนวณตามเวลาจำลอง
 *  - ผู้เล่นใช้ RemoteStore จริง (logic ฝั่ง client จริงทั้งหมด) โดย fetchImpl ชี้ไปที่ mock-store ในโปรเซส (แทน route handler + PgStore)
 *  - กริ่ง Broadcast: ครูเปลี่ยนสถานะ → เซิร์ฟเวอร์ส่ง 1 ข้อความเข้า Realtime แล้ว Realtime ส่งต่อให้ผู้รับทุกคนที่ต่อช่อง room:<id> (fan-out)
 *    นับ doorbell-send = 1, doorbell-fanout = จำนวนผู้รับ ณ ตอนนั้น (ผู้เล่น + หน้าครู + จอโปรเจกเตอร์)
 * mock-store ต้องการ window.localStorage → polyfill ใน Node
 */
import { mockStore } from "@/store/mock-store";
import { BELL_SPACING_MS, BellLimiter } from "@/server/broadcast";
import { RemoteStore } from "@/store/remote-store";
import type { GameStore, ProjectorView, RoomState } from "@/store/types";
import type { MissionId } from "@/core";
import { ConnectionCounter, Meter } from "./rate";
import type { SimEnv, TeacherDriver } from "./sim";
import { VirtualClock } from "./vclock";

/** เวลาเริ่มจำลอง (ms) — ค่าคงที่เพื่อให้ผลทำซ้ำได้ */
export const SIM_START_MS = 1_800_000_000_000;

class MemoryStorage {
  private m = new Map<string, string>();
  private keys: string[] | null = null; // key(i) ต้องเร็ว (mock-store สแกนชื่อคีย์ทุกครั้งที่อ่าน) — เก็บรายการไว้จนกว่าจะมีคีย์เพิ่ม/ลด
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (!this.m.has(k)) this.keys = null;
    this.m.set(k, String(v));
  }
  removeItem(k: string): void {
    if (this.m.delete(k)) this.keys = null;
  }
  clear(): void {
    this.m.clear();
    this.keys = null;
  }
  key(i: number): string | null {
    this.keys ??= [...this.m.keys()];
    return this.keys[i] ?? null;
  }
  get length(): number {
    return this.m.size;
  }
}

/** ติดตั้ง window/document จำลองที่ mock-store และ RemoteStore ต้องใช้ใน Node; คืนฟังก์ชันถอด */
export function installBrowserShims(): () => void {
  const g = globalThis as unknown as Record<string, unknown>;
  const had = { window: "window" in g, document: "document" in g };
  const saved = { window: g.window, document: g.document };
  g.window = { localStorage: new MemoryStorage(), addEventListener() {}, removeEventListener() {}, setInterval: (fn: () => void, ms: number) => globalThis.setInterval(fn, ms), clearInterval: (id: unknown) => globalThis.clearInterval(id as never) };
  g.document = { addEventListener() {}, removeEventListener() {}, visibilityState: "visible" };

  // mock-store อ่านฐานข้อมูลทั้งก้อน (JSON ใหญ่ระดับร้อย KB) ด้วย JSON.parse ทุกครั้งที่เรียกเมธอด — การจำลองมีคำสั่งอ่านเป็นแสนครั้ง (validateSession ฯลฯ)
  // จึงจำผลของ parse ล่าสุดไว้เมื่อได้สตริงก้อนเดิม (ตัวเดียวกัน) กลับมา: ปลอดภัยเพราะเมธอดของ mock-store ทำงานแบบซิงโครนัสตั้งแต่อ่านจนเขียนกลับ
  // (การเขียนสร้างสตริงใหม่ → parse ใหม่) และเมธอดอ่านคืนสำเนาเสมอ ใช้เฉพาะระหว่างจำลอง (ถอดคืนเมื่อจบ)
  const realParse = JSON.parse;
  let lastText: string | null = null;
  let lastValue: unknown;
  JSON.parse = ((text: string, reviver?: Parameters<typeof JSON.parse>[1]) => {
    if (typeof text === "string" && text.length > 50_000 && reviver === undefined) {
      if (text === lastText) return lastValue;
      const v = realParse(text);
      lastText = text;
      lastValue = v;
      return v;
    }
    return realParse(text, reviver);
  }) as typeof JSON.parse;

  return () => {
    JSON.parse = realParse;
    if (had.window) g.window = saved.window;
    else delete g.window;
    if (had.document) g.document = saved.document;
    else delete g.document;
  };
}

const PROGRESS_OPS = new Set(["saveAttempt", "saveExamDraft", "submitExam"]);

export interface MockEnv extends SimEnv {
  readonly clock: VirtualClock;
  /** ติดตั้งนาฬิกาและ shim แล้วคืนฟังก์ชันคืนค่าเดิม */
  install(randomSeed: number): () => void;
  /** จำนวนผู้รับกริ่งที่ต่ออยู่ตอนนี้ */
  subscribersOf(roomId: string): number;
}

export function createMockEnv(opts: { bellSpacingMs?: number } = {}): MockEnv {
  const clock = new VirtualClock(SIM_START_MS);
  const meter = new Meter(SIM_START_MS);
  const connections = new ConnectionCounter();
  const bus = new Map<string, Set<() => void>>();

  /** เซิร์ฟเวอร์ส่งกริ่งหลังครูเปลี่ยนสถานะ (REST broadcast 1 ข้อความ → fan-out ถึงผู้รับทุกคนของช่อง) — ผ่านตัวจำกัดกริ่งตัวเดียวกับ src/server/broadcast.ts (ห่าง ≥ 1 วินาที/กริ่ง รวมกริ่งซ้ำของห้องเดียวกัน) */
  const limiter = new BellLimiter(opts.bellSpacingMs ?? BELL_SPACING_MS);
  const waitingRooms = new Map<string, true>();
  function sendBell(roomId: string): void {
    const subs = bus.get(roomId);
    const n = subs ? subs.size : 0;
    meter.add("doorbell-send", clock.now(), 1, "realtime:broadcast-in");
    meter.add("doorbell-fanout", clock.now(), n, "realtime:broadcast-delivered");
    if (subs) for (const h of [...subs]) h();
  }
  function ring(roomId: string): void {
    const plan = limiter.plan(roomId, clock.now());
    if (plan === "coalesced") return;
    if (plan.delayMs <= 0) {
      sendBell(roomId);
      return;
    }
    waitingRooms.set(roomId, true);
    setTimeout(() => {
      limiter.release(roomId);
      waitingRooms.delete(roomId);
      sendBell(roomId);
    }, plan.delayMs);
  }

  /** ปิดด่านเองเมื่อครบเวลานับถอยหลัง (ตรรกะเดียวกับ PgStore.finalizeIfDue ที่ทำตอนมีคนอ่านห้อง) แล้วส่งกริ่ง */
  async function finalizeIfDue(roomId: string): Promise<void> {
    const r = await mockStore.getRoom(roomId);
    if (r?.closing && Date.now() >= r.closing.endsAtMs) {
      await mockStore.teacher.finalizeClosing(roomId);
      ring(roomId);
    }
  }

  async function serverPlay(op: string, args: unknown[]): Promise<unknown> {
    if (op === "getRoom") await finalizeIfDue(args[0] as string);
    const fn = (mockStore as unknown as Record<string, unknown>)[op];
    if (typeof fn !== "function") throw new Error(`ไม่มีคำสั่ง ${op}`);
    return (fn as (...a: unknown[]) => Promise<unknown>).apply(mockStore, args);
  }

  const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
    const { op, args } = JSON.parse(String(init?.body ?? "{}")) as { op: string; args: unknown[] };
    meter.add(PROGRESS_OPS.has(op) ? "progress-http" : "read-http", clock.now(), 1, `http:${op}`);
    try {
      const result = await serverPlay(op, args ?? []);
      return { ok: true, status: 200, json: async () => ({ ok: true, result: result ?? null }) } as unknown as Response;
    } catch (e) {
      return { ok: false, status: 500, json: async () => ({ ok: false, message: e instanceof Error ? e.message : String(e) }) } as unknown as Response;
    }
  }) as unknown as typeof fetch;

  const teacher: TeacherDriver = {
    async createRoom(classroom: string): Promise<RoomState> {
      meter.add("teacher-http", clock.now(), 1, "teacher:createRoom");
      return mockStore.teacher.createRoom(classroom);
    },
    async openNextPhase(roomId: string): Promise<RoomState> {
      meter.add("teacher-http", clock.now(), 1, "teacher:openNextPhase");
      const r = await mockStore.teacher.openNextPhase(roomId);
      ring(roomId);
      return r;
    },
    async startClosing(roomId: string, mission: MissionId): Promise<RoomState> {
      meter.add("teacher-http", clock.now(), 1, "teacher:startClosing");
      const r = await mockStore.teacher.startClosing(roomId, mission);
      ring(roomId);
      return r;
    },
    async setProjectorView(roomId: string, view: ProjectorView): Promise<RoomState> {
      meter.add("teacher-http", clock.now(), 1, "teacher:setProjectorView");
      const r = await mockStore.teacher.setProjectorView(roomId, view);
      ring(roomId);
      return r;
    },
    async pollTeacherPage(roomId: string, kind: "control" | "projector"): Promise<void> {
      meter.add("teacher-http", clock.now(), 1, kind === "control" ? "teacher:getSnapshot" : "teacher:getProjectorState");
      await finalizeIfDue(roomId);
      if (kind === "control") await mockStore.teacher.getSnapshot(roomId);
      else await mockStore.teacher.getProjectorState(roomId);
    },
  };

  const makeStore = (): GameStore =>
    new RemoteStore({
      supabase: null,
      fetchImpl,
      now: () => Date.now(),
      connectBell: (roomId, onBell) => {
        let subs = bus.get(roomId);
        if (!subs) bus.set(roomId, (subs = new Set()));
        subs.add(onBell);
        const close = connections.open(clock.now());
        return () => {
          subs!.delete(onBell);
          close();
        };
      },
    });

  return {
    kind: "mock",
    clock,
    meter,
    connections,
    teacher,
    now: () => clock.now(),
    sleep: (ms) => clock.sleep(ms),
    every: (ms, fn) => {
      const id = clock.setInterval(fn, ms);
      return () => clock.clear(id);
    },
    makeStore,
    subscribersOf: (roomId) => bus.get(roomId)?.size ?? 0,
    install(randomSeed: number) {
      const restoreClock = clock.install(randomSeed);
      const restoreShims = installBrowserShims();
      return () => {
        restoreShims();
        restoreClock();
      };
    },
  };
}
