import { describe, expect, it } from "vitest";
import { ERROR_CODE_ORDER } from "./error-codes";
import { givenBlock, qty, ratioBlock } from "./factor-label";
import { MISSIONS } from "./missions";
import { MISSION_KEYS } from "./missions-key";
import { SCORE_TABLE } from "./scoring-config";
import { accuracyPct, scoreAttempt, type ScoreAttemptInput } from "./scoring";
import { calc2, calc34, calc4From75, dilActions, refChain, s1Actions, s2Actions } from "./test-helpers";
import type { ErrorCode, FactorBlock, MissionId } from "./types";

const NACL = "NaCl";
const SOL = "sol";

const rowOf = (input: ScoreAttemptInput, id: string) => {
  const r = scoreAttempt(input).result;
  const row = r?.breakdown.find((x) => x.id === id);
  if (!row) throw new Error(`ไม่พบแถว ${id}`);
  return row;
};

// ───────────────────────── สถานการณ์พื้นฐาน "ทำถูกทุกขั้น" ─────────────────────────
const base1 = (): ScoreAttemptInput => ({ mission: 1, calc: null, actions: s1Actions(), seed: "t" });
const base2 = (): ScoreAttemptInput => ({ mission: 2, calc: calc2(2.3), actions: s2Actions({ mass: 2.338 }), seed: "t" });
const base3 = (): ScoreAttemptInput => ({ mission: 3, calc: calc34(3), actions: dilActions(3), seed: "t" });
const base4 = (): ScoreAttemptInput => ({ mission: 4, calc: calc34(4), actions: dilActions(4), seed: "t" });

describe("ตามการ์ด: ด่าน 2", () => {
  it("ทำถูกทุกขั้น ชั่ง 2.338 g → 0.4001 mol/L ความแม่นยำ ≥ 99.9% ไม่มีข้อผิดพลาด Cognitive/Procedural เต็ม", () => {
    const { status, result } = scoreAttempt({ mission: 2, calc: calc2(2.338), actions: s2Actions({ mass: 2.338 }) });
    expect(status).toBe("completed");
    expect(result?.concentrationMolL?.toFixed(4)).toBe("0.4001");
    expect(result?.accuracyPct).toBeGreaterThanOrEqual(99.9);
    expect(result?.cognitive).toBe(100);
    expect(result?.procedural).toBe(100);
    expect(result?.errors).toEqual([]);
    expect(result?.finalVolumeMl).toBe(100);
  });

  it("คำนวณได้ 2.3 g ชั่ง 2.300 g ทำถูกทุกขั้น → คะแนนการชั่งเต็ม ความเข้มข้น 0.3936 mol/L (ความแม่นยำ 98.4%)", () => {
    const input: ScoreAttemptInput = { mission: 2, calc: calc2(2.3), actions: s2Actions({ mass: 2.3 }) };
    const { result } = scoreAttempt(input);
    expect(rowOf(input, "s2.weigh").awarded).toBe(20);
    expect(result?.errors).toEqual([]);
    expect(result?.procedural).toBe(100);
    expect(result?.concentrationMolL?.toFixed(4)).toBe("0.3936");
    expect(result?.accuracyPct).toBeCloseTo(98.4, 1);
    expect(result?.accuracyPct).toBeLessThan(100);
  });

  it("ไม่ชะบีกเกอร์ → ตัวละลายหาย 2.0% มี P-RINSE-B (ด้าน procedural) และ Procedural ลด 12", () => {
    const input: ScoreAttemptInput = { ...base2(), actions: s2Actions({ rinseBeaker: false }) };
    const { result, outcome } = scoreAttempt(input);
    expect(outcome.soluteLossFraction).toBeCloseTo(0.02, 12);
    expect(result?.errors).toEqual([{ code: "P-RINSE-B", domain: "procedural" }]);
    expect(result?.procedural).toBe(88);
    expect(result?.cognitive).toBe(100);
    expect(result?.concentrationMolL).toBeCloseTo((2.338 / 58.44 / 0.1) * 0.98, 10);
  });

  it("ชั่งคลาด 0.06 g จากค่าที่ตนคำนวณ → คะแนนการชั่งครึ่งหนึ่ง (10 จาก 20) และมี P-WEIGH", () => {
    const input: ScoreAttemptInput = { ...base2(), calc: calc2(2.3), actions: s2Actions({ mass: 2.36 }) };
    expect(rowOf(input, "s2.weigh")).toMatchObject({ awarded: 10, maxPoints: 20, codes: ["P-WEIGH"] });
    expect(scoreAttempt(input).result?.procedural).toBe(90);
  });

  it("เกินขีด → ครั้งที่ทำไม่มีคะแนนความแม่นยำ มี P-OVER สถานะ redo", () => {
    const input: ScoreAttemptInput = { ...base2(), actions: s2Actions({ finalLevel: 100.2 }) };
    const { status, result } = scoreAttempt(input);
    expect(status).toBe("redo");
    expect(result?.accuracyPct).toBeNull();
    expect(result?.concentrationMolL).toBeNull();
    expect(result?.errors.map((e) => e.code)).toContain("P-OVER");
    expect(rowOf(input, "s2.meniscus")).toMatchObject({ awarded: 0, codes: ["P-OVER"] });
    // คะแนน Cognitive/Procedural ของแถวอื่นยังคิดตามที่ทำ
    expect(result?.cognitive).toBe(100);
    expect(result?.procedural).toBe(80);
  });
});

describe("ตามการ์ด: ด่าน 3 และ 4", () => {
  it("ด่าน 3 ทำถูก → ปิเปตต์ 10 mL ได้ 0.04001 mol/L, ความแม่นยำ 99.975%, ไม่มีข้อผิดพลาด", () => {
    const { result } = scoreAttempt(base3());
    expect(result?.concentrationMolL).toBeCloseTo(0.04001, 9);
    expect(result?.accuracyPct).toBeCloseTo(99.975, 3);
    expect(result?.cognitive).toBe(100);
    expect(result?.procedural).toBe(100);
    expect(result?.errors).toEqual([]);
    expect(result?.measuredValue).toBe(10);
    expect(result?.ownCalcValue).toBe(10);
  });

  it("ด่าน 4 คำนวณจาก 75 mL ได้ 4.5 mL → รหัส C-V75 (และ C-MOL เพราะจำนวนโมลผิด ไม่มี C-ANSWER)", () => {
    const input: ScoreAttemptInput = { mission: 4, calc: calc4From75(), actions: dilActions(4, { volume: 4.5 }) };
    const { result } = scoreAttempt(input);
    const codes = result?.errors.map((e) => e.code);
    expect(codes).toContain("C-V75");
    expect(codes).toContain("C-MOL");
    expect(codes).not.toContain("C-ANSWER");
    expect(codes).not.toContain("P-PIPETTE"); // มือตรงกับค่าที่ตนคำนวณ
    expect(result?.ownCalcValue).toBe(4.5);
    expect(result?.concentrationMolL).toBeCloseTo(0.00225, 12); // 4.5 mL × 0.050 ÷ 100 mL
    expect(result?.accuracyPct).toBeCloseTo(75, 9);
    expect(rowOf(input, "s4.answer")).toMatchObject({ awarded: 0, codes: ["C-V75"] });
    expect(rowOf(input, "s4.moles")).toMatchObject({ awarded: 0, codes: ["C-MOL"] });
  });

  it("ด่าน 4 ทำถูก 6 mL ในขวด 100 mL → 0.0030 mol/L ความแม่นยำ 100% แบ่งใช้ 75 mL ครบ", () => {
    const { result } = scoreAttempt(base4());
    expect(result?.concentrationMolL?.toFixed(4)).toBe("0.0030");
    expect(result?.accuracyPct).toBeCloseTo(100, 9);
    expect(result?.cognitive).toBe(100);
    expect(result?.procedural).toBe(100);
    expect(result?.errors).toEqual([]);
  });
});

describe("ตามการ์ด: คำนวณผิดแต่ทำมือตรงกับที่ตนคำนวณ → ไม่นับซ้ำเป็น Procedural Error", () => {
  it("ด่าน 2: ตอบ 3.0 g ชั่ง 3.000 g → มีแค่ C-ANSWER ไม่มี P-WEIGH, Procedural 100", () => {
    const input: ScoreAttemptInput = { mission: 2, calc: calc2(3.0), actions: s2Actions({ mass: 3.0 }) };
    const { result } = scoreAttempt(input);
    expect(result?.errors.map((e) => e.code)).toEqual(["C-ANSWER"]);
    expect(result?.procedural).toBe(100);
    expect(result?.cognitive).toBe(70);
    expect(result?.concentrationMolL).toBeCloseTo(3 / 58.44 / 0.1, 10);
    expect(result?.accuracyPct).toBeCloseTo(100 - (Math.abs(3 / 58.44 / 0.1 - 0.4) / 0.4) * 100, 8);
  });

  it("ด่าน 3: ตอบ 5 mL ปิเปตต์ 5.00 mL → ไม่มี P-PIPETTE; ปิเปตต์ 10 mL (ทำตามที่ถูกแต่ไม่ตรงที่ตนคำนวณ) → มี P-PIPETTE", () => {
    const mine: ScoreAttemptInput = { mission: 3, calc: calc34(3, { volAnswer: 5 }), actions: dilActions(3, { volume: 5 }) };
    const r1 = scoreAttempt(mine).result;
    expect(r1?.errors.map((e) => e.code)).toEqual(["C-ANSWER"]);
    expect(r1?.procedural).toBe(100);
    expect(r1?.accuracyPct).toBeCloseTo(50.0125, 3);
    const other: ScoreAttemptInput = { mission: 3, calc: calc34(3, { volAnswer: 5 }), actions: dilActions(3, { volume: 10 }) };
    expect(scoreAttempt(other).result?.errors.map((e) => e.code)).toEqual(["C-ANSWER", "P-PIPETTE"]);
  });
});

describe("สถานะและความทนทาน", () => {
  it("ไม่สั่ง finish → incomplete ไม่มีผล (result = null)", () => {
    const s = scoreAttempt({ ...base2(), actions: s2Actions({ finish: false }) });
    expect(s.status).toBe("incomplete");
    expect(s.result).toBeNull();
  });

  it("ลำดับการกระทำแปลก ๆ: ปรับปริมาตรก่อนเทสาร ให้คะแนนได้ ไม่ล้ม (ชะหลังถึงขีดแล้ว → เกินขีด redo + P-OVER)", () => {
    const r = scoreAttempt({
      mission: 2,
      calc: calc2(2.3),
      actions: [
        { type: "select-vessel", vessel: "volumetric-100" },
        { type: "add-water", volumeMl: 99 },
        { type: "dropper", drops: 20 },
        { type: "weigh", massG: 2.3 },
        { type: "pour", via: "direct" },
        { type: "dissolve" }, // บีกเกอร์ว่างแล้ว → ignore
        { type: "rinse", target: "rod" }, // น้ำชะ 10 mL ทำให้เกินขีด
        { type: "swirl" },
        { type: "finish" },
      ],
    });
    expect(r.status).toBe("redo");
    expect(r.result?.accuracyPct).toBeNull();
    expect(r.result?.errors.map((e) => e.code)).toEqual(
      expect.arrayContaining(["P-DISSOLVE", "P-FUNNEL", "P-RINSE-B", "P-ONESHOT", "P-OVER"]),
    );
    expect(r.result?.cognitive).toBeLessThanOrEqual(100);
    expect(r.outcome.ignored.map((i) => i.reason)).toContain("nothing-to-dissolve");
  });

  it("ไม่ส่งผลคำนวณ (calc = null / ว่าง / ข้อมูลเสีย) → ไม่ล้ม ติด C-FACTOR + C-ANSWER (ด่าน 2)", () => {
    const garbage = {
      steps: [{ chain: [null, 5, { numerator: { value: "x", unit: "parsec", substance: "" } }, { numerator: { value: 2, unit: "g", substance: "NaCl" }, denominator: { value: 0, unit: "mol", substance: "NaCl" } }], answer: "2.3" }],
    } as unknown as ScoreAttemptInput["calc"];
    for (const calc of [null, { steps: [] }, garbage]) {
      const r = scoreAttempt({ mission: 2, calc, actions: s2Actions({ mass: 2.338 }) });
      expect(r.result?.errors.map((e) => e.code), JSON.stringify(calc)).toEqual(expect.arrayContaining(["C-FACTOR", "C-ANSWER"]));
      expect(r.result?.cognitive).toBe(20);
      // ไม่มีค่าที่คำนวณ → ชั่งเทียบกับค่าจริง 2.3376 → ผ่าน
      expect(r.result?.ownCalcValue).toBeNull();
    }
  });

  it("ไม่กรอกคำตอบ แต่ chain ถูก → ใช้ผลคูณของ chain เป็นคำตอบ (2.3376 รับได้)", () => {
    const r = scoreAttempt({ mission: 2, calc: calc2(null), actions: s2Actions({ mass: 2.338 }) });
    expect(r.result?.errors).toEqual([]);
    expect(r.result?.ownCalcValue).toBeCloseTo(2.3376, 10);
  });

  it("accuracyPct: สูตร 100 − |ได้ − เป้า| ÷ เป้า × 100 ต่ำสุด 0", () => {
    expect(accuracyPct(0.4, 0.4)).toBe(100);
    expect(accuracyPct(0.36, 0.4)).toBeCloseTo(90, 9);
    expect(accuracyPct(0.44, 0.4)).toBeCloseTo(90, 9);
    expect(accuracyPct(0.9, 0.4)).toBe(0);
    expect(accuracyPct(0, 0.4)).toBe(0);
  });

  it("seed เดิม → ผลเดิม (บีกเกอร์ ด่าน 1)", () => {
    const a = scoreAttempt({ mission: 1, calc: null, actions: s1Actions({ with: "beaker" }), seed: "same" });
    const b = scoreAttempt({ mission: 1, calc: null, actions: s1Actions({ with: "beaker" }), seed: "same" });
    expect(a.result).toEqual(b.result);
  });
});

// ───────────────────────── ทุกแถวในตาราง SCORING.md ข้อ 2-5 ─────────────────────────
interface Case {
  id: string; // แถวที่ตรวจ
  name: string;
  input: () => ScoreAttemptInput;
  awarded: number;
  codes: ErrorCode[];
}

const withCalc2 = (chain: FactorBlock[], answer = 2.3): ScoreAttemptInput => ({ ...base2(), calc: calc2(answer, chain) });
const mmBlock = (v: number) => ratioBlock(qty(v, "g", NACL), qty(1, "mol", NACL));
const [conc2, given2, mm2, conv2] = refChain(2);

const cases: Case[] = [
  // ── ด่าน 1 ──
  { id: "s1.instrument", name: "บีกเกอร์ → E-BEAKER", input: () => ({ ...base1(), actions: s1Actions({ with: "beaker" }) }), awarded: 0, codes: ["E-BEAKER"] },
  { id: "s1.instrument", name: "ไม่ได้ตวงเลย → E-BEAKER", input: () => ({ ...base1(), actions: [{ type: "finish" }] }), awarded: 0, codes: ["E-BEAKER"] },
  { id: "s1.reason", name: "เหตุผลผิด → C-REASON", input: () => ({ ...base1(), actions: s1Actions({ reason: "faster" }) }), awarded: 0, codes: ["C-REASON"] },
  { id: "s1.reason", name: "ไม่เลือกเหตุผล → C-REASON", input: () => ({ ...base1(), actions: s1Actions({ reason: null }) }), awarded: 0, codes: ["C-REASON"] },
  { id: "s1.read", name: "10.05 (±0.05 พอดี) เต็ม", input: () => ({ ...base1(), actions: s1Actions({ volume: 10.05 }) }), awarded: 100, codes: [] },
  { id: "s1.read", name: "9.95 (−0.05 พอดี) เต็ม", input: () => ({ ...base1(), actions: s1Actions({ volume: 9.95 }) }), awarded: 100, codes: [] },
  { id: "s1.read", name: "10.06 → ครึ่ง P-READ", input: () => ({ ...base1(), actions: s1Actions({ volume: 10.06 }) }), awarded: 50, codes: ["P-READ"] },
  { id: "s1.read", name: "10.20 (±0.20 พอดี) → ครึ่ง", input: () => ({ ...base1(), actions: s1Actions({ volume: 10.2 }) }), awarded: 50, codes: ["P-READ"] },
  { id: "s1.read", name: "10.21 → 0", input: () => ({ ...base1(), actions: s1Actions({ volume: 10.21 }) }), awarded: 0, codes: ["P-READ"] },
  { id: "s1.read", name: "ไม่ได้ตวง → 0", input: () => ({ ...base1(), actions: [{ type: "finish" }] }), awarded: 0, codes: ["P-READ"] },

  // ── ด่าน 2 Cognitive ──
  { id: "s2.factors", name: "ลืม mL→L → C-UNIT", input: () => withCalc2([conc2, given2, mm2]), awarded: 0, codes: ["C-UNIT"] },
  { id: "s2.factors", name: "มวลต่อโมลกลับด้าน → C-FACTOR", input: () => withCalc2([conc2, given2, ratioBlock(qty(1, "mol", NACL), qty(58.44, "g", NACL)), conv2]), awarded: 0, codes: ["C-FACTOR"] },
  { id: "s2.factors", name: "แฟกเตอร์ความเข้มข้นกลับด้าน → C-FACTOR", input: () => withCalc2([ratioBlock(qty(1, "L", SOL), qty(0.4, "mol", NACL)), given2, mm2, conv2]), awarded: 0, codes: ["C-FACTOR"] },
  { id: "s2.factors", name: "มวลต่อโมล 58.5 → C-MM", input: () => withCalc2([conc2, given2, mmBlock(58.5), conv2]), awarded: 0, codes: ["C-MM"] },
  { id: "s2.factors", name: "มวลต่อโมลของ Na 23 → C-MM", input: () => withCalc2([conc2, given2, mmBlock(23), conv2]), awarded: 0, codes: ["C-MM"] },
  { id: "s2.factors", name: "ใช้ 0.04 แทน 0.40 → C-FACTOR", input: () => withCalc2([ratioBlock(qty(0.04, "mol", NACL), qty(1, "L", SOL)), given2, mm2, conv2]), awarded: 0, codes: ["C-FACTOR"] },
  { id: "s2.factors", name: "แฟกเตอร์เปลี่ยนหน่วยผิดค่า (1 L/100 mL) → C-UNIT", input: () => withCalc2([conc2, given2, mm2, ratioBlock(qty(1, "L", SOL), qty(100, "mL", SOL))]), awarded: 0, codes: ["C-UNIT"] },
  { id: "s2.factors", name: "ผิดพร้อมกัน: 58.5 และลืมเปลี่ยนหน่วย → C-UNIT + C-MM", input: () => withCalc2([conc2, given2, mmBlock(58.5)]), awarded: 0, codes: ["C-UNIT", "C-MM"] },
  { id: "s2.factors", name: "ความเข้มข้นต่อ 1000 mL ไม่ต้องมีแฟกเตอร์เปลี่ยนหน่วย → ผ่าน", input: () => withCalc2([ratioBlock(qty(0.4, "mol", NACL), qty(1000, "mL", SOL)), given2, mm2]), awarded: 50, codes: [] },
  { id: "s2.factors", name: "ปริมาตรตั้งต้นผิด (50 mL) → C-FACTOR", input: () => withCalc2([conc2, givenBlock(qty(50, "mL", SOL)), mm2, conv2]), awarded: 0, codes: ["C-FACTOR"] },
  { id: "s2.answer", name: "รับ 2.34", input: () => ({ ...base2(), calc: calc2(2.34), actions: s2Actions({ mass: 2.34 }) }), awarded: 30, codes: [] },
  { id: "s2.answer", name: "รับ 2.338", input: () => ({ ...base2(), calc: calc2(2.338) }), awarded: 30, codes: [] },
  { id: "s2.answer", name: "ตอบ 2.4 → C-ANSWER", input: () => ({ ...base2(), calc: calc2(2.4), actions: s2Actions({ mass: 2.4 }) }), awarded: 0, codes: ["C-ANSWER"] },
  { id: "s2.answer", name: "ตอบ 23 (ลืมหาร 10) → C-ANSWER", input: () => ({ ...base2(), calc: calc2(23), actions: s2Actions({ mass: 23, finalLevel: 100 }) }), awarded: 0, codes: ["C-ANSWER"] },
  { id: "s2.vessel", name: "บีกเกอร์ → E-VESSEL", input: () => ({ ...base2(), actions: s2Actions({ vessel: "beaker" }) }), awarded: 0, codes: ["E-VESSEL"] },
  { id: "s2.vessel", name: "ขวด 250 mL → E-SIZE", input: () => ({ ...base2(), actions: s2Actions({ vessel: "volumetric-250", finalLevel: 250 }) }), awarded: 0, codes: ["E-SIZE"] },
  { id: "s2.vessel", name: "ขวด 50 mL → E-SIZE", input: () => ({ ...base2(), actions: s2Actions({ vessel: "volumetric-50", finalLevel: 50 }) }), awarded: 0, codes: ["E-SIZE"] },
  { id: "s2.vessel", name: "ไม่เลือกภาชนะ → E-VESSEL", input: () => ({ ...base2(), actions: s2Actions({ vessel: null }) }), awarded: 0, codes: ["E-VESSEL"] },

  // ── ด่าน 2 Procedural ──
  { id: "s2.weigh", name: "คลาด 0.05 g พอดี → เต็ม", input: () => ({ ...base2(), actions: s2Actions({ mass: 2.35 }) }), awarded: 20, codes: [] },
  { id: "s2.weigh", name: "คลาด 0.06 g → ครึ่ง", input: () => ({ ...base2(), actions: s2Actions({ mass: 2.36 }) }), awarded: 10, codes: ["P-WEIGH"] },
  { id: "s2.weigh", name: "คลาด 0.10 g พอดี → ครึ่ง", input: () => ({ ...base2(), actions: s2Actions({ mass: 2.4 }) }), awarded: 10, codes: ["P-WEIGH"] },
  { id: "s2.weigh", name: "คลาด 0.11 g → 0", input: () => ({ ...base2(), actions: s2Actions({ mass: 2.41 }) }), awarded: 0, codes: ["P-WEIGH"] },
  { id: "s2.weigh", name: "ไม่ได้ชั่ง → 0", input: () => ({ ...base2(), actions: s2Actions().filter((a) => a.type !== "weigh") }), awarded: 0, codes: ["P-WEIGH"] },
  { id: "s2.dissolve", name: "เทก่อนละลาย → P-DISSOLVE", input: () => ({ ...base2(), actions: s2Actions({ dissolve: false }) }), awarded: 0, codes: ["P-DISSOLVE"] },
  { id: "s2.funnel", name: "ไม่ใช้กรวย → P-FUNNEL", input: () => ({ ...base2(), actions: s2Actions({ funnel: false }) }), awarded: 0, codes: ["P-FUNNEL"] },
  { id: "s2.rinseBeaker", name: "ไม่ชะบีกเกอร์ → P-RINSE-B", input: () => ({ ...base2(), actions: s2Actions({ rinseBeaker: false }) }), awarded: 0, codes: ["P-RINSE-B"] },
  { id: "s2.rinseRod", name: "ไม่ชะแท่งแก้วคน → P-RINSE-R", input: () => ({ ...base2(), actions: s2Actions({ rinseRod: false }) }), awarded: 0, codes: ["P-RINSE-R"] },
  { id: "s2.swirl", name: "ไม่หมุนวน → P-SWIRL", input: () => ({ ...base2(), actions: s2Actions({ swirl: false }) }), awarded: 0, codes: ["P-SWIRL"] },
  { id: "s2.oneShot", name: "เติมน้ำครั้งเดียวถึงขีด ไม่ใช้หลอดหยด → P-ONESHOT", input: () => ({ ...base2(), actions: s2Actions({ dropperLast: false }) }), awarded: 0, codes: ["P-ONESHOT"] },
  { id: "s2.meniscus", name: "100.10 (+0.1) → เต็ม", input: () => ({ ...base2(), actions: s2Actions({ finalLevel: 100.1 }) }), awarded: 20, codes: [] },
  { id: "s2.meniscus", name: "99.90 (−0.1) → เต็ม", input: () => ({ ...base2(), actions: s2Actions({ finalLevel: 99.9 }) }), awarded: 20, codes: [] },
  { id: "s2.meniscus", name: "99.80 → ครึ่ง P-UNDER", input: () => ({ ...base2(), actions: s2Actions({ finalLevel: 99.8 }) }), awarded: 10, codes: ["P-UNDER"] },
  { id: "s2.meniscus", name: "99.70 (−0.3 พอดี) → ครึ่ง", input: () => ({ ...base2(), actions: s2Actions({ finalLevel: 99.7 }) }), awarded: 10, codes: ["P-UNDER"] },
  { id: "s2.meniscus", name: "99.60 → 0 P-UNDER", input: () => ({ ...base2(), actions: s2Actions({ finalLevel: 99.6 }) }), awarded: 0, codes: ["P-UNDER"] },
  { id: "s2.meniscus", name: "100.20 → 0 P-OVER", input: () => ({ ...base2(), actions: s2Actions({ finalLevel: 100.2 }) }), awarded: 0, codes: ["P-OVER"] },

  // ── ด่าน 3 ──
  { id: "s3.moles", name: "โมลผิด (ใช้ 0.4001 แทน 0.040) → C-MOL", input: () => ({ ...base3(), calc: calc34(3, { moleChain: [ratioBlock(qty(0.4001, "mol", NACL), qty(1000, "mL", SOL)), givenBlock(qty(100, "mL", SOL))], moleAnswer: 0.04 }) }), awarded: 0, codes: ["C-MOL"] },
  { id: "s3.moles", name: "โมลถูกแต่ยืนยันคำตอบผิด → C-MOL", input: () => ({ ...base3(), calc: calc34(3, { moleAnswer: 0.04 }) }), awarded: 0, codes: ["C-MOL"] },
  { id: "s3.moles", name: "ลืมเปลี่ยนหน่วย (0.040 mol/1 L × 100 mL) → C-MOL", input: () => ({ ...base3(), calc: calc34(3, { moleChain: [ratioBlock(qty(0.04, "mol", NACL), qty(1, "L", SOL)), givenBlock(qty(100, "mL", SOL))] }) }), awarded: 0, codes: ["C-MOL"] },
  { id: "s3.factor", name: "แฟกเตอร์ขั้น 2 กลับด้าน → C-FACTOR", input: () => ({ ...base3(), calc: calc34(3, { volChain: [givenBlock(qty(0.004, "mol", NACL)), ratioBlock(qty(0.4001, "mol", NACL), qty(1000, "mL", SOL))] }) }), awarded: 0, codes: ["C-FACTOR"] },
  { id: "s3.factor", name: "ลืมเปลี่ยนหน่วยขั้น 2 (ใช้ 1 L) → C-FACTOR", input: () => ({ ...base3(), calc: calc34(3, { volChain: [givenBlock(qty(0.004, "mol", NACL)), ratioBlock(qty(1, "L", SOL), qty(0.4001, "mol", NACL))] }) }), awarded: 0, codes: ["C-FACTOR"] },
  { id: "s3.factor", name: "ขั้น 2 ใช้ความเข้มข้นปัดเป็น 0.40 → ผ่าน", input: () => ({ ...base3(), calc: calc34(3, { volChain: [givenBlock(qty(0.004, "mol", NACL)), ratioBlock(qty(1000, "mL", SOL), qty(0.4, "mol", NACL))] }) }), awarded: 25, codes: [] },
  { id: "s3.factor", name: "ไม่ต่อ chain ขั้น 2 → C-FACTOR", input: () => ({ ...base3(), calc: calc34(3, { volChain: [] }) }), awarded: 0, codes: ["C-FACTOR"] },
  { id: "s3.answer", name: "รับ 10.0", input: () => ({ ...base3(), calc: calc34(3, { volAnswer: 10.0 }) }), awarded: 30, codes: [] },
  { id: "s3.answer", name: "ตอบ 100 → C-ANSWER", input: () => ({ ...base3(), calc: calc34(3, { volAnswer: 100 }) }), awarded: 0, codes: ["C-ANSWER"] },
  { id: "s3.equipment", name: "ตวงด้วยบีกเกอร์ → E-BEAKER", input: () => ({ ...base3(), actions: dilActions(3, { with: "beaker" }) }), awarded: 0, codes: ["E-BEAKER"] },
  { id: "s3.equipment", name: "ขวดเป็นบีกเกอร์ → E-VESSEL", input: () => ({ ...base3(), actions: dilActions(3, { vessel: "beaker" }) }), awarded: 0, codes: ["E-VESSEL"] },
  { id: "s3.equipment", name: "ขวด 250 mL → E-SIZE", input: () => ({ ...base3(), actions: dilActions(3, { vessel: "volumetric-250", finalLevel: 250 }) }), awarded: 0, codes: ["E-SIZE"] },
  { id: "s3.equipment", name: "ทั้งบีกเกอร์ตวงและขวด 250 → E-BEAKER + E-SIZE (0 ทั้งแถว)", input: () => ({ ...base3(), actions: dilActions(3, { with: "beaker", vessel: "volumetric-250", finalLevel: 250 }) }), awarded: 0, codes: ["E-BEAKER", "E-SIZE"] },
  { id: "s3.pipette", name: "คลาด 0.05 mL → เต็ม", input: () => ({ ...base3(), actions: dilActions(3, { volume: 10.05 }) }), awarded: 35, codes: [] },
  { id: "s3.pipette", name: "คลาด 0.06 mL → ครึ่ง 17.5", input: () => ({ ...base3(), actions: dilActions(3, { volume: 10.06 }) }), awarded: 17.5, codes: ["P-PIPETTE"] },
  { id: "s3.pipette", name: "คลาด 0.20 mL พอดี → ครึ่ง", input: () => ({ ...base3(), actions: dilActions(3, { volume: 10.2 }) }), awarded: 17.5, codes: ["P-PIPETTE"] },
  { id: "s3.pipette", name: "คลาด 0.21 mL → 0", input: () => ({ ...base3(), actions: dilActions(3, { volume: 10.21 }) }), awarded: 0, codes: ["P-PIPETTE"] },
  { id: "s3.transfer", name: "ปล่อยลงบีกเกอร์ก่อน → P-TRANSFER", input: () => ({ ...base3(), actions: dilActions(3, { direct: false }) }), awarded: 0, codes: ["P-TRANSFER"] },
  { id: "s3.swirl", name: "ไม่หมุนวน → P-SWIRL", input: () => ({ ...base3(), actions: dilActions(3, { swirl: false }) }), awarded: 0, codes: ["P-SWIRL"] },
  { id: "s3.oneShot", name: "เติมน้ำครั้งเดียวถึงขีด → P-ONESHOT", input: () => ({ ...base3(), actions: dilActions(3, { dropperLast: false }) }), awarded: 0, codes: ["P-ONESHOT"] },
  { id: "s3.meniscus", name: "±0.1 เต็ม", input: () => ({ ...base3(), actions: dilActions(3, { finalLevel: 99.9 }) }), awarded: 30, codes: [] },
  { id: "s3.meniscus", name: "−0.2 ครึ่ง 15", input: () => ({ ...base3(), actions: dilActions(3, { finalLevel: 99.8 }) }), awarded: 15, codes: ["P-UNDER"] },
  { id: "s3.meniscus", name: "−0.4 → 0", input: () => ({ ...base3(), actions: dilActions(3, { finalLevel: 99.6 }) }), awarded: 0, codes: ["P-UNDER"] },
  { id: "s3.meniscus", name: "+0.2 → P-OVER", input: () => ({ ...base3(), actions: dilActions(3, { finalLevel: 100.2 }) }), awarded: 0, codes: ["P-OVER"] },

  // ── ด่าน 4 ──
  { id: "s4.vessel", name: "บีกเกอร์ (เตรียม 75 mL ในบีกเกอร์) → E-NO75", input: () => ({ ...base4(), actions: dilActions(4, { vessel: "beaker", finalLevel: 75 }) }), awarded: 0, codes: ["E-NO75"] },
  { id: "s4.vessel", name: "ขวดผิดขนาด 250 → E-NO75", input: () => ({ ...base4(), actions: dilActions(4, { vessel: "volumetric-250", finalLevel: 250 }) }), awarded: 0, codes: ["E-NO75"] },
  { id: "s4.moles", name: "โมลผิด → C-MOL", input: () => ({ ...base4(), calc: calc34(4, { moleAnswer: 3e-3 }) }), awarded: 0, codes: ["C-MOL"] },
  { id: "s4.answer", name: "รับ 6.0", input: () => ({ ...base4(), calc: calc34(4, { volAnswer: 6.0 }) }), awarded: 25, codes: [] },
  { id: "s4.answer", name: "ตอบ 4.5 → C-V75", input: () => ({ ...base4(), calc: calc34(4, { volAnswer: 4.5 }) }), awarded: 0, codes: ["C-V75"] },
  { id: "s4.answer", name: "ตอบ 0.6 → C-ANSWER", input: () => ({ ...base4(), calc: calc34(4, { volAnswer: 0.6 }) }), awarded: 0, codes: ["C-ANSWER"] },
  { id: "s4.pipetteChoice", name: "ตวงด้วยบีกเกอร์ → E-BEAKER", input: () => ({ ...base4(), actions: dilActions(4, { with: "beaker" }) }), awarded: 0, codes: ["E-BEAKER"] },
  { id: "s4.split", name: "ไม่แบ่งใช้ 75 mL → P-NOSPLIT", input: () => ({ ...base4(), actions: dilActions(4, { split: false }) }), awarded: 0, codes: ["P-NOSPLIT"] },
  { id: "s4.pipette", name: "คลาด 0.05 → เต็ม", input: () => ({ ...base4(), actions: dilActions(4, { volume: 6.05 }) }), awarded: 35, codes: [] },
  { id: "s4.pipette", name: "คลาด 0.2 → ครึ่ง", input: () => ({ ...base4(), actions: dilActions(4, { volume: 6.2 }) }), awarded: 17.5, codes: ["P-PIPETTE"] },
  { id: "s4.pipette", name: "คลาด 0.3 → 0", input: () => ({ ...base4(), actions: dilActions(4, { volume: 6.3 }) }), awarded: 0, codes: ["P-PIPETTE"] },
  { id: "s4.transfer", name: "ปล่อยลงบีกเกอร์ก่อน → P-TRANSFER", input: () => ({ ...base4(), actions: dilActions(4, { direct: false }) }), awarded: 0, codes: ["P-TRANSFER"] },
  { id: "s4.swirl", name: "ไม่หมุนวน → P-SWIRL", input: () => ({ ...base4(), actions: dilActions(4, { swirl: false }) }), awarded: 0, codes: ["P-SWIRL"] },
  { id: "s4.oneShot", name: "เติมน้ำครั้งเดียว → P-ONESHOT", input: () => ({ ...base4(), actions: dilActions(4, { dropperLast: false }) }), awarded: 0, codes: ["P-ONESHOT"] },
  { id: "s4.meniscus", name: "−0.3 → ครึ่ง 15", input: () => ({ ...base4(), actions: dilActions(4, { finalLevel: 99.7 }) }), awarded: 15, codes: ["P-UNDER"] },
  { id: "s4.meniscus", name: "−0.5 → 0", input: () => ({ ...base4(), actions: dilActions(4, { finalLevel: 99.5 }) }), awarded: 0, codes: ["P-UNDER"] },
  { id: "s4.meniscus", name: "+0.15 → P-OVER", input: () => ({ ...base4(), actions: dilActions(4, { finalLevel: 100.15 }) }), awarded: 0, codes: ["P-OVER"] },
];

describe("ทุกค่าในตาราง SCORING.md ข้อ 2-5: ทำถูก = เต็ม, ทำผิดทีละข้อ = ได้ตามตารางและติดรหัสที่กำหนด", () => {
  const bases: Record<MissionId, () => ScoreAttemptInput> = { 1: base1, 2: base2, 3: base3, 4: base4 };

  for (const mission of [1, 2, 3, 4] as MissionId[]) {
    it(`ด่าน ${mission}: ทำถูกทุกขั้น → ทุกแถวเต็ม ไม่มีรหัส Cognitive 100 Procedural 100`, () => {
      const { result, status } = scoreAttempt(bases[mission]());
      expect(status).toBe("completed");
      expect(result?.errors).toEqual([]);
      for (const def of SCORE_TABLE[mission]) {
        const row = result?.breakdown.find((r) => r.id === def.id);
        expect(row, def.id).toMatchObject({ maxPoints: def.points, awarded: def.points, codes: [] });
      }
      expect(result?.cognitive).toBe(100);
      expect(result?.procedural).toBe(100);
    });
  }

  for (const c of cases) {
    it(`${c.id} · ${c.name} → ${c.awarded} คะแนน${c.codes.length ? ` [${c.codes.join(", ")}]` : ""}`, () => {
      const input = c.input();
      const row = rowOf(input, c.id);
      expect(row.awarded).toBe(c.awarded);
      expect(row.codes).toEqual(c.codes);
    });
  }

  it("แต่ละแถวในตารางมีกรณีทดสอบ 'ผิด' อย่างน้อย 1 กรณี และแถวที่มีครึ่งคะแนนมีกรณีครึ่งคะแนน", () => {
    const missionOfId = (id: string) => Number(id[1]) as MissionId;
    for (const mission of [1, 2, 3, 4] as MissionId[]) {
      for (const def of SCORE_TABLE[mission]) {
        const lost = cases.filter((c) => c.id === def.id && c.awarded < def.points);
        expect(lost.length, `${def.id} ต้องมีกรณีผิด`).toBeGreaterThan(0);
        expect(missionOfId(def.id)).toBe(mission);
      }
    }
    for (const id of ["s1.read", "s2.weigh", "s2.meniscus", "s3.pipette", "s3.meniscus", "s4.pipette", "s4.meniscus"]) {
      const def = SCORE_TABLE[missionIdOf(id)].find((r) => r.id === id)!;
      expect(cases.some((c) => c.id === id && c.awarded === def.points * 0.5), `${id} ครึ่งคะแนน`).toBe(true);
    }
  });

  it("ทั้ง 24 รหัสข้อผิดพลาดถูกทดสอบว่าเกิดขึ้นได้ ด้านตรงอักษรนำหน้า", () => {
    const seen = new Set<ErrorCode>();
    for (const c of cases) for (const code of c.codes) seen.add(code);
    expect([...seen].sort()).toEqual([...ERROR_CODE_ORDER].sort());
  });

  it("ค่าคะแนนต่อแถวที่กำหนดในกรณีทดสอบตรงตารางจริง (ไม่ใช่ค่าที่ตั้งผิดในเทสต์)", () => {
    const pts = new Map(([1, 2, 3, 4] as MissionId[]).flatMap((m) => SCORE_TABLE[m].map((r) => [r.id, r.points] as const)));
    for (const c of cases) expect(c.awarded, `${c.id}: ${c.name}`).toBeLessThanOrEqual(pts.get(c.id) as number);
  });

  it("ผลรวมระดับด่านเท่ากับผลรวมแถว (ตัวอย่าง: ด่าน 3 ปิเปตต์ครึ่ง + ท้องน้ำครึ่ง = 100 − 17.5 − 15)", () => {
    const { result } = scoreAttempt({ ...base3(), actions: dilActions(3, { volume: 10.1, finalLevel: 99.8 }) });
    expect(result?.procedural).toBe(100 - 17.5 - 15);
    expect(result?.errors.map((e) => e.code)).toEqual(["P-UNDER", "P-PIPETTE"].sort((a, b) => ERROR_CODE_ORDER.indexOf(a as ErrorCode) - ERROR_CODE_ORDER.indexOf(b as ErrorCode)));
  });
});

function missionIdOf(rowId: string): MissionId {
  return Number(rowId[1]) as MissionId;
}

describe("นิยามด่านสอดคล้องกับ missions.ts", () => {
  it("เป้าหมายความแม่นยำ: ด่าน 1 = 10.00 mL, ด่าน 2 = 0.40, ด่าน 3 = 0.040, ด่าน 4 = 0.003 mol/L", () => {
    expect(MISSIONS[1].accuracyTarget).toEqual({ kind: "volume-ml", value: 10 });
    expect(MISSIONS[2].accuracyTarget.value).toBe(0.4);
    expect(MISSIONS[3].accuracyTarget.value).toBe(0.04);
    expect(MISSIONS[4].accuracyTarget.value).toBe(0.003);
    expect(MISSIONS[4].usableVolumeMl).toBe(75);
    expect(MISSION_KEYS[4].solutionNoteTh).toContain("สารไม่บริสุทธิ์");
  });
});

describe("scoreAttempt: ข้อมูลขาเข้าเสีย", () => {
  it("ด่านไม่มีอยู่ → RangeError; actions ว่าง/ไม่ใช่ array → incomplete ไม่มีผล", () => {
    expect(() => scoreAttempt({ mission: 9 as MissionId, calc: null, actions: [] })).toThrow(RangeError);
    expect(scoreAttempt({ mission: 2, calc: null, actions: [] }).status).toBe("incomplete");
    expect(scoreAttempt({ mission: 2, calc: null, actions: undefined as never }).result).toBeNull();
  });

  it("สั่งจบทันทีโดยไม่ทำอะไรเลย → completed คะแนนความแม่นยำ 0 ทุกแถวที่เกี่ยวข้องเสียหมด ไม่ NaN", () => {
    for (const mission of [1, 2, 3, 4] as MissionId[]) {
      const { status, result } = scoreAttempt({ mission, calc: null, actions: [{ type: "finish" }] });
      expect(status).toBe("completed");
      expect(result?.accuracyPct).toBe(0);
      for (const v of [result?.cognitive, result?.procedural, result?.accuracyPct]) expect(Number.isFinite(v as number)).toBe(true);
      expect(result?.cognitive).toBe(mission === 3 || mission === 4 ? 0 : 0);
    }
  });

  it("accuracyPct ไม่คืน NaN เมื่อค่าไม่ใช่จำนวนจำกัด หรือเป้าหมายไม่ใช่บวก", () => {
    expect(accuracyPct(Number.NaN, 0.4)).toBe(0);
    expect(accuracyPct(Infinity, 0.4)).toBe(0);
    expect(accuracyPct(0.4, 0)).toBe(0);
  });

  it("ชั่งหลายครั้งรวมกันตรงที่คำนวณ (2.3 + 0.038 เทียบ 2.338) ได้ชั่งเต็ม", () => {
    const actions = s2Actions({ mass: 2.3 });
    actions.splice(2, 0, { type: "weigh", massG: 0.038 }); // หลังเลือกภาชนะ+ชั่ง 2.3 ก่อนละลาย
    const input: ScoreAttemptInput = { mission: 2, calc: calc2(2.338), actions };
    expect(rowOf(input, "s2.weigh").awarded).toBe(20);
    expect(scoreAttempt(input).result?.errors).toEqual([]);
  });
});
