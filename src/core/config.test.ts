import { describe, expect, it } from "vitest";
import {
  ERROR_CODE_INFO,
  ERROR_CODE_ORDER,
  MISSION_IDS,
  SCORE_ROW_NAMES,
  SCORE_TABLE,
  getMission,
  maxPointsOf,
  sortUniqueCodes,
} from "./index";
import { CONCEPT_KEYS, getMissionKey, hintTextOf } from "./server";

describe("scoring-config (Topic 5.1)", () => {
  it("ทุกด่าน 1-4 มีคะแนนเต็ม Cognitive = 100 และ Procedural = 100", () => {
    for (const m of MISSION_IDS) {
      expect(maxPointsOf(m, "cognitive")).toBe(100);
      expect(maxPointsOf(m, "procedural")).toBe(100);
    }
  });

  it("ทุกข้อแนวคิดใน MISSIONS มีเฉลยใน CONCEPT_KEYS และมีแถวคะแนนใน SCORE_TABLE", () => {
    for (const m of MISSION_IDS) {
      const def = getMission(m);
      const rowIds = new Set(SCORE_TABLE[m].map((r) => r.id));
      for (const q of def.conceptQuestions) {
        expect(rowIds.has(q.id)).toBe(true);
        expect(CONCEPT_KEYS[q.id]).toBeTruthy();
        expect(q.options.some((o) => o.id === CONCEPT_KEYS[q.id])).toBe(true);
      }
      expect(getMissionKey(m).calcSteps.length).toBe(1);
    }
  });

  it("ทุกแถวใน SCORE_TABLE มีชื่อใน SCORE_ROW_NAMES และคำใบ้ 3 ระดับใน HINT_TEXTS", () => {
    for (const m of MISSION_IDS) {
      for (const row of SCORE_TABLE[m]) {
        expect(SCORE_ROW_NAMES[row.id]).toBeTruthy();
        expect((hintTextOf(row.id, 1) ?? "").length).toBeGreaterThan(0);
        expect((hintTextOf(row.id, 2) ?? "").length).toBeGreaterThan(0);
        expect((hintTextOf(row.id, 3) ?? "").length).toBeGreaterThan(0);
      }
    }
  });

  it("รหัสข้อผิดพลาดทุกตัวมีด้านตรงกับอักษรนำหน้า (C/E/P)", () => {
    for (const code of ERROR_CODE_ORDER) {
      const prefix = code[0];
      const expected = prefix === "C" ? "calculation" : prefix === "E" ? "equipment" : "procedural";
      expect(ERROR_CODE_INFO[code].domain).toBe(expected);
    }
  });

  it("sortUniqueCodes ตัดตัวซ้ำและเรียงตาม ERROR_CODE_ORDER", () => {
    expect(sortUniqueCodes(["P-ANSWER", "C-SOLUTE", "E-FACTOR", "C-SOLUTE"])).toEqual([
      "C-SOLUTE",
      "E-FACTOR",
      "P-ANSWER",
    ]);
  });
});
