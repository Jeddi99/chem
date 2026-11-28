import { describe, expect, it } from "vitest";
import { ERROR_CODE_ORDER } from "@/core";
import { fakeAttempt, makeAttempt } from "@/core/test-helpers";
import type { TeacherSnapshot } from "@/store";
import { adviceTextFor, buildIndividualTable, summarizeDomains } from "./model";

describe("teacher results model (Topic 5.1)", () => {
  it("ทุก ErrorCode ของ 5.1 มีคำแนะนำสอนซ่อมเสริม", () => {
    for (const code of ERROR_CODE_ORDER) {
      expect((adviceTextFor(code) ?? "").length).toBeGreaterThan(0);
    }
  });

  it("buildIndividualTable และ summarizeDomains สรุปคะแนนและข้อผิดพลาดได้ถูกต้อง", () => {
    const a1 = makeAttempt({ no: 1, mission: 1 });
    const a2 = fakeAttempt({ no: 2, mission: 1, codes: ["C-PPM", "E-FACTOR"] });
    const snap = {
      room: {
        id: "R1",
        pin: "123456",
        classroom: "ม.4/2",
        phase: "closed",
        closedMissions: [1, 2, 3, 4],
        closing: null,
        projector: { mode: "auto" },
        rev: 1,
        createdAtMs: 1_700_000_000_000,
      },
      players: [
        { roomId: "R1", classroom: "ม.4/2", studentNumber: 1, joinedPhase: "lobby", joinedAtMs: 1_700_000_000_000 },
        { roomId: "R1", classroom: "ม.4/2", studentNumber: 2, joinedPhase: "lobby", joinedAtMs: 1_700_000_000_000 },
      ],
      attempts: [
        { ...a1, inProgress: false },
        { ...a2, inProgress: false },
      ],
      exams: [],
      hintOpens: [],
    } as unknown as TeacherSnapshot;

    const rows = buildIndividualTable(snap, "best");
    expect(rows).toHaveLength(2);
    const domains = summarizeDomains(snap.attempts, 1);
    expect(domains.base).toBe(2);
  });
});
