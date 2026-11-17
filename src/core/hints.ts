/**
 * คำใบ้แลกคะแนน — แกนคำนวณ (docs/adr/0003, docs/SCORING.md ข้อ 10, handoffs/DEV7-HINTS-SPEC.md การ์ด 7a)
 * ไม่มีข้อความคำใบ้ในไฟล์นี้ (ข้อความอยู่ที่ hints.data.ts ซึ่งสร้างจาก docs/HINTS.md และไม่ถูก export ผ่าน core/index
 * เพื่อไม่ให้ทุกหน้าที่นำเข้า @/core พ่วงข้อความคำใบ้ไปด้วย) — ไฟล์นี้ไม่ขึ้นกับ React / Supabase / เบราว์เซอร์
 *
 * หลักการ
 *  - คำใบ้ผูกกับ "ข้อให้คะแนน" (แถวใน SCORE_TABLE, 33 ข้อ) ข้อละ 3 ระดับ เปิดทีละระดับตามลำดับ
 *  - ตัวคูณตามระดับสูงสุดที่เปิดของข้อนั้น 0.85 / 0.70 / 0.50 ไม่บวกกัน ข้ออื่นไม่ถูกหัก
 *  - ระดับสูงสุดสะสมข้ามครั้งที่ทำภายในด่านเดียวกัน (ครั้งที่จบเป็น "ทำใหม่" ก็นับ) แต่ละด่านเริ่มใหม่
 *  - คะแนนด่าน = (Cognitive หลังคูณ + Procedural หลังคูณ) ÷ 2 ไม่ปัดตอนจัดอันดับ
 *  - Cognitive / Procedural ที่เก็บและส่งออกเป็นค่าก่อนคูณ (ที่นี่ไม่แก้ AttemptResult)
 */
import { scoreAttempt } from "./scoring";
import { HINT, MISSION_SCORE, SCORE_TABLE } from "./scoring-config";
import {
  MISSION_IDS,
  type Attempt,
  type AttemptResult,
  type CalcSubmission,
  type HintLevel,
  type HintLevels,
  type LabAction,
  type MissionId,
  type ScoreRow,
} from "./types";

// ───────── รายการข้อที่มีคำใบ้ = ทุกแถวของ SCORE_TABLE ─────────
export const HINT_LEVEL_LIST: readonly HintLevel[] = [1, 2, 3];

/** id ข้อให้คะแนนของแต่ละด่านตามลำดับใน SCORING.md (ลำดับนี้คือลำดับเลือกข้อของระบบ) */
export const HINT_ROW_IDS: Readonly<Record<MissionId, readonly string[]>> = {
  1: SCORE_TABLE[1].map((r) => r.id),
  2: SCORE_TABLE[2].map((r) => r.id),
  3: SCORE_TABLE[3].map((r) => r.id),
  4: SCORE_TABLE[4].map((r) => r.id),
};

/** จำนวนข้อให้คะแนนทั้งหมด 4 ด่าน (= 33) */
export const HINT_ROW_TOTAL: number = MISSION_IDS.reduce((n, m) => n + HINT_ROW_IDS[m].length, 0);

export function isHintRowId(mission: MissionId, rowId: string): boolean {
  return HINT_ROW_IDS[mission].includes(rowId);
}

export function isHintLevel(x: unknown): x is HintLevel {
  return x === 1 || x === 2 || x === 3;
}

const r6 = (x: number): number => {
  const k = 10 ** MISSION_SCORE.floatDigits;
  return Math.round(x * k) / k;
};

// ───────── ตัวคูณ ─────────
/** ตัวคูณของข้อ: ไม่เปิด (undefined/0/null) = 1.00 */
export function hintMultiplier(level: HintLevel | 0 | null | undefined): number {
  return isHintLevel(level) ? HINT.multiplier[level] : 1;
}

/** ร้อยละที่หักของข้อ (ใช้แสดง "หัก 15%") ไม่เปิด = 0 */
export function hintDeductPct(level: HintLevel | 0 | null | undefined): number {
  return isHintLevel(level) ? HINT.deductPct[level] : 0;
}

// ───────── ระดับที่เปิด (ต่อด่านต่อผู้เล่น) ─────────
/** ระดับสูงสุดที่เปิดของข้อ (0 = ไม่เปิด) */
export function hintLevelOf(levels: HintLevels | null | undefined, rowId: string): 0 | HintLevel {
  const v = levels?.[rowId];
  return isHintLevel(v) ? v : 0;
}

/** จำนวนข้อที่เปิดคำใบ้ (นับข้อ ไม่ใช่นับระดับ — เปิดระดับ 2 ของข้อเดิมยังเป็น 1) */
export function hintCount(levels: HintLevels | null | undefined): number {
  if (!levels) return 0;
  return Object.values(levels).filter(isHintLevel).length;
}

/** ระดับถัดไปที่เปิดได้ของข้อ (เปิดทีละระดับตามลำดับ) null = เปิดครบ 3 ระดับแล้ว */
export function nextHintLevel(levels: HintLevels | null | undefined, rowId: string): HintLevel | null {
  const cur = hintLevelOf(levels, rowId);
  return cur >= HINT.maxLevel ? null : ((cur + 1) as HintLevel);
}

/** เปิดระดับนี้ได้ไหม: อ่านซ้ำระดับที่เปิดแล้ว (≤ ปัจจุบัน) หรือเปิดระดับถัดไปพอดี — ข้ามระดับไม่ได้ */
export function canOpenHintLevel(levels: HintLevels | null | undefined, rowId: string, level: unknown): level is HintLevel {
  return isHintLevel(level) && level <= hintLevelOf(levels, rowId) + 1;
}

/** ระดับสูงสุดใหม่หลังเปิด (ไม่แก้ของเดิม; ระดับต่ำกว่าที่มีอยู่ไม่ลดระดับ) ไม่ตรวจลำดับ — ใช้ canOpenHintLevel ก่อน */
export function withHintLevel(levels: HintLevels | null | undefined, rowId: string, level: HintLevel): HintLevels {
  const next = Math.max(hintLevelOf(levels, rowId), level) as HintLevel;
  return { ...(levels ?? {}), [rowId]: next };
}

/** กรองข้อมูลที่ไม่น่าเชื่อถือ (จากผู้เล่น/ที่เก็บ) ให้เหลือเฉพาะข้อของด่านนี้ที่ระดับเป็น 1-3 */
export function sanitizeHintLevels(mission: MissionId, raw: unknown): HintLevels {
  const out: Record<string, HintLevel> = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const rowId of HINT_ROW_IDS[mission]) {
      const v = (raw as Record<string, unknown>)[rowId];
      if (isHintLevel(v)) out[rowId] = v;
    }
  }
  return out;
}

// ───────── บันทึกการเปิดคำใบ้ → ระดับ ณ ครั้งที่ทำใด ๆ ─────────
/** การเปิดคำใบ้ 1 ครั้ง (ที่เก็บของ GameStore/เซิร์ฟเวอร์) — เก็บ "ครั้งที่ทำที่เท่าไร" เพื่อแยกกลุ่ม ทำถูกหลังใช้คำใบ้ ของครั้งแรก */
export interface HintOpenRecord {
  mission: MissionId;
  rowId: string;
  level: HintLevel;
  /** ครั้งที่ทำ (attemptNo) ที่กำลังทำอยู่ตอนเปิด */
  attemptNo: number;
  atMs: number;
}

/**
 * ระดับสูงสุดต่อข้อของด่านหนึ่ง ณ จบครั้งที่ทำที่ uptoAttemptNo (รวมครั้งนั้น; ไม่ระบุ = ทุกครั้ง)
 * — สะสมข้ามครั้งที่ทำ รวมครั้งที่จบเป็น "ทำใหม่" ด่านอื่นไม่เกี่ยว
 */
export function hintLevelsAt(records: readonly HintOpenRecord[], mission: MissionId, uptoAttemptNo: number = Number.POSITIVE_INFINITY): HintLevels {
  const out: Record<string, HintLevel> = {};
  for (const rec of records) {
    if (rec.mission !== mission || rec.attemptNo > uptoAttemptNo) continue;
    if (!isHintRowId(mission, rec.rowId) || !isHintLevel(rec.level)) continue;
    if (!out[rec.rowId] || rec.level > out[rec.rowId]) out[rec.rowId] = rec.level;
  }
  return out;
}

/** ฟิลด์ของครั้งที่ทำ (Attempt/StoredAttempt) ที่ใช้ตัดสินว่าบันทึกการเปิดคำใบ้ไหนนับกับครั้งนี้ — inProgress ไม่ระบุ = ยังไม่จบเมื่อ endedAtMs เป็น null */
export interface HintAttemptView {
  mission: MissionId;
  attemptNo: number;
  endedAtMs?: number | null;
  inProgress?: boolean;
}

/**
 * ระดับคำใบ้สูงสุดต่อข้อที่ "หักกับครั้งที่ทำนี้" = ทุกคำใบ้ของด่านนี้ที่เปิดก่อน/ขณะครั้งนี้ปิด (ADR 0003) นับเมื่อข้อใดข้อหนึ่งเป็นจริง
 *  1) เปิดในครั้งที่ทำ ≤ ครั้งนี้ (สะสมข้ามครั้ง รวมครั้งที่จบเป็น "ทำใหม่")
 *  2) ครั้งนี้ยังไม่จบ (จะจบหลังคำใบ้ทั้งหมดที่เปิดไว้แล้ว)
 *  3) เปิดก่อนหรือพร้อมเวลาที่ครั้งนี้ปิด (endedAtMs ของเซิร์ฟเวอร์) — กันการเปิดคำใบ้ผ่านครั้งอื่นที่เลขมากกว่า/ค้างอยู่
 *     แล้วค่อยปิดครั้งที่เลขน้อยกว่า (ลำดับครั้งที่ผู้เล่นเลือกเองจึงเลี่ยงการหักไม่ได้)
 * คำใบ้ที่เปิดหลังครั้งนี้ปิดแล้ว (และเป็นครั้งที่เลขมากกว่า) ไม่ย้อนมาหักครั้งที่ปิดแล้ว
 * ลำดับปกติ (ครั้ง n+1 เริ่มหลังครั้ง n ปิด) ให้ผลเท่ากับ hintLevelsAt(records, mission, n) ทุกกรณี
 */
export function hintLevelsForAttempt(records: readonly HintOpenRecord[], a: HintAttemptView): HintLevels {
  const open = a.inProgress ?? (a.endedAtMs === null || a.endedAtMs === undefined);
  const endedAt = a.endedAtMs ?? null;
  const out: Record<string, HintLevel> = {};
  for (const rec of records) {
    if (rec.mission !== a.mission) continue;
    if (!(open || rec.attemptNo <= a.attemptNo || (endedAt !== null && rec.atMs <= endedAt))) continue;
    if (!isHintRowId(a.mission, rec.rowId) || !isHintLevel(rec.level)) continue;
    if (!out[rec.rowId] || rec.level > out[rec.rowId]) out[rec.rowId] = rec.level;
  }
  return out;
}

/** ครั้งที่ทำแรกสุดที่เปิดคำใบ้ข้อนี้ (ระดับใดก็ได้) null = ไม่เคยเปิด */
export function firstOpenedAttemptNo(records: readonly HintOpenRecord[], mission: MissionId, rowId: string): number | null {
  let first: number | null = null;
  for (const rec of records) {
    if (rec.mission === mission && rec.rowId === rowId && (first === null || rec.attemptNo < first)) first = rec.attemptNo;
  }
  return first;
}

// ───────── คะแนนหลังคูณ ─────────
/** ข้อที่เปิดคำใบ้ในครั้งที่ทำนี้ (รวมข้อที่ยังได้ 0 — ไม่มีอะไรให้หัก) */
export interface HintDeduction {
  rowId: string;
  part: ScoreRow["part"];
  level: HintLevel;
  /** ร้อยละที่หัก 15 / 30 / 50 */
  pct: number;
  maxPoints: number;
  /** คะแนนที่ได้ก่อนคูณ */
  earned: number;
  /** คะแนนที่เหลือหลังคูณ */
  remain: number;
  /** คะแนนที่ถูกหัก = earned − remain */
  deducted: number;
}

export interface HintedScore {
  /** ก่อนคูณ (ค่าเดียวกับที่เก็บ/ส่งออก Excel) */
  cognitiveRaw: number;
  proceduralRaw: number;
  /** คะแนนด่านก่อนคูณ = (cognitiveRaw + proceduralRaw) ÷ 2 */
  missionScoreRaw: number;
  /** หลังคูณ */
  cognitive: number;
  procedural: number;
  /** คะแนนด่าน 0-100 หลังคูณ ไม่ปัด (ใช้จัดอันดับ) */
  missionScore: number;
  /** ข้อที่เปิดคำใบ้และอยู่ในครั้งที่ทำนี้ เรียงตามตาราง */
  rows: HintDeduction[];
  /** คะแนนที่ถูกหักรวม (Cognitive + Procedural) */
  deductedTotal: number;
}

/**
 * คิดคะแนนหลังคูณจากผลของครั้งที่ทำ (ก่อนคูณ) + ระดับคำใบ้ที่ใช้กับครั้งนี้
 * จุดเริ่มคือ result.cognitive/procedural แล้วหักเฉพาะข้อที่เปิด (ข้อใน breakdown ที่มีระดับ) — ข้อที่ไม่เปิดไม่ถูกแตะ
 */
export function applyHints(
  result: Pick<AttemptResult, "cognitive" | "procedural" | "breakdown">,
  levels: HintLevels | null | undefined,
): HintedScore {
  const rows: HintDeduction[] = [];
  const cut = { cognitive: 0, procedural: 0 };
  for (const row of result.breakdown) {
    const level = hintLevelOf(levels, row.id);
    if (level === 0) continue;
    const remain = r6(row.awarded * hintMultiplier(level));
    const deducted = r6(row.awarded - remain);
    cut[row.part] += deducted;
    rows.push({ rowId: row.id, part: row.part, level, pct: hintDeductPct(level), maxPoints: row.maxPoints, earned: row.awarded, remain, deducted });
  }
  const cognitive = r6(result.cognitive - cut.cognitive);
  const procedural = r6(result.procedural - cut.procedural);
  return {
    cognitiveRaw: result.cognitive,
    proceduralRaw: result.procedural,
    missionScoreRaw: r6((result.cognitive + result.procedural) / MISSION_SCORE.partsDivisor),
    cognitive,
    procedural,
    missionScore: r6((cognitive + procedural) / MISSION_SCORE.partsDivisor),
    rows,
    deductedTotal: r6(cut.cognitive + cut.procedural),
  };
}

/**
 * คะแนนด่านของครั้งที่ทำหนึ่งครั้ง (หลังคูณ ไม่ปัด) — null เมื่อครั้งนั้นไม่มีผล (ทำใหม่ที่เกินขีด / ไม่เสร็จ)
 * ครั้งที่จบเป็น "ทำใหม่" ไม่มีคะแนนด่าน (ไม่มีความแม่นยำ ไม่ติดอันดับ) แต่คำใบ้ที่เปิดในครั้งนั้นยังสะสมไปครั้งถัดไป
 */
export function missionScoreOf(attempt: Attempt): number | null {
  if (attempt.status !== "completed" || !attempt.result) return null;
  return applyHints(attempt.result, attempt.hintLevels).missionScore;
}

/** ข้อความคะแนนด่านบนจอ: ทศนิยม 1 ตำแหน่งเมื่อมีเศษ (93.5) ไม่มีเศษเป็นจำนวนเต็ม (97) — ใช้ตอนแสดงเท่านั้น ห้ามปัดตอนจัดอันดับ */
export function formatMissionScore(x: number): string {
  if (!Number.isFinite(x)) return "0";
  const k = 10 ** MISSION_SCORE.displayDecimals;
  const rounded = Math.round((x + 1e-9) * k) / k;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(MISSION_SCORE.displayDecimals);
}

// ───────── ระบบเลือกข้อให้คำใบ้ ─────────
/** สถานะ ณ ตอนกดปุ่มคำใบ้: ผลคำนวณที่ส่งแล้ว/ที่ต่ออยู่ (ถ้ามี) + การกระทำในแล็บที่ทำไปแล้ว (ยังไม่จบ) */
export interface HintPickInput {
  mission: MissionId;
  /** ด่าน 1 ไม่มีการคำนวณ (null) ด่าน 2-4 ที่ยังต่อไม่เสร็จก็ส่งเท่าที่ต่อไว้ (ขั้นที่ขาด = ข้อที่ขาด) */
  calc: CalcSubmission | null;
  actions: readonly LabAction[];
  seed?: string | number;
}

const EPS = 1e-9;

/**
 * ทุกข้อที่ "ยังขาดหรือผิด" ณ ตอนนี้ ตามลำดับใน SCORING.md ของด่านนั้น
 * วิธีคิด: ให้คะแนนสถานะปัจจุบันเสมือนกดส่งผลตอนนี้ (ต่อ action "finish") แล้วเอาแถวที่ได้ไม่เต็ม
 * (ได้ 0 หรือครึ่งคะแนนก็ยังไม่ครบ) — ใช้ตัวให้คะแนนตัวเดียวกับผลจริง จึงไม่มีกติกาที่สองให้ขัดกัน
 */
export function lackingRowIds(input: HintPickInput): string[] {
  const scored = scoreAttempt({
    mission: input.mission,
    calc: input.calc,
    actions: [...(Array.isArray(input.actions) ? input.actions : []), { type: "finish" }],
    seed: input.seed,
  });
  if (!scored.result) return [];
  return scored.result.breakdown.filter((r) => r.awarded < r.maxPoints - EPS).map((r) => r.id);
}

/**
 * ข้อให้คะแนนข้อแรก (ตามลำดับใน SCORING.md ของด่านนั้น) ที่สถานะปัจจุบันยังขาดหรือผิด
 * null = ไม่มีข้อที่ขาด → "ตอนนี้ยังไม่มีคำใบ้ให้" ไม่หักคะแนน
 * ไม่ข้ามข้อที่เปิดครบ 3 ระดับแล้ว (ผู้เล่นเปิดซ้ำอ่านได้) และไม่เปิดเผยจำนวนข้อที่เหลือ — คืนข้อเดียว
 */
export function pickHintRowId(input: HintPickInput): string | null {
  return lackingRowIds(input)[0] ?? null;
}
