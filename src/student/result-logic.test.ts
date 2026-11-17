import { describe, expect, it } from "vitest";
import type { PlayerSession } from "@/store";
import { createAttempt, recordAction, recordActions } from "./attempts";
import { finishAttempt } from "./scored-finish";
import { BUILDER_M2 } from "./lab/builder-data";
import { buildCalcSubmission, emptyBuilderState } from "./lab/builder-logic";
import { actionsFor } from "./lab/lab-logic";
import { labOf } from "./attempts";
import { buildResultModel, fmtConc, hintsOf, instrumentOf, rankText } from "./result-logic";

const session: PlayerSession = { roomId: "r1", pin: "123456", classroom: "ม.4/2", studentNumber: 14, deviceToken: "t", joinedPhase: "lobby", joinedAtMs: 0 };

function m2Result(rinse: boolean) {
  const st = emptyBuilderState(BUILDER_M2);
  st.chains[0] = ["conc", "vol", "mm", "l1000"].map((id) => ({ id }));
  let a = createAttempt(session, 2, 1, 0, { calc: buildCalcSubmission(BUILDER_M2, st) });
  const go = (i: Parameters<typeof actionsFor>[1]) => {
    a = recordActions(a, actionsFor(labOf(a), i), 1);
  };
  go({ kind: "commit-weigh", massMg: 2338 });
  go({ kind: "dissolve" });
  go({ kind: "pour", funnelOn: true });
  if (rinse) {
    go({ kind: "rinse", target: "beaker" });
    go({ kind: "rinse", target: "rod" });
  }
  go({ kind: "swirl" });
  for (const ml of rinse ? [25, 10, 10, 1, 1, 1, 1] : [25, 25, 10, 10, 5, 5, 1, 1, 1, 1]) go({ kind: "add-water", ml });
  for (let i = 0; i < 4; i++) go({ kind: "drops", n: 5 });
  return finishAttempt(a, 65_000);
}

describe("หน้าผล (โมเดลข้อความ)", () => {
  it("ด่าน 2 ถูกทุกขั้น: 0.4001 mol/L, 99.98 %, ชั่งได้ 2.338 g, ทุกด้านผ่าน, เวลา 01:05", () => {
    const m = buildResultModel(m2Result(true), { rank: 7, of: 41, bestAttemptNo: 1, accuracyPct: 99.98, durationSec: 65, score: 99.98 });
    expect(m.big).toBe("0.4001");
    expect(m.unit).toBe("mol/L");
    const f = Object.fromEntries(m.facts);
    expect(f["ความแม่นยำ"]).toBe("99.98 %");
    expect(f["อันดับของด่านนี้"]).toBe("7 จาก 41 คน");
    expect(f["ชั่งได้"]).toBe("2.338 g");
    expect(f["ปริมาตรสุดท้าย"]).toBe("100 mL");
    expect(f["เวลาที่ใช้"]).toBe("01:05");
    expect(m.hints.map((h) => h.kind)).toEqual(["ok", "ok", "ok"]);
    expect(m.pos).toBeGreaterThan(49);
    expect(m.pos).toBeLessThan(51);
  });

  it("ไม่ชะ: คำใบ้ด้านขั้นตอนปฏิบัติเป็น 'ควรทบทวน' ด้านอื่นไม่เปลี่ยน", () => {
    const a = m2Result(false);
    const h = hintsOf(a);
    expect(h.find((x) => x.label === "ขั้นตอนปฏิบัติ")?.kind).toBe("look");
    expect(h.find((x) => x.label === "การคำนวณ")?.kind).toBe("ok");
  });

  it("ด่าน 1: ใช้บีกเกอร์ → อุปกรณ์ควรทบทวน, ขั้นตอนปฏิบัติ 'ยังไม่มีผล', ผลแสดง 2 ตำแหน่ง", () => {
    let a = createAttempt(session, 1, 1, 0);
    a = recordAction(a, { type: "select-reason", reasonId: "bigger-capacity" }, 1);
    a = recordAction(a, { type: "measure-liquid", with: "beaker", volumeMl: 10 }, 2);
    a = finishAttempt(a, 3);
    expect(instrumentOf(a)).toBe("beaker");
    const m = buildResultModel(a, null);
    expect(m.sub).toBe("ตวง NaCl 10.00 mL ด้วยบีกเกอร์");
    expect(m.hints).toEqual([
      { label: "อุปกรณ์", kind: "look" },
      { label: "ขั้นตอนปฏิบัติ", kind: "na" },
    ]);
    expect(m.big).toMatch(/^\d+\.\d\d$/);
    expect(Object.fromEntries(m.facts)["อันดับของด่านนี้"]).toBe("-");
  });

  it("ด่าน 1: ปิเปตต์ตวง 10.00 mL ถูกเหตุผล → ผ่านทั้ง 2 ด้าน ความแม่นยำ 100.00", () => {
    let a = createAttempt(session, 1, 1, 0);
    a = recordAction(a, { type: "select-reason", reasonId: "fine-graduation" }, 1);
    a = recordAction(a, { type: "measure-liquid", with: "pipette", volumeMl: 10 }, 2);
    a = finishAttempt(a, 3);
    const m = buildResultModel(a, null);
    expect(m.hints.map((h) => h.kind)).toEqual(["ok", "ok"]);
    expect(Object.fromEntries(m.facts)["ความแม่นยำ"]).toBe("100.00 %");
  });

  it("ตัวช่วยรูปแบบ", () => {
    expect(fmtConc(0.40007)).toBe("0.4001");
    expect(fmtConc(0.04009)).toBe("0.04009");
    expect(rankText(null)).toBe("-");
  });
});
