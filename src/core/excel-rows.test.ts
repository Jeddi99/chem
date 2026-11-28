import { describe, expect, it } from "vitest";
import {
  ATTEMPT_COLUMNS,
  ERROR_COLUMNS,
  EXAM_COLUMNS,
  INDIVIDUAL_COLUMNS,
  SHEET_NAMES,
  buildExportSheets,
} from "./excel-rows";
import { fakeAttempt } from "./test-helpers";

describe("excel-rows (Topic 5.1)", () => {
  it("สร้างข้อมูลครบ 4 แผ่นตรงตามหัวคอลัมน์", () => {
    const attempts = [
      fakeAttempt({ no: 5, mission: 1, attemptNo: 1, codes: ["C-PPM"], accuracy: 80 }),
      fakeAttempt({ no: 5, mission: 1, attemptNo: 2, codes: [], accuracy: 100 }),
      fakeAttempt({ no: 8, mission: 2, attemptNo: 1, codes: ["E-UNIT"], accuracy: 50 }),
    ];
    const sheets = buildExportSheets({
      players: [
        { classroom: "ม.4/2", studentNumber: 5 },
        { classroom: "ม.4/2", studentNumber: 8 },
      ],
      attempts,
      exams: [
        { player: { classroom: "ม.4/2", studentNumber: 5 }, phase: "pre", answers: [{ itemId: 1, optionId: "b" }], score: 6 },
        { player: { classroom: "ม.4/2", studentNumber: 5 }, phase: "post", answers: [{ itemId: 1, optionId: "b" }], score: 9 },
      ],
    });
    expect(Object.keys(sheets[SHEET_NAMES.individual][0])).toEqual(INDIVIDUAL_COLUMNS);
    expect(Object.keys(sheets[SHEET_NAMES.attempts][0])).toEqual(ATTEMPT_COLUMNS);
    expect(Object.keys(sheets[SHEET_NAMES.exam][0])).toEqual(EXAM_COLUMNS);
    expect(Object.keys(sheets[SHEET_NAMES.errors][0])).toEqual(ERROR_COLUMNS);
    expect(sheets[SHEET_NAMES.individual][0]["คะแนนสอบก่อน"]).toBe(6);
    expect(sheets[SHEET_NAMES.individual][0]["คะแนนสอบหลัง"]).toBe(9);
    expect(sheets[SHEET_NAMES.errors].some((r) => r["รหัส"] === "C-PPM")).toBe(true);
  });
});
