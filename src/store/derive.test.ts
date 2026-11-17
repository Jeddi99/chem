/**
 * ทดสอบการคำนวณสรุปห้อง (derive.ts) — ฟังก์ชัน pure ที่ใช้ร่วมกันทั้ง mock และเซิร์ฟเวอร์ Supabase
 */
import { describe, expect, it } from "vitest";
import { fakeAttempt } from "@/core/test-helpers";
import type { Attempt, MissionId, PlayerRef } from "@/core";
import type { ExamAnswer, RoomPhase } from "@/core";
import {
  computeExamProgress,
  computeMissionProgress,
  computeProjectorState,
  computeStandings,
  hasResult,
  isOnTimeFor,
  podiumEntries,
  remainingForCurrent,
} from "./derive";
import type { PlayerLite } from "./derive";
import type { RoomState, TeacherSnapshot } from "./types";

const CLASS = "ม.4/2";
const P = (n: number, joinedPhase: RoomPhase = "lobby"): PlayerLite => ({ studentNumber: n, joinedPhase });
const ref = (n: number): PlayerRef => ({ classroom: CLASS, studentNumber: n });
const done = (no: number, mission: MissionId, accuracy: number, durationSec = 100, attemptNo = 1) =>
  // Cognitive = Procedural = ความแม่นยำ → คะแนนด่าน = ความแม่นยำ (ไม่มีคำใบ้) ให้ชุดทดสอบอันดับเดิมยังสื่อความหมายเดิม
  fakeAttempt({ no, mission, accuracy, durationSec, attemptNo, cognitive: accuracy, procedural: accuracy });

function room(phase: RoomPhase, closedMissions: MissionId[] = [], extra: Partial<RoomState> = {}): RoomState {
  return { id: "r1", pin: "123456", classroom: CLASS, phase, closedMissions, closing: null, joinedCount: 0, full: false, serverNowMs: 0, ...extra };
}

describe("isOnTimeFor / hasResult", () => {
  it("เข้าห้องก่อนหรือตอนที่ด่านเริ่ม = ทันด่าน; เข้าหลังด่านเริ่ม = ค่าว่าง", () => {
    expect(isOnTimeFor(P(1, "lobby"), 1)).toBe(true);
    expect(isOnTimeFor(P(1, "pretest"), 1)).toBe(true);
    expect(isOnTimeFor(P(1, "mission-2"), 2)).toBe(true);
    expect(isOnTimeFor(P(1, "mission-2"), 1)).toBe(false);
    expect(isOnTimeFor(P(1, "mission-3"), 4)).toBe(true);
    expect(isOnTimeFor(P(1, "posttest"), 4)).toBe(false);
  });

  it("hasResult: ต้องเป็นครั้งที่ completed และมี result ของเลขที่/ด่านนั้นเท่านั้น (redo / incomplete ไม่นับ)", () => {
    const attempts: Attempt[] = [
      done(1, 1, 90),
      fakeAttempt({ no: 2, mission: 1, status: "redo", accuracy: 40 }),
      fakeAttempt({ no: 3, mission: 1, status: "incomplete" }),
    ];
    expect(hasResult(attempts, 1, 1)).toBe(true);
    expect(hasResult(attempts, 1, 2)).toBe(false);
    expect(hasResult(attempts, 2, 1)).toBe(false);
    expect(hasResult(attempts, 3, 1)).toBe(false);
  });
});

describe("computeMissionProgress", () => {
  it("ห้องยังไม่ถึงด่านใด = ศูนย์ทุกช่อง", () => {
    const prog = computeMissionProgress({ phase: "pretest", closedMissions: [] }, [P(1), P(2)], []);
    for (const m of [1, 2, 3, 4] as MissionId[]) expect(prog[m]).toEqual({ submitted: 0, working: 0, incomplete: 0, blank: 0 });
  });

  it("ด่านที่เปิดอยู่ ยังไม่ปิด: ส่งแล้ว / กำลังทำ; คนเข้าสายเป็นค่าว่าง", () => {
    const players = [P(1), P(2), P(3, "mission-1")];
    // ผู้เล่น 4 เข้าตอนด่าน 2 เริ่ม → ด่าน 1 ค่าว่าง
    players.push(P(4, "mission-2"));
    const attempts = [done(1, 1, 90), done(3, 1, 80)];
    const prog = computeMissionProgress({ phase: "mission-1", closedMissions: [] }, players.slice(0, 3), attempts);
    expect(prog[1]).toEqual({ submitted: 2, working: 1, incomplete: 0, blank: 0 });
    expect(prog[2]).toEqual({ submitted: 0, working: 0, incomplete: 0, blank: 0 });
    const later = computeMissionProgress({ phase: "mission-2", closedMissions: [1] }, players, attempts);
    // ด่าน 1: 1 และ 3 ส่งแล้ว, 2 ไม่เสร็จ (ด่านปิด), 4 ค่าว่าง (เข้าสาย)
    expect(later[1]).toEqual({ submitted: 2, working: 0, incomplete: 1, blank: 1 });
    // ด่าน 2 (กำลังเปิด): ทุกคนที่ทันด่านนี้ (รวม 4) กำลังทำ
    expect(later[2]).toEqual({ submitted: 0, working: 4, incomplete: 0, blank: 0 });
  });

  it("ด่านที่ครูปิดแล้วในขั้นเดิม: คนที่ไม่มีผลเป็น 'ไม่เสร็จ' ไม่ใช่ 'กำลังทำ'", () => {
    const prog = computeMissionProgress({ phase: "mission-2", closedMissions: [2] }, [P(1), P(2)], [done(1, 2, 70)]);
    expect(prog[2]).toEqual({ submitted: 1, working: 0, incomplete: 1, blank: 0 });
  });

  it("ขั้นเลยด่านไปแล้วแม้ closedMissions ไม่มีด่านนั้น: ไม่เสร็จ (ไม่ค้างเป็นกำลังทำ)", () => {
    const prog = computeMissionProgress({ phase: "posttest", closedMissions: [] }, [P(1), P(2)], [done(1, 3, 70)]);
    expect(prog[3]).toEqual({ submitted: 1, working: 0, incomplete: 1, blank: 0 });
  });

  it("ครั้งที่ไม่มีผล (กำลังทำ/ไม่เสร็จ/เกินขีดทำใหม่) ไม่นับเป็นส่งแล้ว; หลายครั้งนับครั้งเดียวต่อคน", () => {
    const attempts = [
      fakeAttempt({ no: 1, mission: 1, status: "incomplete" }),
      fakeAttempt({ no: 2, mission: 1, status: "redo", accuracy: 30 }),
      done(3, 1, 50, 100, 1),
      done(3, 1, 95, 100, 2),
      done(3, 1, 70, 100, 3),
    ];
    const prog = computeMissionProgress({ phase: "mission-1", closedMissions: [] }, [P(1), P(2), P(3)], attempts);
    expect(prog[1]).toEqual({ submitted: 1, working: 2, incomplete: 0, blank: 0 });
  });

  it("ผลรวม 4 ช่องของทุกด่านที่เปิดแล้ว = จำนวนผู้เล่น (ไม่มีใครหาย/ซ้ำ)", () => {
    const players = [P(1), P(2), P(3, "mission-1"), P(4, "mission-2"), P(5, "mission-3")];
    const attempts = [done(1, 1, 90), done(2, 2, 80), done(4, 3, 60), fakeAttempt({ no: 5, mission: 3, status: "incomplete" })];
    const prog = computeMissionProgress({ phase: "mission-4", closedMissions: [1, 2, 3] }, players, attempts);
    for (const m of [1, 2, 3, 4] as MissionId[]) {
      const p = prog[m];
      expect(p.submitted + p.working + p.incomplete + p.blank, `ด่าน ${m}`).toBe(players.length);
    }
  });
});

describe("remainingForCurrent", () => {
  const snap = (phase: RoomPhase, players: PlayerLite[], attempts: Attempt[], exams: TeacherSnapshot["exams"] = [], closed: MissionId[] = []) => ({
    room: room(phase, closed),
    players: players.map((p) => ({ classroom: CLASS, studentNumber: p.studentNumber, deviceLocked: true, joinedPhase: p.joinedPhase })),
    attempts,
    exams,
  });

  it("ขั้นด่าน: เหลือเฉพาะคนที่ยังไม่มีผล เรียงเลขที่น้อยไปมาก", () => {
    const players = [P(12), P(3), P(7), P(21)];
    const r = remainingForCurrent(snap("mission-2", players, [done(7, 2, 80), done(3, 1, 90)]));
    expect(r).toEqual({ kind: "mission", mission: 2, examPhase: null, total: 4, done: 1, remaining: 3, remainingNumbers: [3, 12, 21] });
  });

  it("ขั้นด่าน: ทุกคนส่งแล้ว = เหลือ 0", () => {
    const r = remainingForCurrent(snap("mission-1", [P(1), P(2)], [done(1, 1, 90), done(2, 1, 70)]));
    expect(r).toMatchObject({ kind: "mission", mission: 1, total: 2, done: 2, remaining: 0, remainingNumbers: [] });
  });

  it("ขั้นสอบก่อน/หลัง: นับจากข้อสอบที่ส่งแล้วของ phase นั้นเท่านั้น", () => {
    const answers: ExamAnswer[] = [{ itemId: 1, optionId: "a" }];
    const exams: TeacherSnapshot["exams"] = [
      { player: ref(1), phase: "pre", answers },
      { player: ref(2), phase: "post", answers }, // ส่งสอบหลังแล้ว ไม่ช่วยนับสอบก่อน
    ];
    const pre = remainingForCurrent(snap("pretest", [P(1), P(2), P(3)], [], exams));
    expect(pre).toEqual({ kind: "exam", mission: null, examPhase: "pre", total: 3, done: 1, remaining: 2, remainingNumbers: [2, 3] });
    const post = remainingForCurrent(snap("posttest", [P(1), P(2), P(3)], [], exams));
    expect(post).toMatchObject({ kind: "exam", examPhase: "post", done: 1, remainingNumbers: [1, 3] });
  });

  it("ล็อบบี้ / ปิดห้อง: kind none ไม่มีรายการเหลือ", () => {
    for (const phase of ["lobby", "closed"] as RoomPhase[]) {
      expect(remainingForCurrent(snap(phase, [P(1), P(2)], []))).toEqual({ kind: "none", mission: null, examPhase: null, total: 2, done: 0, remaining: 0, remainingNumbers: [] });
    }
  });
});

describe("computeExamProgress", () => {
  it("นับเลขที่ที่ส่งแล้วไม่ซ้ำต่อ phase (ร่างไม่นับ) และ total = จำนวนผู้เล่น", () => {
    const players = [P(1), P(2), P(3)];
    const out = computeExamProgress(players, [
      { studentNumber: 1, phase: "pre", submitted: true },
      { studentNumber: 1, phase: "pre", submitted: true }, // ซ้ำ
      { studentNumber: 2, phase: "pre", submitted: false }, // ร่าง
      { studentNumber: 3, phase: "post", submitted: true },
    ]);
    expect(out).toEqual({ pre: { submitted: 1, total: 3 }, post: { submitted: 1, total: 3 } });
  });
});

describe("podiumEntries", () => {
  const entries = (attempts: Attempt[], scope: MissionId | "overall") => podiumEntries(attempts, scope);
  const distinctRanks = (e: Array<{ rank: number }>) => new Set(e.map((x) => x.rank)).size;

  it("ไม่มีผู้เล่น/ไม่มีผลที่จัดอันดับได้ = ว่าง", () => {
    expect(entries([], 1)).toEqual([]);
    expect(entries([], "overall")).toEqual([]);
    expect(entries([fakeAttempt({ no: 1, mission: 1, status: "incomplete" }), fakeAttempt({ no: 2, mission: 1, status: "redo", accuracy: 99 })], 1)).toEqual([]);
  });

  it("อันดับ 1-2-3 ปกติ: คนละหนึ่งเลข เรียงตามความแม่นยำ มีเฉพาะ rank กับ studentNumber (ไม่มีคะแนน/ชื่อ)", () => {
    const e = entries([done(5, 1, 70), done(8, 1, 95), done(2, 1, 85), done(9, 1, 40)], 1);
    expect(e).toEqual([
      { rank: 1, studentNumber: 8 },
      { rank: 2, studentNumber: 2 },
      { rank: 3, studentNumber: 5 },
    ]);
    for (const x of e) expect(Object.keys(x).sort()).toEqual(["rank", "studentNumber"]);
  });

  it("เสมอที่อันดับ 1 (ความแม่นยำและเวลาเท่ากัน) = หลายเลขต่ออันดับ แล้วอันดับถัดไปข้ามตามแบบแข่งขัน", () => {
    const e = entries([done(1, 1, 90), done(2, 1, 90), done(3, 1, 80), done(4, 1, 70)], 1);
    // 1,1,3,4 → ที่ ≤ 3 = สามคนแรก (rank 1,1,3)
    expect(e.map((x) => x.rank)).toEqual([1, 1, 3]);
    expect(new Set(e.filter((x) => x.rank === 1).map((x) => x.studentNumber))).toEqual(new Set([1, 2]));
    expect(distinctRanks(e)).toBeLessThanOrEqual(3);
  });

  it("เสมอทั้งหมดที่อันดับ 1 (4 คน) = 4 เลขในอันดับ 1 อันดับเดียว ไม่ดึงคนที่ rank 5 เข้ามา", () => {
    const e = entries([done(1, 1, 90), done(2, 1, 90), done(3, 1, 90), done(4, 1, 90), done(5, 1, 10)], 1);
    expect(e.map((x) => x.rank)).toEqual([1, 1, 1, 1]);
    expect(e.map((x) => x.studentNumber).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
  });

  it("เสมอที่อันดับ 2 (1,2,2,4): ได้ 3 เลขใน 2 อันดับ คนที่ rank 4 ไม่ขึ้นแท่น", () => {
    const e = entries([done(1, 1, 100), done(2, 1, 90), done(3, 1, 90), done(4, 1, 80)], 1);
    expect(e.map((x) => x.rank)).toEqual([1, 2, 2]);
    expect(e.map((x) => x.studentNumber)).not.toContain(4);
  });

  it("เสมอที่อันดับ 3 (1,2,3,3,5): เลขทั้งสองที่ rank 3 ขึ้นแท่น (4 เลข 3 อันดับ) ไม่เกิน 3 อันดับ", () => {
    const e = entries([done(1, 1, 100), done(2, 1, 90), done(3, 1, 80), done(4, 1, 80), done(5, 1, 50)], 1);
    expect(e.map((x) => x.rank)).toEqual([1, 2, 3, 3]);
    expect(distinctRanks(e)).toBe(3);
  });

  it("ความแม่นยำเท่ากัน: ใช้เวลาของครั้งที่ดีสุดตัดสิน (เวลาน้อยกว่าอยู่อันดับดีกว่า)", () => {
    const e = entries([done(1, 1, 90, 200), done(2, 1, 90, 100), done(3, 1, 90, 150)], 1);
    expect(e).toEqual([
      { rank: 1, studentNumber: 2 },
      { rank: 2, studentNumber: 3 },
      { rank: 3, studentNumber: 1 },
    ]);
  });

  it("ใช้ครั้งที่ดีสุดของแต่ละคน (ครั้งแรกแย่แต่ครั้งสองดีก็นับครั้งสอง)", () => {
    const e = entries([done(1, 1, 50, 100, 1), done(1, 1, 99, 100, 2), done(2, 1, 90)], 1);
    expect(e[0]).toEqual({ rank: 1, studentNumber: 1 });
  });

  it("อันดับรวม: รวมความแม่นยำ 4 ด่าน ด่านที่ไม่มีผลนับ 0; คนที่ไม่มีผลเลยไม่ติดอันดับ", () => {
    const attempts = [
      // เลขที่ 1: ด่านเดียว 99 → รวม 99
      done(1, 1, 99),
      // เลขที่ 2: สองด่าน 60+60 → 120
      done(2, 1, 60),
      done(2, 2, 60),
      // เลขที่ 3: สี่ด่าน 30 ทุกด่าน → 120 (เท่ากับเลขที่ 2) เวลารวมมากกว่า
      done(3, 1, 30, 100),
      done(3, 2, 30, 100),
      done(3, 3, 30, 100),
      done(3, 4, 30, 100),
      // เลขที่ 4: ไม่มีผล (ไม่เสร็จ)
      fakeAttempt({ no: 4, mission: 1, status: "incomplete" }),
    ];
    const e = entries(attempts, "overall");
    expect(e).toHaveLength(3);
    expect(e[0]).toEqual({ rank: 1, studentNumber: 2 }); // 120 และเวลารวม 200 < 400
    expect(e[1]).toEqual({ rank: 2, studentNumber: 3 });
    expect(e[2]).toEqual({ rank: 3, studentNumber: 1 });
    expect(e.map((x) => x.studentNumber)).not.toContain(4);
  });

  it("แท่นรางวัลมีไม่เกิน 3 อันดับเสมอ ไม่ว่าจะเสมอแบบใดกับผู้เล่น 30 คน (สุ่มแบบทำซ้ำได้)", () => {
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let trial = 0; trial < 50; trial++) {
      const attempts: Attempt[] = [];
      for (let n = 1; n <= 30; n++) attempts.push(done(n, 1, 10 * Math.floor(rnd() * 4), 100 + 10 * Math.floor(rnd() * 2)));
      const e = entries(attempts, 1);
      expect(distinctRanks(e)).toBeLessThanOrEqual(3);
      expect(e.every((x) => x.rank >= 1 && x.rank <= 3)).toBe(true);
      expect(e.length).toBeGreaterThan(0);
    }
  });
});

describe("computeStandings (ผู้เล่นเห็นเฉพาะอันดับของตนเอง)", () => {
  const attempts: Attempt[] = [
    // ด่าน 1: เลขที่ 1 = 90, เลขที่ 2 = 95 (เร็ว), เลขที่ 3 = 95 (ช้ากว่า)
    done(1, 1, 90, 100),
    done(2, 1, 95, 80),
    done(3, 1, 95, 120),
    // ด่าน 2: เฉพาะเลขที่ 1
    done(1, 2, 70, 60, 1),
    done(1, 2, 85, 90, 2),
    done(1, 2, 85, 50, 3), // เสมอความแม่นยำกับครั้งที่ 2 แต่เวลาน้อยกว่า = ดีที่สุด
  ];

  it("อันดับ/จำนวนคนที่ติดอันดับ/ครั้งที่ดีสุด/ความแม่นยำ/เวลา ถูกต้องรายด่าน", () => {
    const s = computeStandings(attempts, ref(1));
    expect(s.byMission[1]).toMatchObject({ rank: 3, of: 3, bestAttemptNo: 1, accuracyPct: 90, durationSec: 100 });
    expect(s.byMission[2]).toMatchObject({ rank: 1, of: 1, bestAttemptNo: 3, accuracyPct: 85, durationSec: 50 });
    expect(s.byMission[3]).toBeNull();
    expect(s.byMission[4]).toBeNull();
    // รวม = 90 + 85 = 175
    expect(s.overall).toMatchObject({ rank: 1, of: 3, totalAccuracy: 175, totalDurationSec: 150, onPodium: true });
  });

  it("เสมอความแม่นยำ: เลขที่ 2 (เวลาน้อยกว่า) อันดับ 1 เลขที่ 3 อันดับ 2", () => {
    expect(computeStandings(attempts, ref(2)).byMission[1]).toMatchObject({ rank: 1, of: 3 });
    expect(computeStandings(attempts, ref(3)).byMission[1]).toMatchObject({ rank: 2, of: 3 });
  });

  it("คะแนนด่าน (score/totalScore) = (ความคิด + ทักษะ) ÷ 2 ไม่ใช่ความแม่นยำ · อันดับจัดตามคะแนนด่าน ไม่ใช่ความแม่นยำ (7c)", () => {
    // เลขที่ 1: ความแม่นยำ 99 แต่คะแนนด่าน (60 + 91) ÷ 2 = 75.5 · เลขที่ 2: ความแม่นยำ 80 แต่คะแนนด่าน 80
    const two: Attempt[] = [
      fakeAttempt({ no: 1, mission: 1, accuracy: 99, cognitive: 60, procedural: 91 }),
      fakeAttempt({ no: 2, mission: 1, accuracy: 80, cognitive: 80, procedural: 80 }),
    ];
    const s1 = computeStandings(two, ref(1));
    expect(s1.byMission[1]).toMatchObject({ rank: 2, of: 2, accuracyPct: 99, score: 75.5 });
    expect(s1.overall).toMatchObject({ rank: 2, of: 2, totalAccuracy: 99, totalScore: 75.5 });
    expect(computeStandings(two, ref(2)).byMission[1]).toMatchObject({ rank: 1, of: 2, accuracyPct: 80, score: 80 });
  });

  it("ผู้เล่นที่ไม่มีผลเลย: ทุกด่านและรวมเป็น null (ไม่ติดอันดับ)", () => {
    const s = computeStandings([...attempts, fakeAttempt({ no: 9, mission: 1, status: "incomplete" })], ref(9));
    expect(s.byMission).toEqual({ 1: null, 2: null, 3: null, 4: null });
    expect(s.overall).toBeNull();
  });

  it("onPodium เป็นจริงเฉพาะอันดับรวม ≤ 3", () => {
    const many: Attempt[] = [];
    for (let n = 1; n <= 5; n++) many.push(done(n, 1, 100 - n * 10));
    expect(computeStandings(many, ref(3)).overall).toMatchObject({ rank: 3, onPodium: true });
    expect(computeStandings(many, ref(4)).overall).toMatchObject({ rank: 4, onPodium: false });
    expect(computeStandings(many, ref(5)).overall).toMatchObject({ rank: 5, of: 5, onPodium: false });
  });

  it("ผลลัพธ์มีเฉพาะข้อมูลของตนเอง: ไม่มีเลขที่/ความแม่นยำของคนอื่นในโครงสร้าง", () => {
    const s = computeStandings(attempts, ref(1));
    const json = JSON.stringify(s);
    // คะแนนของเลขที่ 2/3 (95) ต้องไม่ปรากฏ และไม่มีคีย์ที่ชี้ตัวผู้เล่นอื่น
    expect(json).not.toContain("95");
    expect(json).not.toMatch(/studentNumber|player|classroom|entries/);
    for (const m of [1, 2] as MissionId[]) expect(Object.keys(s.byMission[m]!).sort()).toEqual(["accuracyPct", "bestAttemptNo", "durationSec", "of", "rank", "score"]);
    expect(Object.keys(s.overall!).sort()).toEqual(["of", "onPodium", "rank", "totalAccuracy", "totalDurationSec", "totalScore"]);
  });
});

describe("computeProjectorState (จอโปรเจกเตอร์ไม่มีคะแนนรายคน)", () => {
  const players = [P(10), P(2), P(7)];
  const attempts = [done(2, 1, 95), done(7, 1, 80), done(10, 1, 60)];

  it("auto: ไม่มีแท่นรางวัล; joinedNumbers เรียงน้อยไปมาก; ความคืบหน้าถูก", () => {
    const st = computeProjectorState({ room: room("mission-1"), players, attempts, exams: [{ studentNumber: 2, phase: "pre", submitted: true }] });
    expect(st.podium).toBeNull();
    expect(st.joinedNumbers).toEqual([2, 7, 10]);
    expect(st.missions[1]).toEqual({ submitted: 3, working: 0, incomplete: 0, blank: 0 });
    expect(st.exam.pre).toEqual({ submitted: 1, total: 3 });
  });

  it("podium: มีเฉพาะอันดับ + เลขที่ (ไม่มีคะแนน) ตามขอบเขตที่ครูสั่ง", () => {
    const st = computeProjectorState({ room: room("mission-1", [], { projector: { mode: "podium", scope: 1, startedAtMs: 1 } }), players, attempts, exams: [] });
    expect(st.podium).toEqual({
      scope: 1,
      entries: [
        { rank: 1, studentNumber: 2 },
        { rank: 2, studentNumber: 7 },
        { rank: 3, studentNumber: 10 },
      ],
    });
    const json = JSON.stringify({ ...st, room: undefined });
    expect(json).not.toMatch(/accuracy|score|result|durationSec/i);
  });

  it("projector mode auto อย่างชัดแจ้ง = ไม่มีแท่นรางวัล", () => {
    const st = computeProjectorState({ room: room("mission-1", [], { projector: { mode: "auto" } }), players, attempts, exams: [] });
    expect(st.podium).toBeNull();
  });
});
