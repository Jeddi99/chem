import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { SHEET_NAMES } from "@/core";
import { fakeAttempt } from "@/core/test-helpers";
import { buildWorkbook } from "./xlsx";

describe("xlsx export (Topic 5.1)", () => {
  it("สร้างไฟล์ .xlsx ที่มีครบ 4 แผ่นและอ่านข้อมูลกลับได้", () => {
    const wb = buildWorkbook({
      players: [{ classroom: "ม.4/2", studentNumber: 1 }],
      attempts: [
        fakeAttempt({ no: 1, mission: 1, codes: ["C-PPM"] }),
        fakeAttempt({ no: 1, mission: 2, codes: [] }),
      ],
      exams: [
        { player: { classroom: "ม.4/2", studentNumber: 1 }, phase: "pre", answers: [{ itemId: 1, optionId: "b" }], score: 7 },
        { player: { classroom: "ม.4/2", studentNumber: 1 }, phase: "post", answers: [{ itemId: 1, optionId: "b" }], score: 10 },
      ],
    });
    expect(wb.SheetNames).toEqual([
      SHEET_NAMES.individual,
      SHEET_NAMES.attempts,
      SHEET_NAMES.exam,
      SHEET_NAMES.errors,
    ]);
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const parsed = XLSX.read(buf, { type: "buffer" });
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(parsed.Sheets[SHEET_NAMES.individual]);
    expect(rows[0]["เลขที่"]).toBe(1);
    expect(rows[0]["คะแนนสอบหลัง"]).toBe(10);
  });
});
