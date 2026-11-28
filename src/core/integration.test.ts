import { describe, expect, it } from "vitest";
import { MISSION_IDS, SHEET_NAMES, buildExportSheets, rankOverall, summarizeErrors } from "./index";
import { calcFor, conceptActions, makeAttempt, wrongCalcFor } from "./test-helpers";

describe("core integration (Topic 5.1)", () => {
  it("เล่นครบ 4 ด่าน 3 คน → จัดอันดับ สรุปข้อผิดพลาด และสร้างแผ่น Excel ได้ครบ", () => {
    const attempts = [
      // เลขที่ 1: ถูกทุกด่าน
      ...MISSION_IDS.map((m) => makeAttempt({ no: 1, mission: m, durationSec: 45 })),
      // เลขที่ 2: ด่าน 1-3 ถูก, ด่าน 4 ผิดแฟกเตอร์
      ...([1, 2, 3] as const).map((m) => makeAttempt({ no: 2, mission: m, durationSec: 50 })),
      makeAttempt({ no: 2, mission: 4, calc: wrongCalcFor(4), actions: conceptActions(4), durationSec: 70 }),
      // เลขที่ 3: ด่าน 1-4 ผิดแนวคิดบางข้อ
      makeAttempt({ no: 3, mission: 1, calc: calcFor(1), actions: conceptActions(1, { "s1.ppm": "8-ppm" }), durationSec: 60 }),
    ];

    const overall = rankOverall(attempts);
    expect(overall.entries[0].player.studentNumber).toBe(1);
    expect(overall.entries[0].score).toBe(400);

    const errSummary = summarizeErrors(attempts);
    expect(errSummary.rows.some((r) => r.code === "C-PPM")).toBe(true);
    expect(errSummary.rows.some((r) => r.code === "P-ANSWER")).toBe(true);

    const sheets = buildExportSheets({ attempts });
    expect(sheets[SHEET_NAMES.individual]).toHaveLength(3);
    expect(sheets[SHEET_NAMES.attempts]).toHaveLength(9);
  });
});
