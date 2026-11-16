import { describe, expect, it } from "vitest";
import { applyAction, createLab, labOutcome, markOf, runLab } from "./lab-sim";
import { createRng } from "./rng";
import { dilActions, s1Actions, s2Actions } from "./test-helpers";
import type { LabAction, MissionId } from "./types";

const MM = 58.44;

describe("lab-sim ด่าน 2: ทำถูกทุกขั้น", () => {
  it("ชั่ง 2.338 g → ตัวละลายถึงขวดครบ 100 mL ความเข้มข้น 0.4001 mol/L", () => {
    const o = runLab(2, s2Actions());
    expect(o.attemptStatus).toBe("completed");
    expect(o.soluteMol).toBeCloseTo(2.338 / MM, 12);
    expect(o.finalVolumeMl).toBe(100);
    expect(o.concentrationMolL).toBeCloseTo(0.4000684, 6);
    expect(o.concentrationMolL?.toFixed(4)).toBe("0.4001");
    expect(o.soluteLossFraction).toBe(0);
    expect(o.ignored).toEqual([]);
  });

  it("ชั่ง 2.300 g → 0.3936 mol/L", () => {
    const o = runLab(2, s2Actions({ mass: 2.3 }));
    expect(o.concentrationMolL?.toFixed(4)).toBe("0.3936");
  });
});

describe("lab-sim ด่าน 2: ตัวละลายที่หาย (SCORING.md ข้อ 3)", () => {
  const loss = (o: Parameters<typeof s2Actions>[0]) => runLab(2, s2Actions(o)).soluteLossFraction;
  it("ไม่ชะบีกเกอร์ = 2.0%", () => expect(loss({ rinseBeaker: false })).toBeCloseTo(0.02, 12));
  it("ไม่ชะแท่งแก้วคน = 0.5%", () => expect(loss({ rinseRod: false })).toBeCloseTo(0.005, 12));
  it("ไม่ละลายก่อนเท = 3.0%", () => expect(loss({ dissolve: false })).toBeCloseTo(0.03, 12));
  it("ไม่ใช้กรวย = 1.0%", () => expect(loss({ funnel: false })).toBeCloseTo(0.01, 12));
  it("รวมทุกข้อ = 6.5% (บวกกัน — Q3) และความเข้มข้นลดตามสัดส่วน", () => {
    const o = runLab(2, s2Actions({ rinseBeaker: false, rinseRod: false, dissolve: false, funnel: false, mass: 2.3376 }));
    expect(o.soluteLossFraction).toBeCloseTo(0.065, 12);
    expect(o.concentrationMolL).toBeCloseTo(0.4 * (1 - 0.065), 10);
  });
  it("ไม่ชะบีกเกอร์: 0.4000684 × 0.98", () => {
    const o = runLab(2, s2Actions({ rinseBeaker: false }));
    expect(o.concentrationMolL).toBeCloseTo((2.338 / MM / 0.1) * 0.98, 10);
  });
  it("ท้องน้ำต่ำกว่าขีด → ปริมาตรสุดท้ายน้อยกว่า 100 mL ความเข้มข้นสูงขึ้น", () => {
    const base = runLab(2, s2Actions()).concentrationMolL as number;
    const under = runLab(2, s2Actions({ finalLevel: 99.5 }));
    expect(under.finalVolumeMl).toBe(99.5);
    expect(under.concentrationMolL).toBeCloseTo((base * 100) / 99.5, 10);
    expect(under.facts.levelDeviationMl).toBeCloseTo(-0.5, 9);
  });
});

describe("lab-sim: เกินขีด = ต้องทำใหม่ (P-OVER)", () => {
  it("เกิน +0.1 mL (ระดับ 100.15) → redo-required ไม่มีความเข้มข้น การกระทำหลังจากนั้นถูก ignore", () => {
    let s = createLab(2, "t");
    for (const a of s2Actions({ finalLevel: 100.15, finish: false })) s = applyAction(s, a);
    expect(s.status).toBe("redo-required");
    expect(s.overfilled).toBe(true);
    const before = structuredClone(s.flask);
    s = applyAction(s, { type: "finish" });
    s = applyAction(s, { type: "add-water", volumeMl: 1 });
    expect(s.flask).toEqual(before);
    expect(s.ignored.map((i) => i.reason)).toEqual(["attempt-void", "attempt-void"]);
    const o = labOutcome(s);
    expect(o.attemptStatus).toBe("redo");
    expect(o.concentrationMolL).toBeNull();
    expect(o.facts.overfilled).toBe(true);
  });

  it("ระดับ 100.1 (= +0.1 mL พอดี) ยังไม่เกินขีด", () => {
    const o = runLab(2, s2Actions({ finalLevel: 100.1 }));
    expect(o.attemptStatus).toBe("completed");
    expect(o.facts.overfilled).toBe(false);
  });

  it("เติมน้ำเกินในครั้งเดียว (ทะลักขวด) ก็ redo", () => {
    const o = runLab(2, [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "add-water", volumeMl: 250 },
    ]);
    expect(o.attemptStatus).toBe("redo");
  });
});

describe("lab-sim: ลำดับการกระทำแปลก ๆ ไม่ทำให้ล้ม", () => {
  it("ปรับปริมาตรก่อนเทสาร: เติมน้ำจนถึงขีดแล้วค่อยเท → เกินขีดเพราะน้ำละลายตามมา", () => {
    const o = runLab(2, [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "add-water", volumeMl: 100 },
      { type: "weigh", massG: 2.338 },
      { type: "dissolve" },
      { type: "pour", via: "funnel" },
      { type: "finish" },
    ]);
    expect(o.attemptStatus).toBe("redo"); // น้ำละลาย 30 mL ทำให้เกินขีด
    expect(o.ignored.map((i) => i.reason)).toEqual(["attempt-void"]);
  });

  it("ไม่เลือกภาชนะแล้วเติมน้ำ/เท/ชะ → ถูก ignore (no-vessel) ไม่ล้ม", () => {
    const o = runLab(2, [
      { type: "add-water", volumeMl: 50 },
      { type: "dropper", drops: 5 },
      { type: "weigh", massG: 2.3 },
      { type: "dissolve" },
      { type: "pour", via: "funnel" },
      { type: "rinse", target: "beaker" },
      { type: "swirl" },
      { type: "finish" },
    ]);
    expect(o.ignored.map((i) => i.reason)).toEqual(["no-vessel", "no-vessel", "no-vessel", "no-vessel", "nothing-to-swirl"]);
    expect(o.attemptStatus).toBe("completed");
    expect(o.soluteMol).toBe(0);
    expect(o.concentrationMolL).toBeNull(); // ไม่มีปริมาตร
  });

  it("หมุนวนก่อนเท, ละลายโดยยังไม่ชั่ง, เทบีกเกอร์เปล่า → ignore ตามเหตุผล", () => {
    const o = runLab(2, [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "swirl" },
      { type: "dissolve" },
      { type: "pour" },
    ]);
    expect(o.ignored.map((i) => i.reason)).toEqual(["nothing-to-swirl", "nothing-to-dissolve", "beaker-empty"]);
    expect(o.attemptStatus).toBe("incomplete");
  });

  it("ชะก่อนเท: ไม่นับว่าชะ น้ำไปอยู่ในบีกเกอร์แล้วไหลลงขวดพร้อมสารตอนเท", () => {
    const o = runLab(2, [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "rinse", target: "beaker" },
      { type: "rinse", target: "rod" },
      { type: "weigh", massG: 2.3376 },
      { type: "dissolve" },
      { type: "pour", via: "funnel" },
      { type: "finish" },
    ]);
    expect(o.facts.rinsedBeaker).toBe(false);
    expect(o.facts.rinsedRod).toBe(false);
    expect(o.soluteLossFraction).toBeCloseTo(0.025, 12);
    expect(o.finalVolumeMl).toBe(50); // 10 + 10 + 30
  });

  it("ค่าไม่ถูกต้อง (NaN, ติดลบ, ชนิดผิด, null, undefined) ถูก ignore ไม่โยน exception", () => {
    const bad = [
      { type: "weigh", massG: Number.NaN },
      { type: "weigh", massG: -1 },
      { type: "weigh", massG: "2.3" },
      { type: "add-water", volumeMl: Infinity },
      { type: "dropper", drops: 0 },
      { type: "dropper", drops: 0.2 },
      { type: "select-vessel", vessel: "erlenmeyer" },
      { type: "rinse", target: "spoon" },
      { type: "teleport" },
      { type: 42 },
      null,
      undefined,
      "weigh",
      {},
    ] as unknown as LabAction[];
    const o = runLab(2, [{ type: "select-vessel", vessel: "volumetric-100" }, ...bad]);
    expect(o.ignored.length).toBe(bad.length);
    expect(o.attemptStatus).toBe("incomplete");
  });

  it("ส่ง finish ซ้ำ / ทำต่อหลัง finish → attempt-closed", () => {
    const o = runLab(2, [...s2Actions(), { type: "finish" }, { type: "weigh", massG: 5 }]);
    expect(o.ignored.map((i) => i.reason)).toEqual(["attempt-closed", "attempt-closed"]);
    expect(o.attemptStatus).toBe("completed");
  });

  it("เลือกภาชนะใหม่หลังใส่ของแล้วไม่ได้ (vessel-locked) แต่ก่อนใส่เปลี่ยนได้", () => {
    const o = runLab(2, [
      { type: "select-vessel", vessel: "beaker" },
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "add-water", volumeMl: 10 },
      { type: "select-vessel", vessel: "volumetric-250" },
    ]);
    expect(o.ignored.map((i) => i.reason)).toEqual(["vessel-locked"]);
    expect(o.facts.vesselChoice).toBe("ok");
  });

  it("การกระทำที่ด่านนั้นไม่รับ → not-applicable", () => {
    expect(runLab(1, [{ type: "weigh", massG: 2 }, { type: "pour" }]).ignored.map((i) => i.reason)).toEqual(["not-applicable", "not-applicable"]);
    expect(runLab(3, [{ type: "weigh", massG: 2 }, { type: "dissolve" }, { type: "split-off", volumeMl: 75 }]).ignored.map((i) => i.reason)).toEqual([
      "not-applicable",
      "not-applicable",
      "not-applicable",
    ]);
    expect(runLab(2, [{ type: "measure-liquid", with: "pipette", volumeMl: 5 }]).ignored[0].reason).toBe("not-applicable");
  });

  it("fuzz: ลำดับสุ่ม 400 ชุดต่อด่าน (seed คงที่) ไม่ล้ม และสถานะ/ตัวเลขสมเหตุสมผล", () => {
    const pool: LabAction[] = [
      { type: "select-reason", reasonId: "fine-graduation" },
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "select-vessel", vessel: "beaker" },
      { type: "select-vessel", vessel: "volumetric-250" },
      { type: "measure-liquid", with: "pipette", volumeMl: 10, into: "flask" },
      { type: "measure-liquid", with: "beaker", volumeMl: 6, into: "beaker" },
      { type: "weigh", massG: 2.338 },
      { type: "dissolve" },
      { type: "pour", via: "funnel" },
      { type: "pour", via: "direct" },
      { type: "rinse", target: "beaker" },
      { type: "rinse", target: "rod" },
      { type: "swirl" },
      { type: "add-water", volumeMl: 30 },
      { type: "add-water", volumeMl: 0.01 },
      { type: "dropper", drops: 1 },
      { type: "dropper", drops: 40 },
      { type: "split-off", volumeMl: 75 },
      { type: "finish" },
    ];
    const rng = createRng("fuzz-seed");
    for (const mission of [1, 2, 3, 4] as MissionId[]) {
      for (let n = 0; n < 400; n++) {
        const len = 1 + Math.floor(rng() * 25);
        const acts = Array.from({ length: len }, () => pool[Math.floor(rng() * pool.length)]);
        const o = runLab(mission, acts, `s${n}`);
        expect(["completed", "redo", "incomplete"]).toContain(o.attemptStatus);
        expect(o.state.ignored.length).toBeLessThanOrEqual(len);
        expect(Number.isFinite(o.state.flask.levelMl)).toBe(true);
        expect(o.state.flask.levelMl).toBeGreaterThanOrEqual(0);
        if (o.concentrationMolL !== null) {
          expect(Number.isFinite(o.concentrationMolL)).toBe(true);
          expect(o.concentrationMolL).toBeGreaterThanOrEqual(0);
        }
        if (o.attemptStatus === "redo") expect(o.concentrationMolL).toBeNull();
      }
    }
  });
});

describe("lab-sim: pure + กำหนด seed ได้", () => {
  it("applyAction ไม่แก้ state เดิม", () => {
    const s0 = createLab(2, "x");
    const snapshot = structuredClone(s0);
    const s1 = applyAction(s0, { type: "weigh", massG: 2 });
    expect(s0).toEqual(snapshot);
    expect(s1).not.toBe(s0);
    expect(s1.weighedTotalG).toBe(2);
  });

  it("seed เดิม → ความคลาดเคลื่อนบีกเกอร์เดิม, seed ต่าง → ต่างกัน, ขนาด 5-10% ทั้งสองทิศ", () => {
    const a1 = createLab(1, "seed-A").noise;
    const a2 = createLab(1, "seed-A").noise;
    expect(a1).toEqual(a2);
    expect(createLab(1, "seed-B").noise).not.toEqual(a1);
    const signs = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const { measure, vessel } = createLab(2, `n${i}`).noise;
      for (const n of [measure, vessel]) {
        expect(Math.abs(n)).toBeGreaterThanOrEqual(0.05);
        expect(Math.abs(n)).toBeLessThanOrEqual(0.1);
        signs.add(Math.sign(n));
      }
    }
    expect(signs.size).toBe(2);
  });
});

describe("lab-sim ด่าน 1", () => {
  it("ปิเปตต์ 10.00 mL → ตวงได้ตรง 10.00", () => {
    const o = runLab(1, s1Actions());
    expect(o.facts.measuredVolumeMl).toBe(10);
    expect(o.facts.measuringInstrumentOk).toBe(true);
    expect(o.finalVolumeMl).toBe(10);
    expect(o.concentrationMolL).toBeNull();
  });
  it("บีกเกอร์ → ปริมาตรจริงคลาดเคลื่อน 5-10% ตาม seed (ซ้ำได้)", () => {
    for (let i = 0; i < 50; i++) {
      const o = runLab(1, s1Actions({ with: "beaker" }), `b${i}`);
      const v = o.facts.measuredVolumeMl as number;
      expect(Math.abs(v - 10) / 10).toBeGreaterThanOrEqual(0.05 - 1e-9);
      expect(Math.abs(v - 10) / 10).toBeLessThanOrEqual(0.1 + 1e-9);
      expect(runLab(1, s1Actions({ with: "beaker" }), `b${i}`).facts.measuredVolumeMl).toBe(v);
    }
  });
  it("ตวงหลายครั้ง ใช้ครั้งล่าสุด", () => {
    const o = runLab(1, [
      { type: "measure-liquid", with: "beaker", volumeMl: 10 },
      { type: "measure-liquid", with: "pipette", volumeMl: 10.02 },
    ]);
    expect(o.facts.measuredVolumeMl).toBe(10.02);
    expect(o.facts.measuringInstrumentOk).toBe(true);
  });
});

describe("lab-sim ด่าน 3 และ 4", () => {
  it("ด่าน 3: ปิเปตต์ 10 mL ลง 100 mL → 0.04001 mol/L", () => {
    const o = runLab(3, dilActions(3));
    expect(o.concentrationMolL).toBeCloseTo(0.04001, 9);
    expect(o.soluteMol).toBeCloseTo(0.004001, 12);
    expect(o.facts.transferredMl).toBe(10);
    expect(o.facts.transferDirect).toBe(true);
  });
  it("ด่าน 3: ปล่อยลงบีกเกอร์ก่อนแล้วเทลงขวด → ปริมาณสารเท่าเดิม แต่ transferDirect = false", () => {
    const o = runLab(3, dilActions(3, { direct: false }));
    expect(o.concentrationMolL).toBeCloseTo(0.04001, 9);
    expect(o.facts.transferDirect).toBe(false);
  });
  it("ด่าน 4: ปิเปตต์ 6 mL ลง 100 mL → 0.0030 mol/L และแบ่งใช้ 75 mL ได้", () => {
    const o = runLab(4, dilActions(4));
    expect(o.concentrationMolL).toBeCloseTo(0.003, 12);
    expect(o.concentrationMolL?.toFixed(4)).toBe("0.0030");
    expect(o.facts.splitDone).toBe(true);
  });
  it("ด่าน 4: แบ่งใช้ก่อนปรับปริมาตรเสร็จ → ignore; ปริมาตรแบ่งไม่ใช่ 75 → ignore; หลังแบ่งทำอย่างอื่นไม่ได้", () => {
    const early = runLab(4, [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "measure-liquid", with: "pipette", volumeMl: 6 },
      { type: "split-off", volumeMl: 75 },
    ]);
    expect(early.ignored.map((i) => i.reason)).toEqual(["not-ready-to-split"]);
    const wrongVol = runLab(4, [...dilActions(4, { split: false, finish: false }), { type: "split-off", volumeMl: 70 }]);
    expect(wrongVol.ignored.map((i) => i.reason)).toEqual(["invalid-value"]);
    const after = runLab(4, [...dilActions(4, { finish: false }), { type: "add-water", volumeMl: 5 }, { type: "finish" }]);
    expect(after.ignored.map((i) => i.reason)).toEqual(["already-split"]);
    expect(after.finalVolumeMl).toBe(100);
  });
  it("บีกเกอร์ตวงสารเข้มข้น: ปริมาตรจริงคลาดเคลื่อน และสารที่ถึงขวดเปลี่ยนตาม", () => {
    const o = runLab(3, dilActions(3, { with: "beaker" }), "bk");
    expect(o.facts.transferredMl).not.toBe(10);
    expect(o.facts.measuringInstrumentOk).toBe(false);
    expect(o.soluteMol).toBeCloseTo((o.facts.transferredMl * 0.4001) / 1000, 12);
  });
  it("บีกเกอร์เป็นภาชนะสุดท้าย: ขีดของด่าน 4 = 75 mL และปริมาตรจริงคลาดเคลื่อนตาม seed", () => {
    const s = createLab(4, "v");
    const s2 = applyAction(s, { type: "select-vessel", vessel: "beaker" });
    expect(markOf(s2)).toBe(75);
    const o = runLab(4, [{ type: "select-vessel", vessel: "beaker" }, { type: "measure-liquid", with: "pipette", volumeMl: 6 }, { type: "add-water", volumeMl: 69 }, { type: "finish" }], "v");
    expect(o.facts.levelDeviationMl).toBe(0);
    expect(o.finalVolumeMl).toBeCloseTo(75 * (1 + s.noise.vessel), 6);
  });
});

describe("lab-sim: ค่าสุดโต่ง ข้อมูลเสีย และกรณีขอบ", () => {
  it("ค่ามหาศาล (> 1e6) ถูก ignore ไม่ทำให้ผลรวมล้นเป็น Infinity/NaN", () => {
    const o = runLab(2, [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "weigh", massG: 1e308 },
      { type: "weigh", massG: 1e308 },
      { type: "add-water", volumeMl: 1e9 },
      { type: "dropper", drops: 1e12 },
      { type: "weigh", massG: 2.338 },
      { type: "dissolve" },
      { type: "pour", via: "funnel" },
      { type: "finish" },
    ]);
    expect(o.ignored.filter((i) => i.reason === "invalid-value")).toHaveLength(4);
    expect(o.soluteMol).toBeGreaterThan(0);
    expect(Number.isFinite(o.soluteMol as number)).toBe(true);
    expect(Number.isFinite(o.concentrationMolL as number)).toBe(true);
  });

  it("ชะ/ละลายด้วยน้ำ 0 mL หรือติดลบ ถูก ignore (ไม่นับว่าชะ)", () => {
    const o = runLab(2, [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "weigh", massG: 2.338 },
      { type: "dissolve", waterMl: 0 },
      { type: "dissolve" },
      { type: "pour", via: "funnel" },
      { type: "rinse", target: "beaker", waterMl: 0 },
      { type: "rinse", target: "rod", waterMl: -5 },
    ]);
    expect(o.ignored.map((i) => i.reason)).toEqual(["invalid-value", "invalid-value", "invalid-value"]);
    expect(o.facts.rinsedBeaker).toBe(false);
    expect(o.facts.rinsedRod).toBe(false);
  });

  it("ชั่งหลายครั้งรวมกัน: 2.3 + 0.038 = 2.338 และเทผลึกที่ชั่งเพิ่มหลังเทแล้วยังไม่เท → ไม่ถึงขวด", () => {
    const o = runLab(2, [
      { type: "select-vessel", vessel: "volumetric-100" },
      { type: "weigh", massG: 2.3 },
      { type: "weigh", massG: 0.038 },
      { type: "dissolve" },
      { type: "pour", via: "funnel" },
      { type: "weigh", massG: 5 }, // ชั่งเพิ่มหลังเท ไม่ได้เทลงขวด
    ]);
    expect(o.facts.weighedTotalG).toBeCloseTo(7.338, 9);
    expect(o.soluteMol).toBeCloseTo((2.338 / 58.44) * (1 - 0.025), 12);
  });

  it("ด่านที่ไม่มีอยู่ → RangeError ชัดเจน; actions ไม่ใช่ array → ถือเป็นชุดว่าง", () => {
    expect(() => runLab(5 as unknown as MissionId, [])).toThrow(RangeError);
    expect(() => runLab(0 as unknown as MissionId, [])).toThrow(/1-4/);
    const o = runLab(2, null as unknown as LabAction[]);
    expect(o.attemptStatus).toBe("incomplete");
    expect(o.state.actionCount).toBe(0);
  });
});
