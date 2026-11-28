/**
 * ข้อสอบก่อน-หลังเรียน 10 ข้อ (หัวข้อ 5.1 ความเข้มข้นของสารละลาย — ปรนัย 4 ตัวเลือก ข้อละ 1 คะแนน)
 * ตัวเลือกเรียงตามลำดับเดิม (ก ข ค ง = index 0-3) ตัวสลับลำดับอยู่ใน exam.ts
 * เฉลยอยู่ที่ไฟล์นี้ (ฝั่งเซิร์ฟเวอร์/mock เท่านั้น); ฉบับสาธารณะอยู่ที่ test-items.public.ts
 */

export type TestItemArea = "equipment" | "calculation" | "principle";
export type TestItemObjective = "pure-solution" | "dilution";

export interface TestItem {
  id: number;
  area: TestItemArea;
  objective: TestItemObjective;
  stem: string;
  options: readonly [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  rationale: string;
}

export const TEST_ITEMS: readonly TestItem[] = [
  {
    id: 1,
    area: "principle",
    objective: "pure-solution",
    stem: "เมื่อนำเกลือแกง (ของแข็ง) 10 กรัม ละลายในน้ำ (ของเหลว) 90 กรัม ได้สารละลายน้ำเกลือที่เป็นของเหลว สารใดเป็นตัวทำละลาย เพราะเหตุใด",
    options: [
      "เกลือแกง เพราะถูกนำไปใส่ในน้ำ",
      "น้ำ เพราะมีสถานะเดียวกับสารละลาย",
      "เกลือแกง เพราะมีมวลน้อยกว่า",
      "เป็นตัวทำละลายทั้งสองชนิดเพราะผสมเป็นเนื้อเดียวกัน",
    ],
    correctIndex: 1,
    rationale: "เมื่อผสมสารต่างสถานะ สารที่มีสถานะเดียวกับสารละลาย (ของเหลว) คือตัวทำละลาย",
  },
  {
    id: 2,
    area: "calculation",
    objective: "pure-solution",
    stem: "นำโซเดียมคลอไรด์ (NaCl) 25 กรัม ละลายในน้ำ 100 กรัม สารละลายที่ได้มีความเข้มข้นร้อยละโดยมวล (%w/w) เท่าใด",
    options: [
      "20 %w/w",
      "25 %w/w",
      "33.3 %w/w",
      "75 %w/w",
    ],
    correctIndex: 0,
    rationale: "มวลสารละลาย = 25 + 100 = 125 g ดังนั้น %w/w = (25 ÷ 125) × 100 = 20 %w/w",
  },
  {
    id: 3,
    area: "calculation",
    objective: "pure-solution",
    stem: "สารละลายแอลกอฮอล์ปริมาตร 150 มิลลิลิตร มีเอทานอลละลายอยู่ 30 มิลลิลิตร สารละลายนี้มีความเข้มข้นร้อยละโดยปริมาตร (%v/v) เท่าใด",
    options: [
      "15 %v/v",
      "20 %v/v",
      "25 %v/v",
      "30 %v/v",
    ],
    correctIndex: 1,
    rationale: "%v/v = (ปริมาตรตัวละลาย ÷ ปริมาตรสารละลาย) × 100 = (30 ÷ 150) × 100 = 20 %v/v",
  },
  {
    id: 4,
    area: "calculation",
    objective: "pure-solution",
    stem: "ตรวจพบฟลูออไรด์ 6 มิลลิกรัม ในน้ำดื่มตัวอย่างมวล 3 กิโลกรัม น้ำดื่มนี้มีความเข้มข้นของฟลูออไรด์กี่ส่วนในล้านส่วน (ppm)",
    options: [
      "0.5 ppm",
      "2 ppm",
      "18 ppm",
      "2,000 ppm",
    ],
    correctIndex: 1,
    rationale: "1 ppm = 1 mg/kg ดังนั้น 6 mg ÷ 3 kg = 2 ppm",
  },
  {
    id: 5,
    area: "principle",
    objective: "pure-solution",
    stem: "หน่วยความเข้มข้นส่วนในล้านส่วน (ppm) และส่วนในพันล้านส่วน (ppb) นิยมใช้ระบุความเข้มข้นของสารละลายลักษณะใด",
    options: [
      "สารละลายที่อิ่มตัวเท่านั้น",
      "สารละลายที่เข้มข้นมาก",
      "สารละลายที่เจือจางมาก มีตัวละลายปริมาณน้อยมาก",
      "สารละลายที่มีเฉพาะของแข็งละลายในของแข็ง",
    ],
    correctIndex: 2,
    rationale: "ppm และ ppb เหมาะสำหรับสารละลายที่เจือจางมาก เช่น สารปนเปื้อนในน้ำหรืออากาศ",
  },
  {
    id: 6,
    area: "calculation",
    objective: "pure-solution",
    stem: "ละลายโพแทสเซียมไฮดรอกไซด์ (KOH, มวลต่อโมล 56.0 g/mol) จำนวน 11.2 กรัม ในน้ำจนได้สารละลายปริมาตร 500 มิลลิลิตร สารละลายมีความเข้มข้นกี่โมลต่อลิตร (M)",
    options: [
      "0.10 mol/L",
      "0.20 mol/L",
      "0.40 mol/L",
      "2.00 mol/L",
    ],
    correctIndex: 2,
    rationale: "mol KOH = 11.2 ÷ 56.0 = 0.20 mol ใน 500 mL (0.50 L) → 0.20 ÷ 0.50 = 0.40 mol/L",
  },
  {
    id: 7,
    area: "equipment",
    objective: "pure-solution",
    stem: "ต้องการหาความเข้มข้นในหน่วย mol/L ของสารละลาย NaOH ที่เตรียมจาก NaOH 4.0 กรัม ในสารละลาย 200 มิลลิลิตร (มวลต่อโมล NaOH = 40.0 g/mol) การตั้งแฟกเตอร์เปลี่ยนหน่วยข้อใดถูกต้อง",
    options: [
      "(4.0 g NaOH / 200 mL sol) × (1 mol NaOH / 40.0 g NaOH) × (1000 mL sol / 1 L sol)",
      "(4.0 g NaOH / 200 mL sol) × (40.0 g NaOH / 1 mol NaOH) × (1000 mL sol / 1 L sol)",
      "(4.0 g NaOH / 200 mL sol) × (1 mol NaOH / 40.0 g NaOH) × (1 L sol / 1000 mL sol)",
      "(200 mL sol / 4.0 g NaOH) × (1 mol NaOH / 40.0 g NaOH) × (1000 mL sol / 1 L sol)",
    ],
    correctIndex: 0,
    rationale: "หน่วย g NaOH และ mL sol ตัดกันหมด เหลือ mol NaOH / L sol",
  },
  {
    id: 8,
    area: "calculation",
    objective: "dilution",
    stem: "ละลายยูเรีย (CH4N2O, มวลต่อโมล 60.0 g/mol) จำนวน 15.0 กรัม ในน้ำ 250 กรัม สารละลายนี้มีความเข้มข้นกี่โมแลล (mol/kg)",
    options: [
      "0.25 mol/kg",
      "0.50 mol/kg",
      "1.0 mol/kg",
      "4.0 mol/kg",
    ],
    correctIndex: 2,
    rationale: "mol ยูเรีย = 15.0 ÷ 60.0 = 0.25 mol และมวลน้ำ = 250 g = 0.25 kg → 0.25 ÷ 0.25 = 1.0 mol/kg",
  },
  {
    id: 9,
    area: "calculation",
    objective: "dilution",
    stem: "สารละลายชนิดหนึ่งประกอบด้วยเมทานอล 0.50 โมล และน้ำ 2.0 โมล เศษส่วนโมลของเมทานอลมีค่าเท่าใด",
    options: [
      "0.20",
      "0.25",
      "0.50",
      "0.80",
    ],
    correctIndex: 0,
    rationale: "X ของเมทานอล = 0.50 ÷ (0.50 + 2.0) = 0.50 ÷ 2.50 = 0.20",
  },
  {
    id: 10,
    area: "equipment",
    objective: "dilution",
    stem: "สารละลาย NaOH (มวลต่อโมล 40.0 g/mol) เข้มข้น 10 %w/w มีความหนาแน่น 1.20 g/mL จะมีความเข้มข้นในหน่วยโมลาริตี (mol/L) เท่าใด",
    options: [
      "0.30 mol/L",
      "2.5 mol/L",
      "3.0 mol/L",
      "12.0 mol/L",
    ],
    correctIndex: 2,
    rationale: "(10 g NaOH / 100 g sol) × (1 mol / 40.0 g) × (1.20 g sol / 1 mL sol) × (1000 mL / 1 L) = 3.0 mol/L",
  },
];
