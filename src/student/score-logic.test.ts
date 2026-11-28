import { describe, expect, it } from "vitest";
import { makeAttempt, conceptActions, wrongCalcFor } from "@/core/test-helpers";
import type { HintOpenRecord } from "@/core";
import type { StoredAttempt } from "@/store";
import { mineRows } from "./answers-logic";
import { buildAnswerHintBox, buildResultHintPanel, buildScoreCard, firstAttemptHintNotes } from "./score-logic";

const toStored = (a: ReturnType<typeof makeAttempt>): StoredAttempt => ({ ...a, inProgress: false });
const open = (mission: 1 | 2 | 3 | 4, rowId: string, level: 1 | 2 | 3, attemptNo = 1): HintOpenRecord => ({
  mission,
  rowId,
  level,
  attemptNo,
  atMs: 1_700_000_000_000,
});

describe("score-logic (Topic 5.1)", () => {
  it("ไม่เปิดคำใบ้ → คะแนนด่านเต็ม 100 จาก 100", () => {
    const a = toStored(makeAttempt({ no: 1, mission: 1 }));
    const card = buildScoreCard(a);
    expect(card.score).toBe("100");
    expect(buildResultHintPanel(a, []).count).toBe(0);
    expect(buildAnswerHintBox(1, [a], [])?.sumValue).toBe("100 จาก 100");
  });

  it("เปิดคำใบ้ระดับ 1 ในข้อที่ได้คะแนน → หัก 15% และแสดงชื่อข้อบนหน้าผล", () => {
    const a = toStored(makeAttempt({ no: 1, mission: 2, hintLevels: { "s2.factors": 1 } }));
    const card = buildScoreCard(a);
    // Cognitive 100, Procedural (60*0.85=51 + 40 = 91) → (100+91)/2 = 95.5
    expect(card.score).toBe("95.5");
    const panel = buildResultHintPanel(a, [open(2, "s2.factors", 1)]);
    expect(panel.count).toBe(1);
    expect(panel.rows[0].cut).toBe("\u22129");
  });

  it("เปิดคำใบ้แล้วยังได้ 0 → ซ่อนชื่อข้อในหน้าผล แต่แสดงในกล่องเฉลยหลังครูปิดด่าน", () => {
    const a = toStored(makeAttempt({ no: 1, mission: 2, calc: wrongCalcFor(2), actions: conceptActions(2), hintLevels: { "s2.factors": 1 } }));
    const panel = buildResultHintPanel(a, [open(2, "s2.factors", 1)]);
    expect(panel.rows).toEqual([]);
    expect(panel.hiddenNote).toBeTruthy();

    const box = buildAnswerHintBox(2, [a], [open(2, "s2.factors", 1)])!;
    expect(box.rows[0].rowId).toBe("s2.factors");
    expect(box.rows[0].cut).toBe("0");

    const notes = firstAttemptHintNotes(2, a);
    expect(notes.pending.some((p) => p.rowId === "s2.factors")).toBe(true);
    const rows = mineRows(2, [a]);
    expect(rows.find((r) => r.axis === "การตั้งแฟกเตอร์และหน่วย")?.text).toContain("เปิดคำใบ้ระดับ 1");
  });
});
