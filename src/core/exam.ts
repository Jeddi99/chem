/**
 * ข้อสอบก่อน-หลังเรียน: สลับลำดับข้อและตัวเลือกแบบกำหนด seed ได้ (REQUIREMENTS ข้อ 6)
 *  - ชุดเดียว 10 ข้อ ใช้ทั้งก่อนและหลัง ระบบสลับลำดับข้อและตัวเลือก ตรวจอัตโนมัติ
 *  - seed เดิม → แบบสอบเดิมเสมอ (ใช้ seed = `${ห้องเกม}:${เลขที่}:${pre|post}` ให้เครื่องเดิมรีเฟรชแล้วเห็นแบบเดิม)
 *  - การตรวจอ้าง "itemId + optionId (อักษรเดิม a-d)" ไม่ขึ้นกับลำดับที่สลับ
 *  - ไฟล์นี้มีเฉพาะโจทย์และตัวเลือก (นำเข้าฝั่งนักเรียน/ครูได้) — เฉลยและตัวตรวจคะแนนอยู่ที่ exam-key.ts (เซิร์ฟเวอร์/mock เท่านั้น; Dev 8)
 */
import { createRng, shuffle } from "./rng";
import { PUBLIC_TEST_ITEMS, type PublicTestItem } from "./test-items.public";

export { PUBLIC_TEST_ITEMS } from "./test-items.public";
export type { PublicTestItem, TestItemArea, TestItemObjective } from "./test-items.public";

/** รหัสตัวเลือกตามลำดับเดิมในเอกสาร: a=ก b=ข c=ค d=ง */
export type OptionId = "a" | "b" | "c" | "d";
export const OPTION_IDS: readonly OptionId[] = ["a", "b", "c", "d"];
export const OPTION_LABEL_TH: Record<OptionId, string> = { a: "ก", b: "ข", c: "ค", d: "ง" };

export interface ExamFormOption {
  optionId: OptionId;
  text: string;
}
export interface ExamFormItem {
  itemId: number;
  /** ลำดับที่แสดง 1-10 */
  position: number;
  stem: string;
  options: ExamFormOption[];
}
export interface ExamForm {
  seed: string;
  items: ExamFormItem[];
}

/** สร้างแบบสอบที่สลับลำดับข้อและตัวเลือกด้วย seed (ไม่มีเฉลยในผลลัพธ์ และอินพุตก็ไม่มีเฉลย) */
export function buildExamForm(seed: string | number, items: readonly PublicTestItem[] = PUBLIC_TEST_ITEMS): ExamForm {
  const order = shuffle(items, createRng(`exam:${seed}:order`));
  return {
    seed: String(seed),
    items: order.map((item, i) => {
      // สลับตัวเลือกด้วย rng ของข้อนั้นเอง ไม่ผูกกับลำดับข้อ
      const optRng = createRng(`exam:${seed}:options:${item.id}`);
      const options = shuffle(
        OPTION_IDS.map((optionId, idx) => ({ optionId, text: item.options[idx] })),
        optRng,
      );
      return { itemId: item.id, position: i + 1, stem: item.stem, options };
    }),
  };
}

export interface ExamAnswer {
  itemId: number;
  /** null = ไม่ตอบ */
  optionId: OptionId | null;
}
