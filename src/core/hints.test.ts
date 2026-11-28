import { describe, expect, it } from "vitest";
import { applyHints, missionScoreOf } from "./hints";
import { lackingRowIds, pickHintRowId } from "./hints-pick";
import { calcFor, conceptActions, makeAttempt, wrongCalcFor } from "./test-helpers";

describe("hints & hints-pick (Topic 5.1)", () => {
  it("pickHintRowId เลือกข้อแรกที่ยังขาดตามลำดับ SCORE_TABLE และคืน null เมื่อครบทุกข้อ", () => {
    expect(pickHintRowId({ mission: 1, calc: null, actions: [] })).toBe("s1.solute");
    expect(pickHintRowId({ mission: 1, calc: calcFor(1), actions: conceptActions(1).filter((a) => a.type !== "finish") })).toBeNull();
    expect(lackingRowIds({ mission: 2, calc: wrongCalcFor(2), actions: conceptActions(2).filter((a) => a.type !== "finish") })).toEqual([
      "s2.factors",
      "s2.answer",
    ]);
  });

  it("หักคะแนนเฉพาะข้อที่เปิดคำใบ้ตามระดับสูงสุด (15% / 30% / 50%)", () => {
    const a = makeAttempt({ no: 14, mission: 2, hintLevels: { "s2.factors": 2 } });
    const h = applyHints(a.result!, a.hintLevels);
    expect(h.rows.find((r) => r.rowId === "s2.factors")).toMatchObject({ earned: 60, remain: 42 });
    // Cognitive 100 + Procedural (42 + 40 = 82) ÷ 2 = 91
    expect(missionScoreOf(a)).toBeCloseTo(91, 6);
  });
});
