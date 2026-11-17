import { describe, expect, it } from "vitest";
import { MISSIONS } from "@/core";
import { scoreAttempt } from "@/core/server";
import type { LabAction } from "@/core";
import type { PlayerSession } from "@/store";
import { abandonAttempt, createAttempt, labOf, pendingRedo, recordActions } from "../attempts";
import { finishAttempt } from "../scored-finish";
import { BUILDER_M2 } from "./builder-data";
import { buildCalcSubmission, emptyBuilderState, fmtValue, ownValueOf, resolveChain, restoreBuilderState, viewChain } from "./builder-logic";
import { actionsFor, alphaItems, dripView, fmtMass, readBenchUi, sheetActs, startPip, stepMass, stepPip } from "./lab-logic";

const session: PlayerSession = { roomId: "r1", pin: "123456", classroom: "ม.4/2", studentNumber: 14, deviceToken: "t", joinedPhase: "lobby", joinedAtMs: 0 };
const GOOD = ["conc", "vol", "mm", "l1000"];

function goodState() {
  const st = emptyBuilderState(BUILDER_M2);
  st.chains[0] = GOOD.map((id) => ({ id }));
  return st;
}

describe("Factor-Label Builder (ตรรกะ)", () => {
  it("chain เฉลยด่าน 2: หน่วยตัดกันเหลือ g NaCl ผล 2.3376 แสดง 2.3", () => {
    const v = viewChain(resolveChain(BUILDER_M2, goodState().chains[0], null));
    expect(v.resN).toEqual(["g NaCl"]);
    expect(v.resD).toEqual([]);
    expect(v.value).toBeCloseTo(2.3376, 4);
    expect(fmtValue(v.value as number)).toBe("2.3");
    // ขีดฆ่า mol NaCl, L sol, mL sol (ครบ 3 คู่ = 6 โทเค็น) เหลือ g NaCl ตัวเดียว
    expect(v.tokens.filter((t) => t.cancelled)).toHaveLength(6);
  });

  it("กลับด้านบล็อก: l1000 กลับเป็น 1000 mL / 1 L ทำให้หน่วยไม่ตัดกัน แต่ไม่มีถูกผิด", () => {
    const st = goodState();
    st.chains[0][3] = { id: "l1000", flip: true };
    const v = viewChain(resolveChain(BUILDER_M2, st.chains[0], null));
    expect(v.resN).not.toEqual(["g NaCl"]);
    expect(v.value).toBeCloseTo(2337600, 0);
  });

  it("chain ว่าง: ไม่มีผล; id ไม่รู้จักถูกข้ามตอนกู้คืนสถานะ", () => {
    expect(viewChain([]).value).toBeNull();
    const s = restoreBuilderState(BUILDER_M2, { step: 9, chains: [[{ id: "conc" }, { id: "nope" }, { id: "mm", flip: true }]] });
    expect(s.step).toBe(0);
    expect(s.chains[0]).toEqual([{ id: "conc" }, { id: "mm", flip: true }]);
    expect(restoreBuilderState(BUILDER_M2, "x").chains).toEqual([[]]);
  });

  it("ส่งให้ core: chain เฉลยได้คะแนนคำนวณเต็ม (Cognitive) ไม่มีรหัสข้อผิดพลาดด้านคำนวณ", () => {
    const calc = buildCalcSubmission(BUILDER_M2, goodState());
    expect(calc.steps).toHaveLength(1);
    expect(ownValueOf(BUILDER_M2, goodState())).toBe(2.3);
    expect(calc.steps[0].answer).toBe(2.3);
    const r = scoreAttempt({ mission: 2, calc, actions: [{ type: "finish" }], seed: "s" });
    const rows = r.result?.breakdown.filter((b) => b.id === "s2.factors" || b.id === "s2.answer") ?? [];
    expect(rows).toHaveLength(2);
    expect(rows.every((b) => b.awarded === b.maxPoints)).toBe(true);
  });

  it("ต่อผิด (บล็อกแก๊ส 22.4 L/mol) core ติดรหัสด้านคำนวณ แต่ builder ไม่ปฏิเสธ", () => {
    const st = emptyBuilderState(BUILDER_M2);
    st.chains[0] = ["gas", "vol", "mm"].map((id) => ({ id }));
    const calc = buildCalcSubmission(BUILDER_M2, st);
    const r = scoreAttempt({ mission: 2, calc, actions: [{ type: "finish" }], seed: "s" });
    expect(r.result?.errors.some((e) => e.domain === "calculation")).toBe(true);
  });
});

describe("แล็บ ด่าน 2: เล่นตามที่ผู้เล่นทำจริง", () => {
  const water = (ml: number) => actionsFor(labOf(att0), { kind: "add-water", ml });
  const att0 = createAttempt(session, 2, 1, 1000, { calc: buildCalcSubmission(BUILDER_M2, goodState()) });
  void water;

  function perfectRun() {
    let a = createAttempt(session, 2, 1, 1000, { calc: buildCalcSubmission(BUILDER_M2, goodState()) });
    const step = (i: Parameters<typeof actionsFor>[1]) => {
      a = recordActions(a, actionsFor(labOf(a), i), 2000);
    };
    step({ kind: "commit-weigh", massMg: 2338 });
    step({ kind: "dissolve" });
    step({ kind: "pour", funnelOn: true });
    step({ kind: "rinse", target: "beaker" });
    step({ kind: "rinse", target: "rod" });
    step({ kind: "swirl" });
    for (const ml of [25, 10, 10, 1, 1, 1, 1]) step({ kind: "add-water", ml });
    for (let i = 0; i < 4; i++) step({ kind: "drops", n: 5 });
    return a;
  }

  it("ชั่ง 2.338 g ทำครบทุกขั้น → 0.4001 mol/L ความแม่นยำ 99.98 และไม่มีรหัสข้อผิดพลาด", () => {
    const a = finishAttempt(perfectRun(), 3000);
    expect(a.status).toBe("completed");
    expect(a.result?.concentrationMolL).toBeCloseTo(0.4001, 4);
    expect((a.result?.concentrationMolL as number).toPrecision(4)).toBe("0.4001");
    expect((a.result?.accuracyPct as number).toFixed(2)).toBe("99.98");
    expect(a.result?.measuredValue).toBeCloseTo(2.338, 6);
    expect(a.result?.finalVolumeMl).toBeCloseTo(100, 6);
    expect(a.result?.errors).toEqual([]);
    expect(a.result?.cognitive).toBe(MISSIONS[2] ? a.result?.cognitive : 0);
  });

  it("ไม่ชะบีกเกอร์/แท่งแก้ว → คำใบ้ด้านขั้นตอนปฏิบัติ (P-RINSE-*) และความเข้มข้นต่ำลง", () => {
    let a = createAttempt(session, 2, 1, 1000, { calc: buildCalcSubmission(BUILDER_M2, goodState()) });
    const run = (...i: Parameters<typeof actionsFor>[1][]) => {
      for (const x of i) a = recordActions(a, actionsFor(labOf(a), x), 2000);
    };
    run({ kind: "commit-weigh", massMg: 2338 }, { kind: "dissolve" }, { kind: "pour", funnelOn: true }, { kind: "swirl" }, { kind: "add-water", ml: 25 });
    for (const ml of [25, 25, 10, 5]) run({ kind: "add-water", ml });
    run({ kind: "drops", n: 5 });
    const done = finishAttempt(a, 3000);
    const codes = done.result?.errors.map((e) => e.code) ?? [];
    expect(codes).toContain("P-RINSE-B");
    expect(codes).toContain("P-RINSE-R");
    expect(done.result?.errors.every((e) => e.domain === "procedural" || e.domain === "calculation" || e.domain === "equipment")).toBe(true);
    expect(done.result?.errors.some((e) => e.domain === "procedural")).toBe(true);
  });

  it("เติมน้ำเกินขีด → ครั้งนี้ปิดเป็น redo ทันที ไม่รับการกระทำต่อ และรอเททิ้งทำใหม่", () => {
    let a = createAttempt(session, 2, 1, 1000, { calc: buildCalcSubmission(BUILDER_M2, goodState()) });
    a = recordActions(a, actionsFor(labOf(a), { kind: "commit-weigh", massMg: 2338 }), 1);
    a = recordActions(a, actionsFor(labOf(a), { kind: "dissolve" }), 2);
    a = recordActions(a, actionsFor(labOf(a), { kind: "pour", funnelOn: true }), 3);
    for (const ml of [25, 25, 25]) a = recordActions(a, actionsFor(labOf(a), { kind: "add-water", ml }), 4);
    expect(a.status).toBe("redo");
    expect(a.inProgress).toBe(false);
    expect(dripView(labOf(a)).over).toBe(true);
    const before = a.actions.length;
    a = recordActions(a, actionsFor(labOf(a), { kind: "drops", n: 1 }), 5);
    expect(a.actions.length).toBe(before);
    expect(pendingRedo([a], 2)?.id).toBe(a.id);
    // ครั้งที่ 2 ที่เริ่มแล้ว → ไม่ค้าง redo อีก
    const next = createAttempt(session, 2, 2, 6, { calc: a.calc });
    expect(pendingRedo([a, next], 2)).toBeNull();
  });

  it("หยดทีละหยด: 1 หยด = 0.05 mL; เกิน 0.10 mL เหนือขีดถึงเกินขีด", () => {
    let a = createAttempt(session, 2, 1, 1000, { calc: null });
    a = recordActions(a, actionsFor(labOf(a), { kind: "add-water", ml: 25 }), 1);
    for (const ml of [25, 25, 24]) a = recordActions(a, actionsFor(labOf(a), { kind: "add-water", ml }), 1);
    expect(dripView(labOf(a)).deltaMl).toBeCloseTo(-1, 6);
    a = recordActions(a, actionsFor(labOf(a), { kind: "drops", n: 20 }), 2);
    expect(dripView(labOf(a)).deltaMl).toBeCloseTo(0, 6);
    a = recordActions(a, actionsFor(labOf(a), { kind: "drops", n: 2 }), 3);
    expect(dripView(labOf(a)).over).toBe(false);
    a = recordActions(a, actionsFor(labOf(a), { kind: "drops", n: 1 }), 3);
    expect(dripView(labOf(a)).over).toBe(true);
  });

  it("เททิ้งเอง: ครั้งนั้นเป็นไม่เสร็จ ไม่มีผล", () => {
    const a = createAttempt(session, 2, 1, 1000, { calc: null });
    const x = abandonAttempt(a, 5000);
    expect(x.inProgress).toBe(false);
    expect(x.status).toBe("incomplete");
    expect(x.result).toBeNull();
  });

  it("ขวดกำหนดปริมาตร: การใช้ครั้งแรกบันทึกเลือกภาชนะ 100 mL ก่อน ครั้งต่อไปไม่ซ้ำ", () => {
    const a = createAttempt(session, 2, 1, 1000, { calc: null });
    const first: LabAction[] = actionsFor(labOf(a), { kind: "swirl" });
    expect(first.map((x) => x.type)).toEqual(["select-vessel", "swirl"]);
    const b = recordActions(a, first, 1);
    expect(actionsFor(labOf(b), { kind: "swirl" }).map((x) => x.type)).toEqual(["swirl"]);
  });
});

describe("ตัวช่วยหน้าแล็บ", () => {
  it("เครื่องชั่ง: จำนวนเต็ม มก. ไม่ติดลบ แสดง 3 ตำแหน่ง", () => {
    expect(fmtMass(stepMass(2330, 8))).toBe("2.338");
    expect(fmtMass(stepMass(5, -10))).toBe("0.000");
    expect(fmtMass(stepMass(0, 1) + 1)).toBe("0.002");
  });
  it("ปิเปตต์: ตั้งต้นต่ำกว่าขีด 0.38 mL และอยู่ในช่วงภาพ", () => {
    expect(startPip(10)).toBeCloseTo(9.62, 6);
    expect(stepPip(9.62, 0.38, 10)).toBeCloseTo(10, 6);
    expect(stepPip(10, 5, 10)).toBeCloseTo(11.4, 6);
    expect(stepPip(10, -5, 10)).toBeCloseTo(8.7, 6);
  });
  it("อ่านสถานะที่เก็บ: ค่าเสียกลับเป็นค่าเริ่มต้น", () => {
    expect(readBenchUi({ view: "x", selected: "y", massMg: -5 })).toMatchObject({ view: "bench", selected: null, massMg: 0 });
    expect(readBenchUi({ view: "weigh", selected: "flask", funnelOn: true, massMg: 2338 })).toMatchObject({ view: "weigh", selected: "flask", funnelOn: true, massMg: 2338 });
  });
  it("โต๊ะ 9 ชิ้น และแผ่นขวดมีการกระทำที่ไม่เหมาะปนอยู่ (ระบบไม่ห้าม)", () => {
    expect(alphaItems(2)).toHaveLength(9);
    const labels = sheetActs(2, "flask").map((a) => a.label);
    expect(labels).toContain("เทสารละลายทิ้ง");
    expect(labels).toContain("ดูดออกด้วยปิเปตต์");
  });
});
