/**
 * GameStore ฝั่งเซิร์ฟเวอร์ที่ใช้ PostgreSQL (Supabase) — ทุกการอ่าน/เขียนของผู้เล่นและครูผ่านที่นี่เท่านั้น
 *  - เบราว์เซอร์ไม่แตะตาราง (RLS ปฏิเสธ anon ทั้งหมด ดู supabase/migrations/0001)
 *  - ผู้เล่น: ยืนยันด้วย token เครื่อง (เก็บ sha256) → เขียนได้เฉพาะครั้งที่ทำ/คำตอบสอบของเลขที่ตนเอง
 *  - คะแนนคำนวณซ้ำจากบันทึกการกระทำด้วย core `scoreAttempt` (seed และเวลา = ของเซิร์ฟเวอร์) ไม่เชื่อค่าที่ client ส่ง
 *  - ครู: เมธอดใน `teacher` เรียกได้จาก route handler ที่ตรวจคุกกี้รหัสครูแล้วเท่านั้น (ดู dispatch.ts)
 * ยังไม่ได้ทดสอบกับ Supabase จริง — ทดสอบกับ PostgreSQL ในเครื่อง (src/server/pg-store.integration.test.ts)
 */
import { createHash } from "node:crypto";
import { hintLevelsForAttempt } from "@/core";
import { gradeExam, scoreAttempt, TEST_ITEMS, correctOptionId, answerDocOf } from "@/core/server";
import type { Attempt, AttemptResult, AttemptStatus, HintLevel, HintOpenRecord, MissionAnswerReply, MissionId, PlayerRef, RoomPhase } from "@/core";
import { computeProjectorState, computeStandings } from "@/store/derive";
import { openHint as openHintOp, peekHint as peekHintOp } from "@/store/hint-ops";
import type { HintContext } from "@/store/hint-ops";
import { examClockOf } from "@/store/exam-clock";
import { CLOSING_COUNTDOWN_MS, EXAM_GRACE_MS, PHASE_ORDER, ROOM_CAPACITY, missionOfPhase } from "@/store/types";
import type {
  ExamPhaseId,
  ExamResultReply,
  ExamState,
  HintRef,
  HintReply,
  JoinResult,
  PlayerSession,
  ProjectorState,
  ProjectorView,
  RoomPreview,
  RoomState,
  Standings,
  StoredAttempt,
  TeacherSnapshot,
} from "@/store/types";
import { BadRequestError, cleanAttemptInput, cleanClassroom, cleanDeviceToken, cleanExamAnswers, cleanHintRef, cleanRoomId, cleanStudentNumber } from "./validate";

// ───────── ชนิดของ pool (ตรงกับ pg.Pool เท่าที่ใช้) ─────────
export interface QueryResult<T> {
  rows: T[];
  rowCount: number | null;
}
export interface Queryable {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}
export interface PoolLike extends Queryable {
  connect(): Promise<Queryable & { release(): void }>;
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = "ไม่มีสิทธิ์") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export interface PgStoreOptions {
  /** เรียกหลังครูเปลี่ยนสถานะห้อง (หรือปิดด่านอัตโนมัติ) — ใช้ส่งกริ่ง Broadcast ให้เครื่องอื่นไปอ่านใหม่ ห้ามโยนข้อผิดพลาด */
  onRoomChanged?: (roomId: string, rev: number) => void;
}

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

// ───────── แถวฐานข้อมูล ─────────
interface RoomRow {
  id: string;
  pin: string;
  classroom: string;
  phase: RoomPhase;
  closed_missions: number[];
  closing_mission: number | null;
  closing_ends_ms: number | null;
  projector: ProjectorView;
  rev: string | number;
  created_ms: number;
  joined_count: number;
  now_ms: number;
  /** จุดเริ่มนาฬิกาสอบของห้อง (เวลาของเซิร์ฟเวอร์ตอนครูเปิดขั้นสอบ; migration 0004) null = ยังไม่เปิด/ห้องเก่า */
  pretest_opened_ms: number | null;
  posttest_opened_ms: number | null;
}

const ROOM_SELECT = `
  select r.id, r.pin, r.classroom, r.phase, r.closed_missions, r.closing_mission,
         (extract(epoch from r.closing_ends_at) * 1000)::float8 as closing_ends_ms,
         r.projector, r.rev, (extract(epoch from r.created_at) * 1000)::float8 as created_ms,
         (select count(*) from public.players p where p.room_id = r.id)::int as joined_count,
         (extract(epoch from clock_timestamp()) * 1000)::float8 as now_ms,
         (extract(epoch from r.pretest_opened_at) * 1000)::float8 as pretest_opened_ms,
         (extract(epoch from r.posttest_opened_at) * 1000)::float8 as posttest_opened_ms
    from public.rooms r`;

/** จุดเริ่มนาฬิกาสอบของชุดนี้ (ms เวลาเซิร์ฟเวอร์) — null = ห้องยังไม่เคยเปิดขั้นนั้น/ห้องเก่าก่อน migration 0004 */
const examOpenedMs = (r: RoomRow, phase: ExamPhaseId): number | null => {
  const v = phase === "pre" ? r.pretest_opened_ms : r.posttest_opened_ms;
  return v === null || v === undefined ? null : Math.round(v);
};
/** เวลาหมดของชุดนี้ (ms เวลาเซิร์ฟเวอร์) — null = ไม่มีนาฬิกา (ห้องเก่า) ไม่บังคับเวลา */
const examEndsMs = (r: RoomRow, phase: ExamPhaseId): number | null => {
  const o = examOpenedMs(r, phase);
  return o === null ? null : examClockOf(phase, o).endsAtMs;
};
/** เลยเวลาหมด + เผื่อ 3 วินาทีแล้วไหม (เวลาเซิร์ฟเวอร์ ณ ตอนอ่านแถวห้อง) */
const examExpired = (r: RoomRow, phase: ExamPhaseId): boolean => {
  const ends = examEndsMs(r, phase);
  return ends !== null && r.now_ms > ends + EXAM_GRACE_MS;
};
/** ครูเลยขั้นสอบของชุดนี้ไปแล้ว (ปิดสอบ/เปิดขั้นถัดไป/จบเกม) — ไม่ขึ้นกับนาฬิกา ห้องเก่าที่ไม่มีนาฬิกาก็ใช้กติกานี้ */
const examPassed = (r: RoomRow, phase: ExamPhaseId): boolean => phaseIdx(r.phase) > phaseIdx(phase === "pre" ? "pretest" : "posttest");
/**
 * ชุดนี้ปิดรับคำตอบแล้ว = ครูเลยขั้นสอบนั้นไปแล้ว หรือเลยเวลาห้อง + เผื่อ 3 วินาที (อย่างใดอย่างหนึ่งก่อน)
 * ทำไมต้องปิดทันทีที่ครูเลยขั้น (QA Dev 8 H1): เฉลยรายข้อของชุดเดียวกันออกได้ตั้งแต่ครูปิดสอบ/จบเกม ถ้ายังรับคำตอบต่อจนครบ 10 นาที
 * ผู้เล่นที่ยังค้างจะคัดลอกเฉลยของเพื่อนมาส่งได้ — จึงต้องไม่มีช่วงใดที่เฉลยออกขณะที่ชุดนั้นยังรับคำตอบ
 */
const examClosed = (r: RoomRow, phase: ExamPhaseId): boolean => examPassed(r, phase) || examExpired(r, phase);

function toRoomState(r: RoomRow): RoomState {
  // นาฬิกาสอบรวมทั้งห้อง: เฉพาะขณะห้องอยู่ขั้นสอบนั้น (หลังครูปิดขั้นแล้วหน้าสอบไม่แสดงอีก)
  const examPhase: ExamPhaseId | null = r.phase === "pretest" ? "pre" : r.phase === "posttest" ? "post" : null;
  const opened = examPhase ? examOpenedMs(r, examPhase) : null;
  return {
    id: r.id,
    pin: r.pin,
    classroom: r.classroom,
    phase: r.phase,
    closedMissions: [...r.closed_missions].sort((a, b) => a - b) as MissionId[],
    closing: r.closing_mission !== null && r.closing_ends_ms !== null ? { mission: r.closing_mission as MissionId, endsAtMs: Math.round(r.closing_ends_ms) } : null,
    joinedCount: r.joined_count,
    full: r.joined_count >= ROOM_CAPACITY,
    serverNowMs: Math.round(r.now_ms),
    ...(examPhase && opened !== null ? { examClock: examClockOf(examPhase, opened) } : {}),
    projector: r.projector ?? { mode: "auto" },
    createdAtMs: Math.round(r.created_ms),
    rev: Number(r.rev),
  };
}

interface AttemptRow {
  id: string;
  student_number: number;
  mission: number;
  attempt_no: number;
  seed: string;
  calc: unknown;
  actions: unknown;
  started_at_ms: string | number;
  ended_at_ms: string | number | null;
  duration_sec: string | number | null;
  status: AttemptStatus;
  in_progress: boolean;
  ui: Record<string, unknown> | null;
  result: AttemptResult | null;
}

const num = (x: string | number | null): number | null => (x === null ? null : Number(x));
/** ค่า JSON → พารามิเตอร์ jsonb (null = SQL NULL ไม่ใช่ JSON null) */
const j = (x: unknown): string | null => (x === null || x === undefined ? null : JSON.stringify(x));

function toCoreAttempt(r: AttemptRow, roomId: string, classroom: string, full: boolean): Attempt {
  return {
    id: r.id,
    roomId,
    player: { classroom, studentNumber: r.student_number },
    mission: r.mission as MissionId,
    attemptNo: r.attempt_no,
    seed: r.seed,
    calc: full ? (r.calc as Attempt["calc"]) : null,
    actions: full ? (r.actions as Attempt["actions"]) : [],
    startedAtMs: Number(r.started_at_ms),
    endedAtMs: num(r.ended_at_ms),
    durationSec: num(r.duration_sec),
    status: r.status,
    result: r.result,
  };
}

const LIGHT_ATTEMPT_COLS = "id, student_number, mission, attempt_no, seed, started_at_ms, ended_at_ms, duration_sec, status, in_progress, result";

// ───────── บันทึกการเปิดคำใบ้ (ตาราง hint_opens — เซิร์ฟเวอร์เขียนเองเท่านั้น) ─────────
interface HintRow {
  student_number: number;
  mission: number;
  row_id: string;
  level: number;
  attempt_no: number;
  opened_at_ms: string | number;
}
const HINT_COLS = "student_number, mission, row_id, level, attempt_no, opened_at_ms";

const toHintRecord = (r: HintRow): HintOpenRecord => ({ mission: r.mission as MissionId, rowId: r.row_id, level: r.level as HintLevel, attemptNo: r.attempt_no, atMs: Number(r.opened_at_ms) });

/**
 * ติด hintLevels ลงทุกครั้งที่ทำจาก hint_opens ของเซิร์ฟเวอร์เอง (ระดับสูงสุดต่อข้อของด่านเดียวกันที่เปิดก่อนครั้งนั้นปิด — hintLevelsForAttempt
 * ไม่ขึ้นกับเลขครั้งที่ผู้เล่นเลือกเอง: เปิดผ่านครั้งอื่นแล้วปิดครั้งนี้ก็ถูกหัก)
 * คะแนนด่านหลังหักคิดจากค่านี้เท่านั้น — ตาราง attempts ไม่มีคอลัมน์ระดับคำใบ้ และ saveAttempt ไม่อ่านระดับคำใบ้จาก client เลย
 */
export function stampHintLevels<T extends Attempt>(attempts: readonly T[], rows: readonly HintRow[]): T[] {
  if (rows.length === 0) return [...attempts];
  const byPlayer = new Map<number, HintOpenRecord[]>();
  for (const r of rows) {
    const list = byPlayer.get(r.student_number) ?? [];
    list.push(toHintRecord(r));
    byPlayer.set(r.student_number, list);
  }
  return attempts.map((a) => {
    const recs = byPlayer.get(a.player.studentNumber);
    if (!recs) return a;
    const levels = hintLevelsForAttempt(recs, { mission: a.mission, attemptNo: a.attemptNo, endedAtMs: a.endedAtMs, inProgress: (a as { inProgress?: boolean }).inProgress });
    return Object.keys(levels).length > 0 ? { ...a, hintLevels: levels } : a;
  });
}

interface ExamRow {
  student_number: number;
  phase: ExamPhaseId;
  started_at_ms: string | number | null;
  answers: ExamState["answers"];
  cursor: number;
  submitted_at_ms: string | number | null;
  submitted_by: "player" | "timeout" | null;
  /** คะแนนที่เซิร์ฟเวอร์ตรวจตอนส่ง (migration 0003; null = ยังไม่ได้ตรวจ/ส่งก่อน migration) */
  score?: number | null;
}

function toExamState(phase: ExamPhaseId, r: ExamRow | undefined): ExamState {
  if (!r) return { phase, startedAtMs: null, answers: [], cursor: 0, submittedAtMs: null, submittedBy: null };
  return { phase, startedAtMs: num(r.started_at_ms), answers: r.answers ?? [], cursor: r.cursor, submittedAtMs: num(r.submitted_at_ms), submittedBy: r.submitted_by };
}

const phaseIdx = (p: RoomPhase) => PHASE_ORDER.indexOf(p);
const seedOf = (roomId: string, n: number, mission: number, no: number) => `${roomId}:${n}:${mission}:${no}`;
const idOf = (roomId: string, n: number, mission: number, no: number) => `${roomId}:${n}:m${mission}:a${no}`;

export class PgStore {
  readonly kind = "supabase";
  constructor(
    private readonly pool: PoolLike,
    private readonly opts: PgStoreOptions = {},
  ) {}

  // ───────── ตัวช่วย ─────────
  private async tx<T>(fn: (c: Queryable) => Promise<T>): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query("begin");
      const out = await fn(c);
      await c.query("commit");
      return out;
    } catch (e) {
      try {
        await c.query("rollback");
      } catch {
        /* ปล่อยข้อผิดพลาดเดิม */
      }
      throw e;
    } finally {
      c.release();
    }
  }

  private ring(roomId: string, rev: number): void {
    try {
      this.opts.onRoomChanged?.(roomId, rev);
    } catch {
      /* กริ่งเป็นแค่คำใบ้ ห้ามทำให้งานจริงล้ม */
    }
  }

  private async roomRow(q: Queryable, roomId: string, lock = false): Promise<RoomRow | null> {
    // lock: ล็อกแถวห้องก่อน (select ... for update แยกจาก subquery นับผู้เล่น) เพื่อให้ธุรกรรมของครู/การเข้าห้องเรียงคิวกัน
    if (lock) await q.query("select 1 from public.rooms where id = $1 for update", [roomId]);
    const { rows } = await q.query<RoomRow>(`${ROOM_SELECT} where r.id = $1`, [roomId]);
    return rows[0] ?? null;
  }

  /** ปิดด่านจริง: บันทึกว่าปิดแล้ว ครั้งที่ค้างของด่านนั้นเป็น "ไม่เสร็จ" ไม่มีผล (ธุรกรรมต้องล็อกห้องไว้แล้ว) */
  private async closeMissionTx(q: Queryable, roomId: string, mission: MissionId): Promise<void> {
    await q.query(
      `update public.rooms
          set closed_missions = (select coalesce(array_agg(distinct x order by x), '{}') from unnest(closed_missions || $2::smallint) as x),
              closing_mission = null, closing_ends_at = null, rev = rev + 1
        where id = $1`,
      [roomId, mission],
    );
    await q.query(
      `update public.attempts
          set in_progress = false, status = 'incomplete', result = null,
              ended_at_ms = (extract(epoch from clock_timestamp()) * 1000)::bigint,
              duration_sec = null, finished_at = now(), updated_at = now()
        where room_id = $1 and mission = $2 and in_progress`,
      [roomId, mission],
    );
  }

  /** ครบเวลานับถอยหลัง 30 วินาทีแล้ว → ปิดด่านจริง (idempotent; ใครอ่านห้องก่อนก็ทำให้) */
  private async finalizeIfDue(roomId: string): Promise<void> {
    const { rows } = await this.pool.query<{ due: boolean }>("select (closing_ends_at is not null and closing_ends_at <= clock_timestamp()) as due from public.rooms where id = $1", [roomId]);
    if (!rows[0]?.due) return;
    const rev = await this.tx(async (q) => {
      await q.query("select 1 from public.rooms where id = $1 for update", [roomId]);
      const { rows: cur } = await q.query<{ closing_mission: number | null; due: boolean }>(
        "select closing_mission, (closing_ends_at is not null and closing_ends_at <= clock_timestamp()) as due from public.rooms where id = $1",
        [roomId],
      );
      if (!cur[0]?.due || cur[0].closing_mission === null) return null;
      await this.closeMissionTx(q, roomId, cur[0].closing_mission as MissionId);
      const r = await this.roomRow(q, roomId);
      return r ? Number(r.rev) : null;
    });
    if (rev !== null) this.ring(roomId, rev);
  }

  /** ยืนยันผู้เล่นจาก token เครื่อง — เขียน/อ่านข้อมูลของเลขที่นี้ได้เมื่อ token ตรงเท่านั้น */
  private async authPlayer(q: Queryable, session: PlayerSession): Promise<{ room: RoomRow; joinedPhase: RoomPhase }> {
    const roomId = cleanRoomId(session.roomId);
    const n = cleanStudentNumber(session.studentNumber);
    const token = cleanDeviceToken(session.deviceToken);
    const { rows } = await q.query<{ device_hash: string; joined_phase: RoomPhase }>("select device_hash, joined_phase from public.players where room_id = $1 and student_number = $2", [roomId, n]);
    const p = rows[0];
    // เทียบแบบเวลาคงที่ไม่จำเป็น (เทียบ sha256 ของ token สุ่ม 122 บิต) แต่ไม่เปิดเผยว่าผิดเพราะอะไร
    if (!p || p.device_hash === "" || p.device_hash !== hashToken(token)) throw new ForbiddenError("เครื่องนี้ไม่มีสิทธิ์ในเลขที่นี้");
    const room = await this.roomRow(q, roomId);
    if (!room) throw new ForbiddenError("ไม่พบห้องเกม");
    return { room, joinedPhase: p.joined_phase };
  }

  // ───────── อ่านห้อง ─────────
  async findRoomByPin(pin: string): Promise<RoomPreview | null> {
    if (typeof pin !== "string" || !/^[0-9]{6}$/.test(pin.trim())) return null;
    const { rows } = await this.pool.query<RoomRow>(`${ROOM_SELECT} where r.pin = $1`, [pin.trim()]);
    const r = rows[0];
    return r ? { id: r.id, classroom: r.classroom, phase: r.phase, full: r.joined_count >= ROOM_CAPACITY } : null;
  }

  async getRoom(roomId: string): Promise<RoomState | null> {
    const id = cleanRoomId(roomId);
    await this.finalizeIfDue(id);
    const { rows } = await this.pool.query<RoomRow>(`${ROOM_SELECT} where r.id = $1`, [id]);
    return rows[0] ? toRoomState(rows[0]) : null;
  }

  // ───────── ผู้เล่น ─────────
  async joinRoom(input: { pin: string; studentNumber: number; deviceToken: string }): Promise<JoinResult> {
    let n: number;
    try {
      n = cleanStudentNumber(input.studentNumber);
    } catch {
      return { ok: false, reason: "bad-number" };
    }
    const token = cleanDeviceToken(input.deviceToken);
    const pin = String(input.pin ?? "").trim();
    if (!/^[0-9]{6}$/.test(pin)) return { ok: false, reason: "no-room" };
    const hash = hashToken(token);
    return this.tx(async (q): Promise<JoinResult> => {
      const { rows: found } = await q.query<{ id: string }>("select id from public.rooms where pin = $1 for update", [pin]);
      if (!found[0]) return { ok: false, reason: "no-room" };
      const room = await this.roomRow(q, found[0].id);
      if (!room) return { ok: false, reason: "no-room" };
      if (room.phase === "closed") return { ok: false, reason: "room-closed" };
      const mk = (joinedPhase: RoomPhase, joinedAtMs: number): PlayerSession => ({
        roomId: room.id,
        pin: room.pin,
        classroom: room.classroom,
        studentNumber: n,
        deviceToken: token,
        joinedPhase,
        joinedAtMs,
      });
      const { rows: ex } = await q.query<{ device_hash: string; joined_phase: RoomPhase; joined_ms: number }>(
        "select device_hash, joined_phase, (extract(epoch from joined_at) * 1000)::float8 as joined_ms from public.players where room_id = $1 and student_number = $2",
        [room.id, n],
      );
      const p = ex[0];
      if (p) {
        if (p.device_hash === "") {
          // ครูปลดล็อกแล้ว: เครื่องแรกที่เข้ามาได้สิทธิ์ใหม่ คะแนนเดิมอยู่ครบ
          await q.query("update public.players set device_hash = $3 where room_id = $1 and student_number = $2", [room.id, n, hash]);
          return { ok: true, session: mk(p.joined_phase, Math.round(p.joined_ms)), resumed: true };
        }
        if (p.device_hash === hash) return { ok: true, session: mk(p.joined_phase, Math.round(p.joined_ms)), resumed: true };
        return { ok: false, reason: "number-taken" };
      }
      if (room.joined_count >= ROOM_CAPACITY) return { ok: false, reason: "room-full" };
      await q.query("insert into public.players (room_id, student_number, device_hash, joined_phase) values ($1, $2, $3, $4)", [room.id, n, hash, room.phase]);
      return { ok: true, session: mk(room.phase, Math.round(room.now_ms)), resumed: false };
    });
  }

  async validateSession(session: PlayerSession): Promise<"ok" | "unlocked" | "room-gone"> {
    const roomId = cleanRoomId(session.roomId);
    const n = cleanStudentNumber(session.studentNumber);
    const token = cleanDeviceToken(session.deviceToken);
    const { rows } = await this.pool.query<{ device_hash: string }>("select device_hash from public.players where room_id = $1 and student_number = $2", [roomId, n]);
    if (!rows[0]) return "room-gone";
    return rows[0].device_hash === hashToken(token) ? "ok" : "unlocked";
  }

  // ───────── ครั้งที่ทำ ─────────
  async listMyAttempts(session: PlayerSession): Promise<StoredAttempt[]> {
    const { room } = await this.authPlayer(this.pool, session);
    const [{ rows }, hints] = await Promise.all([
      this.pool.query<AttemptRow>(`select ${LIGHT_ATTEMPT_COLS}, calc, actions, ui from public.attempts where room_id = $1 and student_number = $2 order by mission, attempt_no`, [room.id, session.studentNumber]),
      this.pool.query<HintRow>(`select ${HINT_COLS} from public.hint_opens where room_id = $1 and student_number = $2`, [room.id, session.studentNumber]),
    ]);
    const mine = rows.map((r) => ({ ...toCoreAttempt(r, room.id, room.classroom, true), inProgress: r.in_progress, ui: r.ui ?? undefined }));
    return stampHintLevels(mine, hints.rows);
  }

  /**
   * บันทึกครั้งที่ทำ — ไม่เชื่อ status/result/seed/durationSec ที่ client ส่ง:
   *  - id, seed ถูกกำหนดโดยเซิร์ฟเวอร์จาก (ห้อง, เลขที่, ด่าน, ครั้งที่) (ตาราง attempts มี CHECK ผูก id กับค่าเหล่านี้)
   *  - ปิดครั้งนี้ (inProgress = false) ก็ต่อเมื่อ client อ้างว่าปิด; คะแนน/สถานะมาจาก core scoreAttempt เท่านั้น
   *  - ระยะเวลา = เวลาที่เซิร์ฟเวอร์เห็นครั้งแรก → เวลาปิด (ปลอมให้สั้นกว่าจริงไม่ได้)
   *  - ครั้งที่ปิดแล้วแก้ไม่ได้ (ยกเว้นสถานะหน้าจอ ui); ด่านที่ครูปิดแล้ว/ยังไม่เปิด ห้ามเขียน
   */
  async saveAttempt(session: PlayerSession, attempt: StoredAttempt): Promise<StoredAttempt> {
    const clean = cleanAttemptInput(attempt);
    const n = cleanStudentNumber(session.studentNumber);
    const roomIdForLock = cleanRoomId(session.roomId);
    return this.tx(async (q): Promise<StoredAttempt> => {
      // ล็อกร่วม (for share) แถวห้อง: ผู้เล่นหลายคนเขียนพร้อมกันได้ แต่ครูปิดด่าน (for update) ต้องรอจนเขียนเสร็จ → ไม่มีครั้งที่ค้างหลุดรอดหลังปิดด่าน
      await q.query("select 1 from public.rooms where id = $1 for share", [roomIdForLock]);
      // เรียงคิวการบันทึกของครั้งเดียวกัน (ห้อง+เลขที่+ด่าน+ครั้งที่): ถ้าส่งพร้อมกันสองคำขอ (เช่น ส่งทันที + ส่งตอนปิดหน้า) การ insert ครั้งใหม่ชนกันที่
      // unique index ตัวที่สอง (attempts_unique) ซึ่ง ON CONFLICT (id) ไม่ครอบคลุม → duplicate key / deadlock; ล็อกแบบ advisory ในทรานแซกชันกันได้ (ใช้ได้กับ pooler โหมด transaction)
      await q.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [idOf(roomIdForLock, n, clean.mission, clean.attemptNo)]);
      const { room } = await this.authPlayer(q, session);
      const id = idOf(room.id, n, clean.mission, clean.attemptNo);
      const { rows: prevRows } = await q.query<{ in_progress: boolean; seed: string }>("select in_progress, seed from public.attempts where id = $1 for update", [id]);
      const prev = prevRows[0];
      const missionPhase = `mission-${clean.mission}` as RoomPhase;
      const closed = room.closed_missions.includes(clean.mission);
      if (phaseIdx(room.phase) < phaseIdx(missionPhase)) return attempt; // ด่านยังไม่เปิด (ไม่บันทึก)
      if (prev && !prev.in_progress) {
        // ปิดแล้ว: แก้ได้เฉพาะ ui (สถานะหน้าจอ ไม่ใช่ข้อมูลวิจัย)
        await q.query("update public.attempts set ui = $2::jsonb, updated_at = now() where id = $1", [id, j(clean.ui)]);
        return this.readAttempt(q, room, n, id, attempt);
      }
      if (closed) return this.readAttempt(q, room, n, id, attempt); // ครูปิดด่านแล้ว (ครั้งที่ค้างถูกปิดเป็น "ไม่เสร็จ" ไปแล้ว) สร้างหรือแก้ไม่ได้
      const seed = seedOf(room.id, n, clean.mission, clean.attemptNo);
      let status: AttemptStatus = "incomplete";
      let result: AttemptResult | null = null;
      let inProgress = true;
      if (clean.claimsClosed) {
        const scored = scoreAttempt({ mission: clean.mission, calc: clean.calc, actions: clean.actions, seed });
        status = scored.status;
        result = scored.result;
        inProgress = false;
      }
      await q.query(
        `insert into public.attempts
           (id, room_id, student_number, mission, attempt_no, seed, calc, actions, started_at_ms, status, in_progress, ui, result)
         values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11,$12::jsonb,$13::jsonb)
         on conflict (id) do update set
           calc = excluded.calc, actions = excluded.actions, status = excluded.status, in_progress = excluded.in_progress,
           ui = excluded.ui, result = excluded.result, updated_at = now()
         where public.attempts.in_progress`,
        [id, room.id, n, clean.mission, clean.attemptNo, seed, j(clean.calc), JSON.stringify(clean.actions), clean.startedAtMs || Math.round(room.now_ms), status, inProgress, j(clean.ui), j(result)],
      );
      if (!inProgress) {
        // ระยะเวลา = เวลาของเซิร์ฟเวอร์ตั้งแต่เห็นครั้งนี้ครั้งแรกจนปิด (ปลอมให้สั้นลงไม่ได้ถ้าส่งระหว่างทาง)
        // ถ้าเพิ่งเห็นครั้งนี้เป็นครั้งแรกและมาปิดเลย ใช้ค่าที่ client อ้าง แต่ไม่ต่ำกว่า 1 วินาทีต่อการกระทำ (ใช้ตัดสินเฉพาะเมื่อความแม่นยำเสมอกัน)
        const claimed = prev ? 0 : Math.max(0, Math.round((room.now_ms - (clean.startedAtMs || room.now_ms)) / 1000));
        const minDur = Math.max(clean.actions.length, Math.min(claimed, 6 * 3600));
        await q.query(
          `update public.attempts
              set ended_at_ms = (extract(epoch from clock_timestamp()) * 1000)::bigint, finished_at = now(),
                  duration_sec = greatest(round(extract(epoch from (clock_timestamp() - first_seen_at))), $2::numeric)
            where id = $1`,
          [id, minDur],
        );
        // คืนครั้งที่ที่ที่เก็บให้คะแนนแล้ว (เครื่องนักเรียนไม่มีเฉลย ใช้ค่านี้แสดงหน้าผล)
        return this.readAttempt(q, room, n, id, attempt);
      }
      return attempt; // ยังทำอยู่: คืนฉบับที่ส่งมา (ที่เก็บบันทึกแล้ว — ไม่มีผลให้คำนวณ ไม่อ่านกลับเพื่อประหยัดคำขอ)
    });
  }

  /** อ่านครั้งที่ทำที่เก็บจริงกลับมา (มีระดับคำใบ้จากตารางของเซิร์ฟเวอร์) — ไม่พบ = คืน fallback */
  private async readAttempt(q: Queryable, room: RoomRow, n: number, id: string, fallback: StoredAttempt): Promise<StoredAttempt> {
    const [{ rows }, hints] = await Promise.all([
      q.query<AttemptRow>(`select ${LIGHT_ATTEMPT_COLS}, calc, actions, ui from public.attempts where id = $1`, [id]),
      q.query<HintRow>(`select ${HINT_COLS} from public.hint_opens where room_id = $1 and student_number = $2`, [room.id, n]),
    ]);
    if (!rows[0]) return fallback;
    const mine: StoredAttempt = { ...toCoreAttempt(rows[0], room.id, room.classroom, true), inProgress: rows[0].in_progress, ui: rows[0].ui ?? undefined };
    return stampHintLevels([mine], hints.rows)[0];
  }

  async getStandings(session: PlayerSession): Promise<Standings> {
    const { room } = await this.authPlayer(this.pool, session);
    const [{ rows }, hints] = await Promise.all([
      this.pool.query<AttemptRow>(`select ${LIGHT_ATTEMPT_COLS} from public.attempts where room_id = $1`, [room.id]),
      this.pool.query<HintRow>(`select ${HINT_COLS} from public.hint_opens where room_id = $1`, [room.id]),
    ]);
    // อันดับ = คะแนนด่านหลังหักคำใบ้ ระดับคำใบ้มาจากตารางของเซิร์ฟเวอร์ (ผู้เล่นปลอมไม่ได้)
    const attempts = stampHintLevels(
      rows.map((r) => toCoreAttempt(r, room.id, room.classroom, false)),
      hints.rows,
    );
    return computeStandings(attempts, { classroom: room.classroom, studentNumber: session.studentNumber } as PlayerRef);
  }

  // ───────── คำใบ้แลกคะแนน (ด่าน 1-4; ADR 0003) ─────────
  /**
   * ข้อมูลที่ตรรกะเลือกข้อ/เปิดระดับต้องใช้ — อ่านจากสิ่งที่เซิร์ฟเวอร์เก็บเอง (ครั้งที่ทำที่บันทึกไว้ + hint_opens + สถานะปิดด่าน)
   * ผู้เล่นส่งมาแค่ (ด่าน, ครั้งที่ทำ) จึงชี้ข้อเองหรือปลอมระดับที่เคยเปิดไม่ได้
   */
  private async hintContext(q: Queryable, room: RoomRow, studentNumber: number, ref: HintRef, lockAttempt: boolean): Promise<HintContext> {
    const [{ rows: ar }, { rows: hr }] = await Promise.all([
      q.query<AttemptRow>(
        `select ${LIGHT_ATTEMPT_COLS}, calc, actions from public.attempts where room_id = $1 and student_number = $2 and mission = $3 and attempt_no = $4${lockAttempt ? " for share" : ""}`,
        [room.id, studentNumber, ref.mission, ref.attemptNo],
      ),
      q.query<HintRow>(`select ${HINT_COLS} from public.hint_opens where room_id = $1 and student_number = $2`, [room.id, studentNumber]),
    ]);
    const a = ar[0];
    return {
      attempt: a ? { mission: a.mission as MissionId, attemptNo: a.attempt_no, calc: a.calc as Attempt["calc"], actions: (a.actions ?? []) as Attempt["actions"], seed: a.seed, inProgress: a.in_progress } : null,
      records: hr.map(toHintRecord),
      missionClosed: room.closed_missions.includes(ref.mission),
    };
  }

  /** ดูสถานะคำใบ้ของครั้งที่ทำนี้ (ไม่บันทึก ไม่หักคะแนน) */
  async peekHint(session: PlayerSession, ref: HintRef): Promise<HintReply> {
    const clean = cleanHintRef(ref);
    const { room } = await this.authPlayer(this.pool, session);
    return peekHintOp(await this.hintContext(this.pool, room, session.studentNumber, clean, false));
  }

  /**
   * เปิดคำใบ้ระดับ level ของข้อที่ "เซิร์ฟเวอร์เลือก" (ข้อแรกที่ยังขาดหรือผิดจากครั้งที่ทำที่เก็บไว้) — เปิดทีละระดับ อ่านซ้ำไม่เสียเพิ่ม
   *  - ล็อกร่วมแถวห้อง (ครูปิดด่านต้องรอ) + ล็อก advisory ต่อผู้เล่นต่อด่าน (กดซ้ำพร้อมกันไม่ข้ามระดับ/ไม่เกิดแถวซ้ำ) + ล็อกแถวครั้งที่ทำ (ปิดครั้งนี้ต้องรอ)
   *  - ครั้งที่ทำที่ปิดแล้ว / ด่านที่ครูปิดแล้ว / ไม่มีครั้งที่ทำนี้ = unavailable (ไม่บันทึก ไม่หักคะแนน)
   *  - เวลาที่เปิด = เวลาของเซิร์ฟเวอร์
   */
  async openHint(session: PlayerSession, ref: HintRef, level: HintLevel): Promise<HintReply> {
    const clean = cleanHintRef(ref);
    const roomId = cleanRoomId(session.roomId);
    const n = cleanStudentNumber(session.studentNumber);
    return this.tx(async (q) => {
      await q.query("select 1 from public.rooms where id = $1 for share", [roomId]);
      await q.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`hint:${roomId}:${n}:${clean.mission}`]);
      const { room } = await this.authPlayer(q, session);
      const ctx = await this.hintContext(q, room, n, clean, true);
      const { reply, record } = openHintOp(ctx, level, Math.round(room.now_ms));
      if (record) {
        await q.query(
          `insert into public.hint_opens (room_id, student_number, mission, row_id, level, attempt_no, opened_at_ms)
           values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing`,
          [room.id, n, record.mission, record.rowId, record.level, record.attemptNo, record.atMs],
        );
      }
      return reply;
    });
  }

  /** บันทึกการเปิดคำใบ้ของผู้เล่นคนนี้ทุกด่าน (ไม่มีข้อความคำใบ้) */
  async listMyHintOpens(session: PlayerSession): Promise<HintOpenRecord[]> {
    const { room } = await this.authPlayer(this.pool, session);
    const { rows } = await this.pool.query<HintRow>(`select ${HINT_COLS} from public.hint_opens where room_id = $1 and student_number = $2 order by mission, attempt_no, level`, [room.id, session.studentNumber]);
    return rows.map(toHintRecord);
  }

  // ───────── ข้อสอบ ─────────
  private examGate(room: RoomRow, phase: ExamPhaseId): void {
    if (phase !== "pre" && phase !== "post") throw new BadRequestError("ชุดข้อสอบไม่ถูกต้อง");
    if (phaseIdx(room.phase) < phaseIdx(phase === "pre" ? "pretest" : "posttest")) throw new ForbiddenError("ครูยังไม่เปิดข้อสอบ");
  }

  /**
   * ปิดร่างที่ค้างของชุดนี้เมื่อชุดนั้นปิดรับคำตอบแล้ว (ใส่ในธุรกรรมของผู้เรียก) — ส่งคำตอบที่บันทึกไว้ให้ (submitted_by = timeout)
   * ปิดรับ = ครูเลยขั้นสอบนั้นไปแล้ว (ปิดสอบก่อนเวลา) หรือเลยเวลาห้อง + เผื่อ 3 วินาที · เวลาที่บันทึก = จุดสิ้นสุดของห้อง ถ้าครูปิดก่อนจุดนั้นใช้เวลาเซิร์ฟเวอร์ตอนปิดแถว
   * ข้อที่ไม่ตอบคงว่าง คะแนนตรวจโดยเซิร์ฟเวอร์ ไม่เปลี่ยนคำตอบใด ๆ · studentNumber ไม่ระบุ = ทั้งห้อง · ไม่ทำอะไรถ้าชุดนั้นยังเปิดรับอยู่
   */
  private async finalizeExpiredExams(q: Queryable, room: RoomRow, phase: ExamPhaseId, studentNumber?: number): Promise<void> {
    if (!examClosed(room, phase)) return;
    const endsAt = examEndsMs(room, phase);
    const ends = endsAt === null ? Math.round(room.now_ms) : Math.min(endsAt, Math.round(room.now_ms));
    const own = studentNumber !== undefined;
    const { rows } = await q.query<Pick<ExamRow, "student_number" | "answers">>(
      `select student_number, answers from public.exams where room_id = $1 and phase = $2 and submitted_at_ms is null${own ? " and student_number = $3" : ""} for update`,
      own ? [room.id, phase, studentNumber] : [room.id, phase],
    );
    for (const r of rows) {
      const g = gradeExam(r.answers ?? []);
      await q.query("update public.exams set submitted_at_ms = $4, submitted_by = 'timeout', score = $5, total = $6 where room_id = $1 and student_number = $2 and phase = $3 and submitted_at_ms is null", [room.id, r.student_number, phase, ends, g.score, g.total]);
    }
  }

  /**
   * ผู้เล่นขอเขียน (ร่าง/ส่ง) หลังหมดเวลา + เผื่อ 3 วินาที: ปฏิเสธทุกกรณี (แม้เคยส่งไปแล้ว — ผู้เรียกอ่านสถานะจริงด้วย getExamState) แต่ปิดร่างที่ค้างของเขาให้ก่อน
   * ตามคำตอบที่บันทึกไว้ คืน null = ผู้เรียกต้องโยน ForbiddenError หลังธุรกรรมจบ (ไม่ให้การปิดร่างถูก rollback)
   */
  private async expiredWrite(q: Queryable, room: RoomRow, phase: ExamPhaseId, studentNumber: number): Promise<null> {
    await this.finalizeExpiredExams(q, room, phase, studentNumber);
    return null;
  }

  async getExamState(session: PlayerSession, phase: ExamPhaseId): Promise<ExamState> {
    const { room } = await this.authPlayer(this.pool, session);
    if (phase !== "pre" && phase !== "post") throw new BadRequestError("ชุดข้อสอบไม่ถูกต้อง");
    // เปิดหน้าสอบ/รีเฟรชหลังหมดเวลาหรือหลังครูปิดสอบ: ร่างที่ค้างถูกปิดเป็น "หมดเวลา" ตามคำตอบที่บันทึกไว้ (ไม่รับคำตอบใหม่)
    if (examClosed(room, phase)) await this.tx((q) => this.finalizeExpiredExams(q, room, phase, session.studentNumber));
    const { rows } = await this.pool.query<ExamRow>("select student_number, phase, started_at_ms, answers, cursor, submitted_at_ms, submitted_by from public.exams where room_id = $1 and student_number = $2 and phase = $3", [
      room.id,
      session.studentNumber,
      phase,
    ]);
    return toExamState(phase, rows[0]);
  }

  async saveExamDraft(session: PlayerSession, phase: ExamPhaseId, patch: Partial<Pick<ExamState, "startedAtMs" | "answers" | "cursor">>): Promise<ExamState> {
    const answers = patch.answers !== undefined ? cleanExamAnswers(patch.answers) : null;
    const cursor = patch.cursor !== undefined ? Math.min(9, Math.max(0, Math.round(Number(patch.cursor) || 0))) : null;
    const wantsStart = patch.startedAtMs !== undefined && patch.startedAtMs !== null;
    const out = await this.tx(async (q) => {
      const { room } = await this.authPlayer(q, session);
      this.examGate(room, phase);
      // ชุดนี้ปิดรับแล้ว = ครูเลยขั้นสอบไปแล้ว หรือเลยเวลาห้อง + 3 วินาที (นาฬิกาเซิร์ฟเวอร์ ไม่ใช่ค่าจากเครื่องนักเรียน): ไม่รับร่างใหม่
      if (examClosed(room, phase)) return this.expiredWrite(q, room, phase, session.studentNumber);
      await q.query("insert into public.exams (room_id, student_number, phase) values ($1,$2,$3) on conflict do nothing", [room.id, session.studentNumber, phase]);
      // ส่งแล้วห้ามแก้; เริ่มแล้วห้ามเริ่มใหม่ (เวลาเริ่ม = ของเซิร์ฟเวอร์)
      await q.query(
        `update public.exams set
            answers = coalesce($4::jsonb, answers),
            cursor = coalesce($5::smallint, cursor),
            started_at_ms = case when $6::boolean and started_at_ms is null then (extract(epoch from clock_timestamp()) * 1000)::bigint else started_at_ms end
          where room_id = $1 and student_number = $2 and phase = $3 and submitted_at_ms is null`,
        [room.id, session.studentNumber, phase, answers === null ? null : JSON.stringify(answers), cursor, wantsStart],
      );
      const { rows } = await q.query<ExamRow>("select student_number, phase, started_at_ms, answers, cursor, submitted_at_ms, submitted_by from public.exams where room_id = $1 and student_number = $2 and phase = $3", [
        room.id,
        session.studentNumber,
        phase,
      ]);
      return toExamState(phase, rows[0]);
    });
    if (out === null) throw new ForbiddenError("หมดเวลาสอบแล้ว");
    return out;
  }

  async submitExam(session: PlayerSession, phase: ExamPhaseId, by: "player" | "timeout"): Promise<ExamState> {
    if (by !== "player" && by !== "timeout") throw new BadRequestError("ผู้ส่งไม่ถูกต้อง");
    const out = await this.tx(async (q) => {
      const { room } = await this.authPlayer(q, session);
      this.examGate(room, phase);
      // ชุดนี้ปิดรับแล้ว (ครูเลยขั้นสอบ หรือหมดเวลา + เผื่อ 3 วินาที): ไม่รับคำตอบ (ร่างที่ค้างถูกส่งให้ตามที่บันทึกไว้ก่อนปิด)
      if (examClosed(room, phase)) return this.expiredWrite(q, room, phase, session.studentNumber);
      await q.query("insert into public.exams (room_id, student_number, phase) values ($1,$2,$3) on conflict do nothing", [room.id, session.studentNumber, phase]);
      await q.query(
        "update public.exams set submitted_at_ms = (extract(epoch from clock_timestamp()) * 1000)::bigint, submitted_by = $4 where room_id = $1 and student_number = $2 and phase = $3 and submitted_at_ms is null",
        [room.id, session.studentNumber, phase, by],
      );
      const { rows } = await q.query<ExamRow>("select student_number, phase, started_at_ms, answers, cursor, submitted_at_ms, submitted_by, score from public.exams where room_id = $1 and student_number = $2 and phase = $3", [
        room.id,
        session.studentNumber,
        phase,
      ]);
      // เซิร์ฟเวอร์ตรวจและเก็บคะแนนตอนส่ง (เฉลยอยู่ในโค้ดฝั่งเซิร์ฟเวอร์เท่านั้น) — ส่งให้นักเรียนผ่าน getExamResult หลังครูปิดขั้นสอบนั้นเท่านั้น
      if (rows[0] && rows[0].submitted_at_ms !== null && rows[0].score === null) {
        const g = gradeExam(rows[0].answers ?? []);
        await q.query("update public.exams set score = $4, total = $5 where room_id = $1 and student_number = $2 and phase = $3 and score is null", [room.id, session.studentNumber, phase, g.score, g.total]);
      }
      return toExamState(phase, rows[0]);
    });
    if (out === null) throw new ForbiddenError("หมดเวลาสอบแล้ว");
    return out;
  }

  /**
   * คะแนนสอบ/เฉลยข้อสอบของผู้เล่นคนนี้ (Dev 8) — ส่งได้หลังครูปิดขั้นสอบนั้นแล้วเท่านั้น:
   *  - ก่อนเรียน: ห้องเลยขั้น pretest แล้ว → คะแนนอย่างเดียว · ห้องจบเกม (closed) → คะแนน + เฉลยรายข้อ
   *  - หลังเรียน: ห้องจบเกม (closed) เท่านั้น → คะแนน + เฉลยรายข้อ
   * (เฉลยก่อนเรียนไม่ส่งก่อนสอบหลังเรียนจบ เพราะใช้ข้อสอบชุดเดียวกัน)
   */
  async getExamResult(session: PlayerSession, phase: ExamPhaseId): Promise<ExamResultReply> {
    if (phase !== "pre" && phase !== "post") throw new BadRequestError("ชุดข้อสอบไม่ถูกต้อง");
    const { room } = await this.authPlayer(this.pool, session);
    // ร่างที่ค้างและชุดนั้นปิดรับแล้ว (ครูปิดสอบ/หมดเวลา) ถูกปิดเป็นส่งแล้ว (timeout) ก่อนอ่านคะแนน — ไม่ขึ้นกับว่าเครื่องนักเรียนยังเปิดอยู่ไหม
    // และเป็นเงื่อนไขของเฉลย: ถึงตอบ full ได้ (ห้องเลยขั้นสอบ) ชุดนั้นปิดรับคำตอบแล้วเสมอ (examPassed ⊂ examClosed) จึงไม่มีช่วงที่เฉลยออกขณะยังรับคำตอบ
    if (examClosed(room, phase)) await this.tx((q) => this.finalizeExpiredExams(q, room, phase, session.studentNumber));
    const over = phase === "pre" ? phaseIdx(room.phase) > phaseIdx("pretest") : room.phase === "closed";
    if (!over) return { kind: "locked" };
    const { rows } = await this.pool.query<ExamRow>("select student_number, phase, started_at_ms, answers, cursor, submitted_at_ms, submitted_by, score from public.exams where room_id = $1 and student_number = $2 and phase = $3", [
      room.id,
      session.studentNumber,
      phase,
    ]);
    const row = rows[0];
    if (!row || row.submitted_at_ms === null) return { kind: "none" };
    const g = gradeExam(row.answers ?? []);
    if (room.phase !== "closed") return { kind: "score", score: row.score ?? g.score, total: g.total };
    const byId = new Map(TEST_ITEMS.map((it) => [it.id, it] as const));
    return {
      kind: "full",
      score: row.score ?? g.score,
      total: g.total,
      items: g.items.map((r) => {
        const it = byId.get(r.itemId)!;
        return { itemId: r.itemId, chosen: r.chosen, correct: r.correct, correctOptionId: correctOptionId(it), rationaleTh: it.rationale };
      }),
    };
  }

  /** เฉลยวิธีคิดของด่าน — ส่งเนื้อหาเมื่อครูปิดด่านนั้นแล้ว (หรือห้องจบเกม) เท่านั้น นอกนั้น locked โดยไม่มีเนื้อหา */
  async getMissionAnswer(session: PlayerSession, mission: MissionId): Promise<MissionAnswerReply> {
    if (![1, 2, 3, 4].includes(mission)) throw new BadRequestError("ด่านไม่ถูกต้อง");
    const { room } = await this.authPlayer(this.pool, session);
    if (!room.closed_missions.includes(mission) && room.phase !== "closed") return { kind: "locked" };
    return { kind: "doc", doc: answerDocOf(mission) };
  }

  // ───────── ครู (เรียกผ่าน dispatch.ts หลังตรวจคุกกี้รหัสครูเท่านั้น) ─────────
  readonly teacher = {
    createRoom: async (classroom: string): Promise<RoomState> => {
      const name = cleanClassroom(classroom);
      for (let i = 0; i < 20; i++) {
        const pin = String(100000 + Math.floor(Math.random() * 900000));
        try {
          const { rows } = await this.pool.query<{ id: string }>("insert into public.rooms (pin, classroom) values ($1, $2) returning id", [pin, name]);
          const room = await this.roomRow(this.pool, rows[0].id);
          if (room) return toRoomState(room);
        } catch (e) {
          if ((e as { code?: string }).code === "23505") continue; // PIN ซ้ำ ลองใหม่
          throw e;
        }
      }
      throw new Error("สร้าง PIN ไม่สำเร็จ ลองอีกครั้ง");
    },

    listRooms: async (): Promise<RoomState[]> => {
      const { rows } = await this.pool.query<RoomRow>(`${ROOM_SELECT} order by r.created_at desc limit 200`);
      return rows.map(toRoomState);
    },

    openNextPhase: async (roomId: string): Promise<RoomState> => {
      const id = cleanRoomId(roomId);
      const { room, changed } = await this.tx(async (q) => {
        const cur = await this.roomRow(q, id, true);
        if (!cur) throw new BadRequestError("ไม่พบห้องเกม");
        const i = phaseIdx(cur.phase);
        // ขั้นสุดท้ายแล้ว (ปิดห้อง): ไม่ทำอะไร ไม่เพิ่ม rev ไม่ส่งกริ่ง (กริ่งหนึ่งครั้ง = ข้อความถึงผู้รับทั้งห้อง)
        if (!(i >= 0 && i < PHASE_ORDER.length - 1)) return { room: cur, changed: false };
        const m = missionOfPhase(cur.phase);
        // ข้ามไปขั้นถัดไปโดยด่านเดิมยังไม่ปิด → ปิดด่านให้ก่อน (ครั้งที่ค้างเป็น "ไม่เสร็จ")
        if (m && !cur.closed_missions.includes(m)) await this.closeMissionTx(q, id, m);
        const next = PHASE_ORDER[i + 1];
        // จุดเริ่มนาฬิกาสอบ (Dev 8b): เวลาของเซิร์ฟเวอร์ตอนครูเปิดขั้นสอบ เก็บถาวรต่อชุด (ไม่ถูกเขียนทับเมื่อครูเปิดขั้นถัดไป) — เซิร์ฟเวอร์ใช้ตัดสินว่ารับคำตอบหลังหมดเวลาไหม
        await q.query(
          `update public.rooms set phase = $2::text, closing_mission = null, closing_ends_at = null, projector = '{"mode":"auto"}'::jsonb, rev = rev + 1,
              phase_opened_at = clock_timestamp(),
              pretest_opened_at = case when $2::text = 'pretest' then clock_timestamp() else pretest_opened_at end,
              posttest_opened_at = case when $2::text = 'posttest' then clock_timestamp() else posttest_opened_at end
            where id = $1`,
          [id, next],
        );
        return { room: (await this.roomRow(q, id))!, changed: true };
      });
      if (changed) this.ring(id, Number(room.rev));
      return toRoomState(room);
    },

    startClosing: async (roomId: string, mission: MissionId): Promise<RoomState> => {
      const id = cleanRoomId(roomId);
      if (![1, 2, 3, 4].includes(mission)) throw new BadRequestError("ด่านไม่ถูกต้อง");
      const { room, changed } = await this.tx(async (q) => {
        const cur = await this.roomRow(q, id, true);
        if (!cur) throw new BadRequestError("ไม่พบห้องเกม");
        let didChange = false;
        // ต้องเป็นด่านของขั้นปัจจุบัน ยังไม่ปิด และยังไม่มีนับถอยหลัง (กดซ้ำ = ไม่เลื่อนเวลา ไม่ส่งกริ่งซ้ำ)
        if (cur.closing_mission === null && !cur.closed_missions.includes(mission) && cur.phase === `mission-${mission}`) {
          await q.query(`update public.rooms set closing_mission = $2, closing_ends_at = now() + ($3::int * interval '1 millisecond'), rev = rev + 1 where id = $1`, [id, mission, CLOSING_COUNTDOWN_MS]);
          didChange = true;
        }
        return { room: (await this.roomRow(q, id))!, changed: didChange };
      });
      if (changed) this.ring(id, Number(room.rev));
      return toRoomState(room);
    },

    finalizeClosing: async (roomId: string): Promise<RoomState> => {
      const id = cleanRoomId(roomId);
      await this.finalizeIfDue(id);
      const r = await this.roomRow(this.pool, id);
      if (!r) throw new BadRequestError("ไม่พบห้องเกม");
      return toRoomState(r);
    },

    closeNow: async (roomId: string, mission: MissionId): Promise<RoomState> => {
      const id = cleanRoomId(roomId);
      if (![1, 2, 3, 4].includes(mission)) throw new BadRequestError("ด่านไม่ถูกต้อง");
      const { room, changed } = await this.tx(async (q) => {
        const cur = await this.roomRow(q, id, true);
        if (!cur) throw new BadRequestError("ไม่พบห้องเกม");
        // ด่านนี้ปิดไปแล้ว (ครั้งที่ค้างถูกปิดพร้อมกันในธุรกรรมเดียวกันตอนนั้น) → ไม่ทำซ้ำ ไม่ส่งกริ่ง
        if (cur.closed_missions.includes(mission)) return { room: cur, changed: false };
        await this.closeMissionTx(q, id, mission);
        return { room: (await this.roomRow(q, id))!, changed: true };
      });
      if (changed) this.ring(id, Number(room.rev));
      return toRoomState(room);
    },

    unlockNumber: async (roomId: string, studentNumber: number): Promise<void> => {
      const id = cleanRoomId(roomId);
      const n = cleanStudentNumber(studentNumber);
      // ปลดล็อก: เครื่องแรกที่เข้ามาทีหลังได้สิทธิ์ คะแนนเดิมอยู่ครบ (ไม่แตะ attempts/exams)
      await this.pool.query("update public.players set device_hash = '' where room_id = $1 and student_number = $2", [id, n]);
    },

    deleteRoom: async (roomId: string): Promise<void> => {
      const id = cleanRoomId(roomId);
      const res = await this.pool.query("delete from public.rooms where id = $1", [id]); // ลบต่อเนื่อง: players → attempts, exams
      if ((res.rowCount ?? 0) > 0) this.ring(id, -1);
    },

    listPlayers: async (roomId: string): Promise<Array<PlayerRef & { deviceLocked: boolean }>> => {
      const id = cleanRoomId(roomId);
      const room = await this.roomRow(this.pool, id);
      if (!room) return [];
      const { rows } = await this.pool.query<{ student_number: number; device_hash: string }>("select student_number, device_hash from public.players where room_id = $1 order by student_number", [id]);
      return rows.map((r) => ({ classroom: room.classroom, studentNumber: r.student_number, deviceLocked: r.device_hash !== "" }));
    },

    getSnapshot: async (roomId: string): Promise<TeacherSnapshot | null> => {
      const id = cleanRoomId(roomId);
      await this.finalizeIfDue(id);
      const room = await this.roomRow(this.pool, id);
      if (!room) return null;
      // ข้อสอบที่ค้างและชุดนั้นปิดรับแล้ว (ครูปิดสอบ/หมดเวลา) ถูกปิดเป็น "หมดเวลา" ก่อนครูอ่าน (หน้าครู/จอโปรเจกเตอร์/Export เห็นตรงกันโดยไม่ต้องพึ่งเครื่องนักเรียน)
      for (const ph of ["pre", "post"] as const) {
        if (!examClosed(room, ph)) continue;
        const open = await this.pool.query("select 1 from public.exams where room_id = $1 and phase = $2 and submitted_at_ms is null limit 1", [id, ph]);
        if (open.rows.length > 0) await this.tx((q) => this.finalizeExpiredExams(q, room, ph));
      }
      const [players, attempts, exams, hints] = await Promise.all([
        this.pool.query<{ student_number: number; device_hash: string; joined_phase: RoomPhase }>("select student_number, device_hash, joined_phase from public.players where room_id = $1 order by student_number", [id]),
        this.pool.query<AttemptRow>(`select ${LIGHT_ATTEMPT_COLS} from public.attempts where room_id = $1 order by student_number, mission, attempt_no`, [id]),
        this.pool.query<ExamRow>("select student_number, phase, started_at_ms, answers, cursor, submitted_at_ms, submitted_by from public.exams where room_id = $1", [id]),
        this.pool.query<HintRow>(`select ${HINT_COLS} from public.hint_opens where room_id = $1`, [id]),
      ]);
      const snap: TeacherSnapshot = {
        room: toRoomState(room),
        players: players.rows.map((p) => ({ classroom: room.classroom, studentNumber: p.student_number, deviceLocked: p.device_hash !== "", joinedPhase: p.joined_phase })),
        // ระดับคำใบ้รายข้อของแต่ละครั้งที่ทำ = จากตารางของเซิร์ฟเวอร์ (ครูแยก 3 กลุ่ม คะแนนด่าน และ Excel ใช้ค่านี้)
        attempts: stampHintLevels(
          attempts.rows.map((r) => toCoreAttempt(r, id, room.classroom, false)),
          hints.rows,
        ),
        exams: [],
        examDrafts: [],
      };
      for (const e of exams.rows) {
        if (e.submitted_at_ms !== null) snap.exams.push({ player: { classroom: room.classroom, studentNumber: e.student_number }, phase: e.phase, answers: e.answers ?? [], score: gradeExam(e.answers ?? []).score });
        else if (e.started_at_ms !== null) snap.examDrafts.push({ studentNumber: e.student_number, phase: e.phase });
      }
      return snap;
    },

    getProjectorState: async (roomId: string): Promise<ProjectorState | null> => {
      const snap = await this.teacher.getSnapshot(roomId);
      if (!snap) return null;
      return computeProjectorState({
        room: snap.room,
        players: snap.players,
        attempts: snap.attempts,
        exams: [...snap.exams.map((e) => ({ studentNumber: e.player.studentNumber, phase: e.phase, submitted: true })), ...snap.examDrafts.map((e) => ({ ...e, submitted: false }))],
      });
    },

    setProjectorView: async (roomId: string, view: ProjectorView): Promise<RoomState> => {
      const id = cleanRoomId(roomId);
      let clean: ProjectorView;
      if (view && view.mode === "podium" && (view.scope === "overall" || [1, 2, 3, 4].includes(view.scope as number))) {
        clean = { mode: "podium", scope: view.scope, startedAtMs: 0 }; // เวลาเริ่มแอนิเมชัน = เวลาเซิร์ฟเวอร์ (ตั้งในคำสั่ง SQL)
      } else if (view && view.mode === "auto") clean = { mode: "auto" };
      else throw new BadRequestError("มุมมองจอโปรเจกเตอร์ไม่ถูกต้อง");
      const room = await this.tx(async (q) => {
        const cur = await this.roomRow(q, id, true);
        if (!cur) throw new BadRequestError("ไม่พบห้องเกม");
        const json = clean.mode === "podium" ? JSON.stringify({ mode: "podium", scope: clean.scope, startedAtMs: Math.round(cur.now_ms) }) : JSON.stringify(clean);
        await q.query("update public.rooms set projector = $2::jsonb, rev = rev + 1 where id = $1", [id, json]);
        return (await this.roomRow(q, id))!;
      });
      this.ring(id, Number(room.rev));
      return toRoomState(room);
    },
  };
}
