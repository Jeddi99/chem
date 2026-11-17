/**
 * QA edge cases (มะลิ·QA, การ์ด t_b534d336) — เพิ่มจากชุดของ Dev
 * จุดประสงค์: ไล่ขอบของทุกช่วงคลาดเคลื่อน คำนวณมือซ้ำต่อด่าน ข้อมูลเสียทุกชนิด อันดับ/สรุป/ข้อสอบ/Excel กรณีขอบ
 * ตัวเลข "มือ" คำนวณจากคู่มือ สสวท. (docs/SCORING.md ข้อ 3-5) ไม่ได้ลอกจากผลโปรแกรม
 */
import { describe, expect, it } from "vitest";
import { scoreAttempt, accuracyPct } from "./scoring";
import { runLab } from "./lab-sim";
import { isAcceptedAnswer, sanitizeChain, analyzeChain, qty, givenBlock, ratioBlock } from "./factor-label";
import { MISSION_KEYS } from "./missions-key";
import { bestAttempt, rankMission, rankOverall } from "./ranking";
import { summarizeErrors, recommendByDomain } from "./error-summary";
import { buildExamForm } from "./exam";
import { gradeExam, answerKey, TEST_ITEMS } from "./exam-key";
import { buildExportSheets, INDIVIDUAL_COLUMNS, ATTEMPT_COLUMNS, EXAM_COLUMNS, ERROR_COLUMNS } from "./excel-rows";
import { REMEDIAL_ADVICE, SCORE_TABLE, TOLERANCE } from "./scoring-config";
import { ERROR_CODE_ORDER } from "./error-codes";
import { calc2, calc34, calc4From75, s2Actions, dilActions, s1Actions, fakeAttempt } from "./test-helpers";
import type { LabAction, ErrorCode, MissionId } from "./types";

const codes = (r: ReturnType<typeof scoreAttempt>): ErrorCode[] => r.result!.errors.map((e) => e.code);
const row = (r: ReturnType<typeof scoreAttempt>, id: string) => r.result!.breakdown.find((b) => b.id === id)!;

// ───────── คำนวณมือซ้ำต่อด่าน (ตัวเลขจากคู่มือ) ─────────
describe("QA: คำนวณมือซ้ำเทียบคู่มือ", () => {
  it("ด่าน 2: 0.40 × 0.100 × 58.44 = 2.3376 g; ชั่ง 2.3376 → 0.4000 mol/L พอดี 100%", () => {
    const r = scoreAttempt({ mission: 2, calc: calc2(2.3376), actions: s2Actions({ mass: 2.3376 }) });
    expect(2.3376 / 58.44 / 0.1).toBeCloseTo(0.4, 12);
    expect(r.result!.concentrationMolL!).toBeCloseTo(0.4, 9);
    expect(r.result!.accuracyPct!).toBeCloseTo(100, 6);
    expect(r.result!.cognitive).toBe(100);
    expect(r.result!.procedural).toBe(100);
    expect(codes(r)).toEqual([]);
  });
  it("ด่าน 2: ชั่ง 2.338 → 2.338/58.44/0.1 = 0.400068 mol/L → 99.983%", () => {
    const r = scoreAttempt({ mission: 2, calc: calc2(2.338), actions: s2Actions({ mass: 2.338 }) });
    const hand = 2.338 / 58.44 / 0.1;
    expect(r.result!.concentrationMolL!).toBeCloseTo(hand, 9);
    expect(r.result!.accuracyPct!).toBeCloseTo(100 - ((hand - 0.4) / 0.4) * 100, 6);
    expect(r.result!.accuracyPct!).toBeGreaterThanOrEqual(99.9);
  });
  it("ด่าน 2: คำนวณ 2.3 ชั่ง 2.300 → 0.39357 mol/L → 98.39% ชั่งเต็ม (ข้อ 9)", () => {
    const r = scoreAttempt({ mission: 2, calc: calc2(2.3), actions: s2Actions({ mass: 2.3 }) });
    expect(r.result!.concentrationMolL!).toBeCloseTo(2.3 / 58.44 / 0.1, 9);
    expect(Math.round(r.result!.concentrationMolL! * 1e4) / 1e4).toBe(0.3936);
    expect(r.result!.accuracyPct!).toBeCloseTo(100 - ((0.4 - 2.3 / 58.44 / 0.1) / 0.4) * 100, 6);
    expect(row(r, "s2.weigh").awarded).toBe(20);
    expect(codes(r)).toEqual([]);
  });
  it("ด่าน 3: 0.0040 mol ÷ 0.4001 = 9.9975 mL; ปิเปตต์ 10.00 → 0.04001 mol/L → 99.975%", () => {
    expect((0.04 * 0.1) / 0.4001 * 1000).toBeCloseTo(9.9975, 4);
    const r = scoreAttempt({ mission: 3, calc: calc34(3), actions: dilActions(3) });
    expect(r.result!.concentrationMolL!).toBeCloseTo(0.04001, 12);
    expect(r.result!.accuracyPct!).toBeCloseTo(100 - (0.00001 / 0.04) * 100, 6);
    expect(codes(r)).toEqual([]);
    expect(r.result!.cognitive).toBe(100);
    expect(r.result!.procedural).toBe(100);
  });
  it("ด่าน 4: 0.003 × 0.1 = 3e-4 mol × 1000/0.050 = 6 mL → 0.0030 mol/L 100%; คิดจาก 75 mL → 4.5 mL → 0.00225 → 75% + C-V75 + C-MOL ไม่มี P-PIPETTE", () => {
    expect((0.003 * 0.1 * 1000) / 0.05).toBeCloseTo(6, 12);
    const ok = scoreAttempt({ mission: 4, calc: calc34(4), actions: dilActions(4) });
    expect(ok.result!.concentrationMolL!).toBeCloseTo(0.003, 12);
    expect(ok.result!.accuracyPct!).toBeCloseTo(100, 9);
    expect(codes(ok)).toEqual([]);
    const v75 = scoreAttempt({ mission: 4, calc: calc4From75(), actions: dilActions(4, { volume: 4.5 }) });
    expect(v75.result!.concentrationMolL!).toBeCloseTo(0.00225, 12);
    expect(v75.result!.accuracyPct!).toBeCloseTo(75, 9);
    expect(codes(v75)).toEqual(["C-MOL", "C-V75"]);
    expect(row(v75, "s4.pipette").awarded).toBe(35);
  });
  it("ด่าน 1: ปิเปตต์ 10.00 → 100/100/100%; ไม่ตวงเลย → อ่านได้ 0 ความแม่นยำ 0 ไม่ล้ม", () => {
    const ok = scoreAttempt({ mission: 1, calc: null, actions: s1Actions() });
    expect([ok.result!.cognitive, ok.result!.procedural, ok.result!.accuracyPct]).toEqual([100, 100, 100]);
    const none = scoreAttempt({ mission: 1, calc: null, actions: [{ type: "finish" }] });
    expect(none.result!.accuracyPct).toBe(0);
    expect(none.result!.procedural).toBe(0);
  });
});

// ───────── ขอบของช่วงคลาดเคลื่อนทุกตัว ─────────
describe("QA: ขอบช่วงคลาดเคลื่อน (เต็ม/ครึ่ง/ศูนย์)", () => {
  const weigh = (mass: number) => scoreAttempt({ mission: 2, calc: calc2(2.3), actions: s2Actions({ mass }) });
  it.each([
    [2.35, 20, []], // +0.05 พอดี = เต็ม
    [2.25, 20, []], // −0.05 พอดี = เต็ม
    [2.351, 10, ["P-WEIGH"]], // +0.051 = ครึ่ง
    [2.4, 10, ["P-WEIGH"]], // +0.10 พอดี = ครึ่ง
    [2.2, 10, ["P-WEIGH"]],
    [2.401, 0, ["P-WEIGH"]], // +0.101 = 0
    [2.199, 0, ["P-WEIGH"]],
  ])("ชั่ง %s g (คำนวณ 2.3) → การชั่ง %s คะแนน %j", (mass, pts, exp) => {
    const r = weigh(mass);
    expect(row(r, "s2.weigh").awarded).toBe(pts);
    expect(codes(r).filter((c) => c === "P-WEIGH")).toEqual(exp);
  });

  const level = (finalLevel: number) => scoreAttempt({ mission: 2, calc: calc2(2.338), actions: s2Actions({ mass: 2.338, finalLevel }) });
  it.each([
    [100.1, "completed", 20, []],
    [100.0999, "completed", 20, []],
    [99.9, "completed", 20, []],
    [99.89, "completed", 10, ["P-UNDER"]],
    [99.7, "completed", 10, ["P-UNDER"]],
    [99.69, "completed", 0, ["P-UNDER"]],
    [50, "completed", 0, ["P-UNDER"]],
    [100.11, "redo", 0, ["P-OVER"]],
    [100.2, "redo", 0, ["P-OVER"]],
  ])("ระดับ %s mL → %s ท้องน้ำ %s คะแนน %j", (lvl, status, pts, exp) => {
    const r = level(lvl);
    expect(r.status).toBe(status);
    expect(row(r, "s2.meniscus").awarded).toBe(pts);
    expect(codes(r).filter((c) => c === "P-UNDER" || c === "P-OVER")).toEqual(exp);
    if (status === "redo") {
      expect(r.result!.accuracyPct).toBeNull();
      expect(r.result!.concentrationMolL).toBeNull();
    } else {
      expect(r.result!.accuracyPct).not.toBeNull();
    }
  });

  it("ท้องน้ำต่ำกว่าขีด: ความเข้มข้นสูงขึ้นตามปริมาตรจริง (99.8 mL)", () => {
    const r = level(99.8);
    expect(r.result!.finalVolumeMl).toBeCloseTo(99.8, 6);
    expect(r.result!.concentrationMolL!).toBeCloseTo(2.338 / 58.44 / 0.0998, 9);
  });

  const pip = (volume: number) => scoreAttempt({ mission: 3, calc: calc34(3), actions: dilActions(3, { volume }) });
  it.each([
    [10.05, 35, []],
    [9.95, 35, []],
    [10.051, 17.5, ["P-PIPETTE"]],
    [10.2, 17.5, ["P-PIPETTE"]],
    [10.201, 0, ["P-PIPETTE"]],
    [9.79, 0, ["P-PIPETTE"]],
  ])("ปิเปตต์ %s mL (คำนวณ 10) → %s คะแนน %j", (v, pts, exp) => {
    const r = pip(v);
    expect(row(r, "s3.pipette").awarded).toBe(pts);
    expect(codes(r).filter((c) => c === "P-PIPETTE")).toEqual(exp);
  });

  const read = (volume: number) => scoreAttempt({ mission: 1, calc: null, actions: s1Actions({ volume }) });
  it.each([
    [10.05, 100],
    [9.95, 100],
    [10.051, 50],
    [10.2, 50],
    [10.21, 0],
  ])("ด่าน 1 อ่าน %s mL → %s", (v, pts) => {
    expect(row(read(v), "s1.read").awarded).toBe(pts);
  });

  it("ท้องน้ำด่าน 3/4 ใช้ 30 คะแนน: −0.2 mL ได้ 15 + P-UNDER; +0.11 → redo P-OVER", () => {
    const under = scoreAttempt({ mission: 3, calc: calc34(3), actions: dilActions(3, { finalLevel: 99.8 }) });
    expect(row(under, "s3.meniscus").awarded).toBe(15);
    expect(codes(under)).toEqual(["P-UNDER"]);
    const over = scoreAttempt({ mission: 4, calc: calc34(4), actions: dilActions(4, { finalLevel: 100.11, split: false }) });
    expect(over.status).toBe("redo");
    expect(codes(over)).toContain("P-OVER");
    expect(codes(over)).toContain("P-NOSPLIT"); // แบ่งไม่ได้เพราะขวดเสีย
  });
});

// ───────── ความแม่นของมือเทียบกับค่าที่ตนคำนวณ (ไม่นับซ้ำ) ─────────
describe("QA: ไม่นับซ้ำ / ค่าที่ตนคำนวณ", () => {
  it("คำนวณผิด 2.0 g ชั่ง 2.0 → C-ANSWER + C-FACTOR? (chain ถูก → เฉพาะ C-ANSWER) ไม่มี P-WEIGH ความแม่นยำลดตามจริง", () => {
    const r = scoreAttempt({ mission: 2, calc: calc2(2.0), actions: s2Actions({ mass: 2.0 }) });
    expect(codes(r)).toEqual(["C-ANSWER"]);
    expect(row(r, "s2.weigh").awarded).toBe(20);
    expect(r.result!.accuracyPct!).toBeCloseTo(100 - ((0.4 - 2.0 / 58.44 / 0.1) / 0.4) * 100, 6);
  });
  it("คำนวณถูก 2.3 แต่ชั่ง 2.338 (ต่าง 0.038) → ยังเต็ม (ภายใน ±0.05)", () => {
    const r = scoreAttempt({ mission: 2, calc: calc2(2.3), actions: s2Actions({ mass: 2.338 }) });
    expect(row(r, "s2.weigh").awarded).toBe(20);
  });
  it("ไม่กรอกคำตอบ ใช้ผลคูณ chain (2.3376) เป็นค่าที่ตนคำนวณ; ไม่มีทั้งคู่ → เทียบค่าจริง", () => {
    const a = scoreAttempt({ mission: 2, calc: calc2(null), actions: s2Actions({ mass: 2.3376 }) });
    expect(a.result!.ownCalcValue!).toBeCloseTo(2.3376, 9);
    expect(codes(a)).toEqual([]);
    const b = scoreAttempt({ mission: 2, calc: null, actions: s2Actions({ mass: 2.3376 }) });
    expect(b.result!.ownCalcValue).toBeNull();
    expect(row(b, "s2.weigh").awarded).toBe(20);
    expect(codes(b)).toEqual(["C-FACTOR", "C-ANSWER"]);
  });
  it("ชั่งสองครั้ง 1.2 + 1.138 = 2.338 รวมกัน → การชั่งเต็ม", () => {
    const acts: LabAction[] = [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "weigh", massG: 1.2 },
      { type: "weigh", massG: 1.138 },
      ...s2Actions().filter((a) => a.type !== "select-vessel" && a.type !== "weigh"),
    ];
    const r = scoreAttempt({ mission: 2, calc: calc2(2.338), actions: acts });
    expect(r.result!.measuredValue!).toBeCloseTo(2.338, 9);
    expect(row(r, "s2.weigh").awarded).toBe(20);
  });
  it("ด่าน 3 ปิเปตต์ 2 ครั้ง 5+5 = 10 → ไม่มี P-PIPETTE", () => {
    const acts: LabAction[] = [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "measure-liquid", with: "pipette", volumeMl: 5 },
      { type: "measure-liquid", with: "pipette", volumeMl: 5 },
      { type: "swirl" },
      { type: "add-water", volumeMl: 80 },
      { type: "dropper", drops: 200 },
      { type: "finish" },
    ];
    const r = scoreAttempt({ mission: 3, calc: calc34(3), actions: acts });
    expect(codes(r)).toEqual([]);
    expect(r.result!.concentrationMolL!).toBeCloseTo(0.04001, 9);
  });
});

// ───────── ตัวละลายที่หาย: ซ้อนกัน/บางส่วน ─────────
describe("QA: ตัวละลายที่หาย กรณีซ้อน", () => {
  it("เทสองรอบ รอบสองไม่ละลาย → หาย 3% เฉพาะมวลรอบสอง + P-DISSOLVE", () => {
    const acts: LabAction[] = [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "weigh", massG: 1.0 },
      { type: "dissolve" },
      { type: "pour", via: "funnel" },
      { type: "weigh", massG: 1.338 },
      { type: "pour", via: "funnel" },
      { type: "rinse", target: "beaker" },
      { type: "rinse", target: "rod" },
      { type: "swirl" },
      { type: "add-water", volumeMl: 45 },
      { type: "dropper", drops: 100 },
      { type: "finish" },
    ];
    const r = scoreAttempt({ mission: 2, calc: calc2(2.338), actions: acts });
    expect(codes(r)).toEqual(["P-DISSOLVE"]);
    const expectedLoss = (1.338 * 0.03) / 2.338;
    expect(r.outcome.soluteLossFraction).toBeCloseTo(expectedLoss, 9);
    expect(r.result!.soluteMol!).toBeCloseTo((2.338 - 1.338 * 0.03) / 58.44, 9);
  });
  it("ชะบีกเกอร์ก่อนเท (ไม่นับ) → P-RINSE-B + หาย 2.0% ส่วนน้ำชะไหลลงขวดพร้อมสาร", () => {
    const acts: LabAction[] = [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "weigh", massG: 2.338 },
      { type: "dissolve" },
      { type: "rinse", target: "beaker" },
      { type: "pour", via: "funnel" },
      { type: "rinse", target: "rod" },
      { type: "swirl" },
      { type: "add-water", volumeMl: 45 },
      { type: "dropper", drops: 100 },
      { type: "finish" },
    ];
    const r = scoreAttempt({ mission: 2, calc: calc2(2.338), actions: acts });
    expect(codes(r)).toEqual(["P-RINSE-B"]);
    expect(r.outcome.soluteLossFraction).toBeCloseTo(0.02, 12);
    expect(r.result!.finalVolumeMl).toBeCloseTo(100, 6);
  });
  it("ภาชนะผิดขนาด (50 mL): E-SIZE ความเข้มข้น ≈ 0.8 → ความแม่นยำ 0 (ไม่ติดลบ)", () => {
    const acts: LabAction[] = [
      { type: "select-vessel", vessel: "volumetric-50" },
      { type: "weigh", massG: 2.338 },
      { type: "dissolve", waterMl: 10 },
      { type: "pour", via: "funnel" },
      { type: "rinse", target: "beaker", waterMl: 5 },
      { type: "rinse", target: "rod", waterMl: 5 },
      { type: "swirl" },
      { type: "add-water", volumeMl: 25 },
      { type: "dropper", drops: 100 },
      { type: "finish" },
    ];
    const r = scoreAttempt({ mission: 2, calc: calc2(2.338), actions: acts });
    expect(r.result!.finalVolumeMl).toBeCloseTo(50, 6);
    expect(codes(r)).toEqual(["E-SIZE"]);
    expect(r.result!.concentrationMolL!).toBeCloseTo(2.338 / 58.44 / 0.05, 9);
    expect(r.result!.accuracyPct).toBe(0);
  });
  it("ไม่เลือกภาชนะเลย → ทุกอย่างถูก ignore แต่จบได้ ความแม่นยำ 0 ติด E-VESSEL ไม่ล้ม", () => {
    const r = scoreAttempt({ mission: 2, calc: calc2(2.338), actions: s2Actions({ vessel: null }) });
    expect(r.status).toBe("completed");
    expect(r.result!.accuracyPct).toBe(0);
    expect(r.result!.concentrationMolL).toBeNull();
    expect(codes(r)).toContain("E-VESSEL");
  });
});

// ───────── ด่าน 4 กรณีขอบ ─────────
describe("QA: ด่าน 4 แบ่งใช้/ภาชนะ", () => {
  it("split 74.5 และ 75.5 รับ; 74.49 ไม่รับ → P-NOSPLIT", () => {
    for (const [v, ok] of [
      [74.5, true],
      [75.5, true],
      [74.49, false],
      [75.51, false],
    ] as const) {
      const acts = dilActions(4, { split: false, finish: false });
      acts.push({ type: "split-off", volumeMl: v }, { type: "finish" });
      const r = scoreAttempt({ mission: 4, calc: calc34(4), actions: acts });
      expect(codes(r).includes("P-NOSPLIT"), `split ${v}`).toBe(!ok);
    }
  });
  it("ขวด 250 mL ในด่าน 4 → E-NO75 (ไม่ใช่ E-SIZE) และท้องน้ำเทียบขีด 250", () => {
    const r = scoreAttempt({ mission: 4, calc: calc34(4), actions: dilActions(4, { vessel: "volumetric-250", finalLevel: 100 }) });
    expect(codes(r)).toContain("E-NO75");
    expect(codes(r)).toContain("P-UNDER");
    expect(codes(r)).toContain("P-NOSPLIT");
    expect(codes(r)).not.toContain("E-SIZE");
  });
  it("บีกเกอร์เป็นภาชนะด่าน 4: ขีด 75 mL, E-NO75, ความเข้มข้นคลาดตาม seed", () => {
    const r = scoreAttempt({ mission: 4, calc: calc34(4), actions: dilActions(4, { vessel: "beaker", finalLevel: 75 }), seed: "qa" });
    expect(codes(r)).toContain("E-NO75");
    expect(r.result!.finalVolumeMl!).not.toBeCloseTo(75, 3);
    expect(Math.abs(r.result!.finalVolumeMl! / 75 - 1)).toBeGreaterThanOrEqual(0.05);
  });
});

// ───────── ข้อมูลเสียทุกชนิด: ห้ามล้ม ─────────
describe("QA: ข้อมูลเสีย/สุดโต่ง ไม่โยน exception", () => {
  const junk: unknown[] = [
    null, undefined, 0, "", "weigh", [], {}, { type: null }, { type: 42 }, { type: "weigh" }, { type: "weigh", massG: "2.3" },
    { type: "weigh", massG: NaN }, { type: "weigh", massG: Infinity }, { type: "weigh", massG: -1 }, { type: "weigh", massG: 1e7 },
    { type: "add-water", volumeMl: -5 }, { type: "dropper", drops: 0.4 }, { type: "dropper", drops: -3 }, { type: "dropper", drops: 1e9 },
    { type: "measure-liquid", with: "spoon", volumeMl: 10 }, { type: "measure-liquid", with: "pipette", volumeMl: 0 },
    { type: "select-vessel", vessel: "__proto__" }, { type: "select-vessel", vessel: "constructor" }, { type: "select-vessel", vessel: "toString" },
    { type: "rinse", target: "flask" }, { type: "split-off", volumeMl: "75" }, { type: "split-off", volumeMl: NaN },
    { type: "select-reason", reasonId: 5 }, { type: "finish", extra: { deep: [1, 2, 3] } },
  ];
  it("ทุกด่านรับ action ขยะทุกตัวทั้งก่อนและหลัง action ปกติ", () => {
    for (const m of [1, 2, 3, 4] as MissionId[]) {
      const good = m === 1 ? s1Actions() : m === 2 ? s2Actions() : dilActions(m);
      const acts = [...junk, ...good, ...junk] as LabAction[];
      expect(() => runLab(m, acts)).not.toThrow();
      const calc = m === 1 ? null : m === 2 ? calc2() : calc34(m);
      const r = scoreAttempt({ mission: m, calc, actions: acts });
      expect(r.status).toBe("completed");
      expect(Number.isFinite(r.result!.cognitive)).toBe(true);
      expect(Number.isFinite(r.result!.procedural)).toBe(true);
      expect(r.result!.accuracyPct).not.toBeNaN();
    }
  });
  it("calc ขยะ: steps ไม่ใช่ array, chain เป็น string, answer NaN/Infinity/string/object → ไม่ล้ม ให้ 0 ตามสมควร", () => {
    const bad = [
      { steps: "x" }, { steps: null }, { steps: [null] }, { steps: [{ chain: "abc", answer: NaN }] },
      { steps: [{ chain: [{ numerator: { value: "2", unit: "g", substance: "NaCl" } }], answer: Infinity }] },
      { steps: [{ chain: [{ numerator: { value: 1, unit: "oz", substance: "NaCl" } }], answer: "2.3" }] },
      { steps: [{ chain: [{ numerator: { value: 1, unit: "g", substance: "" } }], answer: {} }] },
      { steps: [{ chain: [ratioBlock(qty(1, "g", "NaCl"), qty(0, "mol", "NaCl"))], answer: null }] },
    ];
    for (const c of bad) {
      // @ts-expect-error ข้อมูลเสียโดยตั้งใจ
      const r = scoreAttempt({ mission: 2, calc: c, actions: s2Actions() });
      expect(r.status).toBe("completed");
      expect(Number.isFinite(r.result!.cognitive)).toBe(true);
      expect(r.result!.cognitive).toBeLessThanOrEqual(100);
      expect(r.result!.cognitive).toBeGreaterThanOrEqual(0);
    }
    const r3 = scoreAttempt({ mission: 3, calc: { steps: [] }, actions: dilActions(3) });
    expect(codes(r3)).toEqual(["C-FACTOR", "C-ANSWER", "C-MOL"]);
    expect(row(r3, "s3.pipette").awarded).toBe(35); // ไม่มีค่าที่ตนคำนวณ → เทียบ 9.9975
  });
  it("sanitizeChain / analyzeChain กับหน่วยปลอมและ prototype keys", () => {
    expect(sanitizeChain([{ numerator: { value: 1, unit: "__proto__", substance: "x" } }])).toEqual([]);
    expect(sanitizeChain([{ numerator: { value: 1, unit: "constructor", substance: "x" } }])).toEqual([]);
    const a = analyzeChain([], MISSION_KEYS[2].calcSteps[0].spec);
    expect(a.empty).toBe(true);
    expect(a.unitsCancelToTarget).toBe(false);
  });
  it("ลำดับยาว 2,100 action ไม่ล้ม และ actionCount ถูก", () => {
    const acts: LabAction[] = [{ type: "select-vessel", vessel: "volumetric-100" }];
    for (let i = 0; i < 2100; i++) acts.push({ type: "dropper", drops: 1 });
    const out = runLab(2, acts);
    expect(out.state.actionCount).toBe(2101);
    expect(out.status).toBe("redo-required");
  });
  it("accuracyPct: ค่าสองเท่า/ลบ/Infinity/target 0 → 0 ไม่ติดลบไม่ NaN", () => {
    expect(accuracyPct(0.8, 0.4)).toBe(0);
    expect(accuracyPct(2, 0.4)).toBe(0);
    expect(accuracyPct(Number.POSITIVE_INFINITY, 0.4)).toBe(0);
    expect(accuracyPct(NaN, 0.4)).toBe(0);
    expect(accuracyPct(0.4, 0)).toBe(0);
    expect(accuracyPct(0.4, 0.4)).toBe(100);
  });
  it("ด่านที่ไม่มี (0, 5, NaN, '2') → RangeError (ผู้เรียกต้องตรวจก่อน)", () => {
    for (const m of [0, 5, NaN, "2"]) {
      // @ts-expect-error ข้อมูลเสียโดยตั้งใจ
      expect(() => scoreAttempt({ mission: m, calc: null, actions: [] })).toThrow(RangeError);
    }
  });
});

// ───────── คำตอบที่รับ (Q4) ─────────
describe("QA: isAcceptedAnswer ขอบ", () => {
  const s2 = MISSION_KEYS[2].calcSteps[0];
  const s3 = MISSION_KEYS[3].calcSteps[1];
  it.each([
    [2.3, true], [2.34, true], [2.338, true], [2.3376, true], [2.33, false], [2.4, false], [2.35, false], [23, false], [0.23, false], [2.30000000001, true],
  ])("ด่าน 2 คำตอบ %s → %s", (v, ok) => expect(isAcceptedAnswer(v, s2.acceptedAnswers, s2.exact)).toBe(ok));
  it.each([[10, true], [10.0, true], [9.9975, true], [9.998, true], [9.99, false], [10.1, false], [9.9, false]])(
    "ด่าน 3 คำตอบ %s → %s",
    (v, ok) => expect(isAcceptedAnswer(v, s3.acceptedAnswers, s3.exact)).toBe(ok),
  );
});

// ───────── อันดับ ─────────
describe("QA: อันดับ กรณีขอบ", () => {
  it("เสมอความแม่นยำ ต่างเวลา 1 วินาที → เวลาน้อยกว่าอันดับดีกว่า; เท่ากันทั้งคู่ → อันดับเดียวกัน (1,1,3)", () => {
    const at = [
      fakeAttempt({ no: 1, mission: 2, accuracy: 99.5, durationSec: 120 }),
      fakeAttempt({ no: 2, mission: 2, accuracy: 99.5, durationSec: 119 }),
      fakeAttempt({ no: 3, mission: 2, accuracy: 99.5, durationSec: 119 }),
      fakeAttempt({ no: 4, mission: 2, accuracy: 99.4, durationSec: 10 }),
    ];
    const r = rankMission(at, 2);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank])).toEqual([[2, 1], [3, 1], [1, 3], [4, 4]]);
  });
  it("ความแม่นยำต่างกัน 1e-9 ถือว่าเสมอ (ตัดสินด้วยเวลา)", () => {
    const at = [
      fakeAttempt({ no: 1, mission: 2, accuracy: 99.5 + 1e-9, durationSec: 200 }),
      fakeAttempt({ no: 2, mission: 2, accuracy: 99.5, durationSec: 100 }),
    ];
    expect(rankMission(at, 2).entries[0].player.studentNumber).toBe(2);
  });
  it("เวลา null → ถือว่านานสุด; redo/incomplete ไม่ติดอันดับ; คนที่มีเฉพาะ redo ไม่ติดอันดับ", () => {
    const at = [
      fakeAttempt({ no: 1, mission: 2, accuracy: 99, durationSec: null }),
      fakeAttempt({ no: 2, mission: 2, accuracy: 99, durationSec: 500 }),
      fakeAttempt({ no: 3, mission: 2, status: "redo", accuracy: null }),
      fakeAttempt({ no: 4, mission: 2, status: "incomplete" }),
    ];
    const r = rankMission(at, 2);
    expect(r.total).toBe(2);
    expect(r.entries.map((e) => e.player.studentNumber)).toEqual([2, 1]);
  });
  it("ครั้งที่ดีที่สุด: คะแนนด่านสูงสุดแม้ความแม่นยำต่ำกว่า (ADR 0003 แทนกติกา 'ความแม่นยำมาก่อน'); อันดับรวมใช้ผลรวมคะแนนด่าน 4 ด่าน ด่านที่ไม่มีผล = 0", () => {
    // ครั้งที่ 1: ความแม่นยำ 90 แต่ Cognitive/Procedural เต็ม → คะแนนด่าน 100; ครั้งที่ 2: ความแม่นยำ 95 แต่ 50/50 → 50
    const a1 = fakeAttempt({ no: 1, mission: 2, attemptNo: 1, accuracy: 90, cognitive: 100, procedural: 100, durationSec: 100 });
    const a2 = fakeAttempt({ no: 1, mission: 2, attemptNo: 2, accuracy: 95, cognitive: 50, procedural: 50, durationSec: 300 });
    expect(bestAttempt([a1, a2])).toBe(a1);
    const full = (no: number, mission: MissionId) => fakeAttempt({ no, mission, accuracy: 100, cognitive: 100, procedural: 100, durationSec: 10 });
    const at = [a1, a2, full(1, 1), full(2, 1), full(2, 2), full(2, 3), full(2, 4)];
    const r = rankOverall(at);
    expect(r.entries[0].player.studentNumber).toBe(2);
    expect(r.entries[0].score).toBe(400);
    expect(r.entries[1].score).toBe(200); // ด่าน 1 = 100 + ด่าน 2 = 100 (ครั้งที่ 1) ด่าน 3-4 ว่าง = 0
    expect(r.entries[1].accuracyPct).toBe(190);
    expect(r.entries[1].perMission[3]).toBeNull();
  });
  it("ไม่มี attempt เลย → อันดับว่าง ไม่ล้ม", () => {
    expect(rankMission([], 1)).toEqual({ entries: [], total: 0 });
    expect(rankOverall([]).total).toBe(0);
  });
});

// ───────── สรุปข้อผิดพลาด + คำแนะนำ ─────────
describe("QA: สรุปข้อผิดพลาด", () => {
  it("นับจากครั้งแรกเท่านั้น: ครั้งแรกมี P-RINSE-B ครั้งสองไม่มี → นับ 1; ครั้งแรกเกินขีด (redo) นับ P-OVER", () => {
    const at = [
      fakeAttempt({ no: 1, mission: 2, attemptNo: 2, codes: [] }),
      fakeAttempt({ no: 1, mission: 2, attemptNo: 1, codes: ["P-RINSE-B", "P-RINSE-B"] }),
      fakeAttempt({ no: 2, mission: 2, attemptNo: 1, status: "redo", accuracy: null, codes: ["P-OVER"] }),
      fakeAttempt({ no: 2, mission: 2, attemptNo: 2, codes: ["P-RINSE-B"] }),
    ];
    const s = summarizeErrors(at);
    const get = (c: ErrorCode) => s.rows.find((r) => r.mission === 2 && r.code === c)!.playerCount;
    expect(get("P-RINSE-B")).toBe(1);
    expect(get("P-OVER")).toBe(1);
    expect(s.playersByMission[2]).toBe(2);
  });
  it("ครั้งแรก incomplete (ไม่มีผล) → ผู้เล่นนั้นไม่ถูกนับในด่านนั้นเลย แม้ครั้งสองมีรหัส (พฤติกรรมปัจจุบัน — บันทึกใน QA-REPORT)", () => {
    const at = [
      fakeAttempt({ no: 1, mission: 2, attemptNo: 1, status: "incomplete" }),
      fakeAttempt({ no: 1, mission: 2, attemptNo: 2, codes: ["C-ANSWER"] }),
    ];
    const s = summarizeErrors(at);
    expect(s.playersByMission[2]).toBe(0);
    expect(s.rows.find((r) => r.mission === 2 && r.code === "C-ANSWER")!.playerCount).toBe(0);
  });
  it("คำแนะนำ: ทุกรหัสที่อยู่ในตารางข้อ 6 มีคำแนะนำ; รหัสที่ตารางไม่มี advice=null และมี fallback", () => {
    const covered = new Set(REMEDIAL_ADVICE.flatMap((a) => a.codes));
    expect(covered.size).toBe(16);
    expect(ERROR_CODE_ORDER.filter((c) => !covered.has(c))).toEqual([
      "C-REASON", "P-READ", "C-ANSWER", "P-DISSOLVE", "P-FUNNEL", "P-SWIRL", "P-TRANSFER", "P-NOSPLIT",
    ]);
    const at = [
      fakeAttempt({ no: 1, mission: 2, codes: ["C-ANSWER", "C-UNIT"] }),
      fakeAttempt({ no: 2, mission: 2, codes: ["C-ANSWER"] }),
    ];
    const rec = recommendByDomain(summarizeErrors(at), 2).find((d) => d.domain === "calculation")!;
    expect(rec.topCode).toBe("C-ANSWER");
    expect(rec.advice).toBeNull();
    expect(rec.fallback?.code).toBe("C-UNIT");
  });
  it("ทุกรหัสในตารางคะแนนมีอยู่ในสรุปทุกด่านที่เกิดได้ (รวม 0)", () => {
    const s = summarizeErrors([]);
    for (const m of [1, 2, 3, 4] as MissionId[]) {
      const expected = new Set(SCORE_TABLE[m].flatMap((r) => r.codes));
      const got = new Set(s.rows.filter((r) => r.mission === m).map((r) => r.code));
      expect(got).toEqual(expected);
    }
  });
});

// ───────── ข้อสอบ ─────────
describe("QA: ข้อสอบ ขอบ", () => {
  it("ทุก seed: ครบ 10 ข้อไม่ซ้ำ ตัวเลือก 4 ตัวเป็น permutation ของ a-d และข้อความตรงข้อมูล", () => {
    for (const seed of ["ม.4/2:1:pre", "ม.4/2:1:post", 0, 1, "", "🙂"]) {
      const f = buildExamForm(seed);
      expect(f.items.map((i) => i.itemId).sort((a, b) => a - b)).toEqual(TEST_ITEMS.map((t) => t.id));
      expect(f.items.map((i) => i.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      for (const it of f.items) {
        expect([...it.options.map((o) => o.optionId)].sort()).toEqual(["a", "b", "c", "d"]);
        const src = TEST_ITEMS.find((t) => t.id === it.itemId)!;
        for (const o of it.options) expect(o.text).toBe(src.options["abcd".indexOf(o.optionId)]);
      }
      expect(JSON.stringify(buildExamForm(seed))).toBe(JSON.stringify(f));
      expect(JSON.stringify(f)).not.toContain("correctIndex");
    }
    expect(JSON.stringify(buildExamForm("a"))).not.toBe(JSON.stringify(buildExamForm("b")));
  });
  it("เฉลยตรง TEST-ITEMS.md: ค ข ข ก ค ข ค ง ก ค", () => {
    const key = answerKey();
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => key[i]).join("")).toBe("cbbacbcdac");
  });
  it("ตรวจ: ตอบถูกทุกข้อ 10; ตอบซ้ำใช้หลังสุด; itemId แปลก/optionId แปลก/answers ว่าง → ไม่ล้ม", () => {
    const key = answerKey();
    const all = TEST_ITEMS.map((t) => ({ itemId: t.id, optionId: key[t.id] }));
    expect(gradeExam(all).score).toBe(10);
    const dup = [...all, { itemId: 1, optionId: "a" as const }];
    expect(gradeExam(dup).score).toBe(9);
    // @ts-expect-error ข้อมูลเสีย
    expect(gradeExam([{ itemId: 99, optionId: "a" }, { itemId: 1, optionId: "z" }, null, {}, { itemId: "1", optionId: "c" }]).score).toBe(0);
    // @ts-expect-error ข้อมูลเสีย
    expect(gradeExam(null).score).toBe(0);
    expect(gradeExam([]).total).toBe(10);
  });
});

// ───────── Excel ─────────
describe("QA: Excel rows", () => {
  it("ทุกแถวมีคอลัมน์ครบตรง *_COLUMNS และไม่มี key เกิน", () => {
    const at = [
      fakeAttempt({ no: 1, mission: 2, attemptNo: 1, status: "redo", accuracy: null, codes: ["P-OVER"], durationSec: 50 }),
      fakeAttempt({ no: 1, mission: 2, attemptNo: 2, accuracy: 98.4, durationSec: 80 }),
      fakeAttempt({ no: 2, mission: 1, status: "incomplete", durationSec: null }),
    ];
    const sheets = buildExportSheets({ attempts: at, players: [{ classroom: "ม.4/2", studentNumber: 3 }], exams: [] });
    const check = (rows: Record<string, unknown>[], cols: string[]) => {
      for (const r of rows) expect(Object.keys(r)).toEqual(cols);
    };
    check(sheets["รายบุคคล"], INDIVIDUAL_COLUMNS);
    check(sheets["ทุกครั้งที่ทำ"], ATTEMPT_COLUMNS);
    check(sheets["ข้อสอบ"], EXAM_COLUMNS);
    check(sheets["สรุปข้อผิดพลาด"], ERROR_COLUMNS);
    const ind = sheets["รายบุคคล"];
    expect(ind.map((r) => r["เลขที่"])).toEqual([1, 2, 3]);
    expect(ind[0]["ด่าน 2 สถานะ"]).toBe("เสร็จ");
    expect(ind[0]["ด่าน 2 ความแม่นยำครั้งแรก"]).toBeNull();
    expect(ind[0]["ด่าน 2 ความแม่นยำครั้งดีสุด"]).toBe(98.4);
    expect(ind[0]["ด่าน 2 จำนวนครั้งที่ทำ"]).toBe(2);
    expect(ind[1]["ด่าน 1 สถานะ"]).toBe("ไม่เสร็จ");
    expect(ind[2]["ด่าน 1 สถานะ"]).toBe("ไม่ได้ทำ");
    expect(ind[2]["คะแนนสอบก่อน"]).toBeNull();
    const attRows = sheets["ทุกครั้งที่ทำ"];
    expect(attRows[0]["สถานะ"]).toBe("ทำใหม่ (เกินขีด)");
    expect(attRows[0]["รหัสข้อผิดพลาด"]).toBe("P-OVER");
    expect(attRows[2]["Cognitive"]).toBeNull();
  });
});

// ───────── ค่าคงที่ เทียบข้อความใน SCORING.md ตรงตัว ─────────
describe("QA: ข้อความคำแนะนำข้อ 6 ตรง SCORING.md ตรงตัว", () => {
  it("8 แถว ตามลำดับและข้อความ", () => {
    expect(REMEDIAL_ADVICE.map((a) => [a.codes.join(", "), a.advice])).toEqual([
      ["C-FACTOR, C-UNIT", "ทบทวนการตั้งแฟกเตอร์เปลี่ยนหน่วยและการตัดหน่วย ให้นักเรียนเขียนหน่วยกำกับทุกพจน์"],
      ["C-MM", "ทบทวนการหามวลต่อโมลจากสูตรเคมี"],
      ["C-MOL, C-V75", "ทบทวนว่าการเจือจางจำนวนโมลตัวละลายคงที่ และต้องคำนวณจากปริมาตรที่เตรียมจริง"],
      ["E-BEAKER, E-VESSEL", "ทบทวนความละเอียดของอุปกรณ์วัดปริมาตร เปรียบเทียบบีกเกอร์ ปิเปตต์ ขวดกำหนดปริมาตร"],
      ["E-NO75, E-SIZE", "อภิปรายว่าขวดกำหนดปริมาตรมีขนาดจำกัด ต้องเตรียมเกินแล้วแบ่งใช้"],
      ["P-RINSE-B, P-RINSE-R", "สาธิตการชะบีกเกอร์และแท่งแก้วคน อธิบายว่าตัวละลายที่ติดค้างทำให้ความเข้มข้นต่ำ"],
      ["P-OVER, P-UNDER, P-ONESHOT", "สาธิตการปรับปริมาตรด้วยหลอดหยดและการอ่านท้องน้ำระดับสายตา"],
      ["P-WEIGH, P-PIPETTE", "ฝึกการชั่งและการใช้ปิเปตต์ให้ได้ค่าตามที่คำนวณ"],
    ]);
    expect(TOLERANCE.floatEpsilon).toBeLessThan(1e-6);
  });
});

// ───────── ขั้นตอนปฏิบัติ: ตรรกะหมุนวน/เติมเป็นช่วง ─────────
describe("QA: หมุนวน/เติมเป็นช่วง ขอบ", () => {
  const base = (): LabAction[] => [
    { type: "select-vessel", vessel: "volumetric-100" },
    { type: "measure-liquid", with: "pipette", volumeMl: 10 },
  ];
  it("หมุนวนหลังเติมน้ำครั้งสุดท้าย → P-SWIRL; หยดอย่างเดียว 2 ครั้ง → เติมเป็นช่วงผ่าน", () => {
    const a = scoreAttempt({ mission: 3, calc: calc34(3), actions: [...base(), { type: "add-water", volumeMl: 80 }, { type: "dropper", drops: 200 }, { type: "swirl" }, { type: "finish" }] });
    expect(codes(a)).toEqual(["P-SWIRL"]);
    const b = scoreAttempt({ mission: 3, calc: calc34(3), actions: [...base(), { type: "swirl" }, { type: "dropper", drops: 1700 }, { type: "dropper", drops: 100 }, { type: "finish" }] });
    expect(codes(b)).toEqual([]);
  });
  it("เติมครั้งเดียวด้วย add-water ถึงขีด → P-ONESHOT; add-water แล้วจบด้วย add-water (ไม่ใช้หลอดหยด) → P-ONESHOT", () => {
    const a = scoreAttempt({ mission: 3, calc: calc34(3), actions: [...base(), { type: "swirl" }, { type: "add-water", volumeMl: 90 }, { type: "finish" }] });
    expect(codes(a)).toEqual(["P-ONESHOT"]);
    const b = scoreAttempt({ mission: 3, calc: calc34(3), actions: [...base(), { type: "swirl" }, { type: "add-water", volumeMl: 80 }, { type: "add-water", volumeMl: 10 }, { type: "finish" }] });
    expect(codes(b)).toEqual(["P-ONESHOT"]);
  });
  it("เติมน้ำก่อนใส่สาร (ไม่นับเป็นช่วง) แล้วใส่สาร หยด 2 ครั้ง → ผ่าน และหมุนวนก่อนหยดสุดท้ายนับ", () => {
    const acts: LabAction[] = [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "add-water", volumeMl: 50 },
      { type: "measure-liquid", with: "pipette", volumeMl: 10 },
      { type: "swirl" },
      { type: "dropper", drops: 700 },
      { type: "dropper", drops: 100 },
      { type: "finish" },
    ];
    const r = scoreAttempt({ mission: 3, calc: calc34(3), actions: acts });
    expect(codes(r)).toEqual([]);
    expect(r.result!.finalVolumeMl).toBeCloseTo(100, 6);
  });
  it("ด่าน 2 ค่าเริ่มต้นการจำลอง: น้ำละลาย 30 + ชะ 10+10 + เติม 45 + หยด 100 = 100 mL ไม่ขึ้นกับมวลผลึก", () => {
    const r = runLab(2, s2Actions({ mass: 50 }));
    expect(r.finalVolumeMl).toBeCloseTo(100, 6);
  });
  it("ใช้ givenBlock/ratioBlock กลับด้านแฟกเตอร์ → C-FACTOR ไม่ใช่ C-UNIT", () => {
    const chain = [
      ratioBlock(qty(1, "L", "sol"), qty(0.4, "mol", "NaCl")),
      givenBlock(qty(100, "mL", "sol")),
      ratioBlock(qty(58.44, "g", "NaCl"), qty(1, "mol", "NaCl")),
      ratioBlock(qty(1, "L", "sol"), qty(1000, "mL", "sol")),
    ];
    const r = scoreAttempt({ mission: 2, calc: calc2(2.3, chain), actions: s2Actions() });
    expect(codes(r)).toEqual(["C-FACTOR"]);
  });
});
