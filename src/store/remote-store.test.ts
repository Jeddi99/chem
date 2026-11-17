/**
 * ทดสอบ RemoteStore (ฝั่ง client): จำนวนคำขอ HTTP ไปเซิร์ฟเวอร์ต้องไม่ถี่เกินงบ
 *  - ใช้ fetchImpl ปลอมที่นับคำขอพร้อมเวลา และนาฬิกาปลอม (vi fake timers: setTimeout + Date.now ขยับพร้อมกัน)
 *  - บันทึกความคืบหน้า ≤ 1 ครั้ง/5 วินาที/ครั้งที่ทำ (ยกเว้นครั้งใหม่/ครั้งที่จบส่งทันที)
 *  - subscribeRoom ไม่ยิงถี่กว่า polling 12±3 วินาที; กริ่ง Broadcast รวมเป็นการอ่านครั้งเดียวพร้อม jitter
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeAttempt } from "@/core/test-helpers";
import { PROGRESS_MIN_INTERVAL_MS, RemoteStore } from "./remote-store";
import type { PlayerSession, RoomState, Standings, StoredAttempt } from "./types";

// ───────── Realtime ปลอม (แทน @supabase/supabase-js ที่ RemoteStore import แบบ dynamic) ─────────
const rt = vi.hoisted(() => ({
  bellHandlers: [] as Array<() => void>,
  channels: [] as string[],
  removed: 0,
  clients: 0,
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => {
    rt.clients += 1;
    return {
      channel: (name: string) => {
        rt.channels.push(name);
        const ch = {
          on: (_type: string, _filter: unknown, cb: () => void) => {
            rt.bellHandlers.push(cb);
            return ch;
          },
          subscribe: () => ch,
        };
        return ch;
      },
      removeChannel: () => {
        rt.removed += 1;
      },
    };
  },
}));

const T0 = 1_800_000_000_000;

interface Call {
  op: string;
  at: number;
  args: unknown[];
  keepalive: boolean;
}

function harness(opts: { supabase?: { url: string; anonKey: string } | null; respond?: (op: string, args: unknown[]) => unknown; failSave?: () => boolean } = {}) {
  const calls: Call[] = [];
  const respond = opts.respond ?? (() => null);
  const fetchImpl = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { op: string; args: unknown[] };
    calls.push({ op: body.op, at: Date.now(), args: body.args, keepalive: init?.keepalive === true });
    if (body.op === "saveAttempt" && opts.failSave?.()) throw new TypeError("network down");
    expect(String(url)).toBe("/api/play");
    return new Response(JSON.stringify({ ok: true, result: respond(body.op, body.args) }), { status: 200, headers: { "content-type": "application/json" } });
  });
  const store = new RemoteStore({ supabase: opts.supabase ?? null, fetchImpl: fetchImpl as unknown as typeof fetch, now: () => Date.now(), bellJitterMs: 1000, newAttemptJitterMs: 0 });
  const count = (op: string) => calls.filter((c) => c.op === op).length;
  return { store, calls, fetchImpl, count };
}

const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

const session = (n = 7, roomId = "room-1"): PlayerSession => ({ roomId, pin: "123456", classroom: "ม.4/2", studentNumber: n, deviceToken: "dev-token-12345", joinedPhase: "lobby", joinedAtMs: T0 });
function attempt(s: PlayerSession, mission: 1 | 2 | 3 | 4, no: number, actions: number, inProgress = true): StoredAttempt {
  const a = fakeAttempt({ no: s.studentNumber, mission, attemptNo: no });
  return {
    ...a,
    id: `${s.roomId}:${s.studentNumber}:m${mission}:a${no}`,
    roomId: s.roomId,
    actions: Array.from({ length: actions }, () => ({ type: "swirl" }) as never),
    inProgress,
    status: inProgress ? "incomplete" : "completed",
    result: inProgress ? null : a.result,
  } as StoredAttempt;
}

const room = (over: Partial<RoomState> = {}): RoomState => ({ id: "room-1", pin: "123456", classroom: "ม.4/2", phase: "lobby", closedMissions: [], closing: null, joinedCount: 3, full: false, serverNowMs: Date.now(), ...over });

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
  rt.bellHandlers.length = 0;
  rt.channels.length = 0;
  rt.removed = 0;
  rt.clients = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("saveAttempt: ≤ 1 คำขอ/5 วินาที/ครั้งที่ทำ", () => {
  it("เรียกถี่ 30 ครั้งใน 10 วินาที (ทุก ~333 ms) → คำขอ ≤ 3 ครั้ง (ที่ 0, 5, 10 วินาที) และห่างกันไม่ต่ำกว่า 5 วินาที", async () => {
    const h = harness();
    const s = session();
    const saves: Promise<unknown>[] = [];
    for (let i = 1; i <= 30; i++) {
      saves.push(h.store.saveAttempt(s, attempt(s, 2, 1, i)));
      await advance(333);
    }
    await Promise.all(saves);
    await advance(PROGRESS_MIN_INTERVAL_MS + 500); // ปล่อยให้ตัวตั้งเวลาที่ค้างส่งออกไปให้หมด
    const saveCalls = h.calls.filter((c) => c.op === "saveAttempt");
    expect(saveCalls.length).toBeGreaterThanOrEqual(2);
    expect(saveCalls.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < saveCalls.length; i++) expect(saveCalls[i].at - saveCalls[i - 1].at, `ช่องว่างคำขอที่ ${i}`).toBeGreaterThanOrEqual(PROGRESS_MIN_INTERVAL_MS);
    // คำขอแรกส่งทันที (ครั้งแรกของครั้งที่ทำ)
    expect(saveCalls[0].at).toBe(T0);
    // ฉบับที่ส่งท้ายสุดคือครั้งล่าสุด (30 การกระทำ) ไม่ตกหล่น
    const lastBody = saveCalls[saveCalls.length - 1].args[1] as StoredAttempt;
    expect(lastBody.actions).toHaveLength(30);
    // ระหว่างทางส่งฉบับ "ล่าสุด ณ ตอนนั้น" ไม่ใช่ฉบับเก่าที่ค้างตอนเรียกครั้งแรกที่ถูกหน่วง
    expect((saveCalls[1].args[1] as StoredAttempt).actions.length).toBeGreaterThan(10);
  });

  it("ครึ่งนาทีของการบันทึกทุก 100 ms (300 ครั้ง) → คำขอไม่เกิน 30/5 + 1 = 7 ครั้งต่อครั้งที่ทำ", async () => {
    const h = harness();
    const s = session();
    for (let i = 1; i <= 300; i++) {
      void h.store.saveAttempt(s, attempt(s, 2, 1, i));
      await advance(100);
    }
    await advance(PROGRESS_MIN_INTERVAL_MS + 100);
    expect(h.count("saveAttempt")).toBeLessThanOrEqual(30 / 5 + 1 + 1);
    expect(h.count("saveAttempt")).toBeGreaterThanOrEqual(6);
  });

  it("ครั้งที่ทำใหม่ (id ใหม่) ส่งทันทีแม้เพิ่งส่งอีกครั้งที่ทำไปเมื่อวินาทีก่อน; ครั้งเดิมที่ตามมาถูกหน่วง", async () => {
    const h = harness();
    const s = session();
    await h.store.saveAttempt(s, attempt(s, 1, 1, 1)); // ส่งทันที
    await advance(1000);
    await h.store.saveAttempt(s, attempt(s, 2, 1, 1)); // ด่านใหม่ = ครั้งใหม่ ส่งทันที
    expect(h.count("saveAttempt")).toBe(2);
    await advance(1000);
    await h.store.saveAttempt(s, attempt(s, 1, 1, 2)); // ครั้งเดิมของด่าน 1 ภายใน 5 วินาที = หน่วง
    expect(h.count("saveAttempt")).toBe(2);
    await advance(PROGRESS_MIN_INTERVAL_MS);
    expect(h.count("saveAttempt")).toBe(3);
  });

  it("ปิดครั้ง (inProgress = false) ส่งทันที ไม่รอ 5 วินาที และยกเลิกตัวตั้งเวลาที่ค้าง (ไม่ส่งซ้ำ)", async () => {
    const h = harness();
    const s = session();
    await h.store.saveAttempt(s, attempt(s, 2, 1, 3)); // ส่งทันที t=0
    await advance(1000);
    await h.store.saveAttempt(s, attempt(s, 2, 1, 5)); // ค้าง
    await advance(1000);
    expect(h.count("saveAttempt")).toBe(1);
    await h.store.saveAttempt(s, attempt(s, 2, 1, 9, false)); // ปิดครั้ง ณ t=2s ส่งทันที
    expect(h.count("saveAttempt")).toBe(2);
    expect((h.calls[1].args[1] as StoredAttempt).inProgress).toBe(false);
    await advance(30_000);
    expect(h.count("saveAttempt")).toBe(2); // ฉบับที่ค้างถูกแทนด้วยฉบับปิดแล้ว ไม่ส่งซ้ำ
  });

  it("ผู้เล่น 100 คน (RemoteStore คนละตัว) บันทึกทุก 200 ms เป็นเวลา 60 วินาที: ค่าเฉลี่ยรวม ≤ 100/5 = 20 คำขอ/วินาที และรายคน ≤ 1/5 วินาที", async () => {
    const stores = Array.from({ length: 100 }, (_, i) => ({ h: harness(), s: session(i + 1) }));
    const total = () => stores.reduce((n, x) => n + x.h.count("saveAttempt"), 0);
    // เริ่มห่างกันทีละ 10 ms (ไม่พร้อมกันเป๊ะ) แล้วทุกคนบันทึกทุก 200 ms
    for (let step = 0; step < 300; step++) {
      for (const [i, x] of stores.entries()) if (step * 200 >= i * 10) void x.h.store.saveAttempt(x.s, attempt(x.s, 2, 1, step + 1));
      await advance(200);
    }
    await advance(PROGRESS_MIN_INTERVAL_MS + 100);
    const seconds = 60;
    expect(total() / seconds).toBeLessThanOrEqual(20 + 100 / seconds + 1); // 20/วินาที + คำขอแรกทันทีคนละ 1 ครั้ง
    for (const x of stores) {
      const c = x.h.calls.filter((k) => k.op === "saveAttempt");
      for (let i = 1; i < c.length; i++) expect(c[i].at - c[i - 1].at).toBeGreaterThanOrEqual(PROGRESS_MIN_INTERVAL_MS);
    }
  });

  it("ส่งไม่สำเร็จ (เน็ตหลุด): saveAttempt โยนข้อผิดพลาดให้ผู้เรียก เก็บฉบับไว้ ลองใหม่ทุก 5 วินาที (ไม่ถี่กว่า) และไม่มี unhandled rejection", async () => {
    let down = true;
    const h = harness({ failSave: () => down });
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => unhandled.push(e);
    process.on("unhandledRejection", onUnhandled);
    try {
      const s = session();
      await expect(h.store.saveAttempt(s, attempt(s, 2, 1, 4))).rejects.toThrow();
      expect(h.count("saveAttempt")).toBe(1);
      await advance(60_000);
      // 60 วินาทีที่เน็ตหลุด: ลองใหม่ทุก 5 วินาที = 12 ครั้ง (+1 ครั้งแรก)
      expect(h.count("saveAttempt")).toBeLessThanOrEqual(1 + 60 / 5);
      expect(h.count("saveAttempt")).toBeGreaterThanOrEqual(1 + 60 / 5 - 1);
      const c = h.calls.filter((k) => k.op === "saveAttempt");
      for (let i = 1; i < c.length; i++) expect(c[i].at - c[i - 1].at).toBeGreaterThanOrEqual(PROGRESS_MIN_INTERVAL_MS);
      // เน็ตกลับมา: รอบถัดไปส่งสำเร็จ แล้วหยุดลองใหม่
      down = false;
      await advance(PROGRESS_MIN_INTERVAL_MS + 100);
      const afterOk = h.count("saveAttempt");
      await advance(60_000);
      expect(h.count("saveAttempt")).toBe(afterOk);
      await vi.dynamicImportSettled();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("flushAll(keepalive) ตอนปิดหน้า: ส่งฉบับที่ค้างทั้งหมดด้วย keepalive และล้างคิว", async () => {
    const h = harness();
    const s = session();
    await h.store.saveAttempt(s, attempt(s, 1, 1, 1));
    await advance(500);
    await h.store.saveAttempt(s, attempt(s, 1, 1, 2)); // ค้าง
    await h.store.saveAttempt(s, attempt(s, 3, 1, 1)); // ครั้งใหม่ ส่งทันที
    await advance(500);
    await h.store.saveAttempt(s, attempt(s, 3, 1, 2)); // ค้าง
    const before = h.count("saveAttempt");
    await h.store.flushAll(true);
    await advance(0);
    const kept = h.calls.slice(before);
    expect(kept.map((c) => c.keepalive)).toEqual([true, true]);
    expect(kept.map((c) => (c.args[1] as StoredAttempt).actions.length).sort()).toEqual([2, 2]);
    await advance(60_000);
    expect(h.count("saveAttempt")).toBe(before + 2);
  });

  it("ต่างผู้เล่น/ต่างห้องที่ใช้ store เดียวกัน ไม่ปะปนกันและนับแยก", async () => {
    const h = harness();
    const a = session(1, "room-1");
    const b = session(2, "room-1");
    const c = session(1, "room-2");
    for (const s of [a, b, c]) await h.store.saveAttempt(s, attempt(s, 1, 1, 1));
    expect(h.count("saveAttempt")).toBe(3); // ทุกครั้งเป็น "ครั้งแรก" ของตนเอง
  });
});

describe("listMyAttempts: ทับด้วยฉบับที่ค้างรอส่ง", () => {
  it("ฉบับใหม่กว่าที่ค้างในเครื่องทับฉบับของเซิร์ฟเวอร์ ฉบับที่เซิร์ฟเวอร์ยังไม่รู้ถูกเพิ่ม ไม่ซ้ำ ไม่เอาของคนอื่น", async () => {
    const s = session(7);
    const other = session(8);
    const serverA = attempt(s, 2, 1, 2); // เซิร์ฟเวอร์รู้ 2 การกระทำ
    const serverDone = attempt(s, 1, 1, 3, false);
    const h = harness({ respond: (op) => (op === "listMyAttempts" ? [serverDone, serverA] : null) });
    await h.store.saveAttempt(s, attempt(s, 2, 1, 2)); // ส่งทันที (เซิร์ฟเวอร์ = 2)
    await advance(1000);
    await h.store.saveAttempt(s, attempt(s, 2, 1, 6)); // ค้าง (ในเครื่อง = 6)
    await h.store.saveAttempt(s, attempt(s, 3, 1, 1)); // ครั้งใหม่ส่งทันที ไม่อยู่ในคิว
    await advance(100);
    await h.store.saveAttempt(s, attempt(s, 3, 1, 4)); // ค้าง (ด่าน 3 ที่เซิร์ฟเวอร์ไม่มีในรายการ)
    await h.store.saveAttempt(other, attempt(other, 2, 1, 9)); // ของคนอื่นค้าง/ส่งแล้ว
    const list = await h.store.listMyAttempts(s);
    const byId = new Map(list.map((a) => [a.id, a]));
    expect(list).toHaveLength(3);
    expect(byId.get(serverDone.id)!.actions).toHaveLength(3); // ปิดแล้ว ไม่ถูกแตะ
    expect(byId.get(serverA.id)!.actions).toHaveLength(6); // ทับด้วยฉบับที่ค้าง
    expect(byId.get(`room-1:7:m3:a1`)!.actions).toHaveLength(4); // เพิ่มฉบับที่เซิร์ฟเวอร์ยังไม่มี
    expect(list.some((a) => a.id.startsWith("room-1:8:"))).toBe(false);
  });

  it("หลังส่งฉบับที่ค้างออกไปแล้ว (ถึงกำหนด 5 วินาที) ไม่มีฉบับทับ = ใช้ของเซิร์ฟเวอร์ล้วน ๆ", async () => {
    const s = session(7);
    const serverA = attempt(s, 2, 1, 6);
    const h = harness({ respond: (op) => (op === "listMyAttempts" ? [serverA] : null) });
    await h.store.saveAttempt(s, attempt(s, 2, 1, 2));
    await advance(1000);
    await h.store.saveAttempt(s, attempt(s, 2, 1, 6)); // ค้าง
    await advance(PROGRESS_MIN_INTERVAL_MS); // ส่งออกแล้ว
    const list = await h.store.listMyAttempts(s);
    expect(list).toEqual([serverA]);
  });
});

describe("getStandings: แคช 5 วินาที + ส่งงานค้างก่อน", () => {
  const standings: Standings = { byMission: { 1: null, 2: { rank: 1, of: 3, bestAttemptNo: 1, accuracyPct: 90, durationSec: 100, score: 90 }, 3: null, 4: null }, overall: null };

  it("เรียกหลายครั้งภายใน 5 วินาที = คำขอเดียว; ครบ 5 วินาทีแล้วจึงขอใหม่", async () => {
    const h = harness({ respond: (op) => (op === "getStandings" ? standings : null) });
    const s = session();
    for (let i = 0; i < 20; i++) {
      expect(await h.store.getStandings(s)).toEqual(standings);
      await advance(200);
    }
    expect(h.count("getStandings")).toBe(1);
    await advance(2000);
    await h.store.getStandings(s);
    expect(h.count("getStandings")).toBe(2);
    // เลขที่อื่นแคชแยก
    await h.store.getStandings(session(9));
    expect(h.count("getStandings")).toBe(3);
  });

  it("ส่งฉบับที่ค้างอยู่ก่อนขออันดับ (อันดับต้องคิดจากงานล่าสุด)", async () => {
    const h = harness({ respond: (op) => (op === "getStandings" ? standings : null) });
    const s = session();
    await h.store.saveAttempt(s, attempt(s, 2, 1, 1));
    await advance(1000);
    await h.store.saveAttempt(s, attempt(s, 2, 1, 5)); // ค้าง
    const before = h.calls.length;
    await h.store.getStandings(s);
    expect(h.calls.slice(before).map((c) => c.op)).toEqual(["saveAttempt", "getStandings"]);
  });
});

describe("subscribeRoom: ไม่ยิงถี่กว่า polling (12±3 วินาที)", () => {
  it("อ่านทันทีหนึ่งครั้งแล้ว polling ห่างกัน 9-15 วินาที: 5 นาที ≤ 1 + 300/9 ครั้ง และ ≥ 1 + 300/15 ครั้ง", async () => {
    for (const randomValue of [0, 0.5, 0.999999, null]) {
      const h = harness({ respond: (op) => (op === "getRoom" ? room() : null) });
      if (randomValue !== null) vi.spyOn(Math, "random").mockReturnValue(randomValue);
      const seen: Array<RoomState | null> = [];
      const start = Date.now();
      const unsub = h.store.subscribeRoom("room-1", (r) => seen.push(r));
      await advance(300_000);
      unsub();
      const reads = h.calls.filter((c) => c.op === "getRoom");
      expect(reads.length, `random=${String(randomValue)}`).toBeLessThanOrEqual(1 + Math.ceil(300 / 9));
      expect(reads.length).toBeGreaterThanOrEqual(1 + Math.floor(300 / 15) - 1);
      expect(reads[0].at).toBe(start);
      for (let i = 1; i < reads.length; i++) expect(reads[i].at - reads[i - 1].at, `ช่องว่าง ${i}`).toBeGreaterThanOrEqual(9000 - 1);
      for (let i = 1; i < reads.length; i++) expect(reads[i].at - reads[i - 1].at).toBeLessThanOrEqual(15000 + 1);
      // สถานะไม่เปลี่ยน → onChange ครั้งเดียว (ไม่ปลุกหน้าจอทุกครั้งที่ poll)
      expect(seen).toHaveLength(1);
      vi.restoreAllMocks();
    }
  });

  it("onChange ทำงานเมื่อสถานะห้องเปลี่ยนจริงเท่านั้น (ไม่นับเวลาเซิร์ฟเวอร์ที่เปลี่ยนทุกครั้ง)", async () => {
    let phase: RoomState["phase"] = "lobby";
    const h = harness({ respond: (op) => (op === "getRoom" ? room({ phase, serverNowMs: Date.now() }) : null) });
    const seen: string[] = [];
    h.store.subscribeRoom("room-1", (r) => seen.push(r?.phase ?? "null"));
    await advance(60_000);
    expect(seen).toEqual(["lobby"]);
    phase = "pretest";
    await advance(16_000); // อย่างช้าที่สุดรอบ polling ถัดไป
    expect(seen).toEqual(["lobby", "pretest"]);
  });

  it("เลิกติดตาม (unsubscribe) แล้วไม่มีคำขอใด ๆ อีก; เลิกก่อนอ่านครั้งแรกเสร็จก็ไม่เรียก onChange", async () => {
    const h = harness({ respond: (op) => (op === "getRoom" ? room() : null) });
    const seen: unknown[] = [];
    const unsub = h.store.subscribeRoom("room-1", (r) => seen.push(r));
    await advance(30_000);
    const n = h.calls.length;
    unsub();
    await advance(120_000);
    expect(h.calls.length).toBe(n);
    const h2 = harness({ respond: (op) => (op === "getRoom" ? room() : null) });
    const seen2: unknown[] = [];
    const unsub2 = h2.store.subscribeRoom("room-1", (r) => seen2.push(r));
    unsub2(); // ก่อนที่คำตอบแรกจะกลับมา
    await advance(60_000);
    expect(seen2).toEqual([]);
    expect(h2.calls.length).toBeLessThanOrEqual(1);
  });

  it("ห้องกำลังนับถอยหลังปิดด่าน: อ่านซ้ำอีก 1 ครั้งหลังหมดเวลา (+0.4-1.4 วินาที) ไม่ถี่กว่านั้น", async () => {
    let closed = false;
    const h = harness({
      respond: (op) => {
        if (op !== "getRoom") return null;
        const now = Date.now();
        return closed ? room({ phase: "mission-1", closedMissions: [1], closing: null, serverNowMs: now }) : room({ phase: "mission-1", closing: { mission: 1, endsAtMs: T0 + 30_000 }, serverNowMs: now });
      },
    });
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const seen: Array<RoomState | null> = [];
    h.store.subscribeRoom("room-1", (r) => seen.push(r));
    await advance(29_000);
    const before = h.calls.filter((c) => c.op === "getRoom").length;
    // ระหว่างนับถอยหลัง มีแค่ polling (12 วินาที) ไม่มีการอ่านถี่ทุกวินาที
    expect(before).toBeLessThanOrEqual(1 + 29 / 9);
    closed = true;
    await advance(3000);
    expect(seen[seen.length - 1]).toMatchObject({ closing: null, closedMissions: [1] });
    const reads = h.calls.filter((c) => c.op === "getRoom").map((c) => c.at - T0);
    // มีการอ่านภายใน 30.4 - 31.4 วินาที
    expect(reads.some((t) => t >= 30_400 && t <= 31_500)).toBe(true);
  });

  describe("กริ่ง Broadcast", () => {
    const SB = { url: "https://example.supabase.co", anonKey: "anon-key-for-test" };

    it("ต่อช่อง room:<id> ครั้งเดียว; ได้กริ่ง → อ่านซ้ำภายใน 1 วินาที (jitter); กริ่งรัว 20 ครั้งใน 1 วินาที = อ่านซ้ำครั้งเดียว", async () => {
      let phase: RoomState["phase"] = "lobby";
      const h = harness({ supabase: SB, respond: (op) => (op === "getRoom" ? room({ phase, serverNowMs: Date.now() }) : null) });
      const seen: string[] = [];
      const unsub = h.store.subscribeRoom("room-1", (r) => seen.push(r?.phase ?? "null"));
      await advance(0);
      await vi.dynamicImportSettled();
      await advance(0);
      expect(rt.clients).toBe(1);
      expect(rt.channels).toEqual(["room:room-1"]);
      expect(rt.bellHandlers).toHaveLength(1);
      const readsBefore = h.count("getRoom");
      phase = "pretest";
      vi.spyOn(Math, "random").mockReturnValue(0.9); // jitter 900 ms > ช่องว่างระหว่างกริ่ง 50 ms → กริ่งที่มาต่อกันรวมเป็นการอ่านครั้งเดียว
      for (let i = 0; i < 20; i++) {
        rt.bellHandlers[0]();
        await advance(50);
      }
      await advance(1500);
      expect(h.count("getRoom")).toBe(readsBefore + 1);
      expect(seen).toEqual(["lobby", "pretest"]);
      unsub();
      expect(rt.removed).toBe(1);
    });

    it("jitter ของการอ่านหลังกริ่งอยู่ในช่วง 0-1 วินาที (ไม่พร้อมกันทั้งห้อง)", async () => {
      const delays: number[] = [];
      for (const r of [0, 0.37, 0.999]) {
        const h = harness({ supabase: SB, respond: (op) => (op === "getRoom" ? room() : null) });
        const unsub = h.store.subscribeRoom("room-1", () => undefined);
        await advance(0);
        await vi.dynamicImportSettled();
        await advance(0);
        const base = h.count("getRoom");
        vi.spyOn(Math, "random").mockReturnValue(r);
        const t = Date.now();
        rt.bellHandlers[rt.bellHandlers.length - 1]();
        for (let ms = 0; ms <= 1100; ms += 10) {
          await advance(10);
          if (h.count("getRoom") > base) {
            delays.push(Date.now() - t);
            break;
          }
        }
        unsub();
        vi.restoreAllMocks();
      }
      expect(delays).toHaveLength(3);
      expect(delays[0]).toBeLessThanOrEqual(30);
      expect(delays[1]).toBeGreaterThanOrEqual(330);
      expect(delays[1]).toBeLessThanOrEqual(420);
      expect(delays[2]).toBeGreaterThanOrEqual(900);
      expect(delays[2]).toBeLessThanOrEqual(1100);
    });

    it("ไม่มีกริ่ง (Realtime ใช้ไม่ได้) → ยังทำงานด้วย polling อย่างเดียว ไม่ล้ม", async () => {
      const h = harness({ supabase: null, respond: (op) => (op === "getRoom" ? room() : null) });
      h.store.subscribeRoom("room-1", () => undefined);
      await advance(60_000);
      expect(rt.clients).toBe(0);
      expect(h.count("getRoom")).toBeGreaterThanOrEqual(4);
    });
  });
});

describe("รูปแบบคำขอ / ข้อผิดพลาด", () => {
  it("ทุกคำสั่งส่ง POST /api/play ด้วย JSON {op, args} และ no-store; ไม่ส่งรหัสครู/คุกกี้ไปกับคำสั่งผู้เล่น", async () => {
    const h = harness({ respond: () => null });
    const s = session();
    await h.store.findRoomByPin("123456");
    await h.store.joinRoom({ pin: "123456", studentNumber: 7, deviceToken: "dev-token-12345" });
    await h.store.validateSession(s);
    await h.store.getExamState(s, "pre");
    await h.store.saveExamDraft(s, "pre", { cursor: 1 });
    await h.store.submitExam(s, "pre", "player");
    expect(h.calls.map((c) => c.op)).toEqual(["findRoomByPin", "joinRoom", "validateSession", "getExamState", "saveExamDraft", "submitExam"]);
    for (const [, init] of h.fetchImpl.mock.calls as Array<[unknown, RequestInit]>) {
      expect(init.method).toBe("POST");
      expect(init.cache).toBe("no-store");
      expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
      expect(Object.keys(init.headers as object)).toEqual(["Content-Type"]);
    }
    expect(h.store.sent).toBe(6);
  });

  it("เซิร์ฟเวอร์ตอบผิดพลาด → โยน Error พร้อมข้อความจากเซิร์ฟเวอร์; ตอบไม่ใช่ JSON → ข้อความมีรหัสสถานะ", async () => {
    const fetchImpl = vi.fn(async (_u: unknown, init?: RequestInit) => {
      const op = JSON.parse(String(init?.body)).op as string;
      if (op === "getRoom") return new Response(JSON.stringify({ ok: false, message: "ไม่มีสิทธิ์" }), { status: 403 });
      return new Response("<html>bad gateway</html>", { status: 502 });
    });
    const store = new RemoteStore({ supabase: null, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(store.getRoom("room-1")).rejects.toThrow("ไม่มีสิทธิ์");
    await expect(store.findRoomByPin("123456")).rejects.toThrow(/502/);
  });
});

describe("ค่าเริ่มต้นกันพีค (งบข้อความ)", () => {
  it("ครั้งที่เพิ่งเริ่ม (ค่าเริ่มต้น) หน่วงสุ่ม 0-4 วินาทีก่อนส่ง ไม่ส่งพร้อมกันทั้งห้อง; ครั้งที่จบแล้วส่งทันที", async () => {
    const calls: Array<{ op: string; at: number }> = [];
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { op: string };
      calls.push({ op: body.op, at: Date.now() });
      return new Response(JSON.stringify({ ok: true, result: null }), { status: 200 });
    });
    const store = new RemoteStore({ supabase: null, fetchImpl: fetchImpl as unknown as typeof fetch, now: () => Date.now() });
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const s = session(5);
    void store.saveAttempt(s, attempt(s, 1, 1, 0));
    await advance(2900);
    expect(calls).toHaveLength(0); // 0.5 × 6000 = 3000 ms
    await advance(200);
    expect(calls.map((c) => c.op)).toEqual(["saveAttempt"]);
    expect(calls[0].at - T0).toBe(3000);
    // ครั้งที่จบแล้ว (inProgress=false) ส่งทันที
    await store.saveAttempt(s, attempt(s, 2, 1, 4, false));
    expect(calls).toHaveLength(2);
    expect(calls[1].at).toBe(Date.now());
  });

  it("validateSession: ผล ok เก็บ 10 วินาที ไม่ยิงเซิร์ฟเวอร์ทุก 3 วินาที; ผล unlocked ไม่ถูกเก็บ", async () => {
    let result: "ok" | "unlocked" = "ok";
    const h = harness({ respond: (op) => (op === "validateSession" ? result : null) });
    const s = session();
    for (let i = 0; i < 3; i++) {
      expect(await h.store.validateSession(s)).toBe("ok");
      await advance(3000);
    }
    expect(h.count("validateSession")).toBe(1); // 0, 3, 6 วินาที = ครั้งเดียว
    await advance(2000); // 11 วินาที > 10
    result = "unlocked";
    expect(await h.store.validateSession(s)).toBe("unlocked");
    expect(h.count("validateSession")).toBe(2);
    expect(await h.store.validateSession(s)).toBe("unlocked");
    expect(h.count("validateSession")).toBe(3); // ไม่เก็บผลที่ไม่ใช่ ok
  });
});

describe("คำใบ้ (Dev 7b)", () => {
  it("peekHint/openHint ส่งความคืบหน้าที่ค้างรอ throttle ให้ถึงเซิร์ฟเวอร์ก่อน แล้วส่งเฉพาะ (ด่าน, ครั้งที่, ระดับ) — ไม่ส่งสถานะแล็บ/ข้อ/ข้อความ", async () => {
    const h = harness({ respond: (op) => (op === "openHint" || op === "peekHint" ? { kind: "none" } : op === "listMyHintOpens" ? [] : null) });
    const s = session();
    await h.store.saveAttempt(s, attempt(s, 2, 1, 1)); // ครั้งแรก ส่งทันที
    await h.store.saveAttempt(s, attempt(s, 2, 1, 2)); // ค้างรอ throttle 5 วินาที
    expect(h.count("saveAttempt")).toBe(1);
    expect(await h.store.openHint(s, { mission: 2, attemptNo: 1 }, 2)).toEqual({ kind: "none" });
    expect(h.calls.map((c) => c.op)).toEqual(["saveAttempt", "saveAttempt", "openHint"]);
    expect(h.calls[2].args).toEqual([s, { mission: 2, attemptNo: 1 }, 2]);
    await h.store.peekHint(s, { mission: 2, attemptNo: 1 });
    expect(h.calls[3]).toMatchObject({ op: "peekHint", args: [s, { mission: 2, attemptNo: 1 }] });
    expect(await h.store.listMyHintOpens(s)).toEqual([]);
    expect(h.calls[4]).toMatchObject({ op: "listMyHintOpens", args: [s] });
  });
});
