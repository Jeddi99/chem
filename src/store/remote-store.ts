/**
 * RemoteStore — GameStore ที่คุยกับเซิร์ฟเวอร์ (`/api/play`) ซึ่งต่อ PostgreSQL ของ Supabase
 * เบราว์เซอร์ไม่แตะตาราง Supabase เลย (RLS ปฏิเสธทุกอย่าง) ใช้ Supabase เฉพาะ Realtime Broadcast เป็น "กริ่ง"
 *
 * งบข้อความ (แผนฟรี: 200 การเชื่อมต่อ / 100 ข้อความต่อวินาที / Presence 20 ต่อวินาที — ดู README):
 *  - ไม่ใช้ Presence
 *  - ผู้เล่นส่งความคืบหน้า (saveAttempt) ไม่เกิน 1 ครั้งต่อ 5 วินาที (รวมเป็นครั้งล่าสุด) ส่งทันทีเฉพาะตอนครั้งใหม่หรือจบครั้ง
 *  - สถานะห้อง: ได้กริ่ง (Broadcast จากเซิร์ฟเวอร์หลังครูสั่ง) แล้วอ่านซ้ำ + polling สำรอง 12±3 วินาที
 */
import type { ExamPhaseId, ExamState, GameStore, JoinResult, PlayerSession, RoomPreview, RoomState, Standings, StoredAttempt, Unsubscribe } from "./types";
import { getTeacherOps } from "./teacher-client";

export const PROGRESS_MIN_INTERVAL_MS = 5000;
const STANDINGS_TTL_MS = 5000;
const POLL_BASE_MS = 12_000;
const POLL_JITTER_MS = 3_000;
const BELL_JITTER_MS = 1_000;

export interface RemoteStoreOptions {
  supabase: { url: string; anonKey: string } | null;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export class RemoteStore implements GameStore {
  readonly kind = "supabase";
  readonly teacher = getTeacherOps();
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  /** จำนวนคำขอ HTTP ที่ส่งออกไป (ใช้ในสคริปต์วัดโหลด/เทสต์) */
  sent = 0;
  private pending = new Map<string, { session: PlayerSession; attempt: StoredAttempt }>();
  private lastSentAt = new Map<string, number>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private standingsCache = new Map<string, { at: number; value: Standings }>();

  constructor(private readonly opts: RemoteStoreOptions) {
    this.fetchImpl = opts.fetchImpl ?? ((...a) => fetch(...a));
    this.now = opts.now ?? (() => Date.now());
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
          const wait = Math.max(0, room.closing.endsAtMs - room.serverNowMs) + 400 + Math.random() * BELL_JITTER_MS;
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

    const sb = this.opts.supabase;
    if (sb) {
      void (async () => {
        try {
          const { createClient } = await import("@supabase/supabase-js");
          if (stopped) return;
          const client = createClient(sb.url, sb.anonKey, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 2 } } });
          const channel = client.channel(`room:${roomId}`, { config: { broadcast: { self: false } } });
          channel.on("broadcast", { event: "rev" }, () => {
            if (bellTimer) clearTimeout(bellTimer);
            bellTimer = setTimeout(() => void read(), Math.random() * BELL_JITTER_MS);
          });
          channel.subscribe();
          channelCleanup = () => void client.removeChannel(channel);
          if (stopped) channelCleanup();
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
  validateSession(session: PlayerSession): Promise<"ok" | "unlocked" | "room-gone"> {
    return this.play("validateSession", session);
  }

  async listMyAttempts(session: PlayerSession): Promise<StoredAttempt[]> {
    const fromServer = await this.play<StoredAttempt[]>("listMyAttempts", session);
    // ครั้งที่ยังค้างรอส่ง (throttle) ใหม่กว่าที่เซิร์ฟเวอร์รู้ — ทับด้วยฉบับในเครื่อง
    const byId = new Map(fromServer.map((a) => [a.id, a] as const));
    for (const p of this.pending.values()) if (p.session.roomId === session.roomId && p.session.studentNumber === session.studentNumber) byId.set(p.attempt.id, p.attempt);
    return [...byId.values()];
  }

  /** ส่งตามช่วง: ครั้งใหม่/ครั้งที่จบแล้วส่งทันที นอกนั้นรวมเป็นครั้งล่าสุดและส่งไม่เกิน 1 ครั้งต่อ 5 วินาที */
  async saveAttempt(session: PlayerSession, attempt: StoredAttempt): Promise<void> {
    const key = `${session.roomId}:${session.studentNumber}:${attempt.id}`;
    this.pending.set(key, { session, attempt });
    const last = this.lastSentAt.get(key);
    const immediate = last === undefined || !attempt.inProgress;
    const due = last === undefined ? 0 : last + PROGRESS_MIN_INTERVAL_MS - this.now();
    if (immediate || due <= 0) {
      await this.flushKey(key);
      return;
    }
    if (!this.timers.has(key)) this.timers.set(key, setTimeout(() => void this.flushKey(key), due));
  }

  private async flushKey(key: string, keepalive = false): Promise<void> {
    const t = this.timers.get(key);
    if (t) clearTimeout(t);
    this.timers.delete(key);
    const p = this.pending.get(key);
    if (!p) return;
    this.pending.delete(key);
    this.lastSentAt.set(key, this.now());
    try {
      if (keepalive) {
        this.sent += 1;
        void this.fetchImpl("/api/play", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "saveAttempt", args: [p.session, p.attempt] }) });
      } else {
        await this.play("saveAttempt", p.session, p.attempt);
      }
    } catch (e) {
      if (!this.pending.has(key)) this.pending.set(key, p); // ส่งไม่สำเร็จ: เก็บไว้ลองใหม่รอบถัดไป
      if (!this.timers.has(key)) this.timers.set(key, setTimeout(() => void this.flushKey(key), PROGRESS_MIN_INTERVAL_MS));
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
  saveExamDraft(session: PlayerSession, phase: ExamPhaseId, patch: Partial<Pick<ExamState, "startedAtMs" | "answers" | "cursor">>): Promise<ExamState> {
    return this.play("saveExamDraft", session, phase, patch);
  }
  submitExam(session: PlayerSession, phase: ExamPhaseId, by: "player" | "timeout"): Promise<ExamState> {
    return this.play("submitExam", session, phase, by);
  }
}
