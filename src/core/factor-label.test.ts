import { describe, expect, it } from "vitest";
import {
  analyzeChain,
  blockRole,
  cancelledUnits,
  chainProduct,
  describeChain,
  formatUnits,
  givenBlock,
  isAcceptedAnswer,
  qty,
  ratioBlock,
  remainingUnits,
  roundToSigFigs,
  unitsCancelTo,
} from "./factor-label";
import { MISSIONS } from "./missions";
import { ACCEPTED_ANSWERS } from "./scoring-config";

const NACL = "NaCl";
const SOL = "sol";
const stage2 = MISSIONS[2].calcSteps[0];

describe("Factor-Label: ตัดหน่วย / หน่วยเหลือ / ผลคูณ (ด่าน 2)", () => {
  it("chain เฉลยตามคู่มือ = 2.3376 g NaCl หน่วยตัดกันเหลือ g NaCl", () => {
    const chain = stage2.referenceChain;
    expect(chainProduct(chain)).toBeCloseTo(2.3376, 10);
    expect(remainingUnits(chain).map((t) => [t.key, t.exponent])).toEqual([["g NaCl", 1]]);
    expect(unitsCancelTo(chain, "g NaCl")).toBe(true);
    expect(cancelledUnits(chain)).toEqual([
      { key: "L sol", pairs: 1 },
      { key: "mL sol", pairs: 1 },
      { key: "mol NaCl", pairs: 1 },
    ]);
  });

  it("ระหว่างต่อบล็อก: แสดงหน่วยที่เหลือและผลตอนนี้ ไม่มีถูกผิด (ข้อ 9)", () => {
    const [conc, given, mm] = stage2.referenceChain;
    const d1 = describeChain([conc]);
    expect(d1.product).toBeCloseTo(0.4, 12);
    expect(d1.remainingLabel).toBe("mol NaCl / L sol");
    const d2 = describeChain([conc, given]);
    expect(d2.remainingLabel).toBe("mL sol mol NaCl / L sol");
    expect(d2.product).toBeCloseTo(40, 10);
    const d3 = describeChain([conc, given, mm]);
    expect(d3.remainingLabel).toBe("g NaCl mL sol / L sol");
    expect(d3.summary).toBe("= 2337.6 g NaCl mL sol / L sol");
    const d4 = describeChain(stage2.referenceChain);
    expect(d4.summary).toBe("= 2.3376 g NaCl");
    expect(d4.cancelled.length).toBe(3);
    // ไม่มีฟิลด์บอกถูกผิด
    expect(Object.keys(d4).sort()).toEqual(["cancelled", "product", "remaining", "remainingLabel", "summary"]);
  });

  it("chain ว่าง/ส่วนเป็นศูนย์ไม่โยน exception", () => {
    expect(chainProduct([])).toBeNull();
    expect(describeChain([]).summary).toBe("ยังไม่มีผล");
    expect(describeChain([]).remainingLabel).toBe("(ไม่มีหน่วยเหลือ)");
    expect(chainProduct([ratioBlock(qty(1, "mol", NACL), qty(0, "L", SOL))])).toBeNull();
    expect(chainProduct([givenBlock(qty(Number.NaN, "g", NACL))])).toBeNull();
    expect(formatUnits([])).toBe("(ไม่มีหน่วยเหลือ)");
  });

  it("แฟกเตอร์ซ้ำหน่วยเดียวกันนับเลขชี้กำลัง", () => {
    const sq = [givenBlock(qty(2, "mL", SOL)), givenBlock(qty(3, "mL", SOL))];
    expect(formatUnits(remainingUnits(sq))).toBe("(mL sol)^2");
  });

  it("บทบาทของบล็อกจากมิติหน่วย", () => {
    expect(blockRole(givenBlock(qty(100, "mL", SOL)))).toBe("given");
    expect(blockRole(ratioBlock(qty(58.44, "g", NACL), qty(1, "mol", NACL)))).toBe("molar-mass");
    expect(blockRole(ratioBlock(qty(1, "mol", NACL), qty(58.44, "g", NACL)))).toBe("molar-mass");
    expect(blockRole(ratioBlock(qty(0.4, "mol", NACL), qty(1, "L", SOL)))).toBe("concentration");
    expect(blockRole(ratioBlock(qty(1, "L", SOL), qty(1000, "mL", SOL)))).toBe("unit-conversion");
    expect(blockRole(ratioBlock(qty(1, "g", NACL), qty(1, "L", SOL)))).toBe("unknown");
  });
});

describe("analyzeChain: ด่าน 2", () => {
  const an = (chain: Parameters<typeof analyzeChain>[0]) => analyzeChain(chain, stage2.spec);
  const [conc, given, mm, conv] = stage2.referenceChain;

  it("chain เฉลย: ไม่มีปัญหา หน่วยตัดกัน ผลคูณตรง", () => {
    const a = an(stage2.referenceChain);
    expect(a.issues).toEqual([]);
    expect(a.unitsCancelToTarget).toBe(true);
    expect(a.productMatchesExact).toBe(true);
    expect(a.hasConversionBlock).toBe(true);
  });

  it("ใช้ความเข้มข้นต่อ 1000 mL แทน 1 L (ไม่ต้องมีแฟกเตอร์เปลี่ยนหน่วย) ก็ถูก", () => {
    const a = an([ratioBlock(qty(0.4, "mol", NACL), qty(1000, "mL", SOL)), given, mm]);
    expect(a.issues).toEqual([]);
    expect(a.unitsCancelToTarget).toBe(true);
    expect(a.productMatchesExact).toBe(true);
  });

  it("ลืมแฟกเตอร์ mL→L: หน่วย L/mL ไม่ตัดกัน (volumeUnitMismatchOnly)", () => {
    const a = an([conc, given, mm]);
    expect(a.unitsCancelToTarget).toBe(false);
    expect(a.volumeUnitMismatchOnly).toBe(true);
    expect(a.issues).toEqual([]);
  });

  it("แฟกเตอร์เปลี่ยนหน่วยกลับด้าน: ไม่ใช่ mismatch เดี่ยว (เลขชี้กำลัง ±2)", () => {
    const a = an([conc, given, mm, ratioBlock(qty(1000, "mL", SOL), qty(1, "L", SOL))]);
    expect(a.unitsCancelToTarget).toBe(false);
    expect(a.volumeUnitMismatchOnly).toBe(false);
    expect(a.issues).toEqual([]);
  });

  it("มวลต่อโมลกลับด้าน: หน่วยไม่ตัดกัน แต่ค่าของบล็อกไม่ถือว่าผิด", () => {
    const a = an([conc, given, ratioBlock(qty(1, "mol", NACL), qty(58.44, "g", NACL)), conv]);
    expect(a.unitsCancelToTarget).toBe(false);
    expect(a.volumeUnitMismatchOnly).toBe(false);
    expect(a.issues).toEqual([]);
  });

  it("มวลต่อโมลผิด (58.5 / 23 / สารผิด) ติด molar-mass-value", () => {
    for (const bad of [
      ratioBlock(qty(58.5, "g", NACL), qty(1, "mol", NACL)),
      ratioBlock(qty(23, "g", NACL), qty(1, "mol", NACL)),
      ratioBlock(qty(58.44, "g", "KMnO4"), qty(1, "mol", "KMnO4")),
    ]) {
      const a = an([conc, given, bad, conv]);
      expect(a.issues).toEqual([{ index: 2, kind: "molar-mass-value" }]);
    }
    // 58.44 พอดี และ 58.4400 ผ่าน, 58.4 ไม่ผ่าน (ต้องทศนิยม 2 ตำแหน่ง)
    expect(an([conc, given, ratioBlock(qty(58.44, "g", NACL), qty(1, "mol", NACL)), conv]).issues).toEqual([]);
    expect(an([conc, given, ratioBlock(qty(58.4, "g", NACL), qty(1, "mol", NACL)), conv]).issues.length).toBe(1);
    // เทียบแบบ kg ก็ได้ถ้าค่าตรง
    expect(an([conc, given, ratioBlock(qty(0.05844, "kg", NACL), qty(1, "mol", NACL)), conv]).issues).toEqual([]);
  });

  it("ความเข้มข้นผิดค่า → concentration-value; แฟกเตอร์เปลี่ยนหน่วยผิดค่า (1 L / 100 mL) → conversion-value", () => {
    const badConc = an([ratioBlock(qty(0.04, "mol", NACL), qty(1, "L", SOL)), given, mm, conv]);
    expect(badConc.issues).toEqual([{ index: 0, kind: "concentration-value" }]);
    const badConv = an([conc, given, mm, ratioBlock(qty(1, "L", SOL), qty(100, "mL", SOL))]);
    expect(badConv.issues).toEqual([{ index: 3, kind: "conversion-value" }]);
    const unknown = an([conc, given, mm, conv, ratioBlock(qty(1, "g", NACL), qty(1, "L", SOL))]);
    expect(unknown.issues).toEqual([{ index: 4, kind: "unknown-block" }]);
  });

  it("chain ว่างไม่ล้ม", () => {
    const a = an([]);
    expect(a.empty).toBe(true);
    expect(a.unitsCancelToTarget).toBe(false);
    expect(a.product).toBeNull();
    expect(a.productMatchesExact).toBe(false);
  });
});

describe("analyzeChain: ด่าน 3 และ 4 ขั้นปริมาตร (แฟกเตอร์ความเข้มข้นกลับด้านที่ถูก)", () => {
  it("ด่าน 3: 0.0040 mol × 1000 mL/0.4001 mol ผ่าน แม้ใช้ 0.40 ปัดก็ผ่านค่าแฟกเตอร์", () => {
    const step = MISSIONS[3].calcSteps[1];
    const ok = analyzeChain(step.referenceChain, step.spec);
    expect(ok.issues).toEqual([]);
    expect(ok.unitsCancelToTarget).toBe(true);
    const rounded = analyzeChain(
      [givenBlock(qty(0.004, "mol", NACL)), ratioBlock(qty(1000, "mL", SOL), qty(0.4, "mol", NACL))],
      step.spec,
    );
    expect(rounded.issues).toEqual([]);
    expect(rounded.product).toBeCloseTo(10, 10);
    // กลับด้าน: ปริมาตรเหลือ mL^-1 ...
    const inverted = analyzeChain(
      [givenBlock(qty(0.004, "mol", NACL)), ratioBlock(qty(0.4001, "mol", NACL), qty(1000, "mL", SOL))],
      step.spec,
    );
    expect(inverted.unitsCancelToTarget).toBe(false);
  });

  it("ด่าน 4: chain เฉลย 3 × 10⁻⁴ mol และ 6 mL", () => {
    const [moles, volume] = MISSIONS[4].calcSteps;
    expect(chainProduct(moles.referenceChain)).toBeCloseTo(3e-4, 15);
    expect(analyzeChain(moles.referenceChain, moles.spec).productMatchesExact).toBe(true);
    expect(chainProduct(volume.referenceChain)).toBeCloseTo(6, 12);
    expect(analyzeChain(volume.referenceChain, volume.spec).unitsCancelToTarget).toBe(true);
  });
});

describe("isAcceptedAnswer", () => {
  const s2 = (v: number | null) => isAcceptedAnswer(v, ACCEPTED_ANSWERS.stage2MassG, stage2.exact);
  it("ด่าน 2: รับ 2.3, 2.34, 2.338 ตามตาราง", () => {
    expect(s2(2.3)).toBe(true);
    expect(s2(2.34)).toBe(true);
    expect(s2(2.338)).toBe(true);
  });
  it("ด่าน 2: รับค่าไม่ปัด 2.3376 (Q4) แต่ไม่รับ 2.33, 2.4, 23, 0.23, null, NaN", () => {
    expect(s2(2.3376)).toBe(true);
    for (const bad of [2.33, 2.4, 2.35, 23, 0.23, 2.2, 0, -2.3, Number.NaN, Infinity, null]) {
      expect(s2(bad as number | null), String(bad)).toBe(false);
    }
  });
  it("ด่าน 3: รับ 10, 10.0, 10.00 (เลขเดียวกัน) และ 9.9975/9.998", () => {
    const f = (v: number) => isAcceptedAnswer(v, ACCEPTED_ANSWERS.stage3VolumeMl, MISSIONS[3].calcSteps[1].exact);
    expect(f(10)).toBe(true);
    expect(f(10.0)).toBe(true);
    expect(f(10.00)).toBe(true);
    expect(f(9.9975)).toBe(true);
    expect(f(9.998)).toBe(true);
    expect(f(9.9)).toBe(false);
    expect(f(100)).toBe(false);
    expect(f(1)).toBe(false);
  });
  it("ด่าน 4: รับ 6, 6.0 ไม่รับ 4.5", () => {
    const f = (v: number) => isAcceptedAnswer(v, ACCEPTED_ANSWERS.stage4VolumeMl, 6);
    expect(f(6)).toBe(true);
    expect(f(6.0)).toBe(true);
    expect(f(4.5)).toBe(false);
  });
  it("โหมดเข้มงวด: ค่าไม่ปัดไม่ผ่านเมื่อ exact ไม่ถูกส่ง", () => {
    expect(isAcceptedAnswer(2.3376, ACCEPTED_ANSWERS.stage2MassG)).toBe(false);
    expect(isAcceptedAnswer(2.3, ACCEPTED_ANSWERS.stage2MassG)).toBe(true);
  });
  it("roundToSigFigs ปัดครึ่งขึ้นโดยไม่โดนเลขลอยตัว", () => {
    expect(roundToSigFigs(9.9975006, 4)).toBe(9.998);
    expect(roundToSigFigs(2.3376, 2)).toBe(2.3);
    expect(roundToSigFigs(2.3376, 3)).toBe(2.34);
    expect(roundToSigFigs(2.3376, 4)).toBe(2.338);
    expect(roundToSigFigs(0, 3)).toBe(0);
  });
});
