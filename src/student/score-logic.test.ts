import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { MISSION_IDS, SCORE_TABLE, toErrorRecord } from "@/core";
import type { AttemptResult, ErrorCode, HintLevels, HintOpenRecord, MissionId, ScoreRow } from "@/core";
import type { StoredAttempt } from "@/store";
import { SCORE_ROW_NAMES, scoreRowName } from "@/content/score-row-names";
import { mineRows } from "./answers-logic";
import { buildAnswerHintBox, buildResultHintPanel, buildScoreCard, firstAttemptHintNotes, fmtPts, minus, rowDomain } from "./score-logic";

/** แถวคะแนนของด่านจากตารางจริง: ได้เต็มทุกข้อ ยกเว้นที่ระบุ (awarded ต่อ id) */
function breakdown(mission: MissionId, awarded: Record<string, number> = {}): ScoreRow[] {
  return SCORE_TABLE[mission].map((r) => ({ id: r.id, part: r.part, maxPoints: r.points, awarded: awarded[r.id] ?? r.points, codes: [] }));
}
function resultOf(mission: MissionId, awarded: Record<string, number> = {}, codes: ErrorCode[] = []): AttemptResult {
  const rows = breakdown(mission, awarded);
  const sum = (part: ScoreRow["part"]) => rows.filter((r) => r.part === part).reduce((n, r) => n + r.awarded, 0);
  return {
    cognitive: sum("cognitive"),
    procedural: sum("procedural"),
    accuracyPct: 99.5,
    errors: codes.map(toErrorRecord),
    concentrationMolL: null,
    finalVolumeMl: null,
    soluteMol: null,
    ownCalcValue: null,
    measuredValue: null,
    breakdown: rows,
  };
}
function attempt(mission: MissionId, no: number, over: { awarded?: Record<string, number>; levels?: HintLevels; codes?: ErrorCode[]; acc?: number } = {}): StoredAttempt {
  const result = resultOf(mission, over.awarded, over.codes);
  if (over.acc !== undefined) result.accuracyPct = over.acc;
  return {
    id: `a${mission}-${no}`,
    roomId: "r",
    player: { classroom: "ม.4/2", studentNumber: 14 },
    mission,
    attemptNo: no,
    seed: "s",
    calc: null,
    actions: [],
    startedAtMs: 0,
    endedAtMs: 1,
    durationSec: 60,
    status: "completed",
    result,
    inProgress: false,
    ...(over.levels ? { hintLevels: over.levels } : {}),
  };
}
const open = (mission: MissionId, rowId: string, level: 1 | 2 | 3, attemptNo: number): HintOpenRecord => ({ mission, rowId, level, attemptNo, atMs: 0 });

describe("รูปแบบตัวเลข (ใช้แสดงเท่านั้น)", () => {
  it("fmtPts ตัดศูนย์ท้าย ไม่เกิน 2 ตำแหน่ง · minus ใช้เครื่องหมายลบจริง", () => {
    expect([fmtPts(100), fmtPts(93.5), fmtPts(10.2), fmtPts(14.875), fmtPts(0)]).toEqual(["100", "93.5", "10.2", "14.88", "0"]);
    expect(minus(6)).toBe("\u22126");
  });
});

describe("ชื่อข้อ 33 ข้อ (หน้าผล/เฉลย)", () => {
  it("ครบทุกแถวของ SCORE_TABLE ไม่มีชื่อเกิน และชื่อไม่ใช่ id", () => {
    const ids = MISSION_IDS.flatMap((m) => SCORE_TABLE[m].map((r) => r.id));
    expect(ids).toHaveLength(33);
    expect(Object.keys(SCORE_ROW_NAMES).sort()).toEqual([...ids].sort());
    for (const id of ids) expect(scoreRowName(id)).not.toBe(id);
  });
  it("ชื่อคือข้อความจากตารางใน docs/SCORING.md (ตรวจ 10 ตัวอักษรแรก)", () => {
    const md = path.resolve(__dirname, "../../../docs/SCORING.md");
    if (!existsSync(md)) return;
    const text = readFileSync(md, "utf8").replace(/\s+/g, "");
    for (const [id, name] of Object.entries(SCORE_ROW_NAMES)) expect(text.includes(name.replace(/\s+/g, "").slice(0, 10)), `${id}: ${name}`).toBe(true);
  });
  it("ด้านของข้อ: P-NOSPLIT อยู่ฝั่งขั้นตอนปฏิบัติ · E-NO75 อุปกรณ์ · C-REASON การคำนวณ", () => {
    expect(rowDomain(4, "s4.split")).toBe("procedural");
    expect(rowDomain(4, "s4.vessel")).toBe("equipment");
    expect(rowDomain(1, "s1.reason")).toBe("calculation");
    expect(rowDomain(3, "s3.equipment")).toBe("equipment");
  });
});

describe("การ์ดคะแนนด่านและแผงคำใบ้ที่ใช้ — ตัวอย่างตามแบบ 03-result", () => {
  it("สถานะ 1: ด่าน 2 เปิดระดับ 3 ของ P-RINSE-B → 97 (100 + 94) ก่อนหัก 100 เหลือ 6 จาก 12", () => {
    const a = attempt(2, 1, { levels: { "s2.rinseBeaker": 3 } });
    expect(buildScoreCard(a)).toEqual({
      score: "97",
      cognitive: "100",
      procedural: "94",
      cognitiveBefore: null,
      proceduralBefore: "ก่อนหัก 100",
      formula: "คะแนนด่าน = (100 + 94) ÷ 2 หลังหักคำใบ้",
      noHint: "ถ้าไม่เปิดคำใบ้เลย ด่านนี้ได้ 100",
      hinted: true,
    });
    const p = buildResultHintPanel(a, [open(2, "s2.rinseBeaker", 3, 1)]);
    expect(p).toMatchObject({ title: "คำใบ้ที่ใช้ในด่านนี้ 1 ข้อ", total: "\u22126", hiddenNote: null, carriedNote: null, none: null, count: 1 });
    expect(p.rows).toEqual([{ rowId: "s2.rinseBeaker", name: "ชะบีกเกอร์ด้วยน้ำกลั่นแล้วเทลงขวด", level: "เปิดถึงระดับ 3 บอกเกือบครบ หัก 50%", cut: "\u22126", remain: "เหลือ 6 จาก 12" }]);
  });

  it("สถานะ 2: ไม่เปิดคำใบ้ → 100 ไม่มีบรรทัด 'ถ้าไม่เปิดคำใบ้เลย' และ 'ก่อนหัก'", () => {
    const a = attempt(2, 1);
    const c = buildScoreCard(a);
    expect(c).toMatchObject({ score: "100", cognitive: "100", procedural: "100", cognitiveBefore: null, proceduralBefore: null, noHint: null, hinted: false, formula: "คะแนนด่าน = (100 + 100) ÷ 2 หลังหักคำใบ้" });
    expect(buildResultHintPanel(a, [])).toMatchObject({ title: "คำใบ้ที่ใช้ในด่านนี้", rows: [], none: "ไม่ได้เปิดคำใบ้ ไม่มีคะแนนถูกหัก", count: 0, total: null });
  });

  it("สถานะ 3: ครั้งที่ 2 คำใบ้ที่เปิดไว้ครั้งที่ 1 ติดมา → ถูกหักเท่าเดิม พร้อมข้อความติดมา", () => {
    const a = attempt(2, 2, { levels: { "s2.rinseBeaker": 3 } });
    const p = buildResultHintPanel(a, [open(2, "s2.rinseBeaker", 1, 1), open(2, "s2.rinseBeaker", 2, 1), open(2, "s2.rinseBeaker", 3, 1)]);
    expect(buildScoreCard(a).score).toBe("97");
    expect(p.carriedNote).toBe("คำใบ้นี้เปิดไว้ในครั้งที่ 1 ติดมาในครั้งที่ 2 ทำถูกทุกข้อก็ยังถูกหักเท่าเดิม อันดับใช้ครั้งที่ได้คะแนนด่านสูงสุด");
    // เปิดในครั้งนี้เอง = ไม่ใช่ติดมา
    expect(buildResultHintPanel(attempt(2, 2, { levels: { "s2.rinseBeaker": 3 } }), [open(2, "s2.rinseBeaker", 3, 2)]).carriedNote).toBeNull();
  });

  it("สถานะ 4: ด่าน 4 เปิด 2 ข้อ → −9 และ −3 รวม −12 · คะแนนด่าน 94 (88 + 100)", () => {
    const a = attempt(4, 1, { levels: { "s4.vessel": 2, "s4.split": 1 } });
    const c = buildScoreCard(a);
    expect([c.score, c.cognitive, c.cognitiveBefore, c.procedural, c.proceduralBefore, c.noHint]).toEqual(["94", "88", "ก่อนหัก 100", "100", null, "ถ้าไม่เปิดคำใบ้เลย ด่านนี้ได้ 100"]);
    const p = buildResultHintPanel(a, []);
    expect(p.title).toBe("คำใบ้ที่ใช้ในด่านนี้ 2 ข้อ");
    expect(p.rows.map((r) => [r.name, r.level, r.cut, r.remain])).toEqual([
      ["ตัดสินใจเตรียม 100 mL ในขวดกำหนดปริมาตร 100 mL", "เปิดถึงระดับ 2 ชี้ส่วนที่ควรดู หัก 30%", "\u22129", "เหลือ 21 จาก 30"],
      ["แบ่งสารละลายออกมาใช้ 75 mL หลังเตรียมเสร็จ", "เปิดถึงระดับ 1 ทวนหลักการ หัก 15%", "\u22123", "เหลือ 17 จาก 20"],
    ]);
    expect(p.total).toBe("\u221212");
  });

  it("สถานะ 5: ข้อที่เปิดแล้วยังได้ 0 ไม่ถูกเรียกชื่อ (H-08) · นับรวมเป็นประโยคเดียว · คะแนนด่าน 93.5 (97 + 90)", () => {
    const a = attempt(3, 1, { levels: { "s3.equipment": 1, "s3.swirl": 1 }, awarded: { "s3.swirl": 0 }, codes: ["P-SWIRL"] });
    const c = buildScoreCard(a);
    expect([c.score, c.cognitive, c.cognitiveBefore, c.procedural, c.proceduralBefore, c.noHint]).toEqual(["93.5", "97", "ก่อนหัก 100", "90", null, "ถ้าไม่เปิดคำใบ้เลย ด่านนี้ได้ 95"]);
    const p = buildResultHintPanel(a, []);
    expect(p.title).toBe("คำใบ้ที่ใช้ในด่านนี้ 2 ข้อ");
    expect(p.rows.map((r) => r.name)).toEqual(["เลือกปิเปตต์ 10 mL และขวดกำหนดปริมาตร 100 mL"]);
    expect(p.hiddenNote).toBe("คำใบ้อีก 1 ข้อที่เปิดไว้ ข้อนั้นยังไม่ได้คะแนน จึงไม่มีคะแนนให้หัก เฉลยเต็มเปิดเมื่อครูปิดด่าน");
    expect(p.total).toBe("\u22123");
    // ชื่อข้อที่ยังได้ 0 ต้องไม่รั่วในข้อความใดของแผง
    expect(JSON.stringify(p)).not.toContain("หมุนวน");
  });

  it("เปิดทุกข้อแล้วได้ 0 หมด: ไม่มีข้อที่เรียกชื่อ ไม่มีผลรวม ข้อความไม่ใช้ 'อีก' และใช้ 'ข้อเหล่านั้น'", () => {
    const a = attempt(3, 1, { levels: { "s3.swirl": 1, "s3.transfer": 2 }, awarded: { "s3.swirl": 0, "s3.transfer": 0 } });
    const p = buildResultHintPanel(a, []);
    expect(p.rows).toEqual([]);
    expect(p.total).toBeNull();
    expect(p.hiddenNote).toBe("คำใบ้ 2 ข้อที่เปิดไว้ ข้อเหล่านั้นยังไม่ได้คะแนน จึงไม่มีคะแนนให้หัก เฉลยเต็มเปิดเมื่อครูปิดด่าน");
    expect(buildScoreCard(a).score).toBe("90");
  });

  it("สถานะ 6: ด่าน 1 เปิดระดับ 1 ของ P-READ → −15 เหลือ 85 จาก 100 · 92.5", () => {
    const a = attempt(1, 1, { levels: { "s1.read": 1 } });
    expect(buildScoreCard(a)).toMatchObject({ score: "92.5", cognitive: "100", procedural: "85", proceduralBefore: "ก่อนหัก 100", formula: "คะแนนด่าน = (100 + 85) ÷ 2 หลังหักคำใบ้" });
    expect(buildResultHintPanel(a, []).rows[0]).toMatchObject({ name: "อ่านระดับที่ท้องน้ำ", cut: "\u221215", remain: "เหลือ 85 จาก 100" });
  });

  it("ข้อที่ได้ครึ่งคะแนน (ชั่ง 10 จาก 20) เปิดระดับ 1: หัก 1.5 เหลือ 8.5 จาก 20 (ทศนิยมไม่ปัดเป็นจำนวนเต็ม)", () => {
    const a = attempt(2, 1, { levels: { "s2.weigh": 1 }, awarded: { "s2.weigh": 10 } });
    const p = buildResultHintPanel(a, []);
    expect(p.rows[0]).toMatchObject({ cut: "\u22121.5", remain: "เหลือ 8.5 จาก 20" });
    expect(buildScoreCard(a).procedural).toBe("88.5");
  });
});

describe("กล่อง 'คำใบ้ที่เธอเปิดในด่านนี้' ในเฉลย (05-answers)", () => {
  it("สถานะ 3: ข้อทำถูก −3 เหลือ 17 จาก 20 · ข้อที่ยังได้ 0 บอกชื่อได้ (เฉลยเปิดแล้ว) · ท้ายกล่องมีคะแนนด่านก่อน/หลังหัก", () => {
    const a = attempt(3, 1, { levels: { "s3.equipment": 1, "s3.swirl": 1 }, awarded: { "s3.swirl": 0 }, codes: ["P-SWIRL"] });
    const box = buildAnswerHintBox(3, [a], [open(3, "s3.equipment", 1, 1), open(3, "s3.swirl", 1, 1)])!;
    expect(box.count).toBe(2);
    expect(box.rows).toEqual([
      { rowId: "s3.equipment", name: "เลือกปิเปตต์ 10 mL และขวดกำหนดปริมาตร 100 mL", level: "เปิดถึงระดับ 1 ทวนหลักการ หัก 15% ทำถูก หลังเปิดคำใบ้", cut: "\u22123", remain: "เหลือ 17 จาก 20" },
      { rowId: "s3.swirl", name: "หมุนวนขวดก่อนปรับปริมาตร", level: "เปิดถึงระดับ 1 ทวนหลักการ หัก 15% ข้อนี้ยังไม่ได้คะแนน จึงไม่มีคะแนนให้หัก", cut: "0", remain: "ข้อนี้ยังได้ 0" },
    ]);
    expect([box.sumLabel, box.sumValue]).toEqual(["คะแนนข้อที่ถูกหักรวม", "\u22123"]);
    expect(box.footer).toBe("คะแนนด่านหลังหักคำใบ้ 93.5 จาก 100 (ถ้าไม่เปิดคำใบ้เลย 95) คำใบ้หักเฉพาะคะแนนที่ใช้จัดอันดับ");
  });

  it("สถานะ 1: ไม่เปิดคำใบ้ → บอกตรง ๆ พร้อมคะแนนด่าน 100 จาก 100", () => {
    const box = buildAnswerHintBox(1, [attempt(1, 1)], [])!;
    expect(box).toMatchObject({ count: 0, rows: [], none: "ไม่ได้เปิดคำใบ้ในด่านนี้ ไม่มีคะแนนถูกหัก", sumLabel: "คะแนนด่าน", sumValue: "100 จาก 100", footer: null });
  });

  it("ด่านที่ไม่มีครั้งที่ทำและไม่เคยเปิดคำใบ้ → ไม่มีกล่อง (ไม่แต่งตัวเลข)", () => {
    expect(buildAnswerHintBox(2, [], [])).toBeNull();
  });

  it("ใช้ครั้งที่ดีที่สุด: คำใบ้ที่เปิดหลังครั้งที่ดีที่สุดแสดงว่าไม่ถูกหักจากคะแนนด่านนี้ · ไม่หักซ้ำ", () => {
    const best = attempt(2, 1); // 100 ไม่เปิดคำใบ้
    const worse = attempt(2, 2, { levels: { "s2.rinseBeaker": 2 } }); // 97.x
    const box = buildAnswerHintBox(2, [best, worse], [open(2, "s2.rinseBeaker", 1, 2), open(2, "s2.rinseBeaker", 2, 2)])!;
    expect(box.count).toBe(1);
    expect(box.rows[0]).toMatchObject({ cut: "0", remain: "ไม่ถูกหัก" });
    expect(box.rows[0].level).toContain("เปิดหลังครั้งที่ดีที่สุด จึงไม่ถูกหักจากคะแนนด่านนี้");
    expect(box.sumValue).toBe("\u22120");
    expect(box.footer).toContain("หลังหักคำใบ้ 100 จาก 100");
  });

  it("ข้อที่ได้ครึ่งคะแนนแล้วเปิดคำใบ้: แถวเฉลยเขียน 'ทำได้บางส่วน' ไม่ใช่ 'ทำถูก' · หัก 1.5 เหลือ 8.5 จาก 20", () => {
    const a = attempt(2, 1, { levels: { "s2.weigh": 1 }, awarded: { "s2.weigh": 10 } });
    const box = buildAnswerHintBox(2, [a], [open(2, "s2.weigh", 1, 1)])!;
    expect(box.rows[0].level).toContain("ทำได้บางส่วน หลังเปิดคำใบ้");
    expect(box.rows[0].level).not.toContain("ทำถูก");
    expect(box.rows[0]).toMatchObject({ cut: "\u22121.5", remain: "เหลือ 8.5 จาก 20" });
  });

  it("เปิดคำใบ้แต่ไม่มีครั้งที่จบมีผล → แสดงรายการ ไม่มีตัวเลขหัก", () => {
    const box = buildAnswerHintBox(3, [], [open(3, "s3.swirl", 2, 1)])!;
    expect(box).toMatchObject({ count: 1, none: "ด่านนี้ยังไม่มีผลที่นับคะแนน จึงไม่มีคะแนนให้หัก", sumValue: null, footer: null });
    expect(box.rows[0]).toMatchObject({ name: "หมุนวนขวดก่อนปรับปริมาตร", level: "เปิดถึงระดับ 2 ชี้ส่วนที่ควรดู หัก 30%", cut: "0" });
  });
});

describe("กล่อง 'สิ่งที่พบในครั้งแรกของเธอ' บอกระดับคำใบ้เป็นตัวหนังสือ", () => {
  it("ด่าน 3 ครั้งแรก: อุปกรณ์ทำถูกหลังคำใบ้ระดับ 1 · หมุนวนเปิดแล้วแต่ยังไม่ได้ทำ", () => {
    const a = attempt(3, 1, { levels: { "s3.equipment": 1, "s3.swirl": 1 }, awarded: { "s3.swirl": 0 }, codes: ["P-SWIRL"] });
    const rows = mineRows(3, [a]);
    expect(rows.find((r) => r.axis === "อุปกรณ์")!.text).toBe("เลือกปิเปตต์ 10 mL และขวดกำหนดปริมาตร 100 mL ทำถูก หลังเปิดคำใบ้ระดับ 1 ข้ออื่นทำถูกเอง");
    expect(rows.find((r) => r.axis === "ขั้นตอนปฏิบัติ")!.text).toBe("ไม่หมุนวนขวดก่อนปรับปริมาตร (เปิดคำใบ้ระดับ 1 แล้วแต่ยังไม่ได้ทำ)");
    expect(rows.find((r) => r.axis === "การคำนวณ")!.text).toBe("ไม่พบข้อผิดพลาดในด้านนี้");
  });
  it("ตัดสินจากครั้งแรกของด่านเท่านั้น: เปิดคำใบ้ครั้งที่ 2 ไม่ปรากฏในกล่องของครั้งแรก", () => {
    const first = attempt(2, 1, { codes: ["P-RINSE-B"], awarded: { "s2.rinseBeaker": 0 } });
    const second = attempt(2, 2, { levels: { "s2.rinseBeaker": 3 } });
    const rows = mineRows(2, [first, second]);
    expect(rows.map((r) => r.text).join("|")).not.toContain("คำใบ้");
    expect(rows.find((r) => r.axis === "ขั้นตอนปฏิบัติ")!.text).toBe("ไม่ชะบีกเกอร์ด้วยน้ำกลั่นแล้วเทลงขวด");
  });
  it("ครั้งแรกไม่เปิดคำใบ้ → ข้อความเดิมของ R2 ไม่เปลี่ยน", () => {
    expect(mineRows(2, [attempt(2, 1)]).map((r) => r.text)).toEqual(["ไม่พบข้อผิดพลาดในด้านนี้", "ไม่พบข้อผิดพลาดในด้านนี้", "ไม่พบข้อผิดพลาดในด้านนี้"]);
  });
  it("ด่าน 2: ถูกหลังระดับ 3 ในด้านขั้นตอนปฏิบัติ (แบบสถานะ 2) · ด่าน 1 ที่ถูกด้านการคำนวณหลังคำใบ้ต้องไม่ถูกซ่อนแถว", () => {
    const m2 = mineRows(2, [attempt(2, 1, { levels: { "s2.rinseBeaker": 3 } })]);
    expect(m2.find((r) => r.axis === "ขั้นตอนปฏิบัติ")!.text).toBe("ชะบีกเกอร์ด้วยน้ำกลั่นแล้วเทลงขวด ทำถูก หลังเปิดคำใบ้ระดับ 3 ข้ออื่นทำถูกเอง");
    const m1 = mineRows(1, [attempt(1, 1, { levels: { "s1.reason": 2 } })]);
    expect(m1.find((r) => r.axis === "การคำนวณ")!.text).toContain("เลือกเหตุผลถูก ทำถูก หลังเปิดคำใบ้ระดับ 2");
  });
  it("ข้อที่ได้ครึ่งคะแนนหลังเปิดคำใบ้ → ไม่เรียกว่าทำถูก", () => {
    const n = firstAttemptHintNotes(2, attempt(2, 1, { levels: { "s2.weigh": 1 }, awarded: { "s2.weigh": 10 } }));
    expect(n.correct.procedural).toEqual([]);
    expect(n.pending[0].note).toBe("(เปิดคำใบ้ระดับ 1 แล้วแต่ยังทำได้ไม่เต็ม)");
  });
});
