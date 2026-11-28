/**
 * ชนิดข้อมูลหลักของ ChemCraft Lab (หัวข้อ 5.1 ความเข้มข้นของสารละลาย)
 * ไม่ขึ้นกับ React / Supabase / เบราว์เซอร์ (core ล้วน)
 */

// ───────── ด่าน ─────────
/** ด่าน (Mission) 1-4: 1=ร้อยละ/ppm, 2=โมลาริตี, 3=โมแลลิตี&เศษส่วนโมล, 4=เปลี่ยนหน่วยความเข้มข้น */
export type MissionId = 1 | 2 | 3 | 4;
export const MISSION_IDS: readonly MissionId[] = [1, 2, 3, 4] as const;

// ───────── รหัสข้อผิดพลาด ─────────
/** ด้านของข้อผิดพลาด: calculation (แนวคิด), equipment (แฟกเตอร์และหน่วย), procedural (คำตอบ) */
export type ErrorDomain = "calculation" | "equipment" | "procedural";

/** รหัสข้อผิดพลาดทั้งหมดของหัวข้อ 5.1 (ขึ้นต้น C-/E-/P- = ด้าน) */
export type ErrorCode =
  // ด้านแนวคิดและความหมายหน่วย (C- → calculation)
  | "C-SOLUTE"
  | "C-MEANING"
  | "C-PPM"
  | "C-MM"
  | "C-SOLVENT"
  | "C-MOLEFRAC"
  | "C-MOL"
  | "C-DENSITY"
  // ด้านการตั้งแฟกเตอร์และตัดหน่วย (E- → equipment)
  | "E-FACTOR"
  | "E-UNIT"
  | "E-MM"
  | "E-DENSITY"
  // ด้านคำตอบสุดท้าย (P- → procedural)
  | "P-ANSWER";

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

/** ห้องเกม (Game Room): 1 ห้องเกม = 1 ห้องเรียน */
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
export type UnitSymbol = "mg" | "g" | "kg" | "mol" | "L" | "mL";
export type UnitDimension = "mass" | "amount" | "volume";

/** ปริมาณ 1 ตัว เช่น 0.50 mol NaOH หรือ 400 mL sol */
export interface Quantity {
  value: number;
  unit: UnitSymbol;
  /** ตัวระบุสาร เช่น "sucrose", "NaOH", "C6H12O6", "HNO3", "H2O", "sol" */
  substance: string;
}

/**
 * บล็อกแฟกเตอร์ 1 ก้อน
 * - มี denominator = เศษส่วนแฟกเตอร์ (เช่น 1 mol NaOH / 40.0 g NaOH)
 * - ไม่มี denominator = ปริมาณที่ตั้งต้น/โจทย์ให้ (เช่น 250 g sol)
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

/** ผลคำนวณที่ผู้เล่นส่งในแต่ละด่าน */
export interface CalcSubmission {
  steps: CalcStepSubmission[];
}

// ───────── การกระทำในด่าน ─────────
export type InstrumentId = "pipette" | "beaker";
export type VesselId = "beaker" | "volumetric-50" | "volumetric-100" | "volumetric-250";

/**
 * การกระทำในด่าน 5.1 (LabAction) — บันทึกคำตอบส่วนแนวคิด + ยืนยันจบด่าน
 * คง type ชื่อเดิมเพื่อให้เข้ากันได้กับ Store / Supabase JSONB
 */
export type LabAction =
  | { type: "select-concept"; questionId: string; optionId: string }
  | { type: "select-reason"; reasonId: string }
  | { type: "finish" };

export type LabActionType = LabAction["type"];

// ───────── ครั้งที่ทำ ─────────
/**
 * completed  = ทำจบมีผล
 * redo       = ทำใหม่ (คงไว้เพื่อความเข้ากันได้ของ schema)
 * incomplete = "ไม่เสร็จ" ครูปิดด่านก่อนจบ ไม่มีผล
 */
export type AttemptStatus = "completed" | "redo" | "incomplete";

/** แถวคะแนน 1 รายการตามตารางคะแนน */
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
  /** ความแม่นยำ % (0-100) หรือ null เมื่อไม่มี */
  accuracyPct: number | null;
  errors: ErrorRecord[];
  /** ค่าความเข้มข้น/คำตอบหลักที่ได้ (หน่วยตามด่าน: g, mol/L, mol/kg) */
  concentrationMolL: number | null;
  /** ปริมาตร/มวลอ้างอิงของสารละลาย (ใช้ใน X-ray และสรุปผล) */
  finalVolumeMl: number | null;
  /** ปริมาณตัวละลาย (mol หรือ g) */
  soluteMol: number | null;
  /** ค่าที่ผู้เล่นคำนวณไว้จาก Factor-Label */
  ownCalcValue: number | null;
  /** ค่าเป้าหมายหรือค่าที่ได้หลัก */
  measuredValue: number | null;
  breakdown: ScoreRow[];
}

// ───────── คำใบ้ (ADR 0003) ─────────
/** ระดับคำใบ้ 1 ทวนหลักการ · 2 ชี้ส่วนที่ควรดู · 3 บอกเกือบครบ */
export type HintLevel = 1 | 2 | 3;

/** ระดับสูงสุดที่เปิดของแต่ละข้อให้คะแนน */
export type HintLevels = Readonly<Partial<Record<string, HintLevel>>>;

export interface Attempt {
  id: string;
  roomId: string;
  player: PlayerRef;
  mission: MissionId;
  /** ครั้งที่ 1, 2, 3 ... ของผู้เล่นในด่านนั้น */
  attemptNo: number;
  /** seed ของตัวสุ่ม (ลำดับตัวเลือก) เก็บไว้เล่นซ้ำได้ผลเดิม */
  seed: string;
  calc: CalcSubmission | null;
  actions: LabAction[];
  startedAtMs: number;
  endedAtMs: number | null;
  /** เวลาที่ใช้ (วินาที) — null เมื่อยังไม่จบ */
  durationSec: number | null;
  status: AttemptStatus;
  result: AttemptResult | null;
  hintLevels?: HintLevels;
}
