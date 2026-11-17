import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  OPTION_IDS,
  OPTION_LABEL_TH,
  buildExamForm,
  type ExamAnswer,
  type OptionId,
} from "./exam";
import { TEST_ITEMS, answerKey, correctOptionId, gradeExam, validateTestItems } from "./exam-key";

/** เฉลยตาม docs/TEST-ITEMS.md ตารางเฉลย (เขียนแยกด้วยมือ ไม่อ่านจากไฟล์ข้อมูล) */
const EXPECTED_KEY_TH = ["ค", "ข", "ข", "ก", "ค", "ข", "ค", "ง", "ก", "ค"];
const TH_TO_ID: Record<string, OptionId> = { ก: "a", ข: "b", ค: "c", ง: "d" };

describe("ข้อมูลข้อสอบ 10 ข้อ", () => {
  it("ครบ 10 ข้อ ข้อ 1-10 ตัวเลือกข้อละ 4 ไม่ซ้ำ", () => {
    expect(TEST_ITEMS.map((i) => i.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(validateTestItems(TEST_ITEMS)).toEqual([]);
  });

  it("เฉลยตรง docs/TEST-ITEMS.md ทั้ง 10 ข้อ", () => {
    const key = answerKey();
    EXPECTED_KEY_TH.forEach((th, i) => expect(key[i + 1], `ข้อ ${i + 1}`).toBe(TH_TO_ID[th]));
    expect(TEST_ITEMS.map((i) => OPTION_LABEL_TH[correctOptionId(i)])).toEqual(EXPECTED_KEY_TH);
  });

  it("โครงสร้างด้านและจุดประสงค์ตรงตารางใน TEST-ITEMS.md", () => {
    const ids = (f: (i: (typeof TEST_ITEMS)[number]) => boolean) => TEST_ITEMS.filter(f).map((i) => i.id);
    expect(ids((i) => i.area === "equipment")).toEqual([1, 2, 10]);
    expect(ids((i) => i.area === "calculation")).toEqual([3, 4, 5, 6]);
    expect(ids((i) => i.area === "principle")).toEqual([7, 8, 9]);
    expect(ids((i) => i.objective === "pure-solution")).toEqual([2, 3, 4, 5, 8, 9]);
    expect(ids((i) => i.objective === "dilution")).toEqual([1, 6, 7, 10]);
  });

  it("เฉลยเชิงเนื้อหา: ข้อ 3 = 5.0 กรัม, ข้อ 5 = 0.2000, ข้อ 6 = 12.5 mL, ข้อ 10 = ปิเปตต์ 5.0 mL ขวด 250", () => {
    const text = (id: number) => TEST_ITEMS[id - 1].options[TEST_ITEMS[id - 1].correctIndex];
    expect(text(3)).toBe("5.0 กรัม");
    expect(text(5)).toBe("0.2000 โมลต่อลิตร");
    expect(text(6)).toBe("12.5 มิลลิลิตร");
    expect(text(10)).toContain("ขวดกำหนดปริมาตร 250 มิลลิลิตร");
    expect(text(1)).toBe("ปิเปตต์");
    expect(text(2)).toBe("ขวดกำหนดปริมาตร");
    expect(text(7)).toBe("จำนวนโมลของตัวละลาย");
    expect(text(9)).toBe("น้อยกว่าที่ต้องการ");
  });

  const docs = path.resolve(__dirname, "../../../docs/TEST-ITEMS.md");
  it.skipIf(!existsSync(docs))("ข้อความโจทย์ ตัวเลือก และเฉลยตรงไฟล์ docs/TEST-ITEMS.md ทุกตัวอักษร (อ่านอย่างเดียว)", () => {
    const md = readFileSync(docs, "utf8");
    const exam = md.split("## ข้อสอบ")[1].split("## เฉลยและเหตุผล")[0];
    const answers = md.split("## เฉลยและเหตุผล")[1];
    for (const it of TEST_ITEMS) {
      expect(exam, `โจทย์ข้อ ${it.id}`).toContain(`**${it.id}.** ${it.stem}\n`);
      it.options.forEach((o, k) => expect(exam, `ข้อ ${it.id} ตัวเลือก ${k}`).toContain(`- ${["ก", "ข", "ค", "ง"][k]}. ${o}\n`));
      expect(answers).toContain(`| ${it.id} | ${EXPECTED_KEY_TH[it.id - 1]} | ${it.rationale} |`);
    }
    expect((exam.match(/^\*\*\d+\.\*\*/gm) ?? []).length).toBe(10);
  });
});

describe("buildExamForm: สลับด้วย seed", () => {
  it("seed เดิม → แบบสอบเดิมทุกประการ (ลำดับข้อและลำดับตัวเลือก)", () => {
    const a = buildExamForm("ห้อง1:14:pre");
    const b = buildExamForm("ห้อง1:14:pre");
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(buildExamForm(12345)).toEqual(buildExamForm(12345));
    expect(buildExamForm(12345)).toEqual(buildExamForm("12345")); // เลขกับข้อความเดียวกัน = seed เดียวกัน
  });

  it("seed ต่างกัน → แบบสอบต่างกัน (ลำดับข้อและตัวเลือก)", () => {
    const orders = new Set<string>();
    const optionOrders = new Set<string>();
    for (let n = 0; n < 50; n++) {
      const f = buildExamForm(`s${n}`);
      orders.add(f.items.map((i) => i.itemId).join(","));
      optionOrders.add(f.items.map((i) => i.options.map((o) => o.optionId).join("")).join("|"));
    }
    expect(orders.size).toBeGreaterThan(45);
    expect(optionOrders.size).toBeGreaterThan(45);
  });

  it("แบบสอบเป็นการสลับของข้อ 1-10 ครบ ไม่ซ้ำ position 1-10 และแต่ละข้อมีตัวเลือก a-d ครบข้อความเดิม", () => {
    for (let n = 0; n < 30; n++) {
      const f = buildExamForm(`perm${n}`);
      expect(f.items.map((i) => i.itemId).sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(f.items.map((i) => i.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      for (const fi of f.items) {
        const orig = TEST_ITEMS[fi.itemId - 1];
        expect(fi.stem).toBe(orig.stem);
        expect(fi.options.map((o) => o.optionId).sort()).toEqual([...OPTION_IDS]);
        for (const o of fi.options) expect(o.text).toBe(orig.options[OPTION_IDS.indexOf(o.optionId)]);
      }
    }
  });

  it("ตัวเลือกของแต่ละข้อไม่ขึ้นกับตำแหน่งข้อ (seed เดียวกัน ข้อเดียวกันได้ลำดับตัวเลือกเดิม)", () => {
    const f = buildExamForm("fixed");
    const opts = (form: typeof f, id: number) => form.items.find((i) => i.itemId === id)!.options.map((o) => o.optionId).join("");
    // ตัดข้อสอบให้เหลือบางข้อ ลำดับตัวเลือกของข้อที่เหลือต้องเท่าเดิม
    const f2 = buildExamForm("fixed", TEST_ITEMS.filter((i) => i.id % 2 === 0));
    for (const id of [2, 4, 6, 8, 10]) expect(opts(f2, id)).toBe(opts(f, id));
  });

  it("ตำแหน่งเฉลยกระจายในทั้ง 4 ตำแหน่ง ไม่เอนเอียงมาก (2000 seed)", () => {
    const counts = [0, 0, 0, 0];
    const N = 2000;
    for (let n = 0; n < N; n++) {
      const f = buildExamForm(`dist${n}`);
      // ข้อ 3 เป็นตัวแทน
      const it = f.items.find((i) => i.itemId === 3)!;
      counts[it.options.findIndex((o) => o.optionId === "b")] += 1;
    }
    for (const c of counts) {
      expect(c).toBeGreaterThan(N * 0.2);
      expect(c).toBeLessThan(N * 0.3);
    }
  });

  it("ฟอร์มที่ส่งให้ผู้เล่นไม่มีฟิลด์เฉลย/เหตุผล", () => {
    const f = buildExamForm("x");
    const json = JSON.stringify(f);
    expect(json).not.toContain("correct");
    expect(json).not.toContain("rationale");
    expect(Object.keys(f.items[0]).sort()).toEqual(["itemId", "options", "position", "stem"]);
    expect(Object.keys(f.items[0].options[0]).sort()).toEqual(["optionId", "text"]);
  });
});

describe("gradeExam: ตัวตรวจคะแนน", () => {
  const key = answerKey();
  const allCorrect = (): ExamAnswer[] => TEST_ITEMS.map((i) => ({ itemId: i.id, optionId: key[i.id] }));

  it("ตอบถูกหมด = 10/10, แยกด้านและจุดประสงค์", () => {
    const g = gradeExam(allCorrect());
    expect(g.score).toBe(10);
    expect(g.total).toBe(10);
    expect(g.byArea).toEqual({ equipment: { score: 3, total: 3 }, calculation: { score: 4, total: 4 }, principle: { score: 3, total: 3 } });
    expect(g.byObjective).toEqual({ "pure-solution": { score: 6, total: 6 }, dilution: { score: 4, total: 4 } });
  });

  it("ไม่ตอบเลข/ตอบผิดทั้งหมด = 0", () => {
    expect(gradeExam([]).score).toBe(0);
    const allWrong = TEST_ITEMS.map((i) => ({ itemId: i.id, optionId: OPTION_IDS[(i.correctIndex + 1) % 4] }));
    const g = gradeExam(allWrong);
    expect(g.score).toBe(0);
    expect(g.items.every((r) => !r.correct && r.chosen !== null)).toBe(true);
  });

  it("ตรวจตาม optionId เดิม ไม่ขึ้นกับลำดับที่สลับ: เลือกจากข้อความของตัวเลือกที่ถูกในแบบสอบใด ๆ ได้เต็ม", () => {
    for (const seed of ["a", "b", "c", 7, 99]) {
      const form = buildExamForm(seed);
      const answers: ExamAnswer[] = form.items.map((fi) => {
        const orig = TEST_ITEMS[fi.itemId - 1];
        const rightText = orig.options[orig.correctIndex];
        return { itemId: fi.itemId, optionId: fi.options.find((o) => o.text === rightText)!.optionId };
      });
      expect(gradeExam(answers).score, String(seed)).toBe(10);
    }
  });

  it("ตอบถูกบางข้อ: นับถูกต้องและรายงานรายข้อ", () => {
    const answers = allCorrect();
    answers[2] = { itemId: 3, optionId: "a" }; // ข้อ 3 ผิด
    answers[9] = { itemId: 10, optionId: null }; // ข้อ 10 ไม่ตอบ
    const g = gradeExam(answers);
    expect(g.score).toBe(8);
    expect(g.items.find((r) => r.itemId === 3)).toEqual({ itemId: 3, chosen: "a", correct: false });
    expect(g.items.find((r) => r.itemId === 10)).toEqual({ itemId: 10, chosen: null, correct: false });
    expect(g.byArea.calculation.score).toBe(3);
    expect(g.byArea.equipment.score).toBe(2);
  });

  it("ตอบซ้ำข้อเดียวกันใช้คำตอบหลังสุด; itemId แปลก/optionId ผิดชนิดถูกเมินหรือนับผิด ไม่ล้ม", () => {
    const g = gradeExam([
      { itemId: 1, optionId: "a" },
      { itemId: 1, optionId: "c" }, // หลังสุดถูก
      { itemId: 99, optionId: "a" },
      { itemId: 2, optionId: "z" as OptionId },
      null as unknown as ExamAnswer,
      { itemId: "3" as unknown as number, optionId: "b" },
    ]);
    expect(g.items.find((r) => r.itemId === 1)?.correct).toBe(true);
    expect(g.items.find((r) => r.itemId === 2)).toEqual({ itemId: 2, chosen: null, correct: false });
    expect(g.score).toBe(1);
    expect(g.items).toHaveLength(10);
  });

  it("validateTestItems จับข้อมูลเสีย", () => {
    const bad = [{ ...TEST_ITEMS[0], options: ["x", "x", "y", "z"] as const }, { ...TEST_ITEMS[0] }];
    const problems = validateTestItems(bad as unknown as typeof TEST_ITEMS);
    expect(problems.some((p) => p.includes("ซ้ำ"))).toBe(true);
    expect(problems.some((p) => p.includes("ตัวเลือกซ้ำ"))).toBe(true);
  });
});
