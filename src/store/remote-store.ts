/**
 * RemoteStore — GameStore ที่คุยกับเซิร์ฟเวอร์ (`/api/play`) ซึ่งต่อ PostgreSQL ของ Supabase
 * เบราว์เซอร์ไม่แตะตาราง Supabase เลย (RLS ปฏิเสธทุกอย่าง) ใช้ Supabase เฉพาะ Realtime Broadcast เป็น "กริ่ง"
 *
 * งบข้อความ (แผนฟรี: 200 การเชื่อมต่อ / 100 ข้อความต่อวินาที / Presence 20 ต่อวินาที — ดู README):
 *  - ไม่ใช้ Presence
 *  - ผู้เล่นส่งความคืบหน้า (saveAttempt) ไม่เกิน 1 ครั้งต่อ 5 วินาที (รวมเป็นครั้งล่าสุด) ส่งทันทีเฉพาะตอนครั้งใหม่หรือจบครั้ง
 *  - สถานะห้อง: ได้กริ่ง (Broadcast จากเซิร์ฟเวอร์หลังครูสั่ง) แล้วอ่านซ้ำ + polling สำรอง 12±3 วินาที
 */
import type { HintLevel, HintOpenRecord, MissionAnswerReply, MissionId } from "@/core";
import type { ExamPhaseId, ExamResultReply, ExamState, GameStore, HintRef, HintReply, JoinResult, PlayerSession, RoomPreview, RoomState, Standings, StoredAttempt, Unsubscribe } from "./types";
import { getTeacherOps } from "./teacher-client";

export const PROGRESS_MIN_INTERVAL_MS = 5000;
const STANDINGS_TTL_MS = 5000;
const POLL_BASE_MS = 12_000;
const POLL_JITTER_MS = 3_000;
/** หน่วงสุ่มหลังได้กริ่ง (ให้ผู้เล่นทั้งห้องไม่อ่านพร้อมกัน) */
const BELL_JITTER_MS = 3_000;
/** ครั้งที่เพิ่งเริ่ม (ยังไม่มีการกระทำ) ส่งหน่วงสุ่ม 0-6 วินาที — ไม่ให้ทั้งห้องส่งพร้อมกันในวินาทีที่ครูเปิดขั้น (ครั้งที่จบแล้วส่งทันที) */
export const NEW_ATTEMPT_JITTER_MS = 6_000;
/** ผลตรวจเซสชัน "ok" เก็บไว้ 10 วินาที (หน้านักเรียนถามทุก 3 วินาที — ไม่ต้องยิงเซิร์ฟเวอร์ทุกครั้ง) */
const VALIDATE_TTL_MS = 10_000;

export interface RemoteStoreOptions {
  supabase: { url: string; anonKey: string } | null;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** หน่วงสุ่มหลังได้กริ่งก่อนอ่านซ้ำ (ค่าเริ่มต้น BELL_JITTER_MS) */
  bellJitterMs?: number;
  /** หน่วงสุ่มก่อนส่งครั้งที่เพิ่งเริ่ม (ค่าเริ่มต้น NEW_ATTEMPT_JITTER_MS) */
  newAttemptJitterMs?: number;
  /** ตัวเชื่อมกริ่งแทน supabase-js (เทสต์/scripts/load-sim) — ต้องเรียก onBell เมื่อได้กริ่ง และคืนฟังก์ชันตัดการเชื่อมต่อ */
  connectBell?: (roomId: string, onBell: () => void, isStopped: () => boolean) => (() => void) | Promise<() => void>;
}

/** ต่อช่อง Broadcast `room:<id>` ด้วย supabase-js (dynamic import — ไม่เข้าบันเดิลหลัก) */
async function connectSupabaseBell(sb: { url: string; anonKey: string }, roomId: string, onBell: () => void, isStopped: () => boolean): Promise<() => void> {
  const { createClient } = await import("@supabase/supabase-js");
  if (isStopped()) return () => undefined;
  const client = createClient(sb.url, sb.anonKey, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 2 } } });
  const channel = client.channel(`room:${roomId}`, { config: { broadcast: { self: false } } });
  channel.on("broadcast", { event: "rev" }, onBell);
  channel.subscribe();
  return () => void client.removeChannel(channel);
}

export class RemoteStore implements GameStore {
  readonly kind = "supabase";
  readonly teacher = getTeacherOps();
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly bellJitterMs: number;
  private readonly newAttemptJitterMs: number;
  /** จำนวนคำขอ HTTP ที่ส่งออกไป (ใช้ในสคริปต์วัดโหลด/เทสต์) */
  sent = 0;
  private pending = new Map<string, { session: PlayerSession; attempt: StoredAttempt }>();
  private lastSentAt = new Map<string, number>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private standingsCache = new Map<string, { at: number; value: Standings }>();

  constructor(private readonly opts: RemoteStoreOptions) {
    this.fetchImpl = opts.fetchImpl ?? ((...a) => fetch(...a));
    this.now = opts.now ?? (() => Date.now());
    this.bellJitterMs = opts.bellJitterMs ?? BELL_JITTER_MS;
    this.newAttemptJitterMs = opts.newAttemptJitterMs ?? NEW_ATTEMPT_JITTER_MS;
    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", () => void this.flushAll(true));
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") void this.flushAll(true);
      });
    }
  }

  private async play<T>(op: string, ...args: unknown[]): Promise<T> {
    this.sent += 1;
    const res = await this.fetchImpl("/api/play", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, args }), cache: "no-store" });
    const j = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; message?: string } | null;
    if (!res.ok || !j?.ok) throw new Error(j?.message ?? `เซิร์ฟเวอร์ตอบ ${res.status}`);
    return j.result as T;
  }

  findRoomByPin(pin: string): Promise<RoomPreview | null> {
    return this.play("findRoomByPin", pin);
  }
  getRoom(roomId: string): Promise<RoomState | null> {
    return this.play("getRoom", roomId);
  }

  subscribeRoom(roomId: string, onChange: (room: RoomState | null) => void): Unsubscribe {
    let stopped = false;
    let last = "";
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    let endTimer: ReturnType<typeof setTimeout> | undefined;
    let bellTimer: ReturnType<typeof setTimeout> | undefined;
    let channelCleanup: (() => void) | undefined;

    const read = async () => {
      if (stopped) return;
      try {
        const room = await this.getRoom(roomId);
        if (stopped) return;
        const sig = JSON.stringify(room ? { ...room, serverNowMs: 0 } : null);
        if (sig !== last) {
          last = sig;
          onChange(room);
        }
        // นับถอยหลังปิดด่าน: อ่านอีกครั้งหลังหมดเวลา (เซิร์ฟเวอร์ปิดด่านให้เองตอนอ่านหลังหมดเวลา)
        if (endTimer) clearTimeout(endTimer);
        if (room?.closing) {
          const wait = Math.max(0, room.closing.endsAtMs - room.serverNowMs) + 400 + Math.random() * this.bellJitterMs;
          endTimer = setTimeout(() => void read(), wait);
        }
      } catch {
        /* เน็ตสะดุด: รอบ polling ถัดไปลองใหม่ */
      }
    };
    const schedulePoll = () => {
      if (stopped) return;
      pollTimer = setTimeout(async () => {
        await read();
        schedulePoll();
      }, POLL_BASE_MS + (Math.random() * 2 - 1) * POLL_JITTER_MS);
    };
    void read();
    schedulePoll();

    // ตัวเชื่อมกริ่ง Realtime: ค่าเริ่มต้น = supabase-js (เมื่อมี supabase) — ฉีด connectBell เองได้เพื่อเทสต์/จำลองโหลดโดยไม่ต่อเครือข่ายจริง
    const connect = this.opts.connectBell ?? (this.opts.supabase ? (id: string, onBell: () => void, isStopped: () => boolean) => connectSupabaseBell(this.opts.supabase!, id, onBell, isStopped) : null);
    if (connect) {
      const onBell = () => {
        if (bellTimer) clearTimeout(bellTimer);
        bellTimer = setTimeout(() => void read(), Math.random() * this.bellJitterMs);
      };
      void (async () => {
        try {
          const cleanup = await connect(roomId, onBell, () => stopped);
          if (stopped) cleanup();
          else channelCleanup = cleanup;
        } catch {
          /* ไม่มี Realtime = ใช้ polling อย่างเดียว */
        }
      })();
    }
    return () => {
      stopped = true;
      if (pollTimer) clearTimeout(pollTimer);
      if (endTimer) clearTimeout(endTimer);
      if (bellTimer) clearTimeout(bellTimer);
      channelCleanup?.();
    };
  }

  joinRoom(input: { pin: string; studentNumber: number; deviceToken: string }): Promise<JoinResult> {
    return this.play("joinRoom", input);
  }
  private validCache = new Map<string, number>();
  async validateSession(session: PlayerSession): Promise<"ok" | "unlocked" | "room-gone"> {
    const key = `${session.roomId}:${session.studentNumber}:${session.deviceToken}`;
    const at = this.validCache.get(key);
    if (at !== undefined && this.now() - at < VALIDATE_TTL_MS) return "ok";
    const r = await this.play<"ok" | "unlocked" | "room-gone">("validateSession", session);
    if (r === "ok") this.validCache.set(key, this.now());
    else this.validCache.delete(key);
    return r;
  }

  async listMyAttempts(session: PlayerSession): Promise<StoredAttempt[]> {
    const fromServer = await this.play<StoredAttempt[]>("listMyAttempts", session);
    // ครั้งที่ยังค้างรอส่ง (throttle) ใหม่กว่าที่เซิร์ฟเวอร์รู้ — ทับด้วยฉบับในเครื่อง
    const byId = new Map(fromServer.map((a) => [a.id, a] as const));
    for (const p of this.pending.values()) if (p.session.roomId === session.roomId && p.session.studentNumber === session.studentNumber) byId.set(p.attempt.id, p.attempt);
    return [...byId.values()];
  }

  /** ส่งตามช่วง: ครั้งใหม่/ครั้งที่จบแล้วส่งทันที นอกนั้นรวมเป็นครั้งล่าสุดและส่งไม่เกิน 1 ครั้งต่อ 5 วินาที */
  async saveAttempt(session: PlayerSession, attempt: StoredAttempt): Promise<StoredAttempt> {
    const key = `${session.roomId}:${session.studentNumber}:${attempt.id}`;
    this.pending.set(key, { session, attempt });
    const last = this.lastSentAt.get(key);
    const immediate = !attempt.inProgress;
    const due = last === undefined ? Math.random() * this.newAttemptJitterMs : last + PROGRESS_MIN_INTERVAL_MS - this.now();
    if (immediate || due <= 0) return (await this.flushKey(key)) ?? attempt;
    if (!this.timers.has(key)) this.timers.set(key, setTimeout(() => void this.flushKey(key).catch(() => undefined), due));
    // (ตัวตั้งเวลาเรียก flushKey แบบไม่มีใครรอ: ต้องดักข้อผิดพลาดเอง ไม่งั้นเน็ตหลุดจะเกิด unhandled rejection ทุก 5 วินาที — flushKey เก็บฉบับไว้และตั้งรอบถัดไปให้เองแล้ว)
    return attempt; // ยังไม่ได้ส่ง (หน่วงตามช่วง): คืนฉบับที่ส่งเข้ามา ผู้เรียกใช้ค่านี้แสดงชั่วคราวได้ (ครั้งที่ยังไม่ปิดไม่มีผลให้คำนวณ)
  }

  /** ส่งครั้งที่ค้างของคีย์นี้ — คืนครั้งที่ที่เซิร์ฟเวอร์บันทึก (มีคะแนนถ้าครั้งนี้ปิดแล้ว); ไม่มีอะไรค้าง/ส่งแบบ keepalive = null */
  private async flushKey(key: string, keepalive = false): Promise<StoredAttempt | null> {
    const t = this.timers.get(key);
    if (t) clearTimeout(t);
    this.timers.delete(key);
    const p = this.pending.get(key);
    if (!p) return null;
    this.pending.delete(key);
    this.lastSentAt.set(key, this.now());
    try {
      if (keepalive) {
        this.sent += 1;
        void this.fetchImpl("/api/play", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "saveAttempt", args: [p.session, p.attempt] }) });
        return null;
      }
      const stored = await this.play<StoredAttempt | null>("saveAttempt", p.session, p.attempt);
      return stored ?? p.attempt;
    } catch (e) {
      if (!this.pending.has(key)) this.pending.set(key, p); // ส่งไม่สำเร็จ: เก็บไว้ลองใหม่รอบถัดไป
      if (!this.timers.has(key)) this.timers.set(key, setTimeout(() => void this.flushKey(key).catch(() => undefined), PROGRESS_MIN_INTERVAL_MS));
      throw e;
    }
  }

  async flushAll(keepalive = false): Promise<void> {
    await Promise.allSettled([...this.pending.keys()].map((k) => this.flushKey(k, keepalive)));
  }

  async getStandings(session: PlayerSession): Promise<Standings> {
    const key = `${session.roomId}:${session.studentNumber}`;
    const hit = this.standingsCache.get(key);
    if (hit && this.now() - hit.at < STANDINGS_TTL_MS) return hit.value;
    await this.flushAll();
    const value = await this.play<Standings>("getStandings", session);
    this.standingsCache.set(key, { at: this.now(), value });
    return value;
  }

  getExamState(session: PlayerSession, phase: ExamPhaseId): Promise<ExamState> {
    return this.play("getExamState", session, phase);
  }

  // ───────── คำใบ้แลกคะแนน (การ์ด Dev 7b) ─────────
  // เซิร์ฟเวอร์เลือกข้อและบันทึกระดับเอง จากครั้งที่ทำที่ "เซิร์ฟเวอร์บันทึกไว้" → ต้องส่งความคืบหน้าที่ค้างรอ throttle ให้ถึงเซิร์ฟเวอร์ก่อน (เหมือน getStandings)
  // หมายเหตุ: คำสั่ง peekHint / openHint / listMyHintOpens ฝั่งเซิร์ฟเวอร์ (dispatch + PgStore + ตาราง + RLS) เป็นงานของการ์ด 7d — จนกว่าจะถึงตอนนั้นโหมด Supabase จะตอบ "คำสั่งไม่ถูกต้อง" และแผ่นคำใบ้แสดงข้อความขอใหม่
  async peekHint(session: PlayerSession, ref: HintRef): Promise<HintReply> {
    await this.flushAll();
    return this.play<HintReply>("peekHint", session, ref);
  }
  async openHint(session: PlayerSession, ref: HintRef, level: HintLevel): Promise<HintReply> {
    await this.flushAll();
    return this.play<HintReply>("openHint", session, ref, level);
  }
  listMyHintOpens(session: PlayerSession): Promise<HintOpenRecord[]> {
    return this.play<HintOpenRecord[]>("listMyHintOpens", session);
  }

  saveExamDraft(session: PlayerSession, phase: ExamPhaseId, patch: Partial<Pick<ExamState, "startedAtMs" | "answers" | "cursor">>): Promise<ExamState> {
    return this.play("saveExamDraft", session, phase, patch);
  }
  submitExam(session: PlayerSession, phase: ExamPhaseId, by: "player" | "timeout"): Promise<ExamState> {
    return this.play("submitExam", session, phase, by);
  }
  getExamResult(session: PlayerSession, phase: ExamPhaseId): Promise<ExamResultReply> {
    return this.play("getExamResult", session, phase);
  }
  // ───────── เฉลยวิธีคิด (Dev 8) — เนื้อหามาจากเซิร์ฟเวอร์หลังครูปิดด่านเท่านั้น ไม่อยู่ในบันเดิล ─────────
  getMissionAnswer(session: PlayerSession, mission: MissionId): Promise<MissionAnswerReply> {
    return this.play("getMissionAnswer", session, mission);
  }
}
