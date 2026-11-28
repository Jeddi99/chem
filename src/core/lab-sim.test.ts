import { describe, expect, it } from "vitest";
import { applyAction, createLab, runLab } from "./lab-sim";

describe("lab-sim (Topic 5.1)", () => {
  it("บันทึกคำตอบแนวคิดและปิดด่านเป็น completed เมื่อส่ง finish", () => {
    const out = runLab(1, [
      { type: "select-concept", questionId: "s1.solute", optionId: "sucrose-200" },
      { type: "select-concept", questionId: "s1.ppm", optionId: "2-ppm" },
      { type: "finish" },
    ]);
    expect(out.attemptStatus).toBe("completed");
    expect(out.facts.concepts).toEqual({ "s1.solute": "sucrose-200", "s1.ppm": "2-ppm" });
    expect(out.ignored).toEqual([]);
  });

  it("ยังไม่ส่ง finish → incomplete และไม่แก้ state เดิม (pure)", () => {
    const s0 = createLab(2, "seed1");
    const s1 = applyAction(s0, { type: "select-concept", questionId: "s2.mm", optionId: "40" });
    expect(s0.concepts).toEqual({});
    expect(s1.concepts["s2.mm"]).toBe("40");
    expect(s1.status).toBe("in-progress");
  });

  it("action หลัง finish ถูก ignore ด้วยเหตุผล attempt-closed", () => {
    const out = runLab(3, [
      { type: "finish" },
      { type: "select-concept", questionId: "s3.moles", optionId: "0.20" },
    ]);
    expect(out.ignored).toHaveLength(1);
    expect(out.ignored[0].reason).toBe("attempt-closed");
  });
});
