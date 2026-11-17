/**
 * ตัวส่งคำสั่ง (dispatch) จาก route handler ไปยัง PgStore — แยกจาก HTTP เพื่อเทสต์ได้โดยไม่ต้องมีเซิร์ฟเวอร์
 *  - คำสั่งผู้เล่น: ยืนยันด้วย token เครื่อง (ใน PgStore) ไม่ต้องมีคุกกี้
 *  - คำสั่งครู: route handler ต้องตรวจคุกกี้รหัสครูก่อนเรียก dispatchTeacher (ไม่มีรหัส = ไม่ถึงที่นี่)
 */
import type { HintLevel, MissionId } from "@/core";
import type { ExamPhaseId, HintRef, PlayerSession, ProjectorView } from "@/store/types";
import { PgStore } from "./pg-store";
import type { PoolLike } from "./pg-store";
import { BadRequestError } from "./validate";
import { dbUrl } from "./env";
import { flushDoorbells, makeDoorbell } from "./broadcast";

export const PLAYER_OPS = [
  "findRoomByPin",
  "getRoom",
  "joinRoom",
  "validateSession",
  "listMyAttempts",
  "saveAttempt",
  "getStandings",
  "peekHint",
  "openHint",
  "listMyHintOpens",
  "getExamState",
  "saveExamDraft",
  "submitExam",
  "getExamResult",
  "getMissionAnswer",
] as const;
export type PlayerOp = (typeof PLAYER_OPS)[number];

export const TEACHER_OPS = [
  "createRoom",
  "listRooms",
  "openNextPhase",
  "startClosing",
  "finalizeClosing",
  "closeNow",
  "unlockNumber",
  "deleteRoom",
  "listPlayers",
  "getSnapshot",
  "getProjectorState",
  "setProjectorView",
] as const;
export type TeacherOp = (typeof TEACHER_OPS)[number];

export const isTeacherOp = (op: unknown): op is TeacherOp => typeof op === "string" && (TEACHER_OPS as readonly string[]).includes(op);
export const isPlayerOp = (op: unknown): op is PlayerOp => typeof op === "string" && (PLAYER_OPS as readonly string[]).includes(op);

export async function dispatchPlayer(store: PgStore, op: unknown, args: unknown): Promise<unknown> {
  if (!isPlayerOp(op)) throw new BadRequestError("คำสั่งไม่ถูกต้อง");
  const a = Array.isArray(args) ? args : [];
  switch (op) {
    case "findRoomByPin":
      return store.findRoomByPin(a[0] as string);
    case "getRoom":
      return store.getRoom(a[0] as string);
    case "joinRoom":
      return store.joinRoom((a[0] ?? {}) as { pin: string; studentNumber: number; deviceToken: string });
    case "validateSession":
      return store.validateSession(a[0] as PlayerSession);
    case "listMyAttempts":
      return store.listMyAttempts(a[0] as PlayerSession);
    case "saveAttempt":
      return store.saveAttempt(a[0] as PlayerSession, a[1] as never);
    case "getStandings":
      return store.getStandings(a[0] as PlayerSession);
    case "peekHint":
      return store.peekHint(a[0] as PlayerSession, a[1] as HintRef);
    case "openHint":
      return store.openHint(a[0] as PlayerSession, a[1] as HintRef, a[2] as HintLevel);
    case "listMyHintOpens":
      return store.listMyHintOpens(a[0] as PlayerSession);
    case "getExamState":
      return store.getExamState(a[0] as PlayerSession, a[1] as ExamPhaseId);
    case "saveExamDraft":
      return store.saveExamDraft(a[0] as PlayerSession, a[1] as ExamPhaseId, (a[2] ?? {}) as never);
    case "submitExam":
      return store.submitExam(a[0] as PlayerSession, a[1] as ExamPhaseId, a[2] as "player" | "timeout");
    case "getExamResult":
      return store.getExamResult(a[0] as PlayerSession, a[1] as ExamPhaseId);
    case "getMissionAnswer":
      return store.getMissionAnswer(a[0] as PlayerSession, a[1] as MissionId);
  }
}

export async function dispatchTeacher(store: PgStore, op: unknown, args: unknown): Promise<unknown> {
  if (!isTeacherOp(op)) throw new BadRequestError("คำสั่งครูไม่ถูกต้อง");
  const a = Array.isArray(args) ? args : [];
  const t = store.teacher;
  switch (op) {
    case "createRoom":
      return t.createRoom(a[0] as string);
    case "listRooms":
      return t.listRooms();
    case "openNextPhase":
      return t.openNextPhase(a[0] as string);
    case "startClosing":
      return t.startClosing(a[0] as string, a[1] as MissionId);
    case "finalizeClosing":
      return t.finalizeClosing(a[0] as string);
    case "closeNow":
      return t.closeNow(a[0] as string, a[1] as MissionId);
    case "unlockNumber":
      return t.unlockNumber(a[0] as string, a[1] as number);
    case "deleteRoom":
      return t.deleteRoom(a[0] as string);
    case "listPlayers":
      return t.listPlayers(a[0] as string);
    case "getSnapshot":
      return t.getSnapshot(a[0] as string);
    case "getProjectorState":
      return t.getProjectorState(a[0] as string);
    case "setProjectorView":
      return t.setProjectorView(a[0] as string, a[1] as ProjectorView);
  }
}

// ───────── ตัวเก็บ PgStore ตัวเดียวต่ออินสแตนซ์เซิร์ฟเวอร์ ─────────
let cached: PgStore | null = null;

export async function getPgStore(): Promise<PgStore | null> {
  const url = dbUrl();
  if (!url) return null;
  if (cached) return cached;
  const { Pool } = await import("pg");
  const local = /(^|@|\/\/)(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/.test(url);
  const sslMode = (process.env.SUPABASE_DB_SSL ?? (local ? "disable" : "no-verify")).toLowerCase();
  const pool = new Pool({
    connectionString: url,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,
    ssl: sslMode === "disable" ? false : sslMode === "require" ? true : { rejectUnauthorized: false },
  });
  cached = new PgStore(pool as unknown as PoolLike, { onRoomChanged: makeDoorbell() });
  return cached;
}

export { flushDoorbells };
