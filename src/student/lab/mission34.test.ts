import { describe, expect, it } from "vitest";
import { scoreAttempt } from "@/core/server";
import type { CalcSubmission } from "@/core";
import type { PlayerSession } from "@/store";
import { createAttempt, labOf, recordActions } from "../attempts";
import { finishAttempt } from "../scored-finish";
import type { StoredAttempt } from "@/store";
import { BUILDER_DATA, BUILDER_M3, BUILDER_M4 } from "./builder-data";
import { buildCalcSubmission, carryFor, emptyBuilderState, fmtValue, itemsFor, ownValueOf, resolveChain, viewChain } from "./builder-logic";
import type { BuilderData, ChainItem } from "./builder-logic";
import { actionsFor, pipetteCopy, sheetActs, vesselTitle } from "./lab-logic";
import type { Intent } from "./lab-logic";
import { PLAN_IDS, planActions, planVessel, readPlan, splitSummary } from "./mission4";

const session: PlayerSession = { roomId: "r1", pin: "123456", classroom: "ม.4/2", studentNumber: 14, deviceToken: "t", joinedPhase: "lobby", joinedAtMs: 0 };

function state(data: BuilderData, s1: ChainItem[], s2: ChainItem[]) {
  const st = emptyBuilderState(data);
  st.chains[0] = s1;
  st.chains[1] = s2;
  return st;
}
const ids = (...x: string[]): ChainItem[] => x.map((id) => ({ id }));

function play(a: StoredAttempt, ...intents: Intent[]): StoredAttempt {
  let cur = a;
  for (const i of intents) cur = recordActions(cur, actionsFor(labOf(cur), i), 1000);
  return cur;
}

const M3_GOOD = () => state(BUILDER_M3, ids("c040", "v100"), [{ id: "c4001", flip: true }]);
const M4_GOOD = () => state(BUILDER_M4, ids("c003", "v100"), [{ id: "c050", flip: true }]);

const CALC_ROWS: Record<3 | 4, string[]> = { 3: ["s3.moles", "s3.factor", "s3.answer"], 4: ["s4.moles", "s4.factor", "s4.answer"] };

/** แถวคะแนนด้านคำนวณเท่านั้น (แถวอุปกรณ์/ภาชนะ/แบ่งใช้ขึ้นกับการกระทำในแล็บ จึงไม่รวม) */
const cognitive = (calc: CalcSubmission, mission: 3 | 4) => {
  const r = scoreAttempt({ mission, calc, actions: [{ type: "finish" }], seed: "s" }).result;
  const rows = r?.breakdown.filter((b) => CALC_ROWS[mission].includes(b.id)) ?? [];
  return { rows, full: rows.length >= 2 && rows.every((b) => b.awarded === b.maxPoints), codes: r?.errors.map((e) => e.code).filter((c) => c.startsWith("C-")) ?? [] };
};

describe("Builder ด่าน 3 (2 ขั้น)", () => {
  it("มีข้อมูลด่าน 3-4 ใน BUILDER_DATA แต่ละด่าน 2 ขั้นและบล็อกในถาดมีอยู่จริง", () => {
    for (const d of [BUILDER_DATA[3], BUILDER_DATA[4]]) {
      expect(d?.steps).toHaveLength(2);
      for (const s of d!.steps) {
        expect(s.tray).toHaveLength(6);
        for (const id of s.tray) expect(d!.blocks[id]).toBeDefined();
      }
    }
  });

  it("ขั้น 1: 0.040 mol/1000 mL × 100 mL → 0.0040 mol NaCl (หน่วยตัดกันเหลือ mol NaCl)", () => {
    const v = viewChain(resolveChain(BUILDER_M3, M3_GOOD().chains[0], null));
    expect(v.resN).toEqual(["mol NaCl"]);
    expect(v.resD).toEqual([]);
    expect(v.value).toBeCloseTo(0.004, 9);
    expect(fmtValue(v.value as number)).toBe("0.0040");
  });

  it("ขั้น 2: ยกผลขั้น 1 มา × (1000 mL / 0.4001 mol กลับด้าน) → 10 mL sol; ปิเปตต์ที่เธอคำนวณ = 10", () => {
    const st = M3_GOOD();
    const carry = carryFor(BUILDER_M3, st, 1);
    expect(carry?.n.unitText).toBe("mol NaCl");
    const v = viewChain(resolveChain(BUILDER_M3, itemsFor(st, 1), carry));
    expect(v.resN).toEqual(["mL sol"]);
    expect(v.value).toBeCloseTo(9.9975, 4);
    expect(ownValueOf(BUILDER_M3, st)).toBe(10);
  });

  it("ส่งให้ core: คำตอบถูกทั้งสองขั้นได้คะแนนคำนวณเต็ม ไม่มีรหัสข้อผิดพลาด", () => {
    const calc = buildCalcSubmission(BUILDER_M3, M3_GOOD());
    expect(calc.steps.map((s) => s.answer)).toEqual([0.004, 10]);
    const c = cognitive(calc, 3);
    expect(c.full).toBe(true);
    expect(c.codes).toEqual([]);
  });

  it("ไม่กลับด้านบล็อก 0.4001 → หน่วยไม่เหลือ mL sol (ไม่มีถูกผิดบนจอ) และ core ติดรหัสด้านคำนวณ", () => {
    const st = state(BUILDER_M3, ids("c040", "v100"), ids("c4001"));
    const v = viewChain(resolveChain(BUILDER_M3, itemsFor(st, 1), carryFor(BUILDER_M3, st, 1)));
    expect(v.resN).not.toEqual(["mL sol"]);
    const c = cognitive(buildCalcSubmission(BUILDER_M3, st), 3);
    expect(c.full).toBe(false);
    expect(c.codes.length).toBeGreaterThan(0);
  });

  it("ข้อผิดพลาดขั้น 1 ส่งต่อไปขั้น 2 (ADR 0002): ใช้ 100 mL ผิดบล็อก ค่าที่ยกมาเป็นของผู้เล่นเอง", () => {
    const st = state(BUILDER_M3, ids("c4001", "v100"), [{ id: "c4001", flip: true }]);
    const carry = carryFor(BUILDER_M3, st, 1);
    expect(carry?.n.value).toBeCloseTo(0.04001, 6);
    expect(ownValueOf(BUILDER_M3, st)).toBe(100);
  });
});

describe("Builder ด่าน 4 (2 ขั้น มีบล็อก 75 และ 100 mL)", () => {
  it("ขั้น 1 ได้ 3 × 10⁻⁴ mol KMnO4 ขั้น 2 ได้ 6 mL; core ให้คะแนนคำนวณเต็ม", () => {
    const st = M4_GOOD();
    const v1 = viewChain(resolveChain(BUILDER_M4, st.chains[0], null));
    expect(v1.resN).toEqual(["mol KMnO4"]);
    expect(fmtValue(v1.value as number)).toBe("3 × 10⁻⁴");
    expect(ownValueOf(BUILDER_M4, st)).toBe(6);
    const c = cognitive(buildCalcSubmission(BUILDER_M4, st), 4);
    expect(c.full).toBe(true);
    expect(c.codes).toEqual([]);
  });

  it("เลือกบล็อก 75 mL → ปิเปตต์ 4.5 mL และ core ติดรหัส C-V75", () => {
    const st = state(BUILDER_M4, ids("c003", "v75"), [{ id: "c050", flip: true }]);
    expect(ownValueOf(BUILDER_M4, st)).toBe(4.5);
    const c = cognitive(buildCalcSubmission(BUILDER_M4, st), 4);
    expect(c.codes).toContain("C-V75");
  });
});

describe("ด่าน 3: เล่นแล็บตามที่ผู้เล่นทำจริง", () => {
  const start = () => createAttempt(session, 3, 1, 1000, { calc: buildCalcSubmission(BUILDER_M3, M3_GOOD()) });

  it("ปิเปตต์ 10 mL → หมุนวน → เติมน้ำ → หยดถึงขีด → ส่งผล ได้ 0.04001 mol/L ไม่มีข้อผิดพลาด (ใช้ขวด 100 mL ให้เอง)", () => {
    let a = play(start(), { kind: "pipette-transfer", ml: 10 }, { kind: "swirl" }, { kind: "add-water", ml: 80 }, { kind: "drops", n: 200 });
    a = finishAttempt(a, 2000);
    expect(a.status).toBe("completed");
    expect(a.result?.concentrationMolL).toBeCloseTo(0.04001, 5);
    expect(a.result?.accuracyPct).toBeCloseTo(99.975, 2);
    expect(a.result?.errors).toEqual([]);
  });

  it("\"ดูดออกด้วยปิเปตต์\" ที่ขวดไม่เติมสารเข้มข้นลงขวด (ด่าน 3-4) — core ปัดทิ้งเป็น invalid-value", () => {
    const a = play(start(), { kind: "pipette-idle" });
    const lab = labOf(a);
    expect(lab.flask.levelMl).toBe(0);
    expect(lab.transfers).toHaveLength(0);
    expect(lab.ignored[lab.ignored.length - 1]).toMatchObject({ reason: "invalid-value" });
  });

  it("ปิเปตต์คืนค่าที่ผู้เล่นตั้ง (ไม่ใช่ 10 เป๊ะ) ถูกบันทึกตามจริง → ตัวเลือกคะแนนปิเปตต์ตัดสินที่ core", () => {
    const a = finishAttempt(play(start(), { kind: "pipette-transfer", ml: 9.5 }), 2000);
    expect(labOf({ ...a }).transfers[0].actualMl).toBe(9.5);
    expect(a.result?.errors.some((e) => e.code === "P-PIPETTE")).toBe(true);
  });

  it("ข้อความหน้าปิเปตต์ตามแบบ: ขีดที่เธอคำนวณ + ปล่อยสารลงขวดกำหนดปริมาตร", () => {
    const c3 = pipetteCopy(3, 10, "volumetric-100");
    expect(c3.markLabel).toBe("ขีด 10 mL<br>ที่เธอคำนวณ");
    expect(c3.confirmLabel).toBe("ปล่อยสารลงขวดกำหนดปริมาตร");
    expect(pipetteCopy(4, 6, "volumetric-100").heading).toBe("ปิเปตต์ ดูดสารละลาย KMnO4");
    expect(pipetteCopy(4, 4.5, "beaker").markLabel).toBe("ขีด 4.5 mL<br>ที่เธอคำนวณ");
  });

  it("แผ่นการกระทำของขวดในด่าน 3 ไม่มีแบ่งใช้ ด่าน 4 มี เรียงตามตัวอักษร", () => {
    expect(sheetActs(3, "flask").some((a) => a.id === "flask-split")).toBe(false);
    const m4 = sheetActs(4, "flask");
    expect(m4.map((a) => a.label)).toEqual(["ดูดออกด้วยปิเปตต์", "เติมน้ำกลั่น", "เทสารละลายทิ้ง", "แบ่งใช้ 75 mL", "หมุนวนขวด", "หยดด้วยหลอดหยด"]);
  });

  it("กด แบ่งใช้ → ปิดแผ่นของขวด (after.selected = null) เพื่อให้หน้าแบ่งใช้ขึ้นแทนแผ่นเดิม", () => {
    const split = sheetActs(4, "flask").find((a) => a.id === "flask-split");
    expect(split && "intent" in split ? split.intent : null).toEqual({ kind: "split" });
    expect(split && "after" in split ? split.after : null).toEqual({ selected: null });
  });
});

describe("ด่าน 4: แผน ภาชนะ และแบ่งใช้ 75 mL", () => {
  const start = (plan: Parameters<typeof planActions>[0]) => {
    const a0 = createAttempt(session, 4, 1, 1000, { calc: buildCalcSubmission(BUILDER_M4, M4_GOOD()), ui: { view: "bench", plan } });
    return recordActions(a0, planActions(plan), 1000);
  };

  it("แผน → ภาชนะ: ขวด 100 mL สำหรับแผนถูก, บีกเกอร์ขีด 75 mL สำหรับอีกสองแผน; ค่าที่ไม่รู้จักอ่านเป็น null", () => {
    expect(PLAN_IDS).toEqual(["flask100-split", "beaker75", "flask100-threequarter"]);
    expect(planVessel("flask100-split")).toBe("volumetric-100");
    expect(planVessel("beaker75")).toBe("beaker");
    expect(planVessel("flask100-threequarter")).toBe("beaker");
    expect(readPlan("beaker75")).toBe("beaker75");
    expect(readPlan("nope")).toBeNull();
    expect(readPlan(undefined)).toBeNull();
    expect(planActions(null)).toEqual([]);
    expect(vesselTitle(labOf(start("beaker75")))).toBe("บีกเกอร์ ขีด 75 mL");
    expect(vesselTitle(labOf(start("flask100-split")))).toBe("ขวดกำหนดปริมาตร 100 mL");
  });

  it("เล่นถูก: ขวด 100 mL, ปิเปตต์ 6 mL, หยดถึงขีด 100, แบ่งใช้ 75 mL → 0.003 mol/L ไม่มีข้อผิดพลาด, เหลือ 25 mL", () => {
    let a = play(start("flask100-split"), { kind: "pipette-transfer", ml: 6 }, { kind: "swirl" }, { kind: "add-water", ml: 84 }, { kind: "drops", n: 200 });
    expect(splitSummary(labOf(a))).toBeNull();
    a = play(a, { kind: "split" });
    expect(splitSummary(labOf(a))).toEqual({ usedMl: 75, leftMl: 25 });
    a = finishAttempt(a, 3000);
    expect(a.status).toBe("completed");
    expect(a.result?.concentrationMolL).toBeCloseTo(0.003, 6);
    expect(a.result?.errors).toEqual([]);
  });

  it("แบ่งใช้ก่อนเตรียมเสร็จ → core ปัดทิ้ง (not-ready-to-split) ยังไม่ถือว่าแบ่งแล้ว", () => {
    const a = play(start("flask100-split"), { kind: "split" });
    const lab = labOf(a);
    expect(lab.split).toBeNull();
    expect(lab.ignored[lab.ignored.length - 1]).toMatchObject({ reason: "not-ready-to-split" });
  });

  it("ไม่แบ่งใช้ → P-NOSPLIT; แผนบีกเกอร์ 75 mL → E-NO75 (ขีด 75 mL ของบีกเกอร์)", () => {
    const noSplit = finishAttempt(play(start("flask100-split"), { kind: "pipette-transfer", ml: 6 }, { kind: "swirl" }, { kind: "add-water", ml: 84 }, { kind: "drops", n: 200 }), 3000);
    expect(noSplit.result?.errors.map((e) => e.code)).toEqual(["P-NOSPLIT"]);
    for (const plan of ["beaker75", "flask100-threequarter"] as const) {
      const a = start(plan);
      expect(labOf(a).vessel).toBe("beaker");
      const done = finishAttempt(play(a, { kind: "pipette-transfer", ml: 6 }, { kind: "swirl" }, { kind: "add-water", ml: 59 }, { kind: "drops", n: 200 }, { kind: "split" }), 3000);
      expect(done.status).toBe("completed");
      expect(done.result?.errors.map((e) => e.code)).toContain("E-NO75");
    }
  });

  it("เกินขีดในแผนถูกปิดครั้งนั้นเป็น redo และครั้งใหม่ที่เริ่มด้วย planActions ได้ภาชนะเดิม", () => {
    const over = play(start("flask100-split"), { kind: "pipette-transfer", ml: 6 }, { kind: "add-water", ml: 100 });
    expect(over.status).toBe("redo");
    const next = recordActions(createAttempt(session, 4, 2, 5000, { calc: over.calc, ui: { view: "bench", plan: "flask100-split" } }), planActions("flask100-split"), 5000);
    expect(labOf(next).vessel).toBe("volumetric-100");
    expect(next.calc).toEqual(over.calc);
  });
});
