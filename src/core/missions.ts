import type { FactorBlock, MissionId } from "./types";
import { givenBlock, qty, ratioBlock } from "./factor-label";
import type { ChainSpec } from "./factor-label";
import { ACCEPTED_ANSWERS, STAGE4_SPLIT_VOLUME_ML } from "./scoring-config";

/**
 * นิยามด่าน 1-4 (ข้อมูลเคมีจากคู่มือครู สสวท. เคมี เล่ม 2 หน้า 62, 76-81 และ docs/SCORING.md ข้อ 2-5)
 * ค่าที่เป็นคะแนน/ความคลาดเคลื่อนอยู่ใน scoring-config.ts ไม่ใช่ที่นี่
 */

export type MissionKind = "instrument" | "solid-prep" | "dilution";

export interface CalcStepSpec {
  id: "mass" | "moles" | "volume";
  labelTh: string;
  /** หน่วยของคำตอบที่ผู้เล่นกรอก (ใช้แสดง) */
  answerUnit: "g" | "mol" | "mL";
  spec: ChainSpec;
  /** ค่าในตารางที่รับ (SCORING.md ข้อ 3-5) */
  acceptedAnswers: readonly number[];
  /** ค่าจริงไม่ปัด */
  exact: number;
  /** chain เฉลยตามคู่มือ */
  referenceChain: FactorBlock[];
}

export interface MissionDef {
  id: MissionId;
  titleTh: string;
  kind: MissionKind;
  /** ตัวละลาย */
  substance: string;
  /** ค่าเป้าหมายที่ใช้คิดความแม่นยำ: ด่าน 1 = ปริมาตร mL, ด่าน 2-4 = ความเข้มข้น mol/L */
  accuracyTarget: { kind: "volume-ml" | "concentration-mol-l"; value: number };
  /** ปริมาตรที่ต้องตวง (ด่าน 1) หรือปริมาตรสุดท้ายในขวดกำหนดปริมาตร (ด่าน 2-4) mL */
  targetVolumeMl: number;
  /** ปริมาตรที่ต้องแบ่งใช้ (ด่าน 4 = 75 mL) */
  usableVolumeMl?: number;
  /** ขีดของบีกเกอร์ถ้าผู้เล่นใช้บีกเกอร์เป็นภาชนะสุดท้าย (Q10) */
  beakerMarkMl: number;
  /** ความเข้มข้นสารตั้งต้นที่ปิเปตต์ (ด่าน 3 = 0.4001, ด่าน 4 = 0.050) mol/L */
  stockConcentrationMolL?: number;
  /** มวลต่อโมลของตัวละลายที่ชั่ง (ด่าน 2) g/mol */
  molarMassGPerMol?: number;
  /** ขั้นการคำนวณใน Factor-Label Builder (ด่าน 1 = ไม่มี) */
  calcSteps: CalcStepSpec[];
  /** ข้อความหมายเหตุประกอบเฉลย (ด่าน 4 ตามคู่มือหน้า 80) */
  solutionNoteTh?: string;
}

const NACL = "NaCl";
const KMNO4 = "KMnO4";
const SOL = "sol";

/** ด่าน 2: 0.40 mol/L × 100 mL × 58.44 g/mol ÷ 1000 = 2.3376 g (คู่มือปัดเป็น 2.3 g) */
const STAGE2_MASS_EXACT = 0.4 * (100 / 1000) * 58.44;
/** ด่าน 3: 0.0040 mol ÷ 0.4001 mol/L = 9.9975 mL (คู่มือปัดเป็น 10 mL) */
const STAGE3_VOLUME_EXACT = (0.04 * (100 / 1000)) / 0.4001 * 1000;

const mission1: MissionDef = {
  id: 1,
  titleTh: "เลือกอุปกรณ์วัดปริมาตร",
  kind: "instrument",
  substance: NACL,
  accuracyTarget: { kind: "volume-ml", value: 10.0 },
  targetVolumeMl: 10.0,
  beakerMarkMl: 10.0,
  calcSteps: [],
};

const mission2: MissionDef = {
  id: 2,
  titleTh: "เตรียม NaCl 0.40 mol/L 100 mL จากผลึก",
  kind: "solid-prep",
  substance: NACL,
  accuracyTarget: { kind: "concentration-mol-l", value: 0.4 },
  targetVolumeMl: 100,
  beakerMarkMl: 100,
  molarMassGPerMol: 58.44,
  calcSteps: [
    {
      id: "mass",
      labelTh: "มวล NaCl ที่ต้องชั่ง",
      answerUnit: "g",
      spec: {
        targetUnitKey: `g ${NACL}`,
        exactProduct: STAGE2_MASS_EXACT,
        substance: NACL,
        molarMassGPerMol: 58.44,
        concentrationMolPerL: 0.4,
      },
      acceptedAnswers: ACCEPTED_ANSWERS.stage2MassG,
      exact: STAGE2_MASS_EXACT,
      // คู่มือหน้า 78: 0.40 mol NaCl/1 L sol × 100 mL sol × 58.44 g NaCl/1 mol NaCl × 1 L sol/1000 mL sol
      referenceChain: [
        ratioBlock(qty(0.4, "mol", NACL), qty(1, "L", SOL)),
        givenBlock(qty(100, "mL", SOL)),
        ratioBlock(qty(58.44, "g", NACL), qty(1, "mol", NACL)),
        ratioBlock(qty(1, "L", SOL), qty(1000, "mL", SOL)),
      ],
    },
  ],
};

const mission3: MissionDef = {
  id: 3,
  titleTh: "เจือจาง NaCl 0.4001 mol/L เป็น 0.040 mol/L 100 mL",
  kind: "dilution",
  substance: NACL,
  accuracyTarget: { kind: "concentration-mol-l", value: 0.04 },
  targetVolumeMl: 100,
  beakerMarkMl: 100,
  stockConcentrationMolL: 0.4001,
  calcSteps: [
    {
      id: "moles",
      labelTh: "จำนวนโมล NaCl ที่ต้องการ",
      answerUnit: "mol",
      spec: { targetUnitKey: `mol ${NACL}`, exactProduct: 0.004, substance: NACL, concentrationMolPerL: 0.04 },
      acceptedAnswers: ACCEPTED_ANSWERS.stage3Moles,
      exact: 0.004,
      // คู่มือหน้า 79: 0.040 mol NaCl/1000 mL sol × 100 mL sol = 0.0040 mol
      referenceChain: [
        ratioBlock(qty(0.04, "mol", NACL), qty(1000, "mL", SOL)),
        givenBlock(qty(100, "mL", SOL)),
      ],
    },
    {
      id: "volume",
      labelTh: "ปริมาตรสารละลายเข้มข้นที่ต้องปิเปตต์",
      answerUnit: "mL",
      spec: {
        targetUnitKey: `mL ${SOL}`,
        exactProduct: STAGE3_VOLUME_EXACT,
        substance: NACL,
        concentrationMolPerL: 0.4001,
      },
      acceptedAnswers: ACCEPTED_ANSWERS.stage3VolumeMl,
      exact: STAGE3_VOLUME_EXACT,
      // คู่มือหน้า 79: 0.0040 mol NaCl × 1000 mL sol/0.4001 mol NaCl = 10 mL
      referenceChain: [
        givenBlock(qty(0.004, "mol", NACL)),
        ratioBlock(qty(1000, "mL", SOL), qty(0.4001, "mol", NACL)),
      ],
    },
  ],
};

const mission4: MissionDef = {
  id: 4,
  titleTh: "เตรียม KMnO4 0.003 mol/L 75 mL จาก 0.050 mol/L",
  kind: "dilution",
  substance: KMNO4,
  accuracyTarget: { kind: "concentration-mol-l", value: 0.003 },
  // ไม่มีขวด 75 mL จึงเตรียม 100 mL แล้วแบ่งใช้ 75 mL (คู่มือหน้า 81)
  targetVolumeMl: 100,
  usableVolumeMl: STAGE4_SPLIT_VOLUME_ML,
  beakerMarkMl: STAGE4_SPLIT_VOLUME_ML,
  stockConcentrationMolL: 0.05,
  calcSteps: [
    {
      id: "moles",
      labelTh: "จำนวนโมล KMnO4 ที่ต้องการในสารละลาย 100 mL",
      answerUnit: "mol",
      spec: { targetUnitKey: `mol ${KMNO4}`, exactProduct: 3e-4, substance: KMNO4, concentrationMolPerL: 0.003 },
      acceptedAnswers: ACCEPTED_ANSWERS.stage4Moles,
      exact: 3e-4,
      // คู่มือหน้า 81: 0.003 mol KMnO4/1000 mL sol × 100 mL sol = 3 × 10⁻⁴ mol
      referenceChain: [
        ratioBlock(qty(0.003, "mol", KMNO4), qty(1000, "mL", SOL)),
        givenBlock(qty(100, "mL", SOL)),
      ],
    },
    {
      id: "volume",
      labelTh: "ปริมาตรสารละลาย KMnO4 0.050 mol/L ที่ต้องปิเปตต์",
      answerUnit: "mL",
      spec: { targetUnitKey: `mL ${SOL}`, exactProduct: 6, substance: KMNO4, concentrationMolPerL: 0.05 },
      acceptedAnswers: ACCEPTED_ANSWERS.stage4VolumeMl,
      exact: 6,
      // คู่มือหน้า 81: 3 × 10⁻⁴ mol KMnO4 × 1000 mL sol/0.050 mol KMnO4 = 6 mL
      referenceChain: [
        givenBlock(qty(3e-4, "mol", KMNO4)),
        ratioBlock(qty(1000, "mL", SOL), qty(0.05, "mol", KMNO4)),
      ],
    },
  ],
  solutionNoteTh:
    "โจทย์นี้ใช้ฝึกคำนวณเท่านั้น ในทางปฏิบัติเตรียม KMnO4 ให้เข้มข้นตามต้องการไม่ได้ เพราะเป็นสารไม่บริสุทธิ์ (คู่มือครู สสวท. เคมี เล่ม 2 หน้า 81)",
};

export const MISSIONS: Record<MissionId, MissionDef> = { 1: mission1, 2: mission2, 3: mission3, 4: mission4 };

export function getMission(id: MissionId): MissionDef {
  return MISSIONS[id];
}

/** ขวดกำหนดปริมาตรหรือบีกเกอร์ที่เลือกเป็นภาชนะสุดท้าย */
export const VESSELS = {
  beaker: { kind: "beaker" as const, capacityMl: null },
  "volumetric-50": { kind: "volumetric" as const, capacityMl: 50 },
  "volumetric-100": { kind: "volumetric" as const, capacityMl: 100 },
  "volumetric-250": { kind: "volumetric" as const, capacityMl: 250 },
};

/** ภาชนะที่ถูกต้องของด่าน 2-4 = ขวดกำหนดปริมาตร 100 mL */
export const CORRECT_VESSEL = "volumetric-100" as const;

/** ผลเฉลยของด่าน (ใช้เปิดหลังครูปิดด่าน): chain เฉลยแต่ละขั้น ค่าที่คู่มือปัด และหมายเหตุ */
export function referenceSolution(id: MissionId) {
  const m = MISSIONS[id];
  return {
    mission: id,
    titleTh: m.titleTh,
    steps: m.calcSteps.map((s) => ({
      id: s.id,
      labelTh: s.labelTh,
      chain: s.referenceChain,
      exact: s.exact,
      accepted: s.acceptedAnswers,
      answerUnit: s.answerUnit,
    })),
    noteTh: m.solutionNoteTh ?? null,
  };
}
