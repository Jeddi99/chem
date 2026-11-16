/**
 * ข้อมูลบล็อก/ถาด/ข้อความของ Factor-Label Builder ต่อด่าน (จากแบบ design/r2-full/_src/fl.py + student_m2.py)
 * ด่าน 3-4 (การ์ด Dev 2c) เพิ่มข้อมูลที่นี่โดยไม่แก้ FactorLabBuilder — ตัวสร้างบล็อก `blk` ใช้ร่วม
 */
import type { UnitSymbol } from "@/core";
import type { BlockDef, BuilderData, QDef } from "./builder-logic";

function q(value: number, unit: UnitSymbol, substance: string, label: string, showSubstance = true): QDef {
  return { value, unit, substance, label, unitText: showSubstance ? `${unit} ${substance}` : unit };
}

/** บล็อกแฟกเตอร์: numerator / denominator (ไม่มี denominator = ปริมาณที่โจทย์ให้) */
export function blk(id: string, n: QDef, d?: QDef): BlockDef {
  return d ? { id, n, d } : { id, n };
}

const NACL = "NaCl";
const SOL = "sol";

/** ด่าน 2: เตรียม NaCl 0.40 mol/L 100 mL จากผลึก — ขั้นเดียว ผลเป็น g NaCl */
export const BUILDER_M2: BuilderData = {
  blocks: {
    conc: blk("conc", q(0.4, "mol", NACL, "0.40"), q(1, "L", SOL, "1")),
    vol: blk("vol", q(100, "mL", SOL, "100")),
    mm: blk("mm", q(58.44, "g", NACL, "58.44"), q(1, "mol", NACL, "1")),
    l1000: blk("l1000", q(1, "L", SOL, "1"), q(1000, "mL", SOL, "1000")),
    na: blk("na", q(22.99, "g", "Na", "22.99"), q(1, "mol", "Na", "1")),
    // 22.4 L/mol (แก๊ส) เป็นตัวลวงของแบบ: ไม่มีสารกำกับ จึงไม่ตัดกับหน่วยอื่น
    gas: blk("gas", q(22.4, "L", "gas", "22.4", false), q(1, "mol", "gas", "1", false)),
  },
  steps: [
    {
      title: "ต่อบล็อกให้หน่วยตัดกันเหลือ g",
      problemLabel: "โจทย์",
      problem: "ต้องชั่ง NaCl กี่ g เพื่อเตรียมสารละลาย 0.40 mol/L ปริมาตร 100 mL",
      hint: "แตะเพื่อต่อท้าย",
      tray: ["gas", "conc", "l1000", "mm", "na", "vol"],
      ctaLabel: "เข้าแล็บด้วยค่านี้",
      ctaNote: "เข้าได้เสมอ ระบบยังไม่ตรวจคำตอบตอนนี้",
    },
  ],
};

export const BUILDER_DATA: Partial<Record<2 | 3 | 4, BuilderData>> = { 2: BUILDER_M2 };
