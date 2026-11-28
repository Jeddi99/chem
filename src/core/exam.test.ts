import { describe, expect, it } from "vitest";
import { PUBLIC_TEST_ITEMS, buildExamForm } from "./exam";
import { TEST_ITEMS, answerKey, gradeExam, validateTestItems } from "./exam-key";

describe("exam (Topic 5.1)", () => {
  it("ข้อสอบ 10 ข้อสมบูรณ์และฉบับสาธารณะตรงกับฉบับเต็มทุกข้อ", () => {
    expect(TEST_ITEMS).toHaveLength(10);
    expect(PUBLIC_TEST_ITEMS).toHaveLength(10);
    expect(validateTestItems(TEST_ITEMS)).toEqual([]);
    for (let i = 0; i < 10; i++) {
      expect(PUBLIC_TEST_ITEMS[i].id).toBe(TEST_ITEMS[i].id);
      expect(PUBLIC_TEST_ITEMS[i].stem).toBe(TEST_ITEMS[i].stem);
      expect(PUBLIC_TEST_ITEMS[i].options).toEqual(TEST_ITEMS[i].options);
    }
  });

  it("ตอบถูกทุกข้อได้ 10/10 และสลับลำดับตาม seed อย่างสม่ำเสมอ", () => {
    const key = answerKey();
    const answers = TEST_ITEMS.map((it) => ({ itemId: it.id, optionId: key[it.id] }));
    const g = gradeExam(answers);
    expect(g.score).toBe(10);
    expect(g.total).toBe(10);

    const a = buildExamForm("R1:14:pre");
    const b = buildExamForm("R1:14:pre");
    expect(a.items.map((x) => x.itemId)).toEqual(b.items.map((x) => x.itemId));
  });
});
