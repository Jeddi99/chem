/**
 * ข้อมูลบล็อก/ถาด/ข้อความของ Factor-Label Builder ต่อด่าน (หัวข้อ 5.1 ความเข้มข้นของสารละลาย)
 * ใช้ร่วมกันทั้ง 4 ด่านโดยไม่แก้ FactorLabBuilder
 */
import type { MissionId, UnitSymbol } from "@/core";
import type { BlockDef, BuilderData, QDef } from "./builder-logic";

function q(value: number, unit: UnitSymbol, substance: string, label: string, showSubstance = true): QDef {
  return { value, unit, substance, label, unitText: showSubstance ? `${unit} ${substance}` : unit };
}

export function blk(id: string, n: QDef, d?: QDef): BlockDef {
  return d ? { id, n, d } : { id, n };
}

const SUCROSE = "sucrose";
const NAOH = "NaOH";
const GLUCOSE = "C6H12O6";
const HNO3 = "HNO3";
const H2O = "H2O";
const SOL = "sol";

const SUBMIT_CTA = "ยืนยันส่งผลด่านนี้";
const SUBMIT_NOTE = "ส่งได้เสมอ ระบบจะตรวจเมื่อยืนยัน";

/** ด่าน 1: ร้อยละโดยมวล (%w/w) — สารละลายซูโครส 20 %w/w มวล 250 g มีซูโครสกี่ g */
export const BUILDER_M1: BuilderData = {
  blocks: {
    pctSol: blk("pctSol", q(20, "g", SUCROSE, "20"), q(100, "g", SOL, "100")),
    massSol: blk("massSol", q(250, "g", SOL, "250")),
    pctWater: blk("pctWater", q(20, "g", SUCROSE, "20"), q(100, "g", H2O, "100")),
    volSol: blk("volSol", q(250, "mL", SOL, "250")),
    kgConv: blk("kgConv", q(1000, "g", SOL, "1000"), q(1, "kg", SOL, "1")),
  },
  steps: [
    {
      pill: "ขั้นที่ 2 คำนวณด้วยแฟกเตอร์",
      title: "ต่อบล็อกให้หน่วยตัดกันเหลือ g sucrose",
      problemLabel: "โจทย์ด่าน 1",
      problem: "สารละลายซูโครสเข้มข้น 20 %w/w มีมวลสารละลาย 250 g จะมีซูโครสละลายอยู่กี่ g",
      hint: "แตะบล็อกเพื่อต่อท้าย หรือแตะในสมุดเพื่อกลับด้าน/ลบ",
      tray: ["pctWater", "massSol", "kgConv", "pctSol", "volSol"],
      ctaLabel: SUBMIT_CTA,
      ctaNote: SUBMIT_NOTE,
    },
  ],
};

/** ด่าน 2: โมลาริตี (M) — NaOH 8.0 g ในสารละลาย 400 mL → 0.50 mol/L */
export const BUILDER_M2: BuilderData = {
  blocks: {
    ratio: blk("ratio", q(8.0, "g", NAOH, "8.0"), q(400, "mL", SOL, "400")),
    mm: blk("mm", q(40.0, "g", NAOH, "40.0"), q(1, "mol", NAOH, "1")),
    mlToL: blk("mlToL", q(1000, "mL", SOL, "1000"), q(1, "L", SOL, "1")),
    wrongMm: blk("wrongMm", q(23.0, "g", "Na", "23.0"), q(1, "mol", "Na", "1")),
    kgConv: blk("kgConv", q(1000, "g", SOL, "1000"), q(1, "kg", SOL, "1")),
  },
  steps: [
    {
      pill: "ขั้นที่ 2 คำนวณด้วยแฟกเตอร์",
      title: "ต่อบล็อกให้หน่วยตัดกันเหลือ mol NaOH / L sol",
      problemLabel: "โจทย์ด่าน 2",
      problem: "ละลาย NaOH (40.0 g/mol) 8.0 g ในน้ำจนได้สารละลายปริมาตร 400 mL มีความเข้มข้นกี่ mol/L",
      hint: "แตะบล็อกในสมุดเพื่อกลับด้านเศษ-ส่วนได้",
      tray: ["wrongMm", "mlToL", "ratio", "kgConv", "mm"],
      ctaLabel: SUBMIT_CTA,
      ctaNote: SUBMIT_NOTE,
    },
  ],
};

/** ด่าน 3: โมแลลิตี (m) — กลูโคส (C6H12O6, 180 g/mol) 36 g ในน้ำ 500 g → 0.40 mol/kg */
export const BUILDER_M3: BuilderData = {
  blocks: {
    ratio: blk("ratio", q(36, "g", GLUCOSE, "36"), q(500, "g", H2O, "500")),
    mm: blk("mm", q(180, "g", GLUCOSE, "180"), q(1, "mol", GLUCOSE, "1")),
    gToKg: blk("gToKg", q(1000, "g", H2O, "1000"), q(1, "kg", H2O, "1")),
    wrongSol: blk("wrongSol", q(36, "g", GLUCOSE, "36"), q(536, "g", SOL, "536")),
    mlToL: blk("mlToL", q(1000, "mL", SOL, "1000"), q(1, "L", SOL, "1")),
  },
  steps: [
    {
      pill: "ขั้นที่ 2 คำนวณด้วยแฟกเตอร์",
      title: "ต่อบล็อกให้หน่วยตัดกันเหลือ mol C6H12O6 / kg H2O",
      problemLabel: "โจทย์ด่าน 3",
      problem: "ละลายกลูโคส (C6H12O6, 180 g/mol) 36 g ในน้ำ (H2O) 500 g มีความเข้มข้นกี่ mol/kg",
      hint: "โมแลลิตีเทียบต่อมวลตัวทำละลาย (H2O) 1 kg",
      tray: ["mlToL", "mm", "wrongSol", "gToKg", "ratio"],
      ctaLabel: SUBMIT_CTA,
      ctaNote: SUBMIT_NOTE,
    },
  ],
};

/** ด่าน 4: เปลี่ยนหน่วยความเข้มข้น — HNO3 (63.0 g/mol) 12.6 %w/w ความหนาแน่น 1.20 g/mL → 2.4 mol/L */
export const BUILDER_M4: BuilderData = {
  blocks: {
    pctSol: blk("pctSol", q(12.6, "g", HNO3, "12.6"), q(100, "g", SOL, "100")),
    mm: blk("mm", q(63.0, "g", HNO3, "63.0"), q(1, "mol", HNO3, "1")),
    density: blk("density", q(1.2, "g", SOL, "1.20"), q(1, "mL", SOL, "1")),
    mlToL: blk("mlToL", q(1000, "mL", SOL, "1000"), q(1, "L", SOL, "1")),
    pctWater: blk("pctWater", q(12.6, "g", HNO3, "12.6"), q(100, "g", H2O, "100")),
    gToKg: blk("gToKg", q(1000, "g", SOL, "1000"), q(1, "kg", SOL, "1")),
  },
  steps: [
    {
      pill: "ขั้นที่ 2 คำนวณด้วยแฟกเตอร์",
      title: "ต่อบล็อกให้หน่วยตัดกันเหลือ mol HNO3 / L sol",
      problemLabel: "โจทย์ด่าน 4",
      problem: "สารละลาย HNO3 (63.0 g/mol) เข้มข้น 12.6 %w/w มีความหนาแน่น 1.20 g/mL คิดเป็นกี่ mol/L",
      hint: "ใช้ความหนาแน่นเชื่อม g sol กับ mL sol แล้วเปลี่ยนเป็น L sol",
      tray: ["gToKg", "density", "pctWater", "mm", "mlToL", "pctSol"],
      ctaLabel: SUBMIT_CTA,
      ctaNote: SUBMIT_NOTE,
    },
  ],
};

export const BUILDER_DATA: Record<MissionId, BuilderData> = {
  1: BUILDER_M1,
  2: BUILDER_M2,
  3: BUILDER_M3,
  4: BUILDER_M4,
};
