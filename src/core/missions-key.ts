import type { FactorBlock, MissionId } from "./types";
import { givenBlock, qty, ratioBlock } from "./factor-label";
import type { ChainSpec } from "./factor-label";
import { getMission } from "./missions";

/**
 * เฉลยของด่าน 1-4 — เนื้อหาลับ: ค่าคำตอบที่รับ, ค่าจริงไม่ปัด, chain เฉลย, หมายเหตุเฉลย, เหตุผลที่ถูกของด่าน 1
 * นำเข้าได้เฉพาะโค้ดฝั่งเซิร์ฟเวอร์ (scoring.ts → PgStore) และ mock store เท่านั้น — ห้ามให้โค้ดหน้าจอ/บันเดิลฝั่ง client นำเข้า
 * (ตรวจด้วย `npm run check:secrets` หลัง build โหมด Supabase) ข้อมูลที่ไม่ลับของด่าน (ชื่อ ปริมาตร ความเข้มข้นที่โจทย์ให้) อยู่ที่ missions.ts
 * ข้อมูลเคมีจากคู่มือครู สสวท. เคมี เล่ม 2 หน้า 62, 76-81 และ docs/SCORING.md ข้อ 2-5
 */

// ═════════════════════════════════════════════════════════════════════
// ข้อ 2 ด่าน 1: เหตุผลที่ถูก
// ═════════════════════════════════════════════════════════════════════
/** ข้อ 2: เหตุผลถูก = "ปิเปตต์มีขีดบอกปริมาตรละเอียด บีกเกอร์บอกปริมาตรโดยประมาณ" */
export const STAGE1_CORRECT_REASON_ID = "fine-graduation";

// ═════════════════════════════════════════════════════════════════════
// ข้อ 3-5 คำตอบที่รับ
// ═════════════════════════════════════════════════════════════════════
export const ACCEPTED_ANSWERS = {
  /** ข้อ 3: "คำตอบ 2.3 g (รับ 2.3, 2.34, 2.338)" */
  stage2MassG: [2.3, 2.34, 2.338],
  /** ข้อ 4: "คำตอบ 10 mL (รับ 10, 10.0, 10.00)" */
  stage3VolumeMl: [10],
  /** ข้อ 4: ขั้นที่ 1 "0.0040 mol" */
  stage3Moles: [0.004],
  /** ข้อ 5: "จำนวนโมล 3 × 10⁻⁴ mol" */
  stage4Moles: [3e-4],
  /** ข้อ 5: "ปริมาตรสารตั้งต้น 6 mL (รับ 6, 6.0)" */
  stage4VolumeMl: [6],
  /** ข้อ 5: C-V75 = "คำนวณจาก 75 mL ได้ 4.5 mL" */
  stage4V75VolumeMl: 4.5,
} as const;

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

export interface MissionKey {
  id: MissionId;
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

const key1: MissionKey = { id: 1, calcSteps: [] };

const key2: MissionKey = {
  id: 2,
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

const key3: MissionKey = {
  id: 3,
  calcSteps: [
    {
      id: "moles",
      labelTh: "จำนวนโมล NaCl ที่ต้องการ",
      answerUnit: "mol",
      spec: { targetUnitKey: `mol ${NACL}`, exactProduct: 0.004, substance: NACL, concentrationMolPerL: 0.04 },
      acceptedAnswers: ACCEPTED_ANSWERS.stage3Moles,
      exact: 0.004,
      // คู่มือหน้า 79: 0.040 mol NaCl/1000 mL sol × 100 mL sol = 0.0040 mol
      referenceChain: [ratioBlock(qty(0.04, "mol", NACL), qty(1000, "mL", SOL)), givenBlock(qty(100, "mL", SOL))],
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
      referenceChain: [givenBlock(qty(0.004, "mol", NACL)), ratioBlock(qty(1000, "mL", SOL), qty(0.4001, "mol", NACL))],
    },
  ],
};

const key4: MissionKey = {
  id: 4,
  calcSteps: [
    {
      id: "moles",
      labelTh: "จำนวนโมล KMnO4 ที่ต้องการในสารละลาย 100 mL",
      answerUnit: "mol",
      spec: { targetUnitKey: `mol ${KMNO4}`, exactProduct: 3e-4, substance: KMNO4, concentrationMolPerL: 0.003 },
      acceptedAnswers: ACCEPTED_ANSWERS.stage4Moles,
      exact: 3e-4,
      // คู่มือหน้า 81: 0.003 mol KMnO4/1000 mL sol × 100 mL sol = 3 × 10⁻⁴ mol
      referenceChain: [ratioBlock(qty(0.003, "mol", KMNO4), qty(1000, "mL", SOL)), givenBlock(qty(100, "mL", SOL))],
    },
    {
      id: "volume",
      labelTh: "ปริมาตรสารละลาย KMnO4 0.050 mol/L ที่ต้องปิเปตต์",
      answerUnit: "mL",
      spec: { targetUnitKey: `mL ${SOL}`, exactProduct: 6, substance: KMNO4, concentrationMolPerL: 0.05 },
      acceptedAnswers: ACCEPTED_ANSWERS.stage4VolumeMl,
      exact: 6,
      // คู่มือหน้า 81: 3 × 10⁻⁴ mol KMnO4 × 1000 mL sol/0.050 mol KMnO4 = 6 mL
      referenceChain: [givenBlock(qty(3e-4, "mol", KMNO4)), ratioBlock(qty(1000, "mL", SOL), qty(0.05, "mol", KMNO4))],
    },
  ],
  solutionNoteTh:
    "โจทย์นี้ใช้ฝึกคำนวณเท่านั้น ในทางปฏิบัติเตรียม KMnO4 ให้เข้มข้นตามต้องการไม่ได้ เพราะเป็นสารไม่บริสุทธิ์ (คู่มือครู สสวท. เคมี เล่ม 2 หน้า 81)",
};

export const MISSION_KEYS: Record<MissionId, MissionKey> = { 1: key1, 2: key2, 3: key3, 4: key4 };

export function getMissionKey(id: MissionId): MissionKey {
  return MISSION_KEYS[id];
}

/** ผลเฉลยของด่าน (ใช้เปิดหลังครูปิดด่าน): chain เฉลยแต่ละขั้น ค่าที่คู่มือปัด และหมายเหตุ */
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

