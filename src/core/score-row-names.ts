/**
 * ชื่อข้อให้คะแนน 18 ข้อ (หัวข้อ 5.1 ความเข้มข้นของสารละลาย) ที่แสดงบนหน้าผล/เฉลย/Excel
 * คีย์ = id แถวใน SCORE_TABLE (src/core/scoring-config.ts)
 */
export const SCORE_ROW_NAMES: Readonly<Record<string, string>> = {
  // ด่าน 1: ร้อยละ & ppm
  "s1.solute": "ระบุตัวละลายและมวลสารละลาย",
  "s1.meaning": "ตีความหมายหน่วยร้อยละโดยมวล (%w/w)",
  "s1.ppm": "คำนวณความเข้มข้นในหน่วย ppm",
  "s1.factors": "ต่อบล็อกแฟกเตอร์ตัดหน่วยเหลือ g ซูโครส",
  "s1.answer": "คำตอบ 50 g ซูโครส",
  // ด่าน 2: โมลาริตี
  "s2.meaning": "ตีความหมายหน่วยโมลาริตี (mol/L)",
  "s2.mm": "คำนวณมวลต่อโมลของ NaOH",
  "s2.factors": "ต่อบล็อกแฟกเตอร์ตัดหน่วยเหลือ mol/L",
  "s2.answer": "คำตอบ 0.50 mol/L",
  // ด่าน 3: โมแลลิตี & เศษส่วนโมล
  "s3.solvent": "แยกความต่างระหว่างโมแลลิตีกับโมลาริตี",
  "s3.molefrac": "หาเศษส่วนโมลและผลรวมเศษส่วนโมล",
  "s3.moles": "หาจำนวนโมลของกลูโคส",
  "s3.factors": "ต่อบล็อกแฟกเตอร์ตัดหน่วยเหลือ mol/kg",
  "s3.answer": "คำตอบ 0.40 mol/kg",
  // ด่าน 4: การเปลี่ยนหน่วยความเข้มข้น
  "s4.interpret": "แปลง %w/w เป็นแฟกเตอร์ตั้งต้น",
  "s4.density": "อธิบายบทบาทของความหนาแน่น (g/mL)",
  "s4.factors": "ต่อบล็อกแฟกเตอร์เปลี่ยนหน่วยเป็น mol/L",
  "s4.answer": "คำตอบ 2.4 mol/L",
};

export function scoreRowName(rowId: string): string {
  return Object.prototype.hasOwnProperty.call(SCORE_ROW_NAMES, rowId) ? SCORE_ROW_NAMES[rowId] : rowId;
}
