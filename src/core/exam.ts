/**
 * ข้อสอบก่อน-หลังเรียน: สลับลำดับข้อและตัวเลือกแบบกำหนด seed ได้ + ตัวตรวจคะแนน (REQUIREMENTS ข้อ 6)
 *  - ชุดเดียว 10 ข้อ ใช้ทั้งก่อนและหลัง ระบบสลับลำดับข้อและตัวเลือก ตรวจอัตโนมัติ
 *  - seed เดิม → แบบสอบเดิมเสมอ (ใช้ seed = `${ห้องเกม}:${เลขที่}:${pre|post}` ให้เครื่องเดิมรีเฟรชแล้วเห็นแบบเดิม)
 *  - การตรวจอ้าง "itemId + optionId (อักษรเดิม a-d)" ไม่ขึ้นกับลำดับที่สลับ
 *  - ฟอร์มที่ส่งให้ผู้เล่นไม่มีเฉลย; เฉลยอยู่ที่ answerKey()/gradeExam() ให้ฝั่งเซิร์ฟเวอร์/หน้าผลเลือกใช้
 */
import { createRng, shuffle } from "./rng";
import { TEST_ITEMS, type TestItem, type TestItemArea, type TestItemObjective } from "./test-items.data";

export { TEST_ITEMS } from "./test-items.data";
export type { TestItem, TestItemArea, TestItemObjective } from "./test-items.data";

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

/** สร้างแบบสอบที่สลับลำดับข้อและตัวเลือกด้วย seed (ไม่มีเฉลยในผลลัพธ์) */
export function buildExamForm(seed: string | number, items: readonly TestItem[] = TEST_ITEMS): ExamForm {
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

/** ตัวเลือกที่ถูกของข้อ (รหัสตัวเลือกเดิม) */
export function correctOptionId(item: TestItem): OptionId {
  return OPTION_IDS[item.correctIndex];
}

/** เฉลยทั้งชุด itemId → optionId (ใช้ฝั่งที่เชื่อถือได้เท่านั้น) */
export function answerKey(items: readonly TestItem[] = TEST_ITEMS): Record<number, OptionId> {
  return Object.fromEntries(items.map((it) => [it.id, correctOptionId(it)]));
}

export interface ExamAnswer {
  itemId: number;
  /** null = ไม่ตอบ */
  optionId: OptionId | null;
}

export interface ExamItemResult {
  itemId: number;
  chosen: OptionId | null;
  correct: boolean;
}

export interface ExamGrade {
  /** คะแนนรวม (ข้อละ 1) */
  score: number;
  total: number;
  items: ExamItemResult[];
  byArea: Record<TestItemArea, { score: number; total: number }>;
  byObjective: Record<TestItemObjective, { score: number; total: number }>;
}

const isOptionId = (v: unknown): v is OptionId => v === "a" || v === "b" || v === "c" || v === "d";

/**
 * ตรวจข้อสอบ: ทุกข้อในชุดนับเป็นข้อละ 1 คะแนน; ข้อที่ไม่ตอบ/ตอบ optionId ไม่ถูกต้อง = ผิด;
 * ตอบซ้ำข้อเดียวกัน ใช้คำตอบหลังสุด; itemId ที่ไม่อยู่ในชุดถูกเมินเฉย
 */
export function gradeExam(answers: readonly ExamAnswer[], items: readonly TestItem[] = TEST_ITEMS): ExamGrade {
  const latest = new Map<number, OptionId | null>();
  for (const a of answers ?? []) {
    if (!a || typeof a.itemId !== "number") continue;
    latest.set(a.itemId, isOptionId(a.optionId) ? a.optionId : null);
  }
  const results: ExamItemResult[] = items.map((it) => {
    const chosen = latest.get(it.id) ?? null;
    return { itemId: it.id, chosen, correct: chosen !== null && chosen === correctOptionId(it) };
  });
  const byArea: ExamGrade["byArea"] = {
    equipment: { score: 0, total: 0 },
    calculation: { score: 0, total: 0 },
    principle: { score: 0, total: 0 },
  };
  const byObjective: ExamGrade["byObjective"] = { "pure-solution": { score: 0, total: 0 }, dilution: { score: 0, total: 0 } };
  items.forEach((it, i) => {
    byArea[it.area].total += 1;
    byObjective[it.objective].total += 1;
    if (results[i].correct) {
      byArea[it.area].score += 1;
      byObjective[it.objective].score += 1;
    }
  });
  return { score: results.filter((r) => r.correct).length, total: items.length, items: results, byArea, byObjective };
}

/** ตรวจความสมบูรณ์ของข้อมูลข้อสอบ (ใช้ในทดสอบ/ตอนนำเข้า) คืนรายการปัญหา ว่าง = ใช้ได้ */
export function validateTestItems(items: readonly TestItem[]): string[] {
  const problems: string[] = [];
  const ids = new Set<number>();
  for (const it of items) {
    if (ids.has(it.id)) problems.push(`ข้อ ${it.id} ซ้ำ`);
    ids.add(it.id);
    if (it.options.length !== 4) problems.push(`ข้อ ${it.id} ต้องมี 4 ตัวเลือก`);
    if (new Set(it.options).size !== it.options.length) problems.push(`ข้อ ${it.id} มีตัวเลือกซ้ำกัน`);
    if (![0, 1, 2, 3].includes(it.correctIndex)) problems.push(`ข้อ ${it.id} เฉลยไม่ถูกต้อง`);
    if (!it.stem.trim()) problems.push(`ข้อ ${it.id} ไม่มีโจทย์`);
  }
  return problems;
}
