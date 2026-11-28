import { describe, expect, it } from "vitest";
import { makeAttempt } from "@/core/test-helpers";
import type { StoredAttempt } from "@/store";
import { buildXrayModel, concAt, dotLayout, pickXrayModels } from "./xray-logic";

const toStored = (a: ReturnType<typeof makeAttempt>): StoredAttempt => ({ ...a, inProgress: false });

describe("Molecular X-Ray (Topic 5.1)", () => {
  it("สร้างโมเดล X-ray ได้สำหรับด่าน 3 (กลูโคส mol/kg) และด่าน 4 (HNO3 mol/L)", () => {
    const a3 = toStored(makeAttempt({ no: 1, mission: 3 }));
    const a4 = toStored(makeAttempt({ no: 1, mission: 4 }));
    const m3 = buildXrayModel(a3);
    const m4 = buildXrayModel(a4);
    expect(m3).not.toBeNull();
    expect(m4).not.toBeNull();
    expect(concAt(m3!, m3!.vEndMl)).toBeCloseTo(0.4, 2);
    expect(concAt(m4!, m4!.vEndMl)).toBeCloseTo(2.4, 2);
    expect(dotLayout(3, m3!.dots, 0, 0)).toHaveLength(m3!.dots);
    const picked = pickXrayModels([a3, a4]);
    expect(picked[3]).toBeTruthy();
    expect(picked[4]).toBeTruthy();
  });

  it("ด่าน 1-2 คืน null", () => {
    expect(buildXrayModel(toStored(makeAttempt({ no: 1, mission: 1 })))).toBeNull();
    expect(buildXrayModel(toStored(makeAttempt({ no: 1, mission: 2 })))).toBeNull();
  });
});
