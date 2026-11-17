import type { MissionId } from "./types";
import { STAGE4_SPLIT_VOLUME_ML } from "./scoring-config";

/**
 * นิยามด่าน 1-4 ส่วนที่ไม่ลับ (ข้อมูลที่โจทย์ให้ผู้เล่นเห็นอยู่แล้ว: ชื่อด่าน ปริมาตรเป้าหมาย ความเข้มข้นสารตั้งต้น)
 * ค่าที่เป็นคะแนน/ความคลาดเคลื่อนอยู่ใน scoring-config.ts ไม่ใช่ที่นี่
 * เฉลย (ค่าคำตอบที่รับ chain เฉลย หมายเหตุเฉลย) อยู่ที่ missions-key.ts — ฝั่งเซิร์ฟเวอร์/mock เท่านั้น (Dev 8)
 */

export type MissionKind = "instrument" | "solid-prep" | "dilution";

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
}

const NACL = "NaCl";
const KMNO4 = "KMnO4";

const mission1: MissionDef = {
  id: 1,
  titleTh: "เลือกอุปกรณ์วัดปริมาตร",
  kind: "instrument",
  substance: NACL,
  accuracyTarget: { kind: "volume-ml", value: 10.0 },
  targetVolumeMl: 10.0,
  beakerMarkMl: 10.0,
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
