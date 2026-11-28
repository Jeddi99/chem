import { describe, expect, it } from "vitest";
import { bestAttempt, firstAttempt, rankMission, rankOverall } from "./ranking";
import { fakeAttempt } from "./test-helpers";

describe("ranking (Topic 5.1)", () => {
  it("จัดอันดับตามคะแนนด่านสูงสุด (ถ้าเสมอเทียบเวลา)", () => {
    const attempts = [
      fakeAttempt({ no: 1, mission: 1, attemptNo: 1, cognitive: 100, procedural: 100, durationSec: 40 }),
      fakeAttempt({ no: 2, mission: 1, attemptNo: 1, cognitive: 100, procedural: 100, durationSec: 55 }),
      fakeAttempt({ no: 3, mission: 1, attemptNo: 1, cognitive: 65, procedural: 100, durationSec: 30 }),
    ];
    const ranked = rankMission(attempts, 1);
    expect(ranked.entries.map((r) => r.player.studentNumber)).toEqual([1, 2, 3]);
    expect(bestAttempt(attempts.filter((a) => a.player.studentNumber === 1))?.attemptNo).toBe(1);
    expect(firstAttempt(attempts.filter((a) => a.player.studentNumber === 1))?.attemptNo).toBe(1);
    expect(rankOverall(attempts).entries[0].player.studentNumber).toBe(1);
  });
});
