import { describe, expect, it } from "vitest";
import {
  ASSUMPTION,
  HALF_CREDIT_FRACTION,
  SCORE_TABLE,
  SOLUTE_LOSS,
  TOLERANCE,
  maxPointsOf,
} from "./scoring-config";
import { ERROR_CODE_INFO, ERROR_CODE_ORDER, domainOf, sortUniqueCodes } from "./error-codes";
import { STAGE1_CORRECT_REASON_ID } from "./missions-key";
import { MISSION_IDS } from "./types";

describe("scoring-config: ตารางตรงกับ docs/SCORING.md ข้อ 2-5", () => {
  it("คะแนนเต็ม Cognitive และ Procedural ของทุกด่านรวมเป็น 100 (ข้อ 1)", () => {
    for (const m of MISSION_IDS) {
      expect(maxPointsOf(m, "cognitive"), `ด่าน ${m} Cognitive`).toBe(100);
      expect(maxPointsOf(m, "procedural"), `ด่าน ${m} Procedural`).toBe(100);
    }
  });

  it("แต่ละแถวมี id ไม่ซ้ำ และแต่ละรหัสที่ใช้อยู่ในรายการรหัสทั้งหมด", () => {
    const ids = MISSION_IDS.flatMap((m) => SCORE_TABLE[m].map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of MISSION_IDS) {
      for (const row of SCORE_TABLE[m]) {
        for (const c of row.codes) expect(ERROR_CODE_INFO[c], c).toBeDefined();
      }
    }
  });

  it("ค่าแต่ละแถวตรงตาราง (ทีละค่า)", () => {
    const pts = (m: 1 | 2 | 3 | 4) => Object.fromEntries(SCORE_TABLE[m].map((r) => [r.id, r.points]));
    expect(pts(1)).toEqual({ "s1.instrument": 60, "s1.reason": 40, "s1.read": 100 });
    expect(pts(2)).toEqual({
      "s2.factors": 50, "s2.answer": 30, "s2.vessel": 20,
      "s2.weigh": 20, "s2.dissolve": 10, "s2.funnel": 10, "s2.rinseBeaker": 12, "s2.rinseRod": 8,
      "s2.swirl": 10, "s2.oneShot": 10, "s2.meniscus": 20,
    });
    expect(pts(3)).toEqual({
      "s3.moles": 25, "s3.factor": 25, "s3.answer": 30, "s3.equipment": 20,
      "s3.pipette": 35, "s3.transfer": 10, "s3.swirl": 10, "s3.oneShot": 15, "s3.meniscus": 30,
    });
    expect(pts(4)).toEqual({
      "s4.vessel": 30, "s4.moles": 15, "s4.answer": 25, "s4.pipetteChoice": 10, "s4.split": 20,
      "s4.pipette": 35, "s4.transfer": 10, "s4.swirl": 10, "s4.oneShot": 15, "s4.meniscus": 30,
    });
  });

  it("ช่วงคลาดเคลื่อนและตัวละลายที่หายตรงตาราง", () => {
    expect(TOLERANCE.readMl).toEqual({ full: 0.05, half: 0.2 });
    expect(TOLERANCE.weighG).toEqual({ full: 0.05, half: 0.1 }); // ข้อ 9 (แก้จาก ±0.02)
    expect(TOLERANCE.pipetteMl).toEqual({ full: 0.05, half: 0.2 });
    expect(TOLERANCE.meniscusMl).toEqual({ full: 0.1, half: 0.3 });
    expect(HALF_CREDIT_FRACTION).toBe(0.5);
    expect(SOLUTE_LOSS).toEqual({ noRinseBeaker: 0.02, noRinseRod: 0.005, notDissolved: 0.03, noFunnel: 0.01 });
  });

  it("เหตุผลที่ถูกของด่าน 1 อยู่ในตัวเลือกเหตุผล", () => {
    expect(ASSUMPTION.stage1Reasons.map((r) => r.id)).toContain(STAGE1_CORRECT_REASON_ID);
  });
});

describe("error-codes", () => {
  it("มี 24 รหัส และด้านตรงอักษรนำหน้า", () => {
    expect(ERROR_CODE_ORDER).toHaveLength(24);
    for (const code of ERROR_CODE_ORDER) {
      const prefix = code[0];
      const expected = prefix === "C" ? "calculation" : prefix === "E" ? "equipment" : "procedural";
      expect(domainOf(code), code).toBe(expected);
    }
  });

  it("sortUniqueCodes เรียงตามลำดับมาตรฐานและตัดซ้ำ", () => {
    expect(sortUniqueCodes(["P-OVER", "C-MM", "P-OVER", "E-BEAKER"])).toEqual(["E-BEAKER", "C-MM", "P-OVER"]);
  });
});
