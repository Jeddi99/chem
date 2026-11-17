/**
 * ชนิดข้อมูลหลักของ ChemCraft Lab ตาม GLOSSARY.md
 * ไม่ขึ้นกับ React / Supabase / เบราว์เซอร์ (core ล้วน)
 */

// ───────── ด่าน ─────────
/** ด่าน (Mission) 1-4 — GLOSSARY: "ภารกิจเตรียมสารละลายหนึ่งโจทย์ มี 4 ด่าน" */
export type MissionId = 1 | 2 | 3 | 4;
export const MISSION_IDS: readonly MissionId[] = [1, 2, 3, 4] as const;

// ───────── รหัสข้อผิดพลาด ─────────
/** ด้านของข้อผิดพลาด: Calculation / Equipment / Procedural Error (GLOSSARY) */
export type ErrorDomain = "calculation" | "equipment" | "procedural";

/** รหัสข้อผิดพลาดทั้งหมดใน docs/SCORING.md ข้อ 2-5 (ขึ้นต้น C-/E-/P- = ด้าน) */
export type ErrorCode =
  // ด่าน 1
  | "E-BEAKER"
  | "C-REASON"
  | "P-READ"
  // ด่าน 2 (และใช้ซ้ำในด่าน 3-4)
  | "C-FACTOR"
  | "C-UNIT"
  | "C-MM"
  | "C-ANSWER"
  | "E-VESSEL"
  | "E-SIZE"
  | "P-WEIGH"
  | "P-DISSOLVE"
  | "P-FUNNEL"
  | "P-RINSE-B"
  | "P-RINSE-R"
  | "P-SWIRL"
  | "P-ONESHOT"
  | "P-UNDER"
  | "P-OVER"
  // ด่าน 3-4
  | "C-MOL"
  | "P-PIPETTE"
  | "P-TRANSFER"
  // ด่าน 4
  | "E-NO75"
  | "C-V75"
  | "P-NOSPLIT";

export interface ErrorRecord {
  code: ErrorCode;
  domain: ErrorDomain;
}

// ───────── ผู้เล่น / ห้องเกม ─────────
/** ผู้เล่น (Player) ระบุด้วย ห้องเรียน + เลขที่ เท่านั้น (ADR 0001) ไม่มีชื่อ */
export interface PlayerRef {
  classroom: string;
  studentNumber: number;
}

export type RoomPhase =
  | "lobby"
  | "pretest"
  | "mission-1"
  | "mission-2"
  | "mission-3"
  | "mission-4"
  | "posttest"
  | "closed";

/** ห้องเกม (Game Room): 1 ห้องเกม = 1 ห้องเรียน (REQUIREMENTS ข้อ 3) */
export interface GameRoom {
  id: string;
  pin: string;
  classroom: string;
  phase: RoomPhase;
  createdAtMs: number;
}

export interface Player extends PlayerRef {
  roomId: string;
}

/** กุญแจผู้เล่นสำหรับ Map/จัดกลุ่ม เช่น "ม.4/2#14" */
export function playerKey(p: PlayerRef): string {
  return `${p.classroom}#${p.studentNumber}`;
}

// ───────── Factor-Label ─────────
export type UnitSymbol = "g" | "kg" | "mol" | "L" | "mL";
export type UnitDimension = "mass" | "amount" | "volume";

/** ปริมาณ 1 ตัว เช่น 0.40 mol NaCl หรือ 100 mL sol */
export interface Quantity {
  value: number;
  unit: UnitSymbol;
  /** ตัวระบุสาร เช่น "NaCl", "KMnO4", "sol" (สารละลาย) */
  substance: string;
}

/**
 * บล็อกแฟกเตอร์ 1 ก้อน
 * - มี denominator = เศษส่วนแฟกเตอร์ (เช่น 58.44 g NaCl / 1 mol NaCl)
 * - ไม่มี denominator = ปริมาณที่ตั้งต้น/โจทย์ให้ (เช่น 100 mL sol)
 */
export interface FactorBlock {
  numerator: Quantity;
  denominator?: Quantity;
}

export interface CalcStepSubmission {
  /** บล็อกที่ผู้เล่นต่อ (ตามลำดับที่ผู้เล่นวาง) */
  chain: FactorBlock[];
  /** คำตอบที่ผู้เล่นยืนยัน (null = ไม่ได้กรอก ใช้ผลคูณของ chain แทน) */
  answer: number | null;
}

/**
 * ผลคำนวณที่ผู้เล่นส่งก่อนเข้าแล็บ
 * ด่าน 2: steps = [มวล g]; ด่าน 3 และ 4: steps = [จำนวนโมล, ปริมาตรสารเข้มข้น mL]
 */
export interface CalcSubmission {
  steps: CalcStepSubmission[];
}

// ───────── การกระทำในแล็บ ─────────
export type InstrumentId = "pipette" | "beaker";
export type VesselId = "beaker" | "volumetric-50" | "volumetric-100" | "volumetric-250";

/**
 * การกระทำในแล็บ (Lab Action) — ผู้เล่นทำลำดับใดก็ได้ ตัวจำลองไม่บังคับลำดับ
 * การกระทำที่ใช้ไม่ได้ในสถานะนั้นจะถูกบันทึกเป็น "ignored" ไม่ทำให้โปรแกรมล้ม
 */
export type LabAction =
  | { type: "select-reason"; reasonId: string }
  | { type: "select-vessel"; vessel: VesselId }
  | { type: "measure-liquid"; with: InstrumentId; volumeMl: number; into?: "flask" | "beaker" }
  | { type: "weigh"; massG: number }
  | { type: "dissolve"; waterMl?: number }
  | { type: "pour"; via?: "funnel" | "direct" }
  | { type: "rinse"; target: "beaker" | "rod"; waterMl?: number }
  | { type: "swirl" }
  | { type: "add-water"; volumeMl: number }
  | { type: "dropper"; drops: number }
  | { type: "split-off"; volumeMl: number }
  | { type: "finish" };

export type LabActionType = LabAction["type"];

// ───────── ครั้งที่ทำ ─────────
/**
 * completed  = ทำจบมีผล
 * redo       = ปรับปริมาตรเกินขีด (P-OVER) ต้องทำใหม่ ไม่มีคะแนนความแม่นยำ
 * incomplete = "ไม่เสร็จ" ครูปิดด่านก่อนจบ ไม่มีผล (GLOSSARY: Incomplete)
 */
export type AttemptStatus = "completed" | "redo" | "incomplete";

/** แถวคะแนน 1 รายการตามตาราง SCORING.md */
export interface ScoreRow {
  id: string;
  part: "cognitive" | "procedural";
  maxPoints: number;
  awarded: number;
  codes: ErrorCode[];
}

export interface AttemptResult {
  cognitive: number;
  procedural: number;
  /** ความแม่นยำ % (0-100) หรือ null เมื่อไม่มี (เกินขีด/ไม่เสร็จ) */
  accuracyPct: number | null;
  errors: ErrorRecord[];
  /** ความเข้มข้นที่ได้ mol/L (ด่าน 1 = null) */
  concentrationMolL: number | null;
  /** ปริมาตรสุดท้ายจริง mL (ด่าน 1 = ปริมาตรที่ตวงได้) */
  finalVolumeMl: number | null;
  /** ปริมาณตัวละลายที่ถึงขวดจริง mol (ด่าน 1 = null) */
  soluteMol: number | null;
  /** ค่าที่ผู้เล่นคำนวณไว้ (ด่าน 2 = g, ด่าน 3-4 = mL) ด่าน 1 = null */
  ownCalcValue: number | null;
  /** ค่าที่ชั่ง/ตวงจริง (ด่าน 2 = g, ด่าน 1,3,4 = mL) */
  measuredValue: number | null;
  breakdown: ScoreRow[];
}

// ───────── คำใบ้ (ADR 0003) ─────────
/** ระดับคำใบ้ 1 ทวนหลักการ · 2 ชี้ส่วนที่ควรดู · 3 บอกเกือบครบ */
export type HintLevel = 1 | 2 | 3;

/**
 * ระดับสูงสุดที่เปิดของแต่ละข้อให้คะแนน (id แถวใน SCORE_TABLE เช่น "s2.rinseBeaker" — id ไม่ซ้ำข้ามด่าน)
 * ข้อที่ไม่อยู่ในแผนที่ = ไม่เปิด (ไม่มีค่า 0)
 */
export type HintLevels = Readonly<Partial<Record<string, HintLevel>>>;

export interface Attempt {
  id: string;
  roomId: string;
  player: PlayerRef;
  mission: MissionId;
  /** ครั้งที่ 1, 2, 3 ... ของผู้เล่นในด่านนั้น */
  attemptNo: number;
  /** seed ของตัวสุ่มในแล็บ (ความคลาดเคลื่อนบีกเกอร์) เก็บไว้เล่นซ้ำได้ผลเดิม */
  seed: string;
  calc: CalcSubmission | null;
  actions: LabAction[];
  startedAtMs: number;
  endedAtMs: number | null;
  /** เวลาที่ใช้ (วินาที) — null เมื่อยังไม่จบ */
  durationSec: number | null;
  status: AttemptStatus;
  result: AttemptResult | null;
  /**
   * ระดับคำใบ้สูงสุดต่อข้อ ณ จบครั้งที่ทำนี้ (สะสมจากครั้งก่อนในด่านเดียวกันรวมครั้งนี้) — ใช้คิดคะแนนด่านของครั้งนี้
   * ไม่มี = ไม่เปิดคำใบ้เลย ค่า result.cognitive/procedural เป็นค่าก่อนคูณเสมอ (ไม่ถูกแก้)
   * ฝั่งเซิร์ฟเวอร์ต้องกำหนดเองจากบันทึกการเปิดคำใบ้ ไม่เชื่อค่าที่ผู้เล่นส่งมา (การ์ด 7d)
   */
  hintLevels?: HintLevels;
}
