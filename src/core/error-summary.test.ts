import { describe, expect, it } from "vitest";
import { adviceFor, codesOfMission, recommendByDomain, summarizeErrors } from "./error-summary";
import { REMEDIAL_ADVICE } from "./scoring-config";
import { fakeAttempt } from "./test-helpers";
import type { ErrorCode, MissionId } from "./types";

const F = (no: number, mission: MissionId, codes: ErrorCode[], extra: Partial<Parameters<typeof fakeAttempt>[0]> = {}) =>
  fakeAttempt({ no, mission, codes, ...extra });

const count = (s: ReturnType<typeof summarizeErrors>, mission: MissionId, code: ErrorCode) =>
  s.rows.find((r) => r.mission === mission && r.code === code)?.playerCount;

describe("summarizeErrors: นับผู้เล่นต่อรหัสจากครั้งแรกของแต่ละด่าน", () => {
  it("นับเฉพาะครั้งแรก (ครั้งที่ 2 ที่ผิดต่างจากครั้งแรกไม่นับ)", () => {
    const s = summarizeErrors([
      F(1, 2, ["P-RINSE-B"], { attemptNo: 1 }),
      F(1, 2, ["P-SWIRL"], { attemptNo: 2 }),
      F(2, 2, [], { attemptNo: 1 }),
      F(2, 2, ["P-RINSE-B"], { attemptNo: 2 }),
    ]);
    expect(count(s, 2, "P-RINSE-B")).toBe(1);
    expect(count(s, 2, "P-SWIRL")).toBe(0);
    expect(s.playersByMission[2]).toBe(2);
  });

  it("ผู้เล่นหนึ่งคนนับหนึ่งครั้งต่อรหัสต่อด่าน และแยกตามด่าน", () => {
    const s = summarizeErrors([F(1, 2, ["E-VESSEL", "P-SWIRL"]), F(2, 2, ["P-SWIRL"]), F(1, 3, ["E-VESSEL"])]);
    expect(count(s, 2, "P-SWIRL")).toBe(2);
    expect(count(s, 2, "E-VESSEL")).toBe(1);
    expect(count(s, 3, "E-VESSEL")).toBe(1);
    expect(s.playersByMission).toEqual({ 1: 0, 2: 2, 3: 1, 4: 0 });
  });

  it("ครั้งแรกที่ทำใหม่ (เกินขีด) นับรหัสด้วย; ครั้งแรกที่ไม่เสร็จไม่มีผล ไม่นับผู้เล่น", () => {
    const s = summarizeErrors([
      F(1, 2, ["P-OVER"], { status: "redo", accuracy: null }),
      F(2, 2, [], { status: "incomplete", accuracy: null, attemptNo: 1 }),
      F(2, 2, ["P-SWIRL"], { attemptNo: 2 }),
    ]);
    expect(count(s, 2, "P-OVER")).toBe(1);
    expect(count(s, 2, "P-SWIRL")).toBe(0);
    expect(s.playersByMission[2]).toBe(1);
  });

  it("แถวมีครบทุกรหัสที่เกิดได้ในด่านนั้น (รวมจำนวน 0) และด้านตรงรหัส", () => {
    const s = summarizeErrors([]);
    for (const m of [1, 2, 3, 4] as MissionId[]) {
      expect(s.rows.filter((r) => r.mission === m).map((r) => r.code)).toEqual(codesOfMission(m));
    }
    expect(codesOfMission(1)).toEqual(["E-BEAKER", "C-REASON", "P-READ"]);
    expect(codesOfMission(4)).toEqual(expect.arrayContaining(["E-NO75", "C-V75", "P-NOSPLIT"]));
    expect(s.rows.every((r) => r.playerCount === 0)).toBe(true);
    expect(s.rows.find((r) => r.code === "C-MM")?.domain).toBe("calculation");
    expect(s.rows.find((r) => r.code === "E-SIZE")?.domain).toBe("equipment");
    expect(s.rows.find((r) => r.code === "P-OVER")?.domain).toBe("procedural");
  });
});

describe("recommendByDomain: แยก 3 ด้าน เลือกคำแนะนำของรหัสที่พบมากที่สุด", () => {
  const attempts = [
    // ด่าน 2: Calculation → C-FACTOR 3 คน, C-MM 1 คน; Equipment → E-VESSEL 2 คน; Procedural → P-RINSE-B 4 คน, P-SWIRL 1
    F(1, 2, ["C-FACTOR", "E-VESSEL", "P-RINSE-B"]),
    F(2, 2, ["C-FACTOR", "E-VESSEL", "P-RINSE-B"]),
    F(3, 2, ["C-FACTOR", "P-RINSE-B"]),
    F(4, 2, ["C-MM", "P-RINSE-B", "P-SWIRL"]),
  ];
  const summary = summarizeErrors(attempts);

  it("ด้านละหนึ่งรายการ เรียง calculation, equipment, procedural", () => {
    const rec = recommendByDomain(summary);
    expect(rec.map((r) => r.domain)).toEqual(["calculation", "equipment", "procedural"]);
    expect(rec.map((r) => r.topCode)).toEqual(["C-FACTOR", "E-VESSEL", "P-RINSE-B"]);
    expect(rec.map((r) => r.playerCount)).toEqual([3, 2, 4]);
  });

  it("คำแนะนำตรงตาราง SCORING.md ข้อ 6", () => {
    const [calc, eq, proc] = recommendByDomain(summary);
    expect(calc.advice).toBe("ทบทวนการตั้งแฟกเตอร์เปลี่ยนหน่วยและการตัดหน่วย ให้นักเรียนเขียนหน่วยกำกับทุกพจน์");
    expect(eq.advice).toBe("ทบทวนความละเอียดของอุปกรณ์วัดปริมาตร เปรียบเทียบบีกเกอร์ ปิเปตต์ ขวดกำหนดปริมาตร");
    expect(proc.advice).toBe("สาธิตการชะบีกเกอร์และแท่งแก้วคน อธิบายว่าตัวละลายที่ติดค้างทำให้ความเข้มข้นต่ำ");
  });

  it("ทุกรหัสในตาราง ข้อ 6 ให้คำแนะนำตรงแถวของตน (รหัสร่วมแถวเดียวกันได้ข้อความเดียวกัน)", () => {
    for (const row of REMEDIAL_ADVICE) for (const c of row.codes) expect(adviceFor(c)).toBe(row.advice);
    expect(adviceFor("C-FACTOR")).toBe(adviceFor("C-UNIT"));
    expect(adviceFor("C-MOL")).toBe(adviceFor("C-V75"));
    expect(adviceFor("P-OVER")).toBe(adviceFor("P-ONESHOT"));
    expect(adviceFor("E-NO75")).toBe(adviceFor("E-SIZE"));
    expect(adviceFor("P-WEIGH")).toBe(adviceFor("P-PIPETTE"));
  });

  it("จำนวนเท่ากัน → รหัสที่มาก่อนในลำดับมาตรฐานชนะ", () => {
    const s = summarizeErrors([F(1, 2, ["P-SWIRL"]), F(2, 2, ["P-FUNNEL"])]);
    expect(recommendByDomain(s)[2].topCode).toBe("P-FUNNEL"); // P-FUNNEL มาก่อน P-SWIRL ในลำดับมาตรฐาน
  });

  it("รหัสที่ตารางไม่มีคำแนะนำ (เช่น C-ANSWER): advice = null แต่ให้ fallback ของรหัสถัดไปที่มีคำแนะนำ (Q12)", () => {
    const s = summarizeErrors([F(1, 2, ["C-ANSWER"]), F(2, 2, ["C-ANSWER"]), F(3, 2, ["C-MM"])]);
    const calc = recommendByDomain(s)[0];
    expect(calc.topCode).toBe("C-ANSWER");
    expect(calc.advice).toBeNull();
    expect(calc.fallback).toEqual({ code: "C-MM", playerCount: 1, advice: "ทบทวนการหามวลต่อโมลจากสูตรเคมี" });
    expect(calc.ranking).toEqual([
      { code: "C-ANSWER", playerCount: 2 },
      { code: "C-MM", playerCount: 1 },
    ]);
  });

  it("ด้านที่ไม่มีใครผิด → topCode = null", () => {
    const s = summarizeErrors([F(1, 2, ["P-SWIRL"])]);
    const [calc, eq] = recommendByDomain(s);
    expect(calc).toMatchObject({ topCode: null, advice: null, playerCount: 0, fallback: null });
    expect(eq.topCode).toBeNull();
  });

  it("ระบุด่านเพื่อดูเฉพาะด่านนั้น; ไม่ระบุ = รวมทุกด่าน", () => {
    const s = summarizeErrors([F(1, 2, ["P-SWIRL"]), F(2, 2, ["P-SWIRL"]), F(1, 3, ["P-ONESHOT"]), F(2, 3, ["P-ONESHOT"]), F(3, 3, ["P-ONESHOT"])]);
    expect(recommendByDomain(s, 2)[2].topCode).toBe("P-SWIRL");
    expect(recommendByDomain(s, 3)[2].topCode).toBe("P-ONESHOT");
    expect(recommendByDomain(s)[2].topCode).toBe("P-ONESHOT");
    expect(recommendByDomain(s, 1)[2].topCode).toBeNull();
  });
});
