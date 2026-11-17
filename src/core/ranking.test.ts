import { describe, expect, it } from "vitest";
import { bestAttempt, firstAttempt, podium, rankMission, rankOf, rankOverall } from "./ranking";
import { fakeAttempt } from "./test-helpers";
import type { Attempt, MissionId } from "./types";

// ในชุดทดสอบเก่านี้ ความแม่นยำใช้แทนคะแนนด่าน (Cognitive = Procedural = ความแม่นยำ → คะแนนด่าน = ความแม่นยำ ไม่มีคำใบ้)
// กติกาใหม่ของคะแนนด่านและคำใบ้ทดสอบแยกที่ท้ายไฟล์และ hints.test.ts
const A = (no: number, mission: MissionId, accuracy: number | null, durationSec: number | null, extra: Partial<Parameters<typeof fakeAttempt>[0]> = {}) =>
  fakeAttempt({ no, mission, accuracy, durationSec, ...(accuracy === null ? {} : { cognitive: accuracy, procedural: accuracy }), ...extra });

describe("ครั้งที่ดีที่สุดต่อด่าน", () => {
  it("เลือกความแม่นยำสูงสุด", () => {
    const list = [A(1, 2, 90, 100, { attemptNo: 1 }), A(1, 2, 97, 300, { attemptNo: 2 }), A(1, 2, 95, 50, { attemptNo: 3 })];
    expect(bestAttempt(list)?.attemptNo).toBe(2);
  });

  it("ความแม่นยำเท่ากัน → เวลาน้อยกว่าชนะ; เวลาเท่ากันอีก → ครั้งก่อนหน้า", () => {
    expect(bestAttempt([A(1, 2, 95, 120, { attemptNo: 1 }), A(1, 2, 95, 80, { attemptNo: 2 })])?.attemptNo).toBe(2);
    expect(bestAttempt([A(1, 2, 95, 80, { attemptNo: 3 }), A(1, 2, 95, 80, { attemptNo: 2 })])?.attemptNo).toBe(2);
  });

  it("ข้ามครั้งที่ทำใหม่ (เกินขีด) และไม่เสร็จ — ไม่มีคะแนนความแม่นยำ", () => {
    const list = [
      A(1, 2, null, 40, { attemptNo: 1, status: "redo" }),
      A(1, 2, null, null, { attemptNo: 2, status: "incomplete" }),
      A(1, 2, 60, 200, { attemptNo: 3 }),
    ];
    expect(bestAttempt(list)?.attemptNo).toBe(3);
    expect(bestAttempt(list.slice(0, 2))).toBeNull();
    expect(bestAttempt([])).toBeNull();
  });

  it("ครั้งแรก = attemptNo น้อยสุด แม้ไม่มีผล", () => {
    const list = [A(1, 2, 80, 10, { attemptNo: 2 }), A(1, 2, null, null, { attemptNo: 1, status: "incomplete" })];
    expect(firstAttempt(list)?.attemptNo).toBe(1);
    expect(firstAttempt([])).toBeNull();
  });
});

describe("อันดับรายด่าน", () => {
  it("เรียงตามความแม่นยำของครั้งที่ดีที่สุด เสมอกันตัดสินด้วยเวลา", () => {
    const attempts: Attempt[] = [
      A(1, 2, 99.5, 200),
      A(2, 2, 99.5, 120), // เสมอกับ 1 แต่เร็วกว่า
      A(3, 2, 99.9, 400),
      A(4, 2, 80, 30),
    ];
    const r = rankMission(attempts, 2);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank])).toEqual([
      [3, 1],
      [2, 2],
      [1, 3],
      [4, 4],
    ]);
    expect(r.total).toBe(4);
  });

  it("ใช้ครั้งที่ดีที่สุด ไม่ใช่ครั้งล่าสุด (ครั้งหลังแย่ลงไม่ทำให้อันดับตก)", () => {
    const attempts: Attempt[] = [
      A(1, 2, 99, 100, { attemptNo: 1 }),
      A(1, 2, 50, 100, { attemptNo: 2 }),
      A(2, 2, 90, 100),
    ];
    const r = rankMission(attempts, 2);
    expect(r.entries[0].player.studentNumber).toBe(1);
    expect(r.entries[0].score).toBe(99);
  });

  it("เสมอทั้งความแม่นยำและเวลา → อันดับเดียวกัน แล้วข้ามอันดับถัดไป (1,1,3)", () => {
    const r = rankMission([A(5, 3, 98, 100), A(6, 3, 98, 100), A(7, 3, 90, 100)], 3);
    expect(r.entries.map((e) => e.rank)).toEqual([1, 1, 3]);
  });

  it("ความแม่นยำต่างกันเพียงเลขลอยตัว (1e-12) ถือว่าเสมอและให้เวลาตัดสิน", () => {
    const r = rankMission([A(1, 2, 98.3, 300), A(2, 2, 98.3 + 1e-12, 100)], 2);
    expect(r.entries.map((e) => e.player.studentNumber)).toEqual([2, 1]);
    expect(r.entries.map((e) => e.rank)).toEqual([1, 2]);
  });

  it("ผู้เล่นที่ไม่มีผลในด่านนั้นไม่ติดอันดับด่านนั้น และ rankOf คืน อันดับ/จำนวน", () => {
    const attempts = [A(1, 2, 90, 10), A(2, 2, null, 10, { status: "redo" }), A(3, 2, 80, 10)];
    const r = rankMission(attempts, 2);
    expect(r.total).toBe(2);
    expect(rankOf(r, { classroom: "ม.4/2", studentNumber: 3 })).toEqual({ rank: 2, of: 2 });
    expect(rankOf(r, { classroom: "ม.4/2", studentNumber: 2 })).toBeNull();
  });

  it("ไม่มีใครมีผล → รายการว่าง", () => {
    expect(rankMission([], 1)).toEqual({ entries: [], total: 0 });
  });

  it("แท่นรางวัล: อันดับ ≤ 3 (รวมกรณีเสมอ) แสดงเลขที่เท่านั้น", () => {
    const r = rankMission([A(1, 2, 99, 1), A(2, 2, 98, 1), A(3, 2, 97, 1), A(4, 2, 97, 1), A(5, 2, 50, 1)], 2);
    expect(podium(r).map((e) => e.player.studentNumber).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe("อันดับรวม 4 ด่าน", () => {
  const full = (no: number, accs: [number, number, number, number], dur: number): Attempt[] =>
    ([1, 2, 3, 4] as MissionId[]).map((m, i) => A(no, m, accs[i], dur));

  it("ผลรวมความแม่นยำของครั้งที่ดีที่สุดแต่ละด่าน", () => {
    const attempts = [...full(1, [100, 99, 98, 97], 50), ...full(2, [90, 90, 90, 90], 10)];
    const r = rankOverall(attempts);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank, e.score])).toEqual([
      [1, 1, 394],
      [2, 2, 360],
    ]);
    expect(r.entries[0].perMission[2]).toEqual({ missionScore: 99, accuracyPct: 99, durationSec: 50, attemptNo: 1 });
  });

  it("ผลรวมเสมอกัน → เวลารวมของครั้งที่ดีที่สุดตัดสิน", () => {
    const attempts = [...full(1, [95, 95, 95, 95], 100), ...full(2, [95, 95, 95, 95], 60), ...full(3, [95, 95, 95, 95], 100)];
    const r = rankOverall(attempts);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank, e.durationSec])).toEqual([
      [2, 1, 240],
      [1, 2, 400],
      [3, 2, 400],
    ]);
  });

  it("ด่านที่ไม่มีผลนับ 0 แต่ยังติดอันดับ; ผู้เล่นที่ไม่มีผลเลยไม่ติดอันดับรวม", () => {
    const attempts = [
      A(1, 1, 100, 10),
      A(1, 2, 100, 10), // ด่าน 3-4 ว่าง
      ...full(2, [60, 60, 60, 60], 10),
      A(3, 2, null, 10, { status: "redo" }),
    ];
    const r = rankOverall(attempts);
    expect(r.entries.map((e) => [e.player.studentNumber, e.score])).toEqual([
      [2, 240],
      [1, 200],
    ]);
    expect(r.entries[1].perMission[3]).toBeNull();
    expect(r.total).toBe(2);
  });

  it("ใช้ครั้งที่ดีที่สุดแต่ละด่านแยกกัน (ครั้งดีสุดของแต่ละด่านอาจคนละครั้งที่ทำ)", () => {
    const attempts = [
      A(1, 1, 80, 10, { attemptNo: 1 }),
      A(1, 1, 100, 20, { attemptNo: 2 }),
      A(1, 2, 70, 10, { attemptNo: 1 }),
      A(1, 2, 60, 5, { attemptNo: 2 }),
    ];
    const e = rankOverall(attempts).entries[0];
    expect(e.score).toBe(170);
    expect(e.perMission[1]?.attemptNo).toBe(2);
    expect(e.perMission[2]?.attemptNo).toBe(1);
    expect(e.durationSec).toBe(30);
  });

  it("ห้องเรียนต่างกันที่เลขที่เดียวกันเป็นคนละผู้เล่น", () => {
    const attempts = [A(1, 2, 90, 10, { classroom: "ม.4/1" }), A(1, 2, 80, 10, { classroom: "ม.4/2" })];
    expect(rankMission(attempts, 2).total).toBe(2);
  });
});
