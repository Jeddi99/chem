import { describe, expect, it } from "vitest";
import { sanitizeChain } from "./factor-label";
import { scoreAttempt } from "./server";
import { calcFor, conceptActions } from "./test-helpers";

describe("qa-edge (Topic 5.1)", () => {
  it("ไม่ล้มเมื่อได้รับ chain หรือ action ที่เสียหายจากไคลเอนต์", () => {
    expect(sanitizeChain(null)).toEqual([]);
    expect(sanitizeChain([{ numerator: { value: Number.NaN, unit: "g", substance: "NaOH" } }])).toEqual([]);
    const scored = scoreAttempt({
      mission: 2,
      calc: { steps: [{ chain: [], answer: Number.NaN }] },
      actions: [{ type: "finish" }],
    });
    expect(scored.status).toBe("completed");
    expect(scored.result?.cognitive).toBe(0);
    expect(scored.result?.procedural).toBe(0);
  });

  it("รับคำตอบที่ปัดตามเลขนัยสำคัญและคำตอบเป๊ะ", () => {
    const s = scoreAttempt({ mission: 4, calc: calcFor(4, 2.4), actions: conceptActions(4) });
    expect(s.result?.procedural).toBe(100);
    expect(s.result?.accuracyPct).toBeCloseTo(100, 6);
  });
});
