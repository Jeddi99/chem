/**
 * GameStore — ชั้นข้อมูลที่หน้าจอทุกหน้าใช้ (หน้าจอห้ามรู้ว่าข้างหลังเป็น localStorage หรือ Supabase)
 *
 * กติกา
 * - ทุกเมธอดเป็น async เพื่อให้ implementation Supabase (การ์ด Dev 3) แทนได้โดยไม่แก้หน้าจอ
 * - หน้าจอนักเรียนเรียกเฉพาะกลุ่ม "ผู้เล่น" และ "อ่านห้อง" กลุ่ม "ครู" ใช้จากหน้า /dev (mock) และหน้าครู (Dev 3) เท่านั้น
 * - คะแนนที่ใช้จัดอันดับมาจาก core (`scoreAttempt`/`rankMission`/`rankOverall`) ไม่คำนวณซ้ำในหน้าจอ
 * - ผู้เล่นอ่านได้เฉพาะครั้งที่ทำและคำตอบสอบของเลขที่ตนเอง + อันดับของตนเอง (getStandings) ไม่ได้รับคะแนนรายบุคคลของคนอื่น
 * - ไม่มีชื่อนักเรียนในข้อมูลใดเลย (ADR 0001)
 */
import type { Attempt, ExamAnswer, MissionId, PlayerRef, RoomPhase } from "@/core";

export type Unsubscribe = () => void;

/** ขั้นของห้องเกมตามลำดับที่ครูเปิด (RoomPhase ของ core) */
export const PHASE_ORDER: readonly RoomPhase[] = ["lobby", "pretest", "mission-1", "mission-2", "mission-3", "mission-4", "posttest", "closed"] as const;

export function missionOfPhase(phase: RoomPhase): MissionId | null {
  switch (phase) {
    case "mission-1":
      return 1;
    case "mission-2":
      return 2;
    case "mission-3":
      return 3;
    case "mission-4":
      return 4;
    default:
      return null;
  }
}

/** ข้อมูลห้องเกมที่ผู้เล่นเห็น (ไม่มีข้อมูลรายคนของคนอื่น) */
export interface RoomState {
  id: string;
  pin: string;
  classroom: string;
  /** ขั้นปัจจุบันที่ครูเปิด */
  phase: RoomPhase;
  /** ด่านที่ครูปิดแล้ว (เฉลยของด่านนี้เปิดได้) */
  closedMissions: MissionId[];
  /** ครูกดปิดด่านแล้วและกำลังนับถอยหลัง 30 วินาที (ไม่มีปุ่มยกเลิก) endsAtMs = เวลาปิดจริง */
  closing: { mission: MissionId; endsAtMs: number } | null;
  /** จำนวนผู้เล่นที่เข้าห้องแล้ว (ไม่เปิดเผยเลขที่ของคนอื่น) */
  joinedCount: number;
  /** ห้องเต็ม (60 คน) */
  full: boolean;
  /** เวลาของเซิร์ฟเวอร์/ที่เก็บ ณ ตอนอ่าน — ใช้ปรับนาฬิกาเครื่อง (mock = Date.now()) */
  serverNowMs: number;
}

export const ROOM_CAPACITY = 60;

/** เซสชันของผู้เล่นบนเครื่องนี้ (เก็บไว้ในเครื่องเพื่อกลับเข้าเองหลังรีเฟรช/เน็ตหลุด) */
export interface PlayerSession {
  roomId: string;
  pin: string;
  classroom: string;
  studentNumber: number;
  /** token ต่อเครื่อง — เครื่องแรกที่จองเลขที่ได้สิทธิ์ (เครื่องอื่นถูกปฏิเสธจนกว่าครูปลดล็อก) */
  deviceToken: string;
  /** ขั้นของห้องตอนที่เข้ามา (ใช้บอกว่า "เข้าสาย") */
  joinedPhase: RoomPhase;
  joinedAtMs: number;
}

export type JoinFailure = "no-room" | "bad-number" | "number-taken" | "room-full" | "room-closed";
export type JoinResult = { ok: true; session: PlayerSession; resumed: boolean } | { ok: false; reason: JoinFailure };

export interface RoomPreview {
  id: string;
  classroom: string;
  phase: RoomPhase;
  full: boolean;
}

/** ครั้งที่ทำที่เก็บไว้ — `inProgress` = ยังไม่สั่งจบและครูยังไม่ปิดด่าน (core ถือเป็น status "incomplete" ที่ไม่มีผล) */
export interface StoredAttempt extends Attempt {
  inProgress: boolean;
  /** สถานะหน้าจอที่ต้องกู้คืนหลังรีเฟรช (บล็อกที่ต่อค้าง แผนที่เลือก ฯลฯ) — โครงสร้างอิสระ ไม่ใช่ข้อมูลวิจัย */
  ui?: Record<string, unknown>;
}

export type ExamPhaseId = "pre" | "post";

/** สถานะข้อสอบของผู้เล่น (บันทึกทุกครั้งที่เลือกคำตอบ เพื่อรีเฟรชแล้วทำต่อได้ เวลาไม่เริ่มใหม่) */
export interface ExamState {
  phase: ExamPhaseId;
  /** เวลาที่กดเริ่มสอบ (null = ยังไม่เริ่ม) */
  startedAtMs: number | null;
  /** คำตอบที่เลือกไว้ (optionId เดิม a-d ไม่ใช่ตำแหน่งที่สลับ) */
  answers: ExamAnswer[];
  /** ตำแหน่งข้อที่ดูอยู่ 0-9 */
  cursor: number;
  submittedAtMs: number | null;
  /** ส่งเองหรือระบบส่งให้เมื่อหมดเวลา */
  submittedBy: "player" | "timeout" | null;
}

export const EXAM_DURATION_MS = 10 * 60 * 1000;
export const CLOSING_COUNTDOWN_MS = 30 * 1000;

export interface MissionStanding {
  rank: number;
  /** จำนวนผู้เล่นที่ติดอันดับด่านนี้ ("อันดับ 7 จาก 41 คน") */
  of: number;
  bestAttemptNo: number;
  accuracyPct: number;
  durationSec: number;
}

export interface OverallStanding {
  rank: number;
  of: number;
  /** ผลรวมความแม่นยำ 4 ด่าน (ด่านที่ไม่มีผลนับ 0) เต็ม 400 */
  totalAccuracy: number;
  totalDurationSec: number;
  /** อยู่ 3 อันดับแรก (ขึ้นแท่นรางวัล) */
  onPodium: boolean;
}

/** อันดับของผู้เล่นคนนี้เท่านั้น */
export interface Standings {
  byMission: Record<MissionId, MissionStanding | null>;
  overall: OverallStanding | null;
}

export interface GameStore {
  /** ชื่อ implementation เช่น "mock-local" | "supabase" (ใช้แสดงในหน้า dev เท่านั้น) */
  readonly kind: string;

  // ───────── อ่านห้อง ─────────
  /** ค้นห้องจาก PIN 6 หลัก (null = ไม่พบ) */
  findRoomByPin(pin: string): Promise<RoomPreview | null>;
  getRoom(roomId: string): Promise<RoomState | null>;
  /** รับการเปลี่ยนแปลงของห้อง (ขั้น ด่านปิด นับถอยหลัง จำนวนคน) ส่งค่าปัจจุบันทันทีหนึ่งครั้ง คืนฟังก์ชันยกเลิก */
  subscribeRoom(roomId: string, onChange: (room: RoomState | null) => void): Unsubscribe;

  // ───────── ผู้เล่น ─────────
  /**
   * เข้าห้องด้วย PIN + เลขที่ เครื่องแรกที่จองได้สิทธิ์ เครื่องเดิม (token เดียวกัน) เข้าซ้ำได้เสมอ (resumed = true)
   * เครื่องที่สองถูกปฏิเสธ "number-taken" จนกว่าครูปลดล็อก
   */
  joinRoom(input: { pin: string; studentNumber: number; deviceToken: string }): Promise<JoinResult>;
  /** ตรวจว่าเซสชันที่เก็บไว้ยังใช้ได้ไหม (ห้องยังอยู่ เลขที่ยังผูกกับเครื่องนี้) */
  validateSession(session: PlayerSession): Promise<"ok" | "unlocked" | "room-gone">;

  // ───────── ครั้งที่ทำ ─────────
  /** ครั้งที่ทำทั้งหมดของผู้เล่นคนนี้ (รวมที่ยังไม่จบ) */
  listMyAttempts(session: PlayerSession): Promise<StoredAttempt[]>;
  /** บันทึกครั้งที่ทำ (สร้างหรือเขียนทับด้วย id เดิม) — เรียกทุกการกระทำ */
  saveAttempt(session: PlayerSession, attempt: StoredAttempt): Promise<void>;
  /** อันดับของผู้เล่นคนนี้ (คำนวณจาก core ที่ฝั่งเก็บข้อมูล ไม่ส่งคะแนนคนอื่นให้ผู้เล่น) */
  getStandings(session: PlayerSession): Promise<Standings>;

  // ───────── ข้อสอบ ─────────
  getExamState(session: PlayerSession, phase: ExamPhaseId): Promise<ExamState>;
  /** บันทึกร่าง (เริ่มสอบ เลือกคำตอบ เลื่อนข้อ) — ห้ามแก้หลังส่ง */
  saveExamDraft(session: PlayerSession, phase: ExamPhaseId, patch: Partial<Pick<ExamState, "startedAtMs" | "answers" | "cursor">>): Promise<ExamState>;
  submitExam(session: PlayerSession, phase: ExamPhaseId, by: "player" | "timeout"): Promise<ExamState>;

  /** ค่าว่างต่างจาก "ไม่เสร็จ": ผู้เล่นเข้าห้องหลังด่านเริ่มแล้ว — ด่านก่อนหน้าเป็นค่าว่าง */
  // (คำนวณจาก joinedPhase + ครั้งที่ทำ ที่ชั้นหน้าจอ ไม่ต้องมีเมธอดเฉพาะ)

  // ───────── ครู (ฝั่งเซิร์ฟเวอร์เท่านั้นในระบบจริง; mock ใช้ผ่านหน้า /dev) ─────────
  teacher: TeacherOps;
}

export interface TeacherOps {
  createRoom(classroom: string): Promise<RoomState>;
  listRooms(): Promise<RoomState[]>;
  /** เปิดขั้นถัดไป (lobby → pretest → mission-1..4 → posttest → closed) */
  openNextPhase(roomId: string): Promise<RoomState>;
  /** ครูกดปิดด่านปัจจุบัน → เริ่มนับถอยหลัง 30 วินาที (ไม่มีปุ่มยกเลิก) */
  startClosing(roomId: string, mission: MissionId): Promise<RoomState>;
  /** ปิดด่านจริง: ถึงเวลานับถอยหลังแล้ว (ใครก็เรียกได้ idempotent) — ครั้งที่ค้างทั้งหมดของด่านนั้นบันทึกเป็น "ไม่เสร็จ" และเฉลยเปิด */
  finalizeClosing(roomId: string): Promise<RoomState>;
  /** ปิดด่านทันทีโดยไม่รอ (ใช้ทดสอบเท่านั้น) */
  closeNow(roomId: string, mission: MissionId): Promise<RoomState>;
  /** ปลดล็อกเลขที่ให้ย้ายไปเล่นเครื่องอื่น คะแนนเดิมอยู่ครบ */
  unlockNumber(roomId: string, studentNumber: number): Promise<void>;
  deleteRoom(roomId: string): Promise<void>;
  /** รายชื่อผู้เล่นในห้อง (เฉพาะครู) */
  listPlayers(roomId: string): Promise<Array<PlayerRef & { deviceLocked: boolean }>>;
}

/** ผู้เล่นจำลอง (mock เท่านั้น ใช้หน้า /dev เพื่อให้มีอันดับและจำนวนคน) */
export interface MockSimulation {
  /** เพิ่มผู้เล่นจำลอง n คน (เลขที่ว่างถัดไป) พร้อมทำด่านที่เปิดอยู่ให้เสร็จด้วยคะแนนสุ่มที่ทำซ้ำได้ */
  addBots(roomId: string, count: number): Promise<number[]>;
  /** ให้ผู้เล่นจำลองส่งผลของด่านที่เปิดอยู่/ที่ผ่านมา */
  botsFinishMission(roomId: string, mission: MissionId): Promise<void>;
  /** ให้ผู้เล่นจำลองส่งข้อสอบ */
  botsSubmitExam(roomId: string, phase: ExamPhaseId): Promise<void>;
  /** จองเลขที่ด้วยเครื่องอื่น (ใช้ทดสอบ "เลขที่ซ้ำ") */
  takeNumberAsOtherDevice(roomId: string, studentNumber: number): Promise<void>;
  /** ล้างข้อมูล mock ทั้งหมด */
  resetAll(): Promise<void>;
}
