/**
 * เฉลยวิธีคิดรายด่าน (หัวข้อ 5.1 ความเข้มข้นของสารละลาย) — เนื้อหาลับ
 * นำเข้าได้เฉพาะฝั่งเซิร์ฟเวอร์ (PgStore) และ mock store เท่านั้น — ส่งถึงนักเรียนหลังครูปิดด่านนั้นแล้วเท่านั้น
 */
import type { AnswerBlock, AnswerDoc, AnswerFraction } from "./answer-doc";
import type { MissionId } from "./types";

const fr = (nv: string, nu: string, dv?: string, du?: string, flags: { cn?: boolean; cd?: boolean } = {}): AnswerFraction => ({
  nv,
  nu,
  ...(dv !== undefined ? { dv, du } : {}),
  ...flags,
});
const p = (text: string): AnswerBlock => ({ t: "p", text });
const sub = (text: string): AnswerBlock => ({ t: "sub", text });
const steps = (...items: string[]): AnswerBlock => ({ t: "steps", items });
const calc = (parts: AnswerFraction[], res: string): AnswerBlock => ({ t: "calc", parts, res });

export const ANSWER_DOCS: Record<MissionId, AnswerDoc> = {
  1: {
    mission: 1,
    title: "ร้อยละโดยมวล (%w/w) และส่วนในล้านส่วน (ppm)",
    sections: [
      {
        title: "หลักการสำคัญ",
        blocks: [
          steps(
            "มวลสารละลาย = มวลตัวละลาย + มวลตัวทำละลาย (ซูโครส 40 g + น้ำ 160 g = 200 g สารละลาย)",
            "20 %w/w หมายถึง ในสารละลาย 100 g มีซูโครสละลายอยู่ 20 g",
            "1 ppm (ส่วนในล้านส่วน) ในหน่วยมวลเทียบเท่ากับ 1 mg/kg → 4 mg ÷ 2 kg = 2 ppm",
          ),
        ],
      },
      {
        title: "วิธีคิดด้วยแฟกเตอร์เปลี่ยนหน่วย",
        blocks: [
          p("หามวลซูโครสในสารละลายเข้มข้น 20 %w/w จำนวน 250 g"),
          calc(
            [
              fr("20", "g sucrose", "100", "g sol", { cd: true }),
              fr("250", "g sol", undefined, undefined, { cn: true }),
            ],
            "50 g sucrose",
          ),
          sub("หน่วย g sol ตัดกัน เหลือ g sucrose = 50 g"),
        ],
      },
    ],
    note: "ร้อยละ (%w/w, %v/v, %w/v) เทียบต่อสารละลาย 100 ส่วนเสมอ ส่วน ppm และ ppb นิยมใช้กับสารละลายที่เจือจางมาก",
    source: "สสวท. เคมี เล่ม 2 หัวข้อ 5.1 ความเข้มข้นของสารละลาย",
  },
  2: {
    mission: 2,
    title: "โมลาริตี (M, mol/L หรือ mol/dm³)",
    sections: [
      {
        title: "ความหมายและมวลต่อโมล",
        blocks: [
          steps(
            "โมลาริตี (M) คือจำนวนโมลของตัวละลายในสารละลาย 1 ลิตร (1000 mL)",
            "มวลต่อโมลของ NaOH = 23 + 16 + 1 = 40.0 g/mol",
          ),
        ],
      },
      {
        title: "วิธีคิดหาความเข้มข้น (mol/L)",
        blocks: [
          p("ละลาย NaOH 8.0 g ในสารละลายปริมาตร 400 mL"),
          calc(
            [
              fr("8.0", "g NaOH", "400", "mL sol", { cn: true, cd: true }),
              fr("1", "mol NaOH", "40.0", "g NaOH", { cd: true }),
              fr("1000", "mL sol", "1", "L sol", { cn: true }),
            ],
            "0.50 mol NaOH / L sol",
          ),
          sub("หน่วย g NaOH และ mL sol ตัดกัน เหลือ mol NaOH / L sol = 0.50 mol/L (0.50 M)"),
        ],
      },
    ],
    note: "สามารถคิดแยกขั้นได้: หาโมล NaOH = 8.0 ÷ 40.0 = 0.20 mol แล้วหารด้วยปริมาตรสารละลาย 0.400 L ได้ 0.50 mol/L เท่ากัน",
    source: "สสวท. เคมี เล่ม 2 หัวข้อ 5.1 โมลาริตี",
  },
  3: {
    mission: 3,
    title: "โมแลลิตี (m, mol/kg) และเศษส่วนโมล (X)",
    sections: [
      {
        title: "ความเข้าใจแนวคิด",
        blocks: [
          steps(
            "โมแลลิตี (mol/kg) เทียบต่อมวลของ 'ตัวทำละลาย 1 kg' ต่างจากโมลาริตีที่เทียบต่อปริมาตรของ 'สารละลาย 1 L'",
            "เศษส่วนโมล X = โมลของสารนั้น ÷ โมลรวมทุกสาร (1 ÷ (1 + 4) = 0.20) และผลรวมเศษส่วนโมลทุกสารเท่ากับ 1",
            "กลูโคส (C6H12O6, 180 g/mol) 36 g คิดเป็น 36 ÷ 180 = 0.20 mol",
          ),
        ],
      },
      {
        title: "วิธีคิดหาโมแลลิตี (mol/kg)",
        blocks: [
          p("ละลายกลูโคส 36 g ในน้ำ (ตัวทำละลาย) 500 g"),
          calc(
            [
              fr("36", "g C6H12O6", "500", "g H2O", { cn: true, cd: true }),
              fr("1", "mol C6H12O6", "180", "g C6H12O6", { cd: true }),
              fr("1000", "g H2O", "1", "kg H2O", { cn: true }),
            ],
            "0.40 mol C6H12O6 / kg H2O",
          ),
          sub("หน่วย g C6H12O6 และ g H2O ตัดกัน เหลือ mol C6H12O6 / kg H2O = 0.40 mol/kg (0.40 m)"),
          { t: "xray" },
        ],
      },
    ],
    note: "เนื่องจากมวลไม่เปลี่ยนแปลงตามอุณหภูมิ หน่วยโมแลลิตี (m) จึงไม่ขึ้นกับอุณหภูมิ ต่างจากโมลาริตี (M)",
    source: "สสวท. เคมี เล่ม 2 หัวข้อ 5.1 โมแลลิตีและเศษส่วนโมล",
  },
  4: {
    mission: 4,
    title: "การเปลี่ยนหน่วยความเข้มข้น (%w/w → mol/L)",
    sections: [
      {
        title: "วางแผนเชื่อมหน่วยด้วยความหนาแน่น",
        blocks: [
          steps(
            "ตีความ 12.6 %w/w เป็นแฟกเตอร์ตั้งต้น: 12.6 g HNO3 / 100 g sol",
            "ใช้มวลต่อโมลของ HNO3 (63.0 g/mol) เปลี่ยน g HNO3 → mol HNO3",
            "ใช้ความหนาแน่น (1.20 g sol / 1 mL sol) เปลี่ยน g sol → mL sol แล้วเปลี่ยนเป็น L sol",
          ),
        ],
      },
      {
        title: "วิธีคิดด้วยแฟกเตอร์เปลี่ยนหน่วย",
        blocks: [
          calc(
            [
              fr("12.6", "g HNO3", "100", "g sol", { cn: true, cd: true }),
              fr("1", "mol HNO3", "63.0", "g HNO3", { cd: true }),
              fr("1.20", "g sol", "1", "mL sol", { cn: true, cd: true }),
              fr("1000", "mL sol", "1", "L sol", { cn: true }),
            ],
            "2.4 mol HNO3 / L sol",
          ),
          sub("(12.6 ÷ 100) × (1 ÷ 63.0) × 1.20 × 1000 = 2.4 mol/L"),
          { t: "xray" },
        ],
      },
    ],
    note: "การเขียนชื่อสารกำกับทุกหน่วย (เช่น g HNO3 กับ g sol) ช่วยป้องกันการตัดหน่วยผิดระหว่างตัวละลายกับสารละลาย",
    source: "สสวท. เคมี เล่ม 2 หัวข้อ 5.1 การเปลี่ยนหน่วยความเข้มข้น",
  },
};

export function answerDocOf(mission: MissionId): AnswerDoc {
  return structuredClone(ANSWER_DOCS[mission]);
}
