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

const KMNO4 = "KMnO4";

const STEP_PILLS = ["ขั้นที่ 1 หาจำนวนโมล", "ขั้นที่ 2 หาปริมาตร"] as const;
const NEXT_NOTE = "ไปต่อได้เสมอ ระบบยังไม่ตรวจคำตอบตอนนี้";
const ENTER_NOTE = "เข้าได้เสมอ คำนวณผิดก็เข้าแล็บด้วยค่าของเธอเอง";

/** ด่าน 3: เจือจาง NaCl 0.4001 → 0.040 mol/L 100 mL — 2 ขั้น (โมล → mL ที่ปิเปตต์) จากแบบ student/05 */
export const BUILDER_M3: BuilderData = {
  blocks: {
    c040: blk("c040", q(0.04, "mol", NACL, "0.040"), q(1000, "mL", SOL, "1000")),
    c4001: blk("c4001", q(0.4001, "mol", NACL, "0.4001"), q(1000, "mL", SOL, "1000")),
    v100: blk("v100", q(100, "mL", SOL, "100")),
    mm: blk("mm", q(58.44, "g", NACL, "58.44"), q(1, "mol", NACL, "1")),
    l1000: blk("l1000", q(1, "L", SOL, "1"), q(1000, "mL", SOL, "1000")),
    // 22.4 L/mol เป็นตัวลวงของแบบ (ไม่มีสารกำกับ จึงไม่ตัดกับหน่วยอื่น)
    gas: blk("gas", q(22.4, "L", "gas", "22.4", false), q(1, "mol", "gas", "1", false)),
  },
  steps: [
    {
      pill: STEP_PILLS[0],
      title: "ต่อบล็อกให้หน่วยตัดกันเหลือ mol NaCl",
      problemLabel: "โจทย์ขั้นที่ 1",
      problem: "ต้องมี NaCl กี่ mol ในสารละลาย 0.040 mol/L ปริมาตร 100 mL",
      hint: "แตะเพื่อต่อท้าย",
      tray: ["gas", "c4001", "mm", "v100", "c040", "l1000"],
      ctaLabel: "ไปขั้นที่ 2",
      ctaNote: NEXT_NOTE,
    },
    {
      pill: STEP_PILLS[1],
      title: "ต่อบล็อกให้หน่วยตัดกันเหลือ mL sol",
      problemLabel: "โจทย์ขั้นที่ 2",
      problem: "ต้องปิเปตต์ NaCl 0.4001 mol/L กี่ mL จึงได้จำนวนโมลจากขั้นที่ 1",
      hint: "บล็อกแรกคือค่าจากขั้นที่ 1 ของเธอ",
      tray: ["gas", "c4001", "mm", "v100", "c040", "l1000"],
      ctaLabel: "เข้าแล็บด้วยค่านี้",
      ctaNote: ENTER_NOTE,
    },
  ],
};

/** ด่าน 4: เตรียม KMnO4 0.003 mol/L 75 mL จาก 0.050 mol/L — 2 ขั้น มีบล็อก 75 mL และ 100 mL ให้ผู้เล่นเลือกเอง (แบบ student/06) */
export const BUILDER_M4: BuilderData = {
  blocks: {
    c003: blk("c003", q(0.003, "mol", KMNO4, "0.003"), q(1000, "mL", SOL, "1000")),
    c050: blk("c050", q(0.05, "mol", KMNO4, "0.050"), q(1000, "mL", SOL, "1000")),
    v100: blk("v100", q(100, "mL", SOL, "100")),
    v75: blk("v75", q(75, "mL", SOL, "75")),
    mm: blk("mm", q(158.04, "g", KMNO4, "158.04"), q(1, "mol", KMNO4, "1")),
    l1000: blk("l1000", q(1, "L", SOL, "1"), q(1000, "mL", SOL, "1000")),
  },
  steps: [
    {
      pill: STEP_PILLS[0],
      title: "ต่อบล็อกให้หน่วยตัดกันเหลือ mol KMnO4",
      problemLabel: "โจทย์ขั้นที่ 1",
      problem: "ต้องมี KMnO4 กี่ mol ในสารละลาย 0.003 mol/L ที่เธอจะเตรียมตามแผน",
      hint: "แตะเพื่อต่อท้าย",
      tray: ["mm", "v75", "c050", "l1000", "c003", "v100"],
      ctaLabel: "ไปขั้นที่ 2",
      ctaNote: NEXT_NOTE,
    },
    {
      pill: STEP_PILLS[1],
      title: "ต่อบล็อกให้หน่วยตัดกันเหลือ mL sol",
      problemLabel: "โจทย์ขั้นที่ 2",
      problem: "ต้องปิเปตต์ KMnO4 0.050 mol/L กี่ mL จึงได้จำนวนโมลจากขั้นที่ 1",
      hint: "บล็อกแรกคือค่าจากขั้นที่ 1 ของเธอ",
      tray: ["mm", "v75", "c050", "l1000", "c003", "v100"],
      ctaLabel: "เข้าแล็บด้วยค่านี้",
      ctaNote: ENTER_NOTE,
    },
  ],
};

export const BUILDER_DATA: Partial<Record<2 | 3 | 4, BuilderData>> = { 2: BUILDER_M2, 3: BUILDER_M3, 4: BUILDER_M4 };
