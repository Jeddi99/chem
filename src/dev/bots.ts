/**
 * ผู้เล่นจำลอง (mock เท่านั้น) — หัวข้อ 5.1 ความเข้มข้นของสารละลาย
 * ใช้ core (`scoreAttempt`) ให้คะแนนจริง
 */
import type { CalcSubmission, LabAction, MissionId } from "@/core";
import { calcFor, conceptActions, wrongCalcFor } from "@/core/test-helpers";
import { mockInternals } from "@/store/mock-store";
import type { ExamPhaseId, ExamState, MockSimulation, StoredAttempt } from "@/store";
import { OPTION_IDS } from "@/core";
import { TEST_ITEMS, scoreAttempt } from "@/core/server";
import { createAttempt, finishAttempt } from "@/student/attempts";

const { mutate, pk, ek } = mockInternals;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function botPlay(mission: MissionId, n: number): { calc: CalcSubmission; actions: LabAction[] } {
  const r = rng(n * 977 + mission * 31);
  const wrongFactor = r() < 0.25;
  const calc = wrongFactor ? wrongCalcFor(mission) : calcFor(mission);
  const overrides: Partial<Record<string, string>> = {};
  if (r() < 0.2) {
    const firstQ = mission === 1 ? "s1.ppm" : mission === 2 ? "s2.mm" : mission === 3 ? "s3.molefrac" : "s4.density";
    overrides[firstQ] = "wrong-option";
  }
  // ตัด finish ออกเพราะ finishAttempt จะเติมให้เอง
  const actions = conceptActions(mission, overrides).filter((a) => a.type !== "finish");
  return { calc, actions };
}

function botAttempt(roomId: string, classroom: string, n: number, mission: MissionId): StoredAttempt {
  const r = rng(n * 131 + mission * 7);
  const { calc, actions } = botPlay(mission, n);
  const session = { roomId, studentNumber: n, classroom } as Parameters<typeof createAttempt>[0];
  const started = Date.now() - 600_000;
  let a = createAttempt(session, mission, 1, started, { calc });
  a = { ...a, actions };
  const dur = 60 + Math.floor(r() * 240);
  const done = finishAttempt(a, started + dur * 1000);
  const scored = scoreAttempt({ mission: done.mission, calc: done.calc, actions: done.actions, seed: done.seed });
  return { ...done, status: scored.status, result: scored.result };
}

export const mockSim: MockSimulation = {
  async addBots(roomId, count) {
    return mutate((db) => {
      const room = db.rooms[roomId];
      if (!room) return [];
      const added: number[] = [];
      for (let n = 21; n <= 99 && added.length < count; n++) {
        if (Object.values(db.players).filter((p) => p.roomId === roomId).length >= 60) break;
        if (db.players[pk(roomId, n)]) continue;
        db.players[pk(roomId, n)] = { roomId, classroom: room.classroom, studentNumber: n, token: `bot-${n}`, joinedPhase: room.phase, joinedAtMs: Date.now(), bot: true };
        added.push(n);
      }
      return added;
    });
  },

  async botsFinishMission(roomId, mission) {
    await mutate((db) => {
      const room = db.rooms[roomId];
      if (!room) return;
      for (const p of Object.values(db.players)) {
        if (p.roomId !== roomId || !p.bot) continue;
        const a = botAttempt(roomId, room.classroom, p.studentNumber, mission);
        if (!db.attempts[a.id]) db.attempts[a.id] = a;
      }
    });
  },

  async botsSubmitExam(roomId, phase: ExamPhaseId) {
    await mutate((db) => {
      for (const p of Object.values(db.players)) {
        if (p.roomId !== roomId || !p.bot) continue;
        const r = rng(p.studentNumber * 53 + (phase === "pre" ? 1 : 2));
        const answers = TEST_ITEMS.map((it) => ({
          itemId: it.id,
          optionId: r() < (phase === "pre" ? 0.4 : 0.75) ? OPTION_IDS[it.correctIndex] : OPTION_IDS[Math.floor(r() * 4)],
        }));
        const st: ExamState = { phase, startedAtMs: Date.now() - 400_000, answers, cursor: 9, submittedAtMs: Date.now(), submittedBy: "player" };
        db.exams[ek(roomId, p.studentNumber, phase)] = st;
      }
    });
  },

  async takeNumberAsOtherDevice(roomId, studentNumber) {
    await mutate((db) => {
      const room = db.rooms[roomId];
      if (!room) return;
      const key = pk(roomId, studentNumber);
      if (db.players[key]) {
        db.players[key].token = `other-device-${studentNumber}`;
      } else {
        db.players[key] = { roomId, classroom: room.classroom, studentNumber, token: `other-device-${studentNumber}`, joinedPhase: room.phase, joinedAtMs: Date.now(), bot: false };
      }
    });
  },

  async resetAll() {
    await mutate((db) => {
      db.rooms = {};
      db.players = {};
      db.attempts = {};
      db.exams = {};
    });
  },
};
