import { describe, expect, it } from "vitest";
import type { ExamAnswer, OptionId } from "./exam";
import { TEST_ITEMS, answerKey } from "./exam-key";
import {
  ATTEMPT_COLUMNS,
  ERROR_COLUMNS,
  EXAM_COLUMNS,
  INDIVIDUAL_COLUMNS,
  SHEET_NAMES,
  buildAttemptRows,
  buildErrorSummaryRows,
  buildExamRows,
  buildExportSheets,
  buildIndividualRows,
  type ExamSubmission,
} from "./excel-rows";
import { codesOfMission } from "./error-summary";
import { fakeAttempt, graded } from "./test-helpers";
import type { Attempt } from "./types";

const P = (no: number, classroom = "ม.4/2") => ({ classroom, studentNumber: no });

const correct = (): ExamAnswer[] => TEST_ITEMS.map((i) => ({ itemId: i.id, optionId: answerKey()[i.id] }));
const wrongFirst3 = (): ExamAnswer[] =>
  correct().map((a, i) => (i < 3 ? { itemId: a.itemId, optionId: (a.optionId === "a" ? "b" : "a") as OptionId } : a));

describe("ชื่อแผ่นและหัวคอลัมน์ตาม SCORING.md ข้อ 7", () => {
  it("4 แผ่น: รายบุคคล / ทุกครั้งที่ทำ / ข้อสอบ / สรุปข้อผิดพลาด", () => {
    expect(Object.values(SHEET_NAMES)).toEqual(["รายบุคคล", "ทุกครั้งที่ทำ", "ข้อสอบ", "สรุปข้อผิดพลาด"]);
    expect(Object.keys(buildExportSheets({ attempts: [] }))).toEqual(["รายบุคคล", "ทุกครั้งที่ทำ", "ข้อสอบ", "สรุปข้อผิดพลาด"]);
  });

  it("แผ่นรายบุคคล: ห้องเรียน, เลขที่, คะแนนสอบก่อน, คะแนนสอบหลัง + ต่อด่าน 13 คอลัมน์ x 4 (7d: เพิ่มคะแนนด่านและจำนวนข้อที่เปิดคำใบ้ ครั้งแรก/ครั้งดีสุด)", () => {
    expect(INDIVIDUAL_COLUMNS.slice(0, 4)).toEqual(["ห้องเรียน", "เลขที่", "คะแนนสอบก่อน", "คะแนนสอบหลัง"]);
    expect(INDIVIDUAL_COLUMNS).toHaveLength(4 + 13 * 4);
    expect(INDIVIDUAL_COLUMNS.slice(4, 17)).toEqual([
      "ด่าน 1 Cognitive ครั้งแรก",
      "ด่าน 1 Procedural ครั้งแรก",
      "ด่าน 1 ความแม่นยำครั้งแรก",
      "ด่าน 1 คะแนนด่านครั้งแรก",
      "ด่าน 1 จำนวนข้อที่เปิดคำใบ้ครั้งแรก",
      "ด่าน 1 Cognitive ครั้งดีสุด",
      "ด่าน 1 Procedural ครั้งดีสุด",
      "ด่าน 1 ความแม่นยำครั้งดีสุด",
      "ด่าน 1 คะแนนด่านครั้งดีสุด",
      "ด่าน 1 จำนวนข้อที่เปิดคำใบ้ครั้งดีสุด",
      "ด่าน 1 จำนวนครั้งที่ทำ",
      "ด่าน 1 เวลาครั้งแรก (วินาที)",
      "ด่าน 1 สถานะ",
    ]);
    expect(new Set(INDIVIDUAL_COLUMNS).size).toBe(INDIVIDUAL_COLUMNS.length);
  });

  it("แผ่นทุกครั้งที่ทำ / ข้อสอบ / สรุปข้อผิดพลาด: หัวคอลัมน์ตามข้อ 7", () => {
    expect(ATTEMPT_COLUMNS).toEqual([
      "เลขที่", "ด่าน", "ครั้งที่", "ค่าที่คำนวณ", "ค่าที่ชั่ง/ตวงจริง", "ความเข้มข้นที่ได้",
      "Cognitive", "Procedural", "คะแนนด่าน", "ความแม่นยำ", "รหัสข้อผิดพลาด", "เวลา (วินาที)", "สถานะ",
      "จำนวนข้อที่เปิดคำใบ้", "ระดับคำใบ้รายข้อ",
    ]);
    expect(EXAM_COLUMNS).toHaveLength(1 + 20);
    expect(EXAM_COLUMNS[1]).toBe("ก่อน ข้อ 1");
    expect(EXAM_COLUMNS[20]).toBe("หลัง ข้อ 10");
    expect(ERROR_COLUMNS).toEqual(["ด่าน", "รหัส", "ด้าน", "จำนวนผู้เล่นที่พบ", "คำอธิบาย", "ข้อให้คะแนน", "ทำถูกเอง", "ทำถูกหลังใช้คำใบ้", "ทำผิด"]);
  });

  it("ลำดับคีย์ของทุกแถวตรงกับ *_COLUMNS", () => {
    const attempts: Attempt[] = [fakeAttempt({ no: 1, mission: 2, codes: ["P-SWIRL"] })];
    const exams: ExamSubmission[] = [{ player: P(1), phase: "pre", answers: correct() }];
    const sheets = buildExportSheets({ attempts, exams: graded(exams) });
    expect(Object.keys(sheets["รายบุคคล"][0])).toEqual(INDIVIDUAL_COLUMNS);
    expect(Object.keys(sheets["ทุกครั้งที่ทำ"][0])).toEqual(ATTEMPT_COLUMNS);
    expect(Object.keys(sheets["ข้อสอบ"][0])).toEqual(EXAM_COLUMNS);
    expect(Object.keys(sheets["สรุปข้อผิดพลาด"][0])).toEqual(ERROR_COLUMNS);
  });
});

describe("แผ่น รายบุคคล", () => {
  const attempts: Attempt[] = [
    // เลขที่ 5: ด่าน 2 ทำ 3 ครั้ง (ครั้งแรกแย่ ครั้งที่ 2 ดีสุด ครั้งที่ 3 เกินขีด)
    fakeAttempt({ no: 5, mission: 2, attemptNo: 1, accuracy: 70, cognitive: 50, procedural: 40, durationSec: 300, codes: ["C-FACTOR"] }),
    fakeAttempt({ no: 5, mission: 2, attemptNo: 2, accuracy: 99, cognitive: 100, procedural: 90, durationSec: 250 }),
    fakeAttempt({ no: 5, mission: 2, attemptNo: 3, accuracy: null, status: "redo", cognitive: 100, procedural: 80, durationSec: 100, codes: ["P-OVER"] }),
    fakeAttempt({ no: 5, mission: 1, attemptNo: 1, accuracy: 100, cognitive: 100, procedural: 100, durationSec: 60 }),
    // ด่าน 3: ครั้งเดียวไม่เสร็จ
    fakeAttempt({ no: 5, mission: 3, attemptNo: 1, accuracy: null, status: "incomplete", durationSec: null }),
    // เลขที่ 6: เกินขีดอย่างเดียวในด่าน 2
    fakeAttempt({ no: 6, mission: 2, attemptNo: 1, accuracy: null, status: "redo", cognitive: 60, procedural: 70, durationSec: 90, codes: ["P-OVER"] }),
  ];
  const exams: ExamSubmission[] = [
    { player: P(5), phase: "pre", answers: wrongFirst3() }, // 7 คะแนน
    { player: P(5), phase: "post", answers: correct() }, // 10 คะแนน
  ];
  const rows = buildIndividualRows({ players: [P(5), P(6), P(7)], attempts, exams: graded(exams) });
  const r5 = rows.find((r) => r["เลขที่"] === 5)!;
  const r6 = rows.find((r) => r["เลขที่"] === 6)!;
  const r7 = rows.find((r) => r["เลขที่"] === 7)!;

  it("มีทุกคนที่ส่งชื่อมา เรียงตามเลขที่ รวมคนที่ยังไม่ได้ทำอะไร", () => {
    expect(rows.map((r) => r["เลขที่"])).toEqual([5, 6, 7]);
    expect(rows.every((r) => r["ห้องเรียน"] === "ม.4/2")).toBe(true);
  });

  it("คะแนนสอบก่อน/หลังจากการตรวจข้อสอบ; คนที่ไม่ได้สอบ = ช่องว่าง", () => {
    expect([r5["คะแนนสอบก่อน"], r5["คะแนนสอบหลัง"]]).toEqual([7, 10]);
    expect([r6["คะแนนสอบก่อน"], r6["คะแนนสอบหลัง"]]).toEqual([null, null]);
  });

  it("ด่าน 2: ครั้งแรก, ครั้งดีสุด (จากครั้งเดียวกัน), จำนวนครั้ง, เวลาครั้งแรก, สถานะ", () => {
    expect(r5["ด่าน 2 Cognitive ครั้งแรก"]).toBe(50);
    expect(r5["ด่าน 2 Procedural ครั้งแรก"]).toBe(40);
    expect(r5["ด่าน 2 ความแม่นยำครั้งแรก"]).toBe(70);
    expect(r5["ด่าน 2 Cognitive ครั้งดีสุด"]).toBe(100);
    expect(r5["ด่าน 2 Procedural ครั้งดีสุด"]).toBe(90);
    expect(r5["ด่าน 2 ความแม่นยำครั้งดีสุด"]).toBe(99);
    expect(r5["ด่าน 2 จำนวนครั้งที่ทำ"]).toBe(3);
    expect(r5["ด่าน 2 เวลาครั้งแรก (วินาที)"]).toBe(300);
    expect(r5["ด่าน 2 สถานะ"]).toBe("เสร็จ");
  });

  it("ด่านที่มีแต่ครั้งเกินขีด/ไม่เสร็จ = สถานะ ไม่เสร็จ, ครั้งดีสุดว่าง แต่ครั้งแรกที่มีผลยังแสดง", () => {
    expect(r6["ด่าน 2 สถานะ"]).toBe("ไม่เสร็จ");
    expect(r6["ด่าน 2 Cognitive ครั้งดีสุด"]).toBeNull();
    expect(r6["ด่าน 2 ความแม่นยำครั้งดีสุด"]).toBeNull();
    expect(r6["ด่าน 2 ความแม่นยำครั้งแรก"]).toBeNull(); // ครั้งแรกเกินขีด ไม่มีความแม่นยำ
    expect(r6["ด่าน 2 Cognitive ครั้งแรก"]).toBe(60);
    expect(r6["ด่าน 2 จำนวนครั้งที่ทำ"]).toBe(1);
    expect(r5["ด่าน 3 สถานะ"]).toBe("ไม่เสร็จ");
    expect(r5["ด่าน 3 Cognitive ครั้งแรก"]).toBeNull();
    expect(r5["ด่าน 3 เวลาครั้งแรก (วินาที)"]).toBeNull();
    expect(r5["ด่าน 3 จำนวนครั้งที่ทำ"]).toBe(1);
  });

  it("ด่านที่ไม่ได้ทำ: สถานะ ไม่ได้ทำ จำนวนครั้ง 0 ที่เหลือว่าง", () => {
    expect(r5["ด่าน 4 สถานะ"]).toBe("ไม่ได้ทำ");
    expect(r5["ด่าน 4 จำนวนครั้งที่ทำ"]).toBe(0);
    for (const c of INDIVIDUAL_COLUMNS.filter((c) => c.startsWith("ด่าน 4") && !c.includes("สถานะ") && !c.includes("จำนวน"))) {
      expect(r7[c], c).toBeNull();
    }
    expect(r7["ด่าน 1 สถานะ"]).toBe("ไม่ได้ทำ");
  });

  it("ผู้เล่นที่ปรากฏเฉพาะในครั้งที่ทำก็มีแถว (ไม่ต้องส่ง players)", () => {
    const only = buildIndividualRows({ attempts: [fakeAttempt({ no: 9, mission: 1 })] });
    expect(only.map((r) => r["เลขที่"])).toEqual([9]);
  });
});

describe("แผ่น ทุกครั้งที่ทำ", () => {
  const attempts: Attempt[] = [
    fakeAttempt({ no: 2, mission: 3, attemptNo: 1, accuracy: 99.975, concentrationMolL: 0.04001, ownCalcValue: 10, measuredValue: 10, cognitive: 100, procedural: 100, durationSec: 321 }),
    fakeAttempt({ no: 1, mission: 2, attemptNo: 2, accuracy: 98.4, concentrationMolL: 0.393561, ownCalcValue: 2.3, measuredValue: 2.3, cognitive: 100, procedural: 100, durationSec: 100, codes: ["P-RINSE-B", "P-SWIRL"] }),
    fakeAttempt({ no: 1, mission: 2, attemptNo: 1, accuracy: null, status: "redo", concentrationMolL: null, cognitive: 100, procedural: 80, durationSec: 80, codes: ["P-OVER"] }),
    fakeAttempt({ no: 1, mission: 1, attemptNo: 1, status: "incomplete", durationSec: null }),
  ];
  const rows = buildAttemptRows({ attempts });

  it("หนึ่งแถวต่อหนึ่งครั้งที่ทำ เรียงเลขที่ ด่าน ครั้งที่", () => {
    expect(rows.map((r) => [r["เลขที่"], r["ด่าน"], r["ครั้งที่"]])).toEqual([
      [1, 1, 1],
      [1, 2, 1],
      [1, 2, 2],
      [2, 3, 1],
    ]);
  });

  it("ค่าที่คำนวณ/ชั่งตวงจริง/ความเข้มข้น/คะแนน 3 ค่า/รหัสทั้งหมด/เวลา", () => {
    const r = rows[2];
    expect(r["ค่าที่คำนวณ"]).toBe(2.3);
    expect(r["ค่าที่ชั่ง/ตวงจริง"]).toBe(2.3);
    expect(r["ความเข้มข้นที่ได้"]).toBe(0.393561);
    expect(r["Cognitive"]).toBe(100);
    expect(r["Procedural"]).toBe(100);
    expect(r["ความแม่นยำ"]).toBe(98.4);
    expect(r["รหัสข้อผิดพลาด"]).toBe("P-RINSE-B, P-SWIRL");
    expect(r["เวลา (วินาที)"]).toBe(100);
    expect(r["สถานะ"]).toBe("เสร็จ");
  });

  it("ครั้งที่เกินขีด: ไม่มีความแม่นยำ/ความเข้มข้น มี P-OVER; ครั้งที่ไม่เสร็จ: ไม่มีคะแนนใด ๆ", () => {
    expect(rows[1]["ความแม่นยำ"]).toBeNull();
    expect(rows[1]["ความเข้มข้นที่ได้"]).toBeNull();
    expect(rows[1]["รหัสข้อผิดพลาด"]).toBe("P-OVER");
    expect(rows[1]["สถานะ"]).toBe("ทำใหม่ (เกินขีด)");
    expect(rows[0]["Cognitive"]).toBeNull();
    expect(rows[0]["รหัสข้อผิดพลาด"]).toBe("");
    expect(rows[0]["เวลา (วินาที)"]).toBeNull();
    expect(rows[0]["สถานะ"]).toBe("ไม่เสร็จ");
  });
});

describe("แผ่น ข้อสอบ", () => {
  const exams: ExamSubmission[] = [
    { player: P(3), phase: "pre", answers: [{ itemId: 1, optionId: "c" }, { itemId: 2, optionId: "a" }, { itemId: 3, optionId: null }] },
    { player: P(3), phase: "post", answers: correct() },
    // ส่งซ้ำ ใช้ฉบับหลังสุด
    { player: P(4), phase: "pre", answers: [{ itemId: 1, optionId: "a" }] },
    { player: P(4), phase: "pre", answers: [{ itemId: 1, optionId: "d" }] },
  ];
  const rows = buildExamRows({ attempts: [], exams });

  it("คำตอบรายข้อเป็นอักษรของตัวเลือกเดิม ก-ง; ไม่ตอบ/ยังไม่สอบ = ว่าง", () => {
    const r3 = rows.find((r) => r["เลขที่"] === 3)!;
    expect(r3["ก่อน ข้อ 1"]).toBe("ค");
    expect(r3["ก่อน ข้อ 2"]).toBe("ก");
    expect(r3["ก่อน ข้อ 3"]).toBeNull();
    expect(r3["ก่อน ข้อ 4"]).toBeNull();
    expect(["หลัง ข้อ 1", "หลัง ข้อ 2", "หลัง ข้อ 3", "หลัง ข้อ 4", "หลัง ข้อ 5", "หลัง ข้อ 6", "หลัง ข้อ 7", "หลัง ข้อ 8", "หลัง ข้อ 9", "หลัง ข้อ 10"].map((k) => r3[k])).toEqual(
      ["ค", "ข", "ข", "ก", "ค", "ข", "ค", "ง", "ก", "ค"],
    );
    const r4 = rows.find((r) => r["เลขที่"] === 4)!;
    expect(r4["ก่อน ข้อ 1"]).toBe("ง");
    expect(r4["หลัง ข้อ 1"]).toBeNull();
  });
});

describe("แผ่น สรุปข้อผิดพลาด", () => {
  const attempts: Attempt[] = [
    fakeAttempt({ no: 1, mission: 2, codes: ["P-RINSE-B", "C-FACTOR"] }),
    fakeAttempt({ no: 2, mission: 2, codes: ["P-RINSE-B"] }),
    fakeAttempt({ no: 2, mission: 2, attemptNo: 2, codes: ["P-SWIRL"] }), // ไม่ใช่ครั้งแรก
    fakeAttempt({ no: 3, mission: 4, codes: ["C-V75"] }),
  ];
  const rows = buildErrorSummaryRows({ attempts });

  it("รหัส ด้าน จำนวนผู้เล่นที่พบ แยกตามด่าน (ครั้งแรกเท่านั้น) รวมจำนวน 0", () => {
    const get = (m: number, c: string) => rows.find((r) => r["ด่าน"] === m && r["รหัส"] === c);
    expect(get(2, "P-RINSE-B")).toMatchObject({ ด้าน: "Procedural", จำนวนผู้เล่นที่พบ: 2 });
    expect(get(2, "C-FACTOR")).toMatchObject({ ด้าน: "Calculation", จำนวนผู้เล่นที่พบ: 1 });
    expect(get(2, "P-SWIRL")).toMatchObject({ จำนวนผู้เล่นที่พบ: 0 });
    expect(get(4, "C-V75")).toMatchObject({ ด้าน: "Calculation", จำนวนผู้เล่นที่พบ: 1 });
    expect(get(1, "E-BEAKER")).toMatchObject({ ด้าน: "Equipment", จำนวนผู้เล่นที่พบ: 0 });
    expect(rows.length).toBe([1, 2, 3, 4].reduce((s, m) => s + codesOfMission(m as 1 | 2 | 3 | 4).length, 0));
  });
});
