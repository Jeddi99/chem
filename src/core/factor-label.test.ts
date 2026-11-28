import { describe, expect, it } from "vitest";
import { analyzeChain, chainProduct, describeChain, givenBlock, qty, ratioBlock, unitsCancelTo } from "./factor-label";
import { getMissionKey } from "./missions-key";
import { MISSION_IDS } from "./types";

describe("factor-label (Topic 5.1)", () => {
  it("chain เฉลยของทุกด่าน 1-4 ตัดหน่วยตรงเป้าหมายและได้ผลคูณตรง exact", () => {
    for (const m of MISSION_IDS) {
      const step = getMissionKey(m).calcSteps[0];
      const analysis = analyzeChain(step.referenceChain, step.spec);
      expect(analysis.unitsCancelToTarget).toBe(true);
      expect(analysis.productMatchesExact).toBe(true);
      expect(analysis.issues).toEqual([]);
      expect(chainProduct(step.referenceChain)).toBeCloseTo(step.exact, 6);
    }
  });

  it("ด่าน 2 โมลาริตี: ตัดหน่วยเหลือ mol NaOH / L sol และตรวจจับการลืมเปลี่ยน mL→L", () => {
    const step = getMissionKey(2).calcSteps[0];
    const noConv = [
      ratioBlock(qty(8.0, "g", "NaOH"), qty(400, "mL", "sol")),
      ratioBlock(qty(1, "mol", "NaOH"), qty(40.0, "g", "NaOH")),
    ];
    const a = analyzeChain(noConv, step.spec);
    expect(a.unitsCancelToTarget).toBe(false);
    expect(a.volumeUnitMismatchOnly).toBe(true);
  });

  it("ด่าน 4 เปลี่ยนหน่วย: ตัดหน่วย 4 บล็อกเหลือ mol HNO3 / L sol = 2.4", () => {
    const step = getMissionKey(4).calcSteps[0];
    expect(unitsCancelTo(step.referenceChain, "mol HNO3 / L sol")).toBe(true);
    const desc = describeChain(step.referenceChain);
    expect(desc.product).toBeCloseTo(2.4, 6);
    expect(desc.remainingLabel).toBe("mol HNO3 / L sol");
  });

  it("ด่าน 1 ร้อยละ: 20 g sucrose / 100 g sol × 250 g sol = 50 g sucrose", () => {
    const chain = [
      ratioBlock(qty(20, "g", "sucrose"), qty(100, "g", "sol")),
      givenBlock(qty(250, "g", "sol")),
    ];
    expect(unitsCancelTo(chain, "g sucrose")).toBe(true);
    expect(chainProduct(chain)).toBeCloseTo(50, 6);
  });
});
