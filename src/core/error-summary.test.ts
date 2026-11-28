import { describe, expect, it } from "vitest";
import { summarizeErrors, summarizeRowGroups } from "./error-summary";
import { fakeAttempt, makeAttempt, conceptActions, wrongCalcFor } from "./test-helpers";

describe("error-summary (Topic 5.1)", () => {
  it("นับเฉพาะครั้งแรกของแต่ละด่านและจัดกลุ่มตามด้าน", () => {
    const attempts = [
      fakeAttempt({ no: 1, mission: 1, attemptNo: 1, codes: ["C-PPM", "E-FACTOR"] }),
      fakeAttempt({ no: 1, mission: 1, attemptNo: 2, codes: [] }),
      fakeAttempt({ no: 2, mission: 1, attemptNo: 1, codes: ["C-PPM", "P-ANSWER"] }),
      fakeAttempt({ no: 3, mission: 2, attemptNo: 1, codes: ["E-UNIT"] }),
    ];
    const summary = summarizeErrors(attempts);
    expect(summary.rows.find((r) => r.mission === 1 && r.code === "C-PPM")?.playerCount).toBe(2);
    expect(summary.rows.find((r) => r.mission === 1 && r.code === "E-FACTOR")?.playerCount).toBe(1);
    expect(summary.rows.find((r) => r.mission === 2 && r.code === "E-UNIT")?.domain).toBe("equipment");
    expect(summary.rows.length).toBeGreaterThan(0);
  });

  it("summarizeRowGroups แยกทำถูกเอง / ทำถูกหลังใช้คำใบ้ / ทำผิด", () => {
    const a1 = makeAttempt({ no: 1, mission: 2 });
    const a2 = makeAttempt({ no: 2, mission: 2, hintLevels: { "s2.factors": 1 } });
    const a3 = makeAttempt({ no: 3, mission: 2, calc: wrongCalcFor(2), actions: conceptActions(2) });
    const groups = summarizeRowGroups([a1, a2, a3]);
    const row = groups.rows.find((r) => r.mission === 2 && r.rowId === "s2.factors");
    expect(row).toMatchObject({ own: 1, hinted: 1, wrong: 1 });
  });
});
