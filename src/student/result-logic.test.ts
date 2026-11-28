import { describe, expect, it } from "vitest";
import { makeAttempt } from "@/core/test-helpers";
import type { StoredAttempt } from "@/store";
import { buildResultModel, hintsOf } from "./result-logic";

const toStored = (a: ReturnType<typeof makeAttempt>): StoredAttempt => ({ ...a, inProgress: false });

describe("result-logic (Topic 5.1)", () => {
  it("สร้างโมเดลหน้าผลครบทั้ง 4 ด่านพร้อมหน่วยที่ถูกต้อง", () => {
    const units = { 1: "g", 2: "mol/L", 3: "mol/kg", 4: "mol/L" } as const;
    for (const m of [1, 2, 3, 4] as const) {
      const a = toStored(makeAttempt({ no: 1, mission: m }));
      const model = buildResultModel(a, { rank: 1, of: 10, bestAttemptNo: 1, accuracyPct: 100, durationSec: 60, score: 100 });
      expect(model.unit).toBe(units[m]);
      expect(model.hints.every((h) => h.kind === "ok")).toBe(true);
      expect(hintsOf(a)).toHaveLength(3);
    }
  });
});
