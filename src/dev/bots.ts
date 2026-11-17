/**
 * ผู้เล่นจำลอง (mock เท่านั้น) — ให้ห้องมีอันดับและจำนวนคนระหว่างทดสอบ ใช้ผ่านหน้า /dev
 * ใช้ core (`scoreAttempt` ผ่าน attempts.ts) ให้คะแนน ไม่เขียนสูตรเอง
 */
import type { LabAction, MissionId } from "@/core";
import { calc2, calc34, dilActions, s1Actions, s2Actions } from "@/core/test-helpers";
import { mockInternals } from "@/store/mock-store";
import type { ExamPhaseId, ExamState, MockSimulation, StoredAttempt } from "@/store";
import { OPTION_IDS } from "@/core";
import { TEST_ITEMS, scoreAttempt } from "@/core/server";
import { createAttempt, finishAttempt } from "@/student/attempts";

const { mutate, pk, ek } = mockInternals;

/** ตัวเลขสุ่มที่ทำซ้ำได้ (mulberry32) */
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

function botPlay(mission: MissionId, n: number): { calc: ReturnType<typeof calc2> | ReturnType<typeof calc34> | null; actions: LabAction[] } {
  const r = rng(n * 977 + mission * 31);
  const jitter = (spread: number) => (r() - 0.5) * 2 * spread;
  switch (mission) {
    case 1:
      return { calc: null, actions: s1Actions({ with: r() < 0.2 ? "beaker" : "pipette", volume: 10 + jitter(0.12) }) };
    case 2: {
      const mass = Math.max(0.1, 2.3376 + jitter(0.1));
      return { calc: calc2(2.3), actions: s2Actions({ mass, rinseRod: r() > 0.25, swirl: r() > 0.15 }) };
    }
    case 3:
      return { calc: calc34(3), actions: dilActions(3, { volume: Math.max(1, 10 + jitter(0.2)) }) };
    case 4:
      return { calc: calc34(4), actions: dilActions(4, { volume: Math.max(1, 6 + jitter(0.15)), swirl: r() > 0.2 }) };
  }
}

function botAttempt(roomId: string, classroom: string, n: number, mission: MissionId): StoredAttempt {
  const r = rng(n * 131 + mission * 7);
  const { calc, actions } = botPlay(mission, n);
  const session = { roomId, studentNumber: n, classroom } as Parameters<typeof createAttempt>[0];
  const started = Date.now() - 600_000;
  let a = createAttempt(session, mission, 1, started, { calc });
  a = { ...a, actions };
  const dur = 120 + Math.floor(r() * 480);
  const done = finishAttempt(a, started + dur * 1000);
  const scored = scoreAttempt({ mission: done.mission, calc: done.calc, actions: done.actions, seed: done.seed }); // ที่เก็บให้คะแนนเอง (ผู้เล่นจำลองเขียนลงที่เก็บตรง ๆ จึงให้คะแนนที่นี่)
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
        const answers = TEST_ITEMS.map((it) => ({ itemId: it.id, optionId: r() < (phase === "pre" ? 0.4 : 0.75) ? OPTION_IDS[it.correctIndex] : OPTION_IDS[Math.floor(r() * 4)] }));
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
