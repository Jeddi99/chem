import type { FactorBlock, MissionId } from "./types";
import { givenBlock, qty, ratioBlock } from "./factor-label";
import type { ChainSpec } from "./factor-label";
import { getMission } from "./missions";

/**
 * เฉลยของด่าน 1-4 (หัวข้อ 5.1 ความเข้มข้นของสารละลาย) — เนื้อหาลับ
 * นำเข้าได้เฉพาะโค้ดฝั่งเซิร์ฟเวอร์ (scoring.ts → PgStore) และ mock store เท่านั้น
 */

/** เฉลยข้อคำถามแนวคิด (Cognitive) แต่ละข้อ */
export const CONCEPT_KEYS: Readonly<Record<string, string>> = {
  // ด่าน 1
  "s1.solute": "sucrose-200",
  "s1.meaning": "20g-in-100g-sol",
  "s1.ppm": "2-ppm",
  // ด่าน 2
  "s2.meaning": "0.5mol-in-1L-sol",
  "s2.mm": "40",
  // ด่าน 3
  "s3.solvent": "kg-solvent",
  "s3.molefrac": "0.20-sum1",
  "s3.moles": "0.20",
  // ด่าน 4
  "s4.interpret": "12.6g-100g-sol",
  "s4.density": "mass-to-vol",
};

export const ACCEPTED_ANSWERS = {
  stage1MassG: [50, 50.0],
  stage2Molarity: [0.5, 0.50, 0.500],
  stage3Molality: [0.4, 0.40, 0.400],
  stage4Molarity: [2.4, 2.40],
} as const;

export interface CalcStepSpec {
  id: "mass" | "molarity" | "molality" | "conversion";
  labelTh: string;
  answerUnit: string;
  spec: ChainSpec;
  acceptedAnswers: readonly number[];
  exact: number;
  referenceChain: FactorBlock[];
}

export interface MissionKey {
  id: MissionId;
  calcSteps: CalcStepSpec[];
  solutionNoteTh?: string;
}

const SUCROSE = "sucrose";
const NAOH = "NaOH";
const GLUCOSE = "C6H12O6";
const HNO3 = "HNO3";
const H2O = "H2O";
const SOL = "sol";

const key1: MissionKey = {
  id: 1,
  calcSteps: [
    {
      id: "mass",
      labelTh: "มวลซูโครสในสารละลาย 20 %w/w จำนวน 250 g",
      answerUnit: "g",
      spec: {
        targetUnitKey: `g ${SUCROSE}`,
        exactProduct: 50,
        substance: SUCROSE,
      },
      acceptedAnswers: ACCEPTED_ANSWERS.stage1MassG,
      exact: 50,
      referenceChain: [
        ratioBlock(qty(20, "g", SUCROSE), qty(100, "g", SOL)),
        givenBlock(qty(250, "g", SOL)),
      ],
    },
  ],
  solutionNoteTh: "หน่วย %w/w เทียบมวลตัวละลายต่อมวลสารละลาย 100 g (ไม่ใช่ต่อตัวทำละลาย 100 g) ส่วน 1 ppm = 1 mg/kg",
};

const key2: MissionKey = {
  id: 2,
  calcSteps: [
    {
      id: "molarity",
      labelTh: "ความเข้มข้นของสารละลาย NaOH ในหน่วยโมลาริตี (mol/L)",
      answerUnit: "mol/L",
      spec: {
        targetUnitKey: `mol ${NAOH} / L ${SOL}`,
        exactProduct: 0.5,
        substance: NAOH,
        molarMassGPerMol: 40.0,
      },
      acceptedAnswers: ACCEPTED_ANSWERS.stage2Molarity,
      exact: 0.5,
      referenceChain: [
        ratioBlock(qty(8.0, "g", NAOH), qty(400, "mL", SOL)),
        ratioBlock(qty(1, "mol", NAOH), qty(40.0, "g", NAOH)),
        ratioBlock(qty(1000, "mL", SOL), qty(1, "L", SOL)),
      ],
    },
  ],
  solutionNoteTh: "โมลาริตี (M) คือจำนวนโมลตัวละลายต่อปริมาตรสารละลาย 1 ลิตร (1000 mL) ต้องเปลี่ยน mL เป็น L เสมอ",
};

const key3: MissionKey = {
  id: 3,
  calcSteps: [
    {
      id: "molality",
      labelTh: "ความเข้มข้นของสารละลายกลูโคสในหน่วยโมแลลิตี (mol/kg)",
      answerUnit: "mol/kg",
      spec: {
        targetUnitKey: `mol ${GLUCOSE} / kg ${H2O}`,
        exactProduct: 0.4,
        substance: GLUCOSE,
        molarMassGPerMol: 180.0,
      },
      acceptedAnswers: ACCEPTED_ANSWERS.stage3Molality,
      exact: 0.4,
      referenceChain: [
        ratioBlock(qty(36, "g", GLUCOSE), qty(500, "g", H2O)),
        ratioBlock(qty(1, "mol", GLUCOSE), qty(180.0, "g", GLUCOSE)),
        ratioBlock(qty(1000, "g", H2O), qty(1, "kg", H2O)),
      ],
    },
  ],
  solutionNoteTh: "โมแลลิตี (m) เทียบจำนวนโมลตัวละลายต่อมวลตัวทำละลาย 1 kg จึงไม่ขึ้นกับอุณหภูมิ ต่างจากโมลาริตีที่ใช้ปริมาตรสารละลาย",
};

const key4: MissionKey = {
  id: 4,
  calcSteps: [
    {
      id: "conversion",
      labelTh: "ความเข้มข้นของกรดไนตริก 12.6 %w/w (d = 1.20 g/mL) ในหน่วย mol/L",
      answerUnit: "mol/L",
      spec: {
        targetUnitKey: `mol ${HNO3} / L ${SOL}`,
        exactProduct: 2.4,
        substance: HNO3,
        molarMassGPerMol: 63.0,
        densityGPerMl: 1.2,
      },
      acceptedAnswers: ACCEPTED_ANSWERS.stage4Molarity,
      exact: 2.4,
      referenceChain: [
        ratioBlock(qty(12.6, "g", HNO3), qty(100, "g", SOL)),
        ratioBlock(qty(1, "mol", HNO3), qty(63.0, "g", HNO3)),
        ratioBlock(qty(1.2, "g", SOL), qty(1, "mL", SOL)),
        ratioBlock(qty(1000, "mL", SOL), qty(1, "L", SOL)),
      ],
    },
  ],
  solutionNoteTh: "เมื่อต้องการเปลี่ยนจากหน่วยมวล (%w/w) เป็นหน่วยปริมาตร (mol/L) ต้องใช้ความหนาแน่นของสารละลายเป็นตัวเชื่อม g sol ↔ mL sol",
};

export const MISSION_KEYS: Record<MissionId, MissionKey> = { 1: key1, 2: key2, 3: key3, 4: key4 };

export function getMissionKey(id: MissionId): MissionKey {
  return MISSION_KEYS[id];
}

export function referenceSolution(id: MissionId) {
  const k = MISSION_KEYS[id];
  return {
    mission: id,
    titleTh: getMission(id).titleTh,
    steps: k.calcSteps.map((s) => ({
      id: s.id,
      labelTh: s.labelTh,
      chain: s.referenceChain,
      exact: s.exact,
      accepted: s.acceptedAnswers,
      answerUnit: s.answerUnit,
    })),
    noteTh: k.solutionNoteTh ?? null,
  };
}
