import { describe, expect, it } from "vitest";
import { MISSION_IDS } from "./index";
import { scoreAttempt } from "./server";
import { calcFor, conceptActions, wrongCalcFor } from "./test-helpers";

describe("scoring (Topic 5.1)", () => {
  it("ทำถูกครบทุกส่วนในด่าน 1-4 ได้ Cognitive 100, Procedural 100, ความแม่นยำ 100%, ไม่มี error", () => {
    for (const m of MISSION_IDS) {
      const scored = scoreAttempt({ mission: m, calc: calcFor(m), actions: conceptActions(m) });
      expect(scored.status).toBe("completed");
      expect(scored.result?.cognitive).toBe(100);
      expect(scored.result?.procedural).toBe(100);
      expect(scored.result?.accuracyPct).toBeCloseTo(100, 6);
      expect(scored.result?.errors).toEqual([]);
    }
  });

  it("ด่าน 1 ตอบ ppm ผิด → หัก 35 คะแนน Cognitive และติดรหัส C-PPM", () => {
    const scored = scoreAttempt({
      mission: 1,
      calc: calcFor(1),
      actions: conceptActions(1, { "s1.ppm": "8-ppm" }),
    });
    expect(scored.result?.cognitive).toBe(65);
    expect(scored.result?.procedural).toBe(100);
    expect(scored.result?.errors.map((e) => e.code)).toEqual(["C-PPM"]);
  });

  it("ด่าน 2-4 ต่อแฟกเตอร์ผิดและคำตอบผิด → ได้ Procedural 0 และติด E-FACTOR/E-UNIT + P-ANSWER", () => {
    for (const m of [2, 3, 4] as const) {
      const scored = scoreAttempt({
        mission: m,
        calc: wrongCalcFor(m, 99),
        actions: conceptActions(m),
      });
      expect(scored.result?.cognitive).toBe(100);
      expect(scored.result?.procedural).toBe(0);
      expect(scored.result?.errors.some((e) => e.code === "P-ANSWER")).toBe(true);
    }
  });

  it("ยังไม่ส่ง finish → status incomplete และ result เป็น null", () => {
    const scored = scoreAttempt({
      mission: 1,
      calc: calcFor(1),
      actions: [{ type: "select-concept", questionId: "s1.solute", optionId: "sucrose-200" }],
    });
    expect(scored.status).toBe("incomplete");
    expect(scored.result).toBeNull();
  });
});
