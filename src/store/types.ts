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
import type { Attempt, ExamAnswer, HintLevel, HintOpenRecord, MissionAnswerReply, MissionId, PlayerRef, RoomPhase } from "@/core";
// หมายเหตุ: ExamPhaseId ประกาศในไฟล์นี้ด้านล่าง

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
  /**
   * นาฬิกาสอบของทั้งห้อง (Dev 8b) — มีเฉพาะเมื่อห้องอยู่ขั้น pretest/posttest และเซิร์ฟเวอร์บันทึกเวลาเปิดขั้นไว้
   * จุดเริ่ม = เวลาของเซิร์ฟเวอร์ตอนครูเปิดขั้นสอบ จุดสิ้นสุด = +10 นาที ทุกเครื่องหมดพร้อมกัน (เทียบกับ serverNowMs ไม่ใช่นาฬิกาเครื่อง)
   * ไม่มี = ห้องเก่าที่ยังไม่มีจุดเริ่ม (หน้าสอบถอยกลับไปนับจากเวลาที่ผู้เล่นกดเริ่มสอบ)
   */
  examClock?: ExamClock;
  /** มุมมองจอโปรเจกเตอร์ที่ครูสั่ง (Dev 3) — ไม่ระบุ = auto ตามขั้น */
  projector?: ProjectorView;
  /** เวลาสร้างห้อง (Dev 3 รายการห้องเก่า) */
  createdAtMs?: number;
  /** เลขรุ่นของห้อง เพิ่มทุกครั้งที่ครูเปลี่ยนสถานะ (ใช้เป็นกริ่งบอกให้ไปอ่านใหม่) */
  rev?: number;
}

/** แท่นรางวัลของด่านเดียว หรืออันดับรวม 4 ด่าน */
export type PodiumScope = MissionId | "overall";

/** จอโปรเจกเตอร์: auto = แสดงตามขั้นของห้อง, podium = ครูสั่งเปิดแท่นรางวัล (startedAtMs = เวลาเริ่มแอนิเมชัน) */
export type ProjectorView = { mode: "auto" } | { mode: "podium"; scope: PodiumScope; startedAtMs: number };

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
/** เผื่อความหน่วงเครือข่ายหลังหมดเวลา — เซิร์ฟเวอร์รับคำตอบ/ร่างจนถึง endsAtMs + 3 วินาที เลยจากนั้นปฏิเสธ (การ์ด Dev 8 ส่วน B ข้อ 3) */
export const EXAM_GRACE_MS = 3000;

/** นาฬิกาสอบรวมทั้งห้องของขั้นสอบหนึ่ง (เวลาทั้งหมดเป็นเวลาของเซิร์ฟเวอร์) */
export interface ExamClock {
  phase: ExamPhaseId;
  /** เวลาที่ครูเปิดขั้นสอบ */
  startedAtMs: number;
  /** startedAtMs + 10 นาที */
  endsAtMs: number;
}

/** รายข้อของเฉลยข้อสอบ (ส่งเมื่อห้องจบเกมเท่านั้น) — ตัวเลือกใช้รหัสเดิม a-d ไม่ใช่ตำแหน่งที่สลับ */
export interface ExamResultItem {
  itemId: number;
  chosen: ExamAnswer["optionId"] | null;
  correct: boolean;
  correctOptionId: NonNullable<ExamAnswer["optionId"]>;
  rationaleTh: string;
}
export type ExamResultReply = { kind: "locked" } | { kind: "none" } | { kind: "score"; score: number; total: number } | { kind: "full"; score: number; total: number; items: ExamResultItem[] };
export const CLOSING_COUNTDOWN_MS = 30 * 1000;

export interface MissionStanding {
  rank: number;
  /** จำนวนผู้เล่นที่ติดอันดับด่านนี้ ("อันดับ 7 จาก 41 คน") */
  of: number;
  bestAttemptNo: number;
  accuracyPct: number;
  durationSec: number;
  /** คะแนนด่าน 0-100 ของครั้งที่ดีที่สุด (หลังหักคำใบ้ ไม่ปัด) — ตัวเลขที่ใช้จัดอันดับ (การ์ด Dev 7c) */
  score: number;
}

export interface OverallStanding {
  rank: number;
  of: number;
  /** ผลรวมคะแนนด่าน 4 ด่าน (ด่านที่ไม่มีผลนับ 0) เต็ม 400 ไม่ปัด — ตัวเลขที่ใช้จัดอันดับรวม (การ์ด Dev 7c) */
  totalScore: number;
  /** ผลรวมความแม่นยำ 4 ด่าน (ด่านที่ไม่มีผลนับ 0) เต็ม 400 — ตัวตัดสินเสมอลำดับที่ 2 */
  totalAccuracy: number;
  totalDurationSec: number;
  /** อยู่ 3 อันดับแรก (ขึ้นแท่นรางวัล) */
  onPodium: boolean;
}

/** ครั้งที่ทำที่ขอคำใบ้ — ผู้เล่นไม่ส่งสถานะแล็บมาเอง ที่เก็บอ่านครั้งที่ทำที่บันทึกไว้เอง (ชี้ข้อเองไม่ได้) */
export interface HintRef {
  mission: MissionId;
  attemptNo: number;
}

/**
 * คำตอบของการขอคำใบ้ (การ์ด Dev 7b; ADR 0003) — ไม่มีชื่อข้อและรหัสข้อ ผู้เล่นไม่เห็นว่าระบบเลือกข้อไหน
 *  - row: ข้อที่ระบบเลือก · level = ระดับสูงสุดที่เปิดแล้ว (0 = ยังไม่เคยเปิด) · texts = ข้อความระดับ 1..level ที่เปิดแล้ว (อ่านซ้ำไม่เสียเพิ่ม)
 *    · firstAttemptNo = ครั้งที่ทำแรกที่เปิดข้อนี้ (null = ยังไม่เคยเปิด)
 *  - none: ตอนนี้ไม่มีข้อที่ขาดหรือผิด — ไม่บันทึก ไม่หักคะแนน
 *  - unavailable: ขอไม่ได้ (ไม่มีครั้งที่ทำนี้ / ครั้งนี้จบแล้ว / ครูปิดด่านแล้ว) — ไม่หักคะแนน
 *  - refused: (เฉพาะ openHint) ระดับที่ขอข้ามลำดับ — ไม่หักคะแนน ให้ผู้เรียกอ่านสถานะใหม่ด้วย peekHint
 */
export type HintReply = { kind: "row"; level: 0 | HintLevel; texts: string[]; firstAttemptNo: number | null } | { kind: "none" } | { kind: "unavailable" } | { kind: "refused" };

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
  /** บันทึกครั้งที่ทำ (สร้างหรือเขียนทับด้วย id เดิม) — เรียกทุกการกระทำ
   *  คืน "ครั้งที่ที่ที่เก็บบันทึกจริง" — ถ้าครั้งนี้ปิดแล้ว (inProgress = false) ที่เก็บให้คะแนนเอง (status/result/hintLevels มาจากที่เก็บ ไม่ใช่ค่าที่ส่งมา)
   *  Dev 8: เครื่องนักเรียนไม่มีเฉลยจึงให้คะแนนเองไม่ได้ ใช้ค่าที่คืนมาแสดงหน้าผล (ถ้าส่งแบบหน่วงไว้ตามช่วง คืนฉบับที่ส่งเข้าไปเดิม) */
  saveAttempt(session: PlayerSession, attempt: StoredAttempt): Promise<StoredAttempt>;
  /** อันดับของผู้เล่นคนนี้ (คำนวณจาก core ที่ฝั่งเก็บข้อมูล ไม่ส่งคะแนนคนอื่นให้ผู้เล่น) */
  getStandings(session: PlayerSession): Promise<Standings>;

  // ───────── คำใบ้แลกคะแนน (ด่าน 1-4 เท่านั้น ไม่มีในข้อสอบ) ─────────
  /** ดูว่าตอนนี้ระบบจะให้คำใบ้อยู่ในสถานะไหน (ไม่บันทึก ไม่หักคะแนน) — ใช้ตอนเปิดแผ่นคำใบ้ */
  peekHint(session: PlayerSession, ref: HintRef): Promise<HintReply>;
  /**
   * เปิดคำใบ้ระดับ level ของข้อที่ระบบเลือก (ข้อแรกที่ยังขาดหรือผิด) — ระดับสูงสุดของข้อสะสมข้ามครั้งที่ทำในด่านนี้
   * เปิดทีละระดับ: ขอระดับถัดไปพอดี = เปิดใหม่ (หักคะแนนตามระดับสูงสุด) · ขอระดับที่เปิดแล้ว = อ่านซ้ำไม่เสียเพิ่ม · ข้ามระดับ = refused
   * ข้อความคำใบ้ออกจากที่นี่ที่เดียว (ไม่อยู่ใน component) และที่เก็บเขียน hintLevels ลงทุกครั้งที่ทำที่บันทึกเอง ไม่เชื่อค่าจากผู้เล่น
   */
  openHint(session: PlayerSession, ref: HintRef, level: HintLevel): Promise<HintReply>;
  /** บันทึกการเปิดคำใบ้ของผู้เล่นคนนี้ทุกด่าน (ไม่มีข้อความคำใบ้) — ใช้นับตัวเลขบนปุ่มและติดระดับให้หน้าผล */
  listMyHintOpens(session: PlayerSession): Promise<HintOpenRecord[]>;

  // ───────── ข้อสอบ ─────────
  getExamState(session: PlayerSession, phase: ExamPhaseId): Promise<ExamState>;
  /** บันทึกร่าง (เริ่มสอบ เลือกคำตอบ เลื่อนข้อ) — ห้ามแก้หลังส่ง */
  saveExamDraft(session: PlayerSession, phase: ExamPhaseId, patch: Partial<Pick<ExamState, "startedAtMs" | "answers" | "cursor">>): Promise<ExamState>;
  submitExam(session: PlayerSession, phase: ExamPhaseId, by: "player" | "timeout"): Promise<ExamState>;
  /**
   * คะแนนสอบ/เฉลยข้อสอบ (Dev 8) — เซิร์ฟเวอร์ตรวจและเก็บคะแนนตอนส่ง ส่งกลับเมื่อครูปิดขั้นสอบนั้นแล้วเท่านั้น:
   *  - locked: ยังไม่ถึงเวลา (ขั้นสอบนั้นยังเปิดอยู่) · none: ไม่ได้ส่งข้อสอบชุดนี้
   *  - score: คะแนนเท่านั้น (ห้องเลยขั้นสอบนั้นแล้ว แต่ยังไม่จบเกม) — ไม่มีเฉลยรายข้อ
   *  - full: คะแนน + เฉลยรายข้อ ส่งเมื่อห้องจบเกม (phase closed) เท่านั้น เพราะข้อสอบก่อน/หลังเรียนใช้ชุดเดียวกัน (เฉลยก่อนเรียนห้ามหลุดก่อนสอบหลังเรียนจบ)
   */
  getExamResult(session: PlayerSession, phase: ExamPhaseId): Promise<ExamResultReply>;

  // ───────── เฉลยวิธีคิดรายด่าน (Dev 8) ─────────
  /** เฉลยวิธีคิดของด่าน — ส่งเนื้อหาได้ต่อเมื่อครูปิดด่านนั้นแล้ว (หรือห้องจบเกม) นอกนั้นตอบ locked โดยไม่มีเนื้อหา */
  getMissionAnswer(session: PlayerSession, mission: MissionId): Promise<MissionAnswerReply>;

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
  // ───────── Dev 3: หน้าครู / จอโปรเจกเตอร์ ─────────
  /** ข้อมูลทั้งห้องสำหรับแผงควบคุม แดชบอร์ด และ Export (ไม่มี actions/calc — ไม่จำเป็นกับหน้าครู) */
  getSnapshot(roomId: string): Promise<TeacherSnapshot | null>;
  /** ข้อมูลรวมสำหรับจอโปรเจกเตอร์ — มีเฉพาะจำนวนกับเลขที่ ไม่มีคะแนนรายคน ไม่มีอันดับนอกจาก 3 อันดับแรก */
  getProjectorState(roomId: string): Promise<ProjectorState | null>;
  /** ครูสั่งจอโปรเจกเตอร์: เปิดแท่นรางวัล (ด่านหรืออันดับรวม) หรือกลับไป auto */
  setProjectorView(roomId: string, view: ProjectorView): Promise<RoomState>;
}

/** ข้อมูลที่ครูเห็นทั้งห้อง (คะแนนรายบุคคลอยู่ที่นี่เท่านั้น) */
export interface TeacherSnapshot {
  room: RoomState;
  players: Array<PlayerRef & { deviceLocked: boolean; joinedPhase: RoomPhase }>;
  /** ครั้งที่ทำทั้งหมด (actions = [] calc = null เพื่อไม่ส่งข้อมูลหนัก ผลคะแนนอยู่ใน result) */
  attempts: Attempt[];
  /** ข้อสอบที่ส่งแล้ว (ใช้ให้คะแนนและ Export) */
  exams: Array<{ player: PlayerRef; phase: ExamPhaseId; answers: ExamAnswer[]; /** คะแนนที่ตรวจโดยเซิร์ฟเวอร์/mock (ข้อละ 1) — client ไม่มีเฉลยจึงตรวจเองไม่ได้ */ score?: number }>;
  /** ข้อสอบที่เริ่มแล้วแต่ยังไม่ส่ง (เลขที่) */
  examDrafts: Array<{ studentNumber: number; phase: ExamPhaseId }>;
}

export interface MissionProgress {
  /** ส่งผลแล้ว (มีครั้งที่จบมีผล) */
  submitted: number;
  /** ยังทำอยู่ (เข้าห้องก่อนด่านเปิดหรือตอนด่านเปิด ยังไม่มีผล ด่านยังไม่ปิด) */
  working: number;
  /** ไม่เสร็จ (ด่านปิดแล้ว เข้าห้องทันด่านนี้ แต่ไม่มีผล) */
  incomplete: number;
  /** ค่าว่าง (เข้าห้องหลังด่านนี้เริ่ม — ไม่ได้ทำ) */
  blank: number;
}

export interface ProjectorState {
  room: RoomState;
  /** เลขที่ที่เข้าห้องแล้ว (น้อยไปมาก) */
  joinedNumbers: number[];
  exam: Record<ExamPhaseId, { submitted: number; total: number }>;
  missions: Record<MissionId, MissionProgress>;
  /** มีเมื่อครูสั่งเปิดแท่นรางวัลเท่านั้น: เลขที่อันดับ 1-3 (เสมอ = หลายเลขต่ออันดับ) ไม่มีคะแนน ไม่มีชื่อ */
  podium: { scope: PodiumScope; entries: Array<{ rank: number; studentNumber: number }> } | null;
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
