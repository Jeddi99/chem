import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { answerDocOf, scoreAttempt } from "@/core/server";
import type { LabAction, MissionId } from "@/core";
import type { PlayerSession, StoredAttempt } from "@/store";
import { FEATURE_FLAGS } from "@/content/feature-flags";
import { createAttempt, recordActions } from "../attempts";
import { finishAttempt } from "../scored-finish";
import { AnswerContent } from "../screens/AnswerContent";
import { MAX_DOTS, XRAY_CONFIG, buildXrayModel, concAt, dotLayout, fmtConc, fmtVol, molParts, perDotParts, pickXrayModel, pickXrayModels, splitFraction, volumeAt } from "./xray-logic";
import type { XrayModel } from "./xray-logic";
import { XrayView } from "./XrayView";
import type { XrayViewProps } from "./XrayView";

const session: PlayerSession = { roomId: "r1", pin: "123456", classroom: "ม.4/2", studentNumber: 14, deviceToken: "t", joinedPhase: "lobby", joinedAtMs: 0 };

/** ครั้งที่ทำที่จบมีผล: ตวงปิเปตต์ pipMl mL ลงขวด 100 mL แล้วเติมน้ำ waterMl mL (+ แบ่งใช้ 75 ถ้า split) */
function played(mission: 3 | 4, pipMl: number, waterMl: number, opts: { split?: boolean; no?: number; finish?: boolean } = {}): StoredAttempt {
  const acts: LabAction[] = [
    { type: "select-vessel", vessel: "volumetric-100" },
    { type: "measure-liquid", with: "pipette", volumeMl: pipMl, into: "flask" },
    { type: "swirl" },
    { type: "add-water", volumeMl: waterMl },
  ];
  if (opts.split) acts.push({ type: "split-off", volumeMl: 75 });
  const base = createAttempt(session, mission, opts.no ?? 1, 0);
  const rec = recordActions(base, acts, 1000);
  return opts.finish === false ? rec : finishAttempt(rec, 2000);
}

const model = (a: StoredAttempt): XrayModel => {
  const m = buildXrayModel(a);
  expect(m).not.toBeNull();
  return m as XrayModel;
};

describe("Molecular X-Ray — โมเดลมาจากสถานะแล็บจริง", () => {
  it("ด่าน 3 ปิเปตต์ 10 mL ถึงขีด: 16 จุด = 0.0040 mol, 10 → 100 mL, 0.40 → 0.040 mol/L", () => {
    const a = played(3, 10, 90);
    const m = model(a);
    expect(m.dots).toBe(16);
    expect(m.perDotMol).toBe(0.00025);
    expect(m.soluteMol).toBeCloseTo((10 * 0.4001) / 1000, 12);
    expect(m.vStartMl).toBe(10);
    expect(m.vEndMl).toBe(100);
    expect([m.sliderMin, m.sliderMax]).toEqual([10, 100]);
    expect(m.atMark).toBe(true);
    expect(m.splitMl).toBeNull();
    expect(fmtConc(concAt(m, volumeAt(m, 10)))).toBe("0.40");
    expect(fmtConc(concAt(m, volumeAt(m, 40)))).toBe("0.10");
    expect(fmtConc(concAt(m, volumeAt(m, 100)))).toBe("0.040");
    expect(molParts(m.soluteMol).text).toBe("0.0040");
  });

  it("ตัวเลขตรงกับผลของแอป: โมล/ปริมาตรสุดท้าย/ความเข้มข้นเท่าที่ core ให้คะแนนไว้ (ปิเปตต์ 10.02 mL)", () => {
    const a = played(3, 10.02, 89.98);
    const m = model(a);
    expect(m.dots).toBe(16); // 0.0040092 mol ÷ 0.00025 = 16.04
    expect(a.result?.soluteMol).toBeCloseTo(m.soluteMol, 12);
    expect(a.result?.finalVolumeMl).toBe(m.vEndMl);
    expect(a.result?.concentrationMolL).toBeCloseTo(concAt(m, volumeAt(m, m.sliderMax)), 12);
    expect(m.vStartMl).toBe(10.02);
    expect(volumeAt(m, m.sliderMin)).toBe(10.02);
    expect(fmtVol(volumeAt(m, m.sliderMin))).toBe("10");
  });

  it("จำนวนจุดเปลี่ยนตามสถานะแล็บ ไม่ใช่ค่าตายตัว (ด่าน 3: 8.7 → 14, 10 → 16, 11.4 → 18, 5 → 8 จุด)", () => {
    const dots = ([8.7, 10, 11.4, 5] as const).map((p) => model(played(3, p, 100 - p)).dots);
    expect(dots).toEqual([14, 16, 18, 8]);
  });

  it("จำนวนจุดเปลี่ยนตามสถานะแล็บ (ด่าน 4: 4.5 → 9, 6 → 12, 7.4 → 15 จุด) + ส่วนที่แบ่งใช้ตามสัดส่วน 75/100", () => {
    const r = ([4.5, 6, 7.4] as const).map((p) => {
      const m = model(played(4, p, 100 - p, { split: true }));
      return [m.dots, m.inPart, m.splitMl];
    });
    expect(r).toEqual([
      [9, 7, 75],
      [12, 9, 75],
      [15, 11, 75],
    ]);
    expect(model(played(4, 6, 94)).soluteMol).toBeCloseTo(3e-4, 12);
  });

  it("ด่าน 4 ที่ยังไม่ได้แบ่ง: ยังแสดงแบบแบ่งใช้ 75 mL ได้ (ค่าของโจทย์) แต่ถ้าปริมาตรสุดท้ายไม่ถึง 75 ไม่มีส่วนแบ่ง", () => {
    expect(model(played(4, 6, 94)).splitMl).toBe(75);
    expect(model(played(4, 6, 54)).splitMl).toBeNull(); // 60 mL
  });

  it("ไม่ถึงขีด (98.4 mL): ปลายแถบ = ค่าจริง 98.4 ไม่ใช่ 100 และไม่เขียนว่าถึงขีด", () => {
    const m = model(played(3, 10, 88.4));
    expect(m.vEndMl).toBe(98.4);
    expect(m.sliderMax).toBe(98);
    expect(m.atMark).toBe(false);
    expect(volumeAt(m, 98)).toBe(98.4);
    expect(fmtVol(volumeAt(m, 98))).toBe("98.4");
    expect(volumeAt(m, 50)).toBe(50);
  });

  it("โมลมากจนเกินจำนวนจุดสูงสุด: เพิ่มโมลต่อจุดเป็นเท่าตัว ผลคูณยังตรงโมลจริง", () => {
    const m = model(played(3, 60, 40)); // 60 mL × 0.4001 = 0.024 mol → 96 จุดที่ 0.00025
    expect(m.dots).toBeLessThanOrEqual(MAX_DOTS);
    expect(m.perDotMol).toBe(0.0005);
    expect(m.dots * m.perDotMol).toBeCloseTo(m.soluteMol, 3);
  });

  it("แสดงไม่ได้: ยังไม่จบ / เกินขีด / ไม่มีสารเข้มข้น / ด่าน 1-2", () => {
    expect(buildXrayModel(played(3, 10, 90, { finish: false }))).toBeNull();
    const over = played(3, 10, 91); // เกิน 0.1 mL → ทำใหม่ status redo
    expect(over.status).toBe("redo");
    expect(buildXrayModel(over)).toBeNull();
    const noSolute = finishAttempt(recordActions(createAttempt(session, 3, 1, 0), [{ type: "select-vessel", vessel: "volumetric-100" }, { type: "add-water", volumeMl: 100 }], 1), 2);
    expect(noSolute.status).toBe("completed");
    expect(buildXrayModel(noSolute)).toBeNull();
    for (const m of [1, 2] as MissionId[]) expect(buildXrayModel({ ...played(3, 10, 90), mission: m })).toBeNull();
  });

  it("เลือกครั้งที่จบมีผลล่าสุดของด่าน (เหมือนหน้าผล) ไม่นับครั้งที่ค้าง", () => {
    const a1 = played(3, 10, 90, { no: 1 });
    const a2 = played(3, 11.4, 88.6, { no: 2 });
    const open = played(3, 5, 95, { no: 3, finish: false });
    expect(open.inProgress).toBe(true);
    const picked = pickXrayModel([a1, a2, open], 3);
    expect(picked?.attemptNo).toBe(2);
    expect(picked?.dots).toBe(18);
    expect(pickXrayModel([open], 3)).toBeNull();
    expect(Object.keys(pickXrayModels([a1, played(4, 6, 94)])).sort()).toEqual(["3", "4"]);
  });

  it("อ่านอย่างเดียว: ไม่แก้ครั้งที่ทำ (แช่แข็งแล้วเรียกได้) และคะแนนของครั้งนั้นไม่เปลี่ยน", () => {
    const a = played(4, 6, 94, { split: true });
    const before = JSON.stringify(a);
    const scoreBefore = JSON.stringify(scoreAttempt({ mission: 4, calc: a.calc, actions: a.actions, seed: a.seed }).result);
    Object.freeze(a.actions);
    for (const x of a.actions) Object.freeze(x);
    Object.freeze(a);
    buildXrayModel(a);
    pickXrayModels([a]);
    expect(JSON.stringify(a)).toBe(before);
    expect(JSON.stringify(scoreAttempt({ mission: 4, calc: a.calc, actions: a.actions, seed: a.seed }).result)).toBe(scoreBefore);
  });
});

/** ตัวสุ่ม/สูตรวางจุดคัดจาก design/r2-full/student/10-xray.html ตรง ๆ (สำเนาอิสระจากโค้ดจริง เพื่อยืนยันว่าตรงภาพที่อนุมัติ) */
function designDots(m: 3 | 4) {
  let seed = m === 3 ? 7 : 11;
  const r = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const n = m === 3 ? 16 : 12;
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const u = 0.07 + r() * 0.86;
    let v: number;
    if (m === 4) v = i < 9 ? 0.05 + r() * 0.64 : 0.8 + r() * 0.14;
    else v = 0.07 + r() * 0.86;
    out.push([u, v]);
  }
  return out;
}

describe("Molecular X-Ray — ตำแหน่งจุดตรงภาพที่อนุมัติ", () => {
  it("ด่าน 3 (16 จุด) ตรงแบบทุกจุด", () => {
    const mine = dotLayout(3, 16, 0, 0).map((d) => [d.u, d.v]);
    expect(mine).toEqual(designDots(3));
  });
  it("ด่าน 4 (12 จุด, 9 จุดในส่วนแบ่งใช้, สัดส่วน 0.75) ตรงแบบทุกจุด", () => {
    const mine = dotLayout(4, 12, 9, 0.75).map((d) => [d.u, d.v]);
    for (let i = 0; i < 12; i++) {
      expect(mine[i][0]).toBeCloseTo(designDots(4)[i][0], 12);
      expect(mine[i][1]).toBeCloseTo(designDots(4)[i][1], 12);
    }
  });
  it("ส่วนแบ่งใช้อยู่ใต้เส้นแบ่ง ส่วนที่เหลืออยู่เหนือเส้นแบ่งเสมอ (ทุกจำนวนจุด)", () => {
    for (const n of [4, 9, 15, 30]) {
      const inPart = Math.round(n * 0.75);
      const d = dotLayout(4, n, inPart, 0.75);
      d.forEach((p, i) => (i < inPart ? expect(p.v).toBeLessThan(0.75) : expect(p.v).toBeGreaterThan(0.75)));
      expect(d.every((p) => p.u > 0 && p.u < 1 && p.v > 0 && p.v < 1)).toBe(true);
    }
  });
});

describe("Molecular X-Ray — รูปแบบตัวเลข", () => {
  it("ปริมาตร/ความเข้มข้น/โมลตามแบบ", () => {
    expect(fmtVol(10.02)).toBe("10");
    expect(fmtVol(98.4)).toBe("98.4");
    expect(["0.4009", "0.10", "0.04009", "0.003", "0.05"].map((s) => fmtConc(Number(s)))).toEqual(["0.40", "0.10", "0.040", "0.0030", "0.050"]);
    expect(molParts(0.004009).text).toBe("0.0040");
    expect(molParts(3.02e-4).text).toBe("3 × 10⁻⁴");
    expect(molParts(3.7e-4).sci).toEqual({ mant: "3.7", exp: -4 });
    expect(perDotParts(0.00025).text).toBe("0.00025");
    expect(perDotParts(2.5e-5).text).toBe("2.5 × 10⁻⁵");
    expect(perDotParts(0.0005).text).toBe("0.0005");
  });
  it("ค่าคงที่ต่อด่านตรงแบบ (1 จุด = 0.00025 mol / 2.5 × 10⁻⁵ mol)", () => {
    expect(XRAY_CONFIG[3].perDotMol).toBe(0.00025);
    expect(XRAY_CONFIG[4].perDotMol).toBe(2.5e-5);
  });
});

describe("ธง Molecular X-Ray", () => {
  it("ค่าเริ่มต้นปิด (ไม่ตั้ง NEXT_PUBLIC_FEATURE_XRAY) และเป็น boolean ตรง ๆ", () => {
    if (process.env.NEXT_PUBLIC_FEATURE_XRAY === undefined) expect(FEATURE_FLAGS.xray).toBe(false);
    expect(typeof FEATURE_FLAGS.xray).toBe("boolean");
  });
});

// ───────── หน้าต่าง (แสดงผลล้วน) ─────────
function view(over: Partial<XrayViewProps> & Pick<XrayViewProps, "mission" | "slider">, models?: XrayViewProps["models"]): string {
  const m3 = model(played(3, 10, 90));
  const m4 = model(played(4, 6, 94, { split: true }));
  return renderToStaticMarkup(
    createElement(XrayView, { models: models ?? { 3: m3, 4: m4 }, split: false, onMission: () => {}, onSlider: () => {}, onSplit: () => {}, onClose: () => {}, ...over }),
  );
}
const dotCount = (h: string) => (h.match(/data-xr-dot/g) ?? []).length;
const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");

describe("Molecular X-Ray — 5 สถานะตามแบบ", () => {
  it("สถานะ 1 ด่าน 3 ก่อนเติมน้ำ 10 mL: 16 จุด = 0.0040 mol · 0.40 mol/L", () => {
    const h = view({ mission: 3, slider: 10 });
    expect(dotCount(h)).toBe(16);
    const t = plain(h);
    expect(t).toContain("Molecular X-Ray");
    expect(t).toContain("มองเข้าไปในสารละลาย");
    expect(t).toContain("ปริมาตร 10 mL NaCl");
    expect(t).toContain("16 จุด = 0.0040 mol");
    expect(t).toContain("ความเข้มข้นตอนนี้ (mol/L)0.40");
    expect(t).toContain("10 mL (ก่อนเติมน้ำ)");
    expect(t).toContain("100 mL (ถึงขีด)");
    expect(t).toContain("ภาพแทนความคิด: 1 จุด = 0.00025 mol ไม่ใช่โมเลกุลจริง");
    expect(h).toContain('aria-label="ภาพตัดขวางสารละลาย 10 mL มีตัวละลาย 16 จุด"');
    expect(h).toContain("--bw:79px"); // 250 × √(10/100)
    expect(h).not.toContain("data-xr-split");
  });
  it("สถานะ 2 ด่าน 3 เติมน้ำกลางทาง 40 mL: จุดเท่าเดิม 16 ความเข้มข้น 0.10", () => {
    const h = view({ mission: 3, slider: 40 });
    expect(dotCount(h)).toBe(16);
    const t = plain(h);
    expect(t).toContain("ปริมาตร 40 mL NaCl");
    expect(t).toContain("16 จุด = 0.0040 mol");
    expect(t).toContain("ความเข้มข้นตอนนี้ (mol/L)0.10");
    expect(h).toContain("--bw:158px");
    expect(h).toContain('aria-valuetext="40 มิลลิลิตร"');
  });
  it("สถานะ 3 ด่าน 3 ปรับถึงขีด 100 mL: 16 จุดเท่าเดิม ความเข้มข้น 0.040", () => {
    const h = view({ mission: 3, slider: 100 });
    expect(dotCount(h)).toBe(16);
    expect(plain(h)).toContain("ความเข้มข้นตอนนี้ (mol/L)0.040");
    expect(h).toContain("--bw:250px");
  });
  it("สถานะ 4 ด่าน 4 ถึง 100 mL: KMnO₄ 12 จุดสีม่วง = 3 × 10⁻⁴ mol · 0.0030 · มีปุ่มแบ่งใช้ 75 mL", () => {
    const h = view({ mission: 4, slider: 100 });
    expect(dotCount(h)).toBe(12);
    expect(h).toContain("xr-dot perm");
    expect(h).toContain("KMnO<sub>4</sub>");
    const t = plain(h);
    expect(t).toContain("12 จุด = 3 × 10−4 mol");
    expect(t).toContain("ความเข้มข้นตอนนี้ (mol/L)0.0030");
    expect(t).toContain("1 จุด = 2.5 × 10−5 mol");
    expect(t).toContain("6 mL (ก่อนเติมน้ำ)");
    expect(h).toContain("data-xr-split");
    expect(t).toContain("แบ่งใช้ 75 mL");
  });
  it("สถานะ 4 ที่ 6 mL: 0.050 mol/L (ปุ่มแบ่งใช้ไม่ขึ้นก่อนถึงขีด)", () => {
    const h = view({ mission: 4, slider: 6 });
    expect(plain(h)).toContain("ความเข้มข้นตอนนี้ (mol/L)0.050");
    expect(h).not.toContain("data-xr-split");
  });
  it("สถานะ 5 ด่าน 4 แบ่งใช้ 75 mL: 9 จุดในส่วนที่แบ่งมา 3 จุดในส่วนที่เหลือ 25 mL ความเข้มข้นเท่ากัน 0.0030", () => {
    const h = view({ mission: 4, slider: 100, split: true });
    const t = plain(h);
    expect(t).toContain("ปริมาตร 100 mL KMnO4 (แบ่งใช้ 75 mL)");
    expect(t).toContain("ส่วนที่แบ่งใช้ 75 mL9 จุด0.0030 mol/L");
    expect(t).toContain("ส่วนที่เหลือ 25 mL3 จุด0.0030 mol/L");
    expect(t).toContain("ดูทั้งขวด 100 mL");
    expect(h).toContain("border-top:2px dashed var(--ink)");
    expect(dotCount(h)).toBe(12);
  });
  it("จำนวนจุดและตัวเลขบนจอตามสถานะแล็บของผู้เล่นคนนั้น (ปิเปตต์ 11.4 mL → 18 จุด = 0.0046 mol)", () => {
    const m = model(played(3, 11.4, 88.6));
    const h = view({ mission: 3, slider: 100 }, { 3: m });
    expect(dotCount(h)).toBe(18);
    expect(plain(h)).toContain("18 จุด = 0.0046 mol");
    expect(h).toContain(`data-mol="${m.soluteMol}"`);
  });
  it("ด่านที่ยังไม่มีข้อมูล: ปุ่มด่านนั้นกดไม่ได้ + บอกเหตุผล", () => {
    const h = view({ mission: 3, slider: 100 }, { 3: model(played(3, 10, 90)) });
    expect(h).toMatch(/<button[^>]*disabled[^>]*data-testid="xray-tab-4"/);
    expect(plain(h)).toContain("ด่าน 4 จะดูได้หลังทำด่านนั้นจบ");
  });
  it("ปลายแถบไม่ใช่ขีด: เขียนว่าปริมาตรสุดท้ายของเธอ ไม่เขียนว่าถึงขีด", () => {
    const m = model(played(3, 10, 88.4));
    const t = plain(view({ mission: 3, slider: m.sliderMax }, { 3: m }));
    expect(t).toContain("98.4 mL (ปริมาตรสุดท้ายของเธอ)");
    expect(t).not.toContain("ถึงขีด");
  });
  it("splitFraction ตรงปริมาตรจริง", () => {
    expect(splitFraction(model(played(4, 6, 94)))).toBe(0.75);
    expect(splitFraction(model(played(3, 10, 90)))).toBe(0);
  });
});

describe("แถวเปิด X-Ray ในเฉลย (slot)", () => {
  const mine = [{ axis: "การคำนวณ", text: "x" }];
  const slot = createElement("span", { "data-testid": "xray-slot" });
  const html = (m: MissionId, x?: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(AnswerContent, { doc: answerDocOf(m), mine, xray: x }));
  it("แทรกเฉพาะด่าน 3 และ 4 เมื่อผู้เรียกส่งมา ไม่ส่ง = ไม่มี", () => {
    for (const m of [1, 2, 3, 4] as MissionId[]) {
      expect(html(m)).not.toContain("xray-slot");
      expect(html(m, slot).includes("xray-slot")).toBe(m === 3 || m === 4);
    }
  });
  it("ด่าน 3 แทรกในหัวข้อ 'ทำไมความเข้มข้นลดลง' ด่าน 4 แทรกต่อท้าย 'วิธีเตรียม' (ตามแบบ)", () => {
    const h3 = html(3, slot);
    expect(h3.indexOf("ทำไมความเข้มข้นลดลง")).toBeLessThan(h3.indexOf("xray-slot"));
    expect(h3.indexOf("xray-slot")).toBeLessThan(h3.indexOf("วิธีปฏิบัติ"));
    const h4 = html(4, slot);
    expect(h4.indexOf("อีกวิธี M")).toBeLessThan(h4.indexOf("xray-slot"));
    expect(h4.indexOf("xray-slot")).toBeLessThan(h4.indexOf("answers-note"));
  });
});

