/**
 * ค่าคงที่ทั้งหมดของการให้คะแนน (หัวข้อ 5.1 ความเข้มข้นของสารละลาย) — ไฟล์เดียว
 * แต่ละด่านมี Cognitive = 100 คะแนน (แนวคิด/วิเคราะห์โจทย์) และ Procedural = 100 คะแนน (ต่อบล็อกแฟกเตอร์ + คำตอบ)
 */
import type { ErrorCode, MissionId } from "./types";

export const ACCURACY_MAX_PCT = 100;
export const ACCURACY_MIN_PCT = 0;
export const HALF_CREDIT_FRACTION = 0.5;

export interface ScoreRowDef {
  id: string;
  part: "cognitive" | "procedural";
  points: number;
  codes: ErrorCode[];
}

export const SCORE_TABLE: Record<MissionId, ScoreRowDef[]> = {
  // ── ด่าน 1: ร้อยละ (%w/w) และส่วนในล้านส่วน (ppm) ──
  1: [
    { id: "s1.solute", part: "cognitive", points: 30, codes: ["C-SOLUTE"] },
    { id: "s1.meaning", part: "cognitive", points: 35, codes: ["C-MEANING"] },
    { id: "s1.ppm", part: "cognitive", points: 35, codes: ["C-PPM"] },
    { id: "s1.factors", part: "procedural", points: 60, codes: ["E-FACTOR", "E-UNIT"] },
    { id: "s1.answer", part: "procedural", points: 40, codes: ["P-ANSWER"] },
  ],
  // ── ด่าน 2: โมลาริตี (M, mol/L) ──
  2: [
    { id: "s2.meaning", part: "cognitive", points: 50, codes: ["C-MEANING"] },
    { id: "s2.mm", part: "cognitive", points: 50, codes: ["C-MM"] },
    { id: "s2.factors", part: "procedural", points: 60, codes: ["E-FACTOR", "E-UNIT", "E-MM"] },
    { id: "s2.answer", part: "procedural", points: 40, codes: ["P-ANSWER"] },
  ],
  // ── ด่าน 3: โมแลลิตี (m, mol/kg) และเศษส่วนโมล (X) ──
  3: [
    { id: "s3.solvent", part: "cognitive", points: 35, codes: ["C-SOLVENT"] },
    { id: "s3.molefrac", part: "cognitive", points: 35, codes: ["C-MOLEFRAC"] },
    { id: "s3.moles", part: "cognitive", points: 30, codes: ["C-MOL"] },
    { id: "s3.factors", part: "procedural", points: 60, codes: ["E-FACTOR", "E-UNIT", "E-MM"] },
    { id: "s3.answer", part: "procedural", points: 40, codes: ["P-ANSWER"] },
  ],
  // ── ด่าน 4: การเปลี่ยนหน่วยความเข้มข้น (ใช้ความหนาแน่น) ──
  4: [
    { id: "s4.interpret", part: "cognitive", points: 50, codes: ["C-MEANING"] },
    { id: "s4.density", part: "cognitive", points: 50, codes: ["C-DENSITY"] },
    { id: "s4.factors", part: "procedural", points: 60, codes: ["E-FACTOR", "E-UNIT", "E-MM", "E-DENSITY"] },
    { id: "s4.answer", part: "procedural", points: 40, codes: ["P-ANSWER"] },
  ],
};

export const TOLERANCE = {
  floatEpsilon: 1e-9,
} as const;

export interface RemedialAdviceDef {
  codes: ErrorCode[];
  advice: string;
}

export const REMEDIAL_ADVICE: RemedialAdviceDef[] = [
  { codes: ["C-SOLUTE"], advice: "ทบทวนการระบุตัวละลาย-ตัวทำละลาย และย้ำว่า มวลสารละลาย = มวลตัวละลาย + มวลตัวทำละลาย" },
  { codes: ["C-MEANING"], advice: "ทบทวนความหมายของหน่วยความเข้มข้นแต่ละชนิด (%w/w, mol/L) ว่าเทียบต่อสารละลาย 100 g หรือ 1 L" },
  { codes: ["C-PPM"], advice: "ทบทวนความสัมพันธ์ของหน่วย ppm (1 ppm = 1 mg/kg หรือ 1 ส่วนในล้านส่วนของสารละลาย)" },
  { codes: ["C-MM", "E-MM"], advice: "ทบทวนการหามวลต่อโมล (g/mol) จากสูตรเคมีและมวลอะตอมของธาตุองค์ประกอบ" },
  { codes: ["C-SOLVENT"], advice: "เน้นความแตกต่างระหว่างโมแลลิตี (mol/kg ตัวทำละลาย) กับโมลาริตี (mol/L สารละลาย)" },
  { codes: ["C-MOLEFRAC"], advice: "ทบทวนสูตรเศษส่วนโมล X = โมลของสารนั้น ÷ โมลรวมทุกสาร และผลรวมเศษส่วนโมลทุกสารเท่ากับ 1" },
  { codes: ["C-MOL"], advice: "ทบทวนการเปลี่ยนมวล (g) เป็นจำนวนโมล (mol) โดยหารด้วยมวลต่อโมล" },
  { codes: ["C-DENSITY", "E-DENSITY"], advice: "ทบทวนบทบาทของความหนาแน่น (g/mL) ในการเปลี่ยนระหว่างมวลกับปริมาตรของสารละลาย" },
  { codes: ["E-FACTOR", "E-UNIT"], advice: "ฝึกตั้งแฟกเตอร์เปลี่ยนหน่วยโดยเขียนชื่อสารและหน่วยกำกับทุกพจน์ (รวม mL↔L และ g↔kg) จนหน่วยตัดกันเหลือหน่วยที่ต้องการ" },
  { codes: ["P-ANSWER"], advice: "ให้นักเรียนตรวจสอบลำดับการคูณ-หารและการปัดเลขนัยสำคัญจากผลคูณของแฟกเตอร์อีกครั้ง" },
];

export const RANKING = {
  accuracyTieDigits: 6,
  scoreTieDigits: 6,
} as const;

export const HINT = {
  maxLevel: 3,
  multiplier: { 1: 0.85, 2: 0.7, 3: 0.5 },
  deductPct: { 1: 15, 2: 30, 3: 50 },
} as const;

export const MISSION_SCORE = {
  partsDivisor: 2,
  max: 100,
  overallMax: 400,
  floatDigits: 6,
  displayDecimals: 1,
} as const;

export const EXPORT = {
  accuracyDecimals: 4,
  valueSigFigs: 6,
} as const;

export const ASSUMPTION = {
  acceptRoundingsOfExact: true,
  acceptMinSigFigs: 2,
  acceptMaxSigFigs: 7,
  factor: {
    molarMassAbsTol: 0.05,
    valueRelTol: 1e-3,
    productRelTol: 1e-6,
  },
} as const;

export function maxPointsOf(mission: MissionId, part: "cognitive" | "procedural"): number {
  return SCORE_TABLE[mission].filter((r) => r.part === part).reduce((s, r) => s + r.points, 0);
}
