import type { MissionId } from "./types";

/**
 * นิยามด่าน 1-4 (หัวข้อ 5.1 ความเข้มข้นของสารละลาย) ส่วนที่ไม่ลับ
 * เฉลยอยู่ที่ missions-key.ts — ฝั่งเซิร์ฟเวอร์/mock เท่านั้น
 */

export type MissionKind = "percent-ppm" | "molarity" | "molality-molefrac" | "unit-conversion";

export interface ConceptQuestion {
  id: string;
  promptTh: string;
  options: ReadonlyArray<{ id: string; textTh: string }>;
}

export interface MissionDef {
  id: MissionId;
  titleTh: string;
  shortTitleTh: string;
  kind: MissionKind;
  /** ตัวละลาย */
  substance: string;
  /** หน่วยคำตอบที่แสดงบนหน้าผล */
  answerUnit: string;
  /** ค่าเป้าหมายที่ใช้คิดความแม่นยำ */
  accuracyTarget: { kind: "mass-g" | "concentration-mol-l" | "concentration-mol-kg"; value: number };
  /** ปริมาตรหรือมวลอ้างอิงของสารละลาย (ใช้ใน X-ray และสรุปผล) */
  targetVolumeMl: number;
  /** มวลต่อโมลของตัวละลาย g/mol (ถ้ามี) */
  molarMassGPerMol?: number;
  /** ความหนาแน่นของสารละลาย g/mL (ด่าน 4) */
  densityGPerMl?: number;
  /** คำถามส่วนที่ 1: ความเข้าใจแนวคิด (Cognitive 100 คะแนน) */
  conceptQuestions: readonly ConceptQuestion[];
}

const mission1: MissionDef = {
  id: 1,
  titleTh: "ร้อยละ (%w/w) และส่วนในล้านส่วน (ppm)",
  shortTitleTh: "ด่าน 1 ร้อยละ & ppm",
  kind: "percent-ppm",
  substance: "sucrose",
  answerUnit: "g",
  accuracyTarget: { kind: "mass-g", value: 50 },
  targetVolumeMl: 250,
  conceptQuestions: [
    {
      id: "s1.solute",
      promptTh: "ละลายน้ำตาลซูโครส 40 g ในน้ำ 160 g สารใดเป็นตัวละลาย และมวลของสารละลายเป็นเท่าใด",
      options: [
        { id: "sucrose-200", textTh: "ตัวละลายคือซูโครส และมวลสารละลายเท่ากับ 200 g" },
        { id: "sucrose-160", textTh: "ตัวละลายคือซูโครส และมวลสารละลายเท่ากับ 160 g" },
        { id: "water-200", textTh: "ตัวละลายคือน้ำ และมวลสารละลายเท่ากับ 200 g" },
        { id: "sucrose-120", textTh: "ตัวละลายคือซูโครส และมวลสารละลายเท่ากับ 120 g" },
      ],
    },
    {
      id: "s1.meaning",
      promptTh: "สารละลายซูโครสเข้มข้น 20 %w/w มีความหมายว่าอย่างไร",
      options: [
        { id: "20g-in-100g-sol", textTh: "ในสารละลาย 100 g มีซูโครสละลายอยู่ 20 g" },
        { id: "20g-in-100g-water", textTh: "ในน้ำบริสุทธิ์ 100 g มีซูโครสละลายอยู่ 20 g" },
        { id: "20g-in-100ml-sol", textTh: "ในสารละลาย 100 mL มีซูโครสละลายอยู่ 20 g" },
        { id: "20ml-in-100ml-sol", textTh: "ในสารละลาย 100 mL มีซูโครสละลายอยู่ 20 mL" },
      ],
    },
    {
      id: "s1.ppm",
      promptTh: "ตรวจพบสารตะกั่ว 4 mg ในน้ำตัวอย่าง 2 kg น้ำตัวอย่างนี้มีความเข้มข้นกี่ ppm (1 ppm = 1 mg/kg)",
      options: [
        { id: "2-ppm", textTh: "2 ppm" },
        { id: "0.5-ppm", textTh: "0.5 ppm" },
        { id: "8-ppm", textTh: "8 ppm" },
        { id: "2000-ppm", textTh: "2,000 ppm" },
      ],
    },
  ],
};

const mission2: MissionDef = {
  id: 2,
  titleTh: "โมลาริตี (M, mol/L)",
  shortTitleTh: "ด่าน 2 โมลาริตี (M)",
  kind: "molarity",
  substance: "NaOH",
  answerUnit: "mol/L",
  accuracyTarget: { kind: "concentration-mol-l", value: 0.5 },
  targetVolumeMl: 400,
  molarMassGPerMol: 40.0,
  conceptQuestions: [
    {
      id: "s2.meaning",
      promptTh: "สารละลายโซเดียมไฮดรอกไซด์ (NaOH) เข้มข้น 0.50 mol/L (0.50 M) มีความหมายว่าอย่างไร",
      options: [
        { id: "0.5mol-in-1L-sol", textTh: "ในสารละลาย 1 L (1000 mL) มี NaOH ละลายอยู่ 0.50 mol" },
        { id: "0.5mol-in-1L-water", textTh: "ในน้ำบริสุทธิ์ 1 L มี NaOH ละลายอยู่ 0.50 mol" },
        { id: "0.5mol-in-1kg-water", textTh: "ในตัวทำละลาย 1 kg มี NaOH ละลายอยู่ 0.50 mol" },
        { id: "0.5g-in-1L-sol", textTh: "ในสารละลาย 1 L มี NaOH ละลายอยู่ 0.50 g" },
      ],
    },
    {
      id: "s2.mm",
      promptTh: "มวลต่อโมลของโซเดียมไฮดรอกไซด์ (NaOH) มีค่าเท่าใด (กำหนดมวลอะตอม Na = 23, O = 16, H = 1)",
      options: [
        { id: "40", textTh: "40.0 g/mol" },
        { id: "39", textTh: "39.0 g/mol" },
        { id: "24", textTh: "24.0 g/mol" },
        { id: "56", textTh: "56.0 g/mol" },
      ],
    },
  ],
};

const mission3: MissionDef = {
  id: 3,
  titleTh: "โมแลลิตี (m, mol/kg) และเศษส่วนโมล (X)",
  shortTitleTh: "ด่าน 3 โมแลล & เศษส่วนโมล",
  kind: "molality-molefrac",
  substance: "C6H12O6",
  answerUnit: "mol/kg",
  accuracyTarget: { kind: "concentration-mol-kg", value: 0.4 },
  targetVolumeMl: 500,
  molarMassGPerMol: 180.0,
  conceptQuestions: [
    {
      id: "s3.solvent",
      promptTh: "ความแตกต่างสำคัญระหว่างโมแลลิตี (m) กับโมลาริตี (M) คือข้อใด",
      options: [
        { id: "kg-solvent", textTh: "โมแลลิตีเทียบต่อมวลตัวทำละลาย 1 kg ส่วนโมลาริตีเทียบต่อปริมาตรสารละลาย 1 L" },
        { id: "kg-solution", textTh: "โมแลลิตีเทียบต่อมวลสารละลาย 1 kg ส่วนโมลาริตีเทียบต่อปริมาตรสารละลาย 1 L" },
        { id: "l-solvent", textTh: "โมแลลิตีเทียบต่อปริมาตรตัวทำละลาย 1 L ส่วนโมลาริตีเทียบต่อปริมาตรสารละลาย 1 L" },
        { id: "same-denom", textTh: "ทั้งสองหน่วยใช้ตัวหารเหมือนกัน ต่างกันเฉพาะสัญลักษณ์" },
      ],
    },
    {
      id: "s3.molefrac",
      promptTh: "สารละลายประกอบด้วยเอทานอล 1 mol และน้ำ 4 mol เศษส่วนโมลของเอทานอล (X) และผลรวมเศษส่วนโมลทุกสารเป็นเท่าใด",
      options: [
        { id: "0.20-sum1", textTh: "X ของเอทานอล = 0.20 และผลรวมเศษส่วนโมลทุกสารเท่ากับ 1" },
        { id: "0.25-sum1", textTh: "X ของเอทานอล = 0.25 และผลรวมเศษส่วนโมลทุกสารเท่ากับ 1" },
        { id: "0.20-sum100", textTh: "X ของเอทานอล = 0.20 และผลรวมเศษส่วนโมลทุกสารเท่ากับ 100" },
        { id: "0.80-sum1", textTh: "X ของเอทานอล = 0.80 และผลรวมเศษส่วนโมลทุกสารเท่ากับ 1" },
      ],
    },
    {
      id: "s3.moles",
      promptTh: "กลูโคส (C6H12O6 มวลต่อโมล 180 g/mol) จำนวน 36 g คิดเป็นกี่โมล",
      options: [
        { id: "0.20", textTh: "0.20 mol" },
        { id: "0.50", textTh: "0.50 mol" },
        { id: "2.0", textTh: "2.0 mol" },
        { id: "5.0", textTh: "5.0 mol" },
      ],
    },
  ],
};

const mission4: MissionDef = {
  id: 4,
  titleTh: "การเปลี่ยนหน่วยความเข้มข้น (ใช้ความหนาแน่น)",
  shortTitleTh: "ด่าน 4 เปลี่ยนหน่วยความเข้มข้น",
  kind: "unit-conversion",
  substance: "HNO3",
  answerUnit: "mol/L",
  accuracyTarget: { kind: "concentration-mol-l", value: 2.4 },
  targetVolumeMl: 100,
  molarMassGPerMol: 63.0,
  densityGPerMl: 1.2,
  conceptQuestions: [
    {
      id: "s4.interpret",
      promptTh: "สารละลายกรดไนตริก (HNO3) เข้มข้น 12.6 %w/w เขียนเป็นแฟกเตอร์ตั้งต้นได้อย่างไร",
      options: [
        { id: "12.6g-100g-sol", textTh: "12.6 g HNO3 / 100 g สารละลาย" },
        { id: "12.6g-100g-water", textTh: "12.6 g HNO3 / 100 g น้ำ" },
        { id: "12.6g-100ml-sol", textTh: "12.6 g HNO3 / 100 mL สารละลาย" },
        { id: "12.6mol-100g-sol", textTh: "12.6 mol HNO3 / 100 g สารละลาย" },
      ],
    },
    {
      id: "s4.density",
      promptTh: "เหตุใดการเปลี่ยนหน่วยจาก %w/w เป็นโมลาริตี (mol/L) จึงต้องใช้ความหนาแน่นของสารละลาย (1.20 g/mL)",
      options: [
        { id: "mass-to-vol", textTh: "เพื่อเปลี่ยนมวลของสารละลาย (g sol) เป็นปริมาตรของสารละลาย (mL sol)" },
        { id: "mass-to-mol", textTh: "เพื่อเปลี่ยนมวลของตัวละลาย (g HNO3) เป็นจำนวนโมล (mol)" },
        { id: "g-to-kg", textTh: "เพื่อเปลี่ยนมวลของตัวทำละลายจากกรัมเป็นกิโลกรัม" },
        { id: "find-bp", textTh: "เพื่อหาจุดเดือดของสารละลาย" },
      ],
    },
  ],
};

export const MISSIONS: Record<MissionId, MissionDef> = { 1: mission1, 2: mission2, 3: mission3, 4: mission4 };

export function getMission(id: MissionId): MissionDef {
  return MISSIONS[id];
}
