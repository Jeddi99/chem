import { describe, expect, it } from "vitest";
import {
  HINT_LEVEL_LIST,
  HINT_ROW_IDS,
  HINT_ROW_TOTAL,
  applyHints,
  canOpenHintLevel,
  firstOpenedAttemptNo,
  formatMissionScore,
  hintCount,
  hintDeductPct,
  hintLevelOf,
  hintLevelsAt,
  hintLevelsForAttempt,
  hintMultiplier,
  isHintRowId,
  missionScoreOf,
  nextHintLevel,
  sanitizeHintLevels,
  withHintLevel,
  type HintOpenRecord,
} from "./hints";
import { lackingRowIds, pickHintRowId } from "./hints-pick";
import { bestAttempt, rankMission, rankOverall } from "./ranking";
import { HINT, MISSION_SCORE, SCORE_TABLE } from "./scoring-config";
import { scoreAttempt } from "./scoring";
import { calc2, calc34, dilActions, fakeAttempt, perfectRun, realAttempt, refChain, s1Actions, s2Actions } from "./test-helpers";
import { MISSION_IDS, type HintLevel, type HintLevels, type MissionId } from "./types";

const result = (mission: MissionId, run: { calc?: ReturnType<typeof calc2> | null; actions?: ReturnType<typeof s2Actions> } = {}) => {
  const a = realAttempt({ no: 1, mission, ...run });
  if (!a.result) throw new Error("ไม่มีผล");
  return a.result;
};

const LITERAL_MULT: Record<HintLevel, number> = { 1: 0.85, 2: 0.7, 3: 0.5 };

// ═════════════════════════════════════════════════════════════════════
describe("ค่าคงที่ ADR 0003 / SCORING ข้อ 10", () => {
  it("ตัวคูณ 0.85 / 0.70 / 0.50 และหัก 15 / 30 / 50% สอดคล้องกัน; ไม่เปิด × 1.00", () => {
    expect(HINT.multiplier).toEqual({ 1: 0.85, 2: 0.7, 3: 0.5 });
    expect(HINT.deductPct).toEqual({ 1: 15, 2: 30, 3: 50 });
    for (const l of HINT_LEVEL_LIST) expect(Math.round((1 - HINT.multiplier[l]) * 100), `ระดับ ${l}`).toBe(HINT.deductPct[l]);
    expect([hintMultiplier(0), hintMultiplier(undefined), hintMultiplier(null)]).toEqual([1, 1, 1]);
    expect([hintMultiplier(1), hintMultiplier(2), hintMultiplier(3)]).toEqual([0.85, 0.7, 0.5]);
    expect([hintDeductPct(0), hintDeductPct(1), hintDeductPct(2), hintDeductPct(3)]).toEqual([0, 15, 30, 50]);
  });

  it("คำใบ้ผูกกับข้อให้คะแนน 33 ข้อ (ด่าน 1/2/3/4 = 3/11/9/10) ตามลำดับใน SCORE_TABLE", () => {
    expect(HINT_ROW_TOTAL).toBe(33);
    expect(MISSION_IDS.map((m) => HINT_ROW_IDS[m].length)).toEqual([3, 11, 9, 10]);
    for (const m of MISSION_IDS) expect(HINT_ROW_IDS[m]).toEqual(SCORE_TABLE[m].map((r) => r.id));
    expect(isHintRowId(2, "s2.rinseBeaker")).toBe(true);
    expect(isHintRowId(3, "s2.rinseBeaker")).toBe(false);
    expect(isHintRowId(2, "P-RINSE-B")).toBe(false);
  });
});

// ═════════════════════════════════════════════════════════════════════
describe("คะแนนด่านหลังคูณ", () => {
  it("ตัวอย่างในการ์ด: ด่าน 2 เปิดระดับ 3 ของ P-RINSE-B (ชะบีกเกอร์) ได้ 6 จาก 12 · Procedural 94 · Cognitive 100 · คะแนนด่าน 97", () => {
    const r = result(2);
    expect([r.cognitive, r.procedural]).toEqual([100, 100]);
    const h = applyHints(r, { "s2.rinseBeaker": 3 });
    expect(h.rows).toEqual([
      { rowId: "s2.rinseBeaker", part: "procedural", level: 3, pct: 50, maxPoints: 12, earned: 12, remain: 6, deducted: 6 },
    ]);
    expect(h.proceduralRaw).toBe(100);
    expect(h.procedural).toBe(94);
    expect(h.cognitive).toBe(100);
    expect(h.missionScoreRaw).toBe(100);
    expect(h.missionScore).toBe(97);
    expect(h.deductedTotal).toBe(6);
    expect(formatMissionScore(h.missionScore)).toBe("97");
  });

  it("ผลก่อนคูณที่เก็บ (result.cognitive/procedural) ไม่ถูกแก้ — Excel เก็บค่าไม่คูณ", () => {
    const r = result(2);
    const before = JSON.stringify(r);
    applyHints(r, { "s2.rinseBeaker": 3, "s2.factors": 1 });
    expect(JSON.stringify(r)).toBe(before);
  });

  it("ตัวอย่าง SPEC R3 ทั้ง 4 ด่านของเลขที่ 14: 100 + 97 + 93.5 + 94 = 384.5 จาก 400 (คิดจากการเล่นจริงผ่านตัวให้คะแนน)", () => {
    // ด่าน 1 ไม่เปิดคำใบ้ = 100
    const m1 = realAttempt({ no: 14, mission: 1 });
    // ด่าน 2 เปิดระดับ 3 ของ P-RINSE-B = 97
    const m2 = realAttempt({ no: 14, mission: 2, hintLevels: { "s2.rinseBeaker": 3 } });
    // ด่าน 3 เปิดระดับ 1 ของ ข้ออุปกรณ์ (ทำถูก 20→17) และ P-SWIRL (ข้ามขั้นนี้ ได้ 0 อยู่แล้ว ไม่มีอะไรให้หัก) = (97 + 90) ÷ 2 = 93.5
    const m3 = realAttempt({ no: 14, mission: 3, actions: dilActions(3, { swirl: false }), hintLevels: { "s3.equipment": 1, "s3.swirl": 1 } });
    // ด่าน 4 เปิดระดับ 2 ของข้อตัดสินใจเตรียม 100 mL (30→21) และระดับ 1 ของข้อแบ่งใช้ 75 mL (20→17) = (88 + 100) ÷ 2 = 94
    const m4 = realAttempt({ no: 14, mission: 4, hintLevels: { "s4.vessel": 2, "s4.split": 1 } });
    expect([m1, m2, m3, m4].map((a) => missionScoreOf(a))).toEqual([100, 97, 93.5, 94]);
    const h3 = applyHints(m3.result!, m3.hintLevels);
    expect([h3.cognitive, h3.procedural]).toEqual([97, 90]);
    expect(h3.rows.map((x) => [x.rowId, x.earned, x.remain])).toEqual([["s3.equipment", 20, 17], ["s3.swirl", 0, 0]]);
    const h4 = applyHints(m4.result!, m4.hintLevels);
    expect([h4.cognitive, h4.procedural]).toEqual([88, 100]);
    expect(formatMissionScore(missionScoreOf(m3)!)).toBe("93.5");
    const overall = rankOverall([m1, m2, m3, m4]).entries[0];
    expect(overall.score).toBe(384.5);
    expect(overall.accuracyPct).toBeGreaterThan(399);
  });

  it("ทุกข้อ × ทุกระดับ (33 × 3): หักเฉพาะข้อนั้นตามตัวคูณ ที่ส่วน Cognitive/Procedural ของข้อนั้น ข้ออื่นเต็ม", () => {
    for (const m of MISSION_IDS) {
      const r = result(m);
      expect([r.cognitive, r.procedural], `ด่าน ${m} ทำถูกทุกขั้นต้องเต็ม`).toEqual([100, 100]);
      for (const row of SCORE_TABLE[m]) {
        for (const level of HINT_LEVEL_LIST) {
          const h = applyHints(r, { [row.id]: level });
          const cut = row.points * (1 - LITERAL_MULT[level]); // ตัวคูณเขียนตรง ๆ ตาม SCORING ข้อ 10 ไม่อ่านจากค่าคงที่ที่กำลังทดสอบ
          const exp = { cognitive: 100, procedural: 100 };
          exp[row.part] = 100 - cut;
          expect([h.cognitive, h.procedural], `${row.id} ระดับ ${level}`).toEqual([exp.cognitive, exp.procedural]);
          expect(h.rows).toHaveLength(1);
          expect(h.rows[0]).toMatchObject({ rowId: row.id, level, pct: HINT.deductPct[level], maxPoints: row.points, earned: row.points });
          expect(h.missionScore).toBeCloseTo((200 - cut) / 2, 9);
        }
      }
    }
  });

  it("หลายข้อหักแยกกัน (ไม่ใช่หักรวม) ส่วนเดียวกันบวกกัน คนละส่วนไม่ปนกัน", () => {
    const r = result(2);
    // Cognitive: factors 50 L1 → 42.5 (−7.5), vessel 20 L2 → 14 (−6)  Procedural: weigh 20 L3 → 10 (−10), swirl 10 L1 → 8.5 (−1.5)
    const h = applyHints(r, { "s2.factors": 1, "s2.vessel": 2, "s2.weigh": 3, "s2.swirl": 1 });
    expect(h.cognitive).toBe(86.5);
    expect(h.procedural).toBe(88.5);
    expect(h.deductedTotal).toBe(25);
    expect(h.missionScore).toBe(87.5);
    expect(h.rows.map((x) => x.rowId)).toEqual(["s2.factors", "s2.vessel", "s2.weigh", "s2.swirl"]); // เรียงตามตาราง
  });

  it("ข้อที่ได้คะแนนครึ่ง คูณจากคะแนนที่ได้จริง (ชั่งคลาด 0.06 g ได้ 10 จาก 20 → ระดับ 2 เหลือ 7)", () => {
    const r = result(2, { calc: calc2(2.3), actions: s2Actions({ mass: 2.36 }) });
    expect(r.breakdown.find((x) => x.id === "s2.weigh")?.awarded).toBe(10);
    const h = applyHints(r, { "s2.weigh": 2 });
    expect(h.rows[0]).toMatchObject({ earned: 10, remain: 7, deducted: 3 });
    expect(h.procedural).toBe(r.procedural - 3);
  });

  it("ข้อที่เปิดคำใบ้แต่ยังได้ 0 ไม่มีอะไรให้หัก แต่ยังนับในรายการข้อที่เปิด", () => {
    const r = result(2, { actions: s2Actions({ rinseBeaker: false }) });
    const h = applyHints(r, { "s2.rinseBeaker": 3 });
    expect(h.rows).toEqual([expect.objectContaining({ rowId: "s2.rinseBeaker", earned: 0, remain: 0, deducted: 0 })]);
    expect(h.procedural).toBe(r.procedural);
    expect(h.deductedTotal).toBe(0);
  });

  it("ระดับของข้ออื่นด่าน หรือรหัสที่ไม่มีอยู่ ไม่กระทบ (ไม่หักข้ามด่าน)", () => {
    const r = result(1);
    const h = applyHints(r, { "s2.rinseBeaker": 3, "s4.split": 3, "P-READ": 3 });
    expect(h.rows).toEqual([]);
    expect(h.missionScore).toBe(100);
  });

  it("ไม่มีระดับ/ว่าง/null = คะแนนเดิมเสมอ", () => {
    const r = result(3);
    for (const lv of [undefined, null, {}] as const) expect(applyHints(r, lv).missionScore).toBe(100);
  });

  it("ผลต่างเลขลอยตัวไม่รั่ว: 0.85 × 35 / 0.7 × 30 ได้ค่าสะอาด", () => {
    const r = result(3);
    const h = applyHints(r, { "s3.pipette": 1, "s3.meniscus": 2 });
    expect(h.rows.map((x) => x.remain)).toEqual([29.75, 21]);
    expect(h.procedural).toBe(100 - 5.25 - 9);
    expect(h.missionScore).toBe(h.procedural / 2 + 50);
  });
});

// ═════════════════════════════════════════════════════════════════════
describe("แสดงคะแนนด่าน (ไม่ปัดตอนจัดอันดับ)", () => {
  it("ทศนิยม 1 ตำแหน่งเมื่อมีเศษ จำนวนเต็มเมื่อไม่มี", () => {
    expect(formatMissionScore(97)).toBe("97");
    expect(formatMissionScore(93.5)).toBe("93.5");
    expect(formatMissionScore(92.5)).toBe("92.5");
    expect(formatMissionScore(100)).toBe("100");
    expect(formatMissionScore(0)).toBe("0");
    expect(formatMissionScore(97.375)).toBe("97.4");
    expect(formatMissionScore(97.04)).toBe("97");
    expect(formatMissionScore(Number.NaN)).toBe("0");
  });

  it("แสดงเท่ากัน (97.5) แต่ 97.45 กับ 97.5 ยังจัดอันดับต่างกัน — ไม่ปัดเป็น 1 ตำแหน่งหรือจำนวนเต็มก่อนเทียบ", () => {
    expect(formatMissionScore(97.45)).toBe(formatMissionScore(97.5));
    const a = fakeAttempt({ no: 1, mission: 1, accuracy: 99, cognitive: 97, procedural: 97.9, durationSec: 10 }); // 97.45
    const b = fakeAttempt({ no: 2, mission: 1, accuracy: 50, cognitive: 97, procedural: 98, durationSec: 999 }); // 97.5
    expect(missionScoreOf(a)).toBe(97.45);
    const r = rankMission([a, b], 1);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank])).toEqual([[2, 1], [1, 2]]);
  });

  it("ปัดเป็นจำนวนเต็มแล้วจะเสมอ แต่ไม่ปัด: 96.6 กับ 97.4 ต่างกัน", () => {
    const a = fakeAttempt({ no: 1, mission: 1, accuracy: 10, cognitive: 96.6, procedural: 96.6 });
    const b = fakeAttempt({ no: 2, mission: 1, accuracy: 99, cognitive: 97.4, procedural: 97.4 });
    expect(rankMission([a, b], 1).entries.map((e) => e.player.studentNumber)).toEqual([2, 1]);
  });
});

// ═════════════════════════════════════════════════════════════════════
describe("ระดับที่เปิด: ทีละระดับ สะสม ไม่บวกกัน", () => {
  it("เปิดทีละระดับตามลำดับ: ข้ามจาก 0 ไประดับ 2/3 ไม่ได้ อ่านซ้ำระดับที่เปิดแล้วได้", () => {
    const none: HintLevels = {};
    expect([1, 2, 3].map((l) => canOpenHintLevel(none, "s2.weigh", l))).toEqual([true, false, false]);
    const l1 = withHintLevel(none, "s2.weigh", 1);
    expect([1, 2, 3].map((l) => canOpenHintLevel(l1, "s2.weigh", l))).toEqual([true, true, false]);
    const l3 = withHintLevel(withHintLevel(l1, "s2.weigh", 2), "s2.weigh", 3);
    expect([1, 2, 3].map((l) => canOpenHintLevel(l3, "s2.weigh", l))).toEqual([true, true, true]);
    expect([0, 4, "1", null, undefined, 1.5].map((l) => canOpenHintLevel(none, "s2.weigh", l))).toEqual([false, false, false, false, false, false]);
    // ข้ออื่นไม่เกี่ยวกัน
    expect(canOpenHintLevel(l3, "s2.swirl", 2)).toBe(false);
  });

  it("nextHintLevel: ไม่เปิด → 1, 1 → 2, 2 → 3, 3 → null", () => {
    let lv: HintLevels = {};
    const seen: Array<HintLevel | null> = [];
    for (let i = 0; i < 4; i++) {
      const n = nextHintLevel(lv, "s1.read");
      seen.push(n);
      if (n) lv = withHintLevel(lv, "s1.read", n);
    }
    expect(seen).toEqual([1, 2, 3, null]);
  });

  it("ระดับสูงสุดชนะ ไม่ลดระดับ ไม่แก้ของเดิม; จำนวนข้อนับข้อ ไม่ใช่ระดับ", () => {
    const a: HintLevels = Object.freeze({ "s2.weigh": 2 });
    const b = withHintLevel(a, "s2.weigh", 1);
    expect(hintLevelOf(b, "s2.weigh")).toBe(2);
    expect(a).toEqual({ "s2.weigh": 2 });
    const c = withHintLevel(b, "s2.weigh", 3);
    expect(hintCount(c)).toBe(1);
    expect(hintCount(withHintLevel(c, "s2.swirl", 1))).toBe(2);
    expect(hintCount(undefined)).toBe(0);
    expect(hintCount({})).toBe(0);
  });

  it("sanitizeHintLevels: เก็บเฉพาะข้อของด่านนี้ที่ระดับ 1-3 (ไม่เชื่อข้อมูลจากผู้เล่น)", () => {
    const dirty = { "s2.weigh": 2, "s2.swirl": 4, "s2.funnel": 0, "s2.dissolve": "3", "s3.pipette": 3, "__proto__": 3, "constructor": 2, "s2.meniscus": 3.5 };
    expect(sanitizeHintLevels(2, dirty)).toEqual({ "s2.weigh": 2 });
    expect(sanitizeHintLevels(2, null)).toEqual({});
    expect(sanitizeHintLevels(2, [1, 2, 3])).toEqual({});
    expect(sanitizeHintLevels(2, "s2.weigh")).toEqual({});
  });
});

describe("สะสมข้ามครั้งที่ทำ แต่ละด่านเริ่มใหม่", () => {
  const rec = (mission: MissionId, rowId: string, level: HintLevel, attemptNo: number): HintOpenRecord => ({ mission, rowId, level, attemptNo, atMs: attemptNo * 1000 + level });
  const records: HintOpenRecord[] = [
    rec(2, "s2.rinseBeaker", 1, 1),
    rec(2, "s2.rinseBeaker", 2, 1),
    rec(2, "s2.weigh", 1, 2), // เปิดในครั้งที่ 2 (ครั้งที่ 1 จบเป็นทำใหม่ — ไม่ได้เปิดอะไรแต่ครั้งที่ 2 เปิดข้อใหม่)
    rec(2, "s2.rinseBeaker", 3, 3),
    rec(3, "s3.swirl", 1, 1), // ด่านอื่น
  ];

  it("ระดับ ณ จบครั้งที่ k = ระดับสูงสุดที่เปิดในครั้งที่ ≤ k ของด่านนั้น", () => {
    expect(hintLevelsAt(records, 2, 1)).toEqual({ "s2.rinseBeaker": 2 });
    expect(hintLevelsAt(records, 2, 2)).toEqual({ "s2.rinseBeaker": 2, "s2.weigh": 1 });
    expect(hintLevelsAt(records, 2, 3)).toEqual({ "s2.rinseBeaker": 3, "s2.weigh": 1 });
    expect(hintLevelsAt(records, 2)).toEqual({ "s2.rinseBeaker": 3, "s2.weigh": 1 });
    expect(hintLevelsAt(records, 2, 0)).toEqual({});
  });

  it("แต่ละด่านเริ่มนับใหม่ (ด่าน 3 ไม่เห็นข้อของด่าน 2 และกลับกัน)", () => {
    expect(hintLevelsAt(records, 3)).toEqual({ "s3.swirl": 1 });
    expect(hintLevelsAt(records, 1)).toEqual({});
    expect(hintLevelsAt(records, 4)).toEqual({});
  });

  it("ข้อมูลเสียถูกข้าม: ข้อไม่ใช่ของด่านนั้น หรือระดับนอก 1-3", () => {
    const bad = [{ mission: 2 as MissionId, rowId: "s3.swirl", level: 1 as HintLevel, attemptNo: 1, atMs: 0 }, { mission: 2 as MissionId, rowId: "s2.weigh", level: 9 as HintLevel, attemptNo: 1, atMs: 0 }];
    expect(hintLevelsAt(bad, 2)).toEqual({});
  });

  it("ครั้งที่ทำแรกสุดที่เปิดข้อนี้ (ใช้ตัดสิน 'ทำถูกหลังใช้คำใบ้' ของครั้งแรก)", () => {
    expect(firstOpenedAttemptNo(records, 2, "s2.rinseBeaker")).toBe(1);
    expect(firstOpenedAttemptNo(records, 2, "s2.weigh")).toBe(2);
    expect(firstOpenedAttemptNo(records, 2, "s2.swirl")).toBeNull();
    expect(firstOpenedAttemptNo(records, 3, "s2.weigh")).toBeNull();
  });

  it("ครั้งที่ 2 ทำถูกทุกข้อก็ยังได้ 97: คำใบ้ติดมา (SPEC หน้าผล สถานะ 3)", () => {
    const attempts = [1, 2].map((n) => realAttempt({ no: 1, mission: 2, attemptNo: n, hintLevels: hintLevelsAt([rec(2, "s2.rinseBeaker", 3, 1)], 2, n) }));
    expect(attempts.map((a) => missionScoreOf(a))).toEqual([97, 97]);
  });

  it("คำใบ้ที่เปิดในครั้งหลัง ไม่ย้อนไปหักครั้งก่อน: ครั้งที่ 1 ไม่เปิด = 100 ครั้งที่ 2 เปิด = 97 → ครั้งที่ดีที่สุดคือครั้งที่ 1", () => {
    const recs = [rec(2, "s2.rinseBeaker", 3, 2)];
    const a1 = realAttempt({ no: 1, mission: 2, attemptNo: 1, hintLevels: hintLevelsAt(recs, 2, 1), durationSec: 500 });
    const a2 = realAttempt({ no: 1, mission: 2, attemptNo: 2, hintLevels: hintLevelsAt(recs, 2, 2), durationSec: 50 });
    expect([missionScoreOf(a1), missionScoreOf(a2)]).toEqual([100, 97]);
    expect(bestAttempt([a1, a2])).toBe(a1); // เร็วกว่าแต่คะแนนด่านต่ำกว่า ไม่ชนะ
  });

  it("ครั้งที่จบเป็น 'ทำใหม่' (เกินขีด) ไม่มีคะแนนด่านและไม่เป็นครั้งที่ดีที่สุด แต่คำใบ้ที่เปิดในครั้งนั้นยังสะสมไปครั้งถัดไป", () => {
    const over = realAttempt({ no: 1, mission: 2, attemptNo: 1, actions: s2Actions({ finalLevel: 101 }) });
    expect(over.status).toBe("redo");
    expect(missionScoreOf(over)).toBeNull();
    const recs = [rec(2, "s2.rinseBeaker", 2, 1)]; // เปิดระหว่างครั้งที่ 1 ที่จบเป็นทำใหม่
    const next = realAttempt({ no: 1, mission: 2, attemptNo: 2, hintLevels: hintLevelsAt(recs, 2, 2) });
    expect(missionScoreOf(next)).toBe(100 - (12 * 0.3) / 2);
    expect(bestAttempt([over, next])).toBe(next);
  });
});

// ═════════════════════════════════════════════════════════════════════
describe("อันดับตามคะแนนด่าน (ADR 0003 ข้อ 7)", () => {
  it("คะแนนด่านมาก่อนความแม่นยำ: คนที่ไม่เปิดคำใบ้ความแม่นยำต่ำกว่า ชนะคนที่เปิดคำใบ้ความแม่นยำสูงกว่า", () => {
    const free = fakeAttempt({ no: 1, mission: 2, accuracy: 90, cognitive: 100, procedural: 100, durationSec: 999 });
    const hinted = realAttempt({ no: 2, mission: 2, hintLevels: { "s2.rinseBeaker": 3 }, durationSec: 10 });
    expect(hinted.result!.accuracyPct!).toBeGreaterThan(99);
    const r = rankMission([hinted, free], 2);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank, e.score])).toEqual([[1, 1, 100], [2, 2, 97]]);
  });

  it("เสมอคะแนนด่าน → ความแม่นยำสูงกว่าชนะ → เสมออีกเวลาน้อยกว่าชนะ → เสมอทั้งสาม อันดับเดียวกัน", () => {
    const mk = (no: number, acc: number, dur: number) => fakeAttempt({ no, mission: 3, accuracy: acc, cognitive: 95, procedural: 95, durationSec: dur });
    const r = rankMission([mk(1, 99, 500), mk(2, 99.5, 900), mk(3, 99, 100), mk(4, 99, 100)], 3);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank])).toEqual([[2, 1], [3, 2], [4, 2], [1, 4]]);
  });

  it("ครั้งที่ดีที่สุดเสมอคะแนนด่าน: เลือกความแม่นยำสูงกว่า → เวลาน้อยกว่า → ครั้งที่ทำก่อน", () => {
    const mk = (n: number, acc: number, dur: number) => fakeAttempt({ no: 1, mission: 2, attemptNo: n, accuracy: acc, cognitive: 90, procedural: 90, durationSec: dur });
    expect(bestAttempt([mk(1, 95, 100), mk(2, 97, 300)])?.attemptNo).toBe(2);
    expect(bestAttempt([mk(1, 97, 300), mk(2, 97, 100)])?.attemptNo).toBe(2);
    expect(bestAttempt([mk(3, 97, 100), mk(2, 97, 100)])?.attemptNo).toBe(2);
  });

  it("อันดับรวม = ผลรวมคะแนนด่าน 4 ด่าน (เต็ม 400) ด่านที่ขาดนับ 0 ฐานคือผู้เล่นที่ทำอย่างน้อย 1 ด่าน", () => {
    const four = MISSION_IDS.map((m) => realAttempt({ no: 1, mission: m }));
    const one = [realAttempt({ no: 2, mission: 4 })];
    const none = [fakeAttempt({ no: 3, mission: 1, status: "incomplete" })];
    const r = rankOverall([...four, ...one, ...none]);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank, e.score])).toEqual([[1, 1, 400], [2, 2, 100]]);
    expect(r.total).toBe(2);
    expect(r.entries[1].perMission[1]).toBeNull();
    expect(r.entries[1].perMission[4]?.missionScore).toBe(100);
    expect(MISSION_SCORE.overallMax).toBe(400);
  });

  it("อันดับรวมเสมอคะแนน → ผลรวมความแม่นยำ → ผลรวมเวลา", () => {
    const mk = (no: number, acc: number, dur: number) =>
      MISSION_IDS.map((m) => fakeAttempt({ no, mission: m, accuracy: acc, cognitive: 80, procedural: 80, durationSec: dur }));
    const r = rankOverall([...mk(1, 90, 100), ...mk(2, 95, 400), ...mk(3, 90, 50)]);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank, e.score, e.accuracyPct, e.durationSec])).toEqual([
      [2, 1, 320, 380, 1600],
      [3, 2, 320, 360, 200],
      [1, 3, 320, 360, 400],
    ]);
  });

  it("ใช้ครั้งที่ดีที่สุดของแต่ละด่านแยกกัน และครั้งที่ดีที่สุดมี bestAttemptNo", () => {
    const attempts = [
      realAttempt({ no: 1, mission: 2, attemptNo: 1, hintLevels: { "s2.rinseBeaker": 3 } }), // 97
      realAttempt({ no: 1, mission: 2, attemptNo: 2, hintLevels: { "s2.rinseBeaker": 3, "s2.factors": 2 } }), // ต่ำกว่า
      realAttempt({ no: 1, mission: 3, attemptNo: 1, actions: dilActions(3, { swirl: false }) }), // 95
      realAttempt({ no: 1, mission: 3, attemptNo: 2 }), // 100
    ];
    const e = rankOverall(attempts).entries[0];
    expect(e.perMission[2]?.attemptNo).toBe(1);
    expect(e.perMission[3]?.attemptNo).toBe(2);
    expect(e.score).toBe(197);
    expect(rankMission(attempts, 2).entries[0].bestAttemptNo).toBe(1);
  });
});

// ═════════════════════════════════════════════════════════════════════
describe("ระบบเลือกข้อให้คำใบ้ (ข้อแรกตามลำดับใน SCORING ที่ยังขาดหรือผิด)", () => {
  const pick = (mission: MissionId, calc: Parameters<typeof pickHintRowId>[0]["calc"], actions: Parameters<typeof pickHintRowId>[0]["actions"]) =>
    pickHintRowId({ mission, calc, actions, seed: "t" });

  it("ด่าน 1: ยังไม่ทำอะไร → ข้อเลือกอุปกรณ์; ตวงด้วยปิเปตต์ → ข้อเหตุผล; เลือกเหตุผลถูก → ไม่มีคำใบ้", () => {
    const acts = s1Actions({ finish: false });
    expect(pick(1, null, [])).toBe("s1.instrument");
    expect(pick(1, null, acts.slice(0, 1))).toBe("s1.reason");
    expect(pick(1, null, acts)).toBeNull();
  });

  it("ด่าน 1: เลือกบีกเกอร์ → ข้ออุปกรณ์ แม้ตอบเหตุผลถูก; ปิเปตต์แต่เหตุผลผิด → ข้อเหตุผล; อ่านคลาด 0.1 mL (ได้ครึ่ง) → ข้ออ่านระดับ", () => {
    expect(pick(1, null, s1Actions({ with: "beaker", finish: false }))).toBe("s1.instrument");
    expect(pick(1, null, s1Actions({ reason: "faster", finish: false }))).toBe("s1.reason");
    expect(scoreAttempt({ mission: 1, calc: null, actions: s1Actions({ volume: 10.1 }) }).result?.breakdown.find((r) => r.id === "s1.read")?.awarded).toBe(50);
    expect(pick(1, null, s1Actions({ volume: 10.1, finish: false }))).toBe("s1.read");
  });

  it("ด่าน 2 หน้าคำนวณ: ยังไม่ต่อแฟกเตอร์ → ข้อแฟกเตอร์ (ข้อแรกของตาราง) ไม่ว่าแล็บทำถูกแล้วหรือยัง", () => {
    expect(pick(2, null, [])).toBe("s2.factors");
    expect(pick(2, { steps: [{ chain: [], answer: null }] }, s2Actions({ finish: false }))).toBe("s2.factors");
    expect(lackingRowIds({ mission: 2, calc: null, actions: [] })).toEqual(HINT_ROW_IDS[2]);
  });

  it("ด่าน 2 แฟกเตอร์ถูกแต่ยังไม่กรอกคำตอบ → ข้อคำตอบ; กรอกถูกแต่ยังไม่เลือกภาชนะ → ข้อภาชนะ", () => {
    const chainOnly = { steps: [{ chain: refChain(2), answer: 99 }] };
    expect(pick(2, chainOnly, [])).toBe("s2.answer");
    expect(pick(2, calc2(2.3), [])).toBe("s2.vessel");
  });

  it("ด่าน 2 โต๊ะแล็บ: เดินตามลำดับการทำจริง ระบบเลือกข้อถัดไปที่ยังขาดตามลำดับตาราง จนทำครบ → ไม่มีคำใบ้", () => {
    const acts = s2Actions({ finish: false });
    const expected = ["s2.weigh", "s2.dissolve", "s2.funnel", "s2.rinseBeaker", "s2.rinseRod", "s2.swirl", "s2.oneShot", "s2.oneShot", null];
    // acts: select-vessel, weigh, dissolve, pour, rinse b, rinse r, swirl, add-water, dropper
    expect(acts).toHaveLength(9);
    const picks = acts.map((_, i) => pick(2, calc2(2.3), acts.slice(0, i + 1)));
    expect(picks).toEqual(expected);
    expect(pick(2, calc2(2.3), [])).toBe("s2.vessel");
  });

  it("ด่าน 2: ทำผิดหลายข้อ → เลือกข้อที่อยู่ก่อนในตาราง (ไม่ใช่ข้อที่ผิดล่าสุด)", () => {
    const acts = s2Actions({ rinseBeaker: false, funnel: false, finish: false });
    expect(lackingRowIds({ mission: 2, calc: calc2(2.3), actions: acts })).toEqual(["s2.funnel", "s2.rinseBeaker"]);
    expect(pick(2, calc2(2.3), acts)).toBe("s2.funnel");
  });

  it("ด่าน 2: ชั่งคลาดได้ครึ่งคะแนนก็ยังนับว่ายังไม่ครบ → ข้อชั่ง", () => {
    expect(pick(2, calc2(2.3), s2Actions({ mass: 2.36, finish: false }))).toBe("s2.weigh");
  });

  it("ด่าน 2: เกินขีดแล้ว (ต้องทำใหม่) → ยังเลือกข้อตามสถานะ (ข้อท้องน้ำเมื่อข้อก่อนหน้าครบ)", () => {
    expect(pick(2, calc2(2.3), s2Actions({ finalLevel: 101, finish: false }))).toBe("s2.meniscus");
  });

  it("ด่าน 3: คำตอบจำนวนโมลขั้นที่ 1 ผิด → ข้อจำนวนโมล (C-MOL) แม้ขั้นหลังถูก; ทำถูกทุกขั้นจนเสร็จ → ไม่มี", () => {
    const wrongMol = calc34(3, { moleAnswer: 0.04 });
    expect(pick(3, wrongMol, dilActions(3, { finish: false }))).toBe("s3.moles");
    const p = perfectRun(3, { finish: false });
    expect(pick(3, p.calc, p.actions)).toBeNull();
    expect(pick(3, p.calc, [])).toBe("s3.equipment");
  });

  it("ด่าน 3: ปล่อยลงบีกเกอร์ก่อนเท → ข้อปล่อยลงขวด; ไม่หมุนวน → ข้อหมุนวน", () => {
    expect(pick(3, calc34(3), dilActions(3, { direct: false, finish: false }))).toBe("s3.transfer");
    expect(pick(3, calc34(3), dilActions(3, { swirl: false, finish: false }))).toBe("s3.swirl");
  });

  it("ด่าน 4: เลือกบีกเกอร์ 75 mL → ข้อตัดสินใจเตรียม 100 mL; ยังไม่แบ่งใช้ 75 mL → ข้อแบ่งใช้ (ก่อนข้อปฏิบัติ); คำนวณจาก 75 mL → ข้อคำตอบ", () => {
    expect(pick(4, calc34(4), dilActions(4, { vessel: "beaker", finish: false }))).toBe("s4.vessel");
    expect(pick(4, calc34(4), dilActions(4, { split: false, finish: false }))).toBe("s4.split");
    const from75 = calc34(4, { volAnswer: 4.5 });
    expect(pick(4, from75, dilActions(4, { finish: false }))).toBe("s4.answer");
  });

  it("ด่าน 4: ทำถูกทุกขั้น → ไม่มีคำใบ้ ('ตอนนี้ยังไม่มีคำใบ้ให้')", () => {
    const p = perfectRun(4, { finish: false });
    expect(pick(4, p.calc, p.actions)).toBeNull();
    expect(lackingRowIds({ mission: 4, calc: p.calc, actions: p.actions })).toEqual([]);
  });

  it("ผลของระบบเลือกเป็นข้อของด่านนั้นเสมอ และคืนข้อเดียว (ไม่เปิดเผยจำนวนที่ขาด)", () => {
    for (const m of MISSION_IDS) {
      const id = pickHintRowId({ mission: m, calc: null, actions: [] });
      expect(id).not.toBeNull();
      expect(isHintRowId(m, id as string)).toBe(true);
      expect(typeof id).toBe("string");
    }
  });

  it("ไม่ขึ้นกับว่าข้อนั้นเปิดครบ 3 ระดับแล้วหรือไม่ (เปิดซ้ำอ่านได้ — ไม่ข้ามไปข้อถัดไป)", () => {
    // ฟังก์ชันเลือกข้อไม่รับระดับที่เปิด จึงคืนข้อเดิมเมื่อสถานะเดิม
    const acts = s2Actions({ rinseBeaker: false, finish: false });
    expect(pick(2, calc2(2.3), acts)).toBe(pick(2, calc2(2.3), acts));
    expect(pick(2, calc2(2.3), acts)).toBe("s2.rinseBeaker");
  });

  it("ข้อมูลแปลก (actions ไม่ใช่ array / calc เสีย) ไม่ทำให้ล้ม", () => {
    expect(pickHintRowId({ mission: 2, calc: { steps: [{ chain: null as never, answer: Number.NaN }] }, actions: undefined as never })).toBe("s2.factors");
    expect(pickHintRowId({ mission: 3, calc: {} as never, actions: [] })).toBe("s3.moles");
  });
});

describe("hintLevelsForAttempt — ระดับคำใบ้ที่หักกับครั้งที่ทำ ไม่ขึ้นกับเลขครั้งที่ผู้เล่นเลือก (QA 7d H1)", () => {
  const rec = (rowId: string, level: HintLevel, attemptNo: number, atMs: number, mission: MissionId = 2): HintOpenRecord => ({ mission, rowId, level, attemptNo, atMs });

  it("ลำดับปกติ: ให้ผลเท่ากับ hintLevelsAt(…, k) ทุกครั้งที่ปิดแล้ว (คำใบ้ที่เปิดทีหลังไม่ย้อนหักครั้งที่ปิดแล้ว)", () => {
    // ครั้ง 1 เปิด 1-2 แล้วปิดที่ 1500 · ครั้ง 2 เริ่มหลังนั้น เปิดข้อใหม่ที่ 2100 และปิดที่ 2500 · ครั้ง 3 เปิดระดับ 3 ที่ 3100 ยังไม่จบ
    const records = [rec("s2.rinseBeaker", 1, 1, 1001), rec("s2.rinseBeaker", 2, 1, 1002), rec("s2.weigh", 1, 2, 2100), rec("s2.rinseBeaker", 3, 3, 3100)];
    const a1 = { mission: 2 as const, attemptNo: 1, endedAtMs: 1500, inProgress: false };
    const a2 = { mission: 2 as const, attemptNo: 2, endedAtMs: 2500, inProgress: false };
    expect(hintLevelsForAttempt(records, a1)).toEqual(hintLevelsAt(records, 2, 1));
    expect(hintLevelsForAttempt(records, a2)).toEqual(hintLevelsAt(records, 2, 2));
    expect(hintLevelsForAttempt(records, a1)).toEqual({ "s2.rinseBeaker": 2 });
    expect(hintLevelsForAttempt(records, { mission: 2, attemptNo: 3, endedAtMs: null, inProgress: true })).toEqual({ "s2.rinseBeaker": 3, "s2.weigh": 1 });
  });

  it("A: เปิดผ่านครั้งที่ 2 (ค้าง) ก่อนปิดครั้งที่ 1 → ครั้งที่ 1 ถูกหักด้วย (เปิดก่อนครั้งนั้นปิด)", () => {
    const records = [rec("s2.rinseBeaker", 1, 2, 2000), rec("s2.rinseBeaker", 2, 2, 2001), rec("s2.rinseBeaker", 3, 2, 2002)];
    expect(hintLevelsAt(records, 2, 1)).toEqual({}); // กติกาเดิมตามเลขครั้งอย่างเดียว = ช่องโหว่
    expect(hintLevelsForAttempt(records, { mission: 2, attemptNo: 1, endedAtMs: 2500, inProgress: false })).toEqual({ "s2.rinseBeaker": 3 });
  });

  it("B: เปิดผ่านครั้งที่ 50 แล้วปิดครั้งที่ 1 ภายหลัง → ถูกหัก · ถ้าครั้งที่ 1 ปิดก่อนเปิดคำใบ้ → ไม่ถูกหัก", () => {
    const records = [rec("s2.rinseBeaker", 1, 50, 5000)];
    expect(hintLevelsForAttempt(records, { mission: 2, attemptNo: 1, endedAtMs: 5100, inProgress: false })).toEqual({ "s2.rinseBeaker": 1 });
    expect(hintLevelsForAttempt(records, { mission: 2, attemptNo: 1, endedAtMs: 4900, inProgress: false })).toEqual({});
    expect(hintLevelsForAttempt(records, { mission: 2, attemptNo: 1, endedAtMs: 5000, inProgress: false })).toEqual({ "s2.rinseBeaker": 1 }); // เวลาเท่ากัน = นับ (ฝั่งปลอดภัย)
  });

  it("ครั้งที่ยังไม่จบนับทุกการเปิดของด่าน · ไม่ระบุ inProgress ถือว่ายังไม่จบเมื่อ endedAtMs เป็น null · ปิดแล้วแต่ไม่มีเวลาปิด = ใช้เลขครั้งอย่างเดียว", () => {
    const records = [rec("s2.weigh", 2, 7, 100), rec("s2.weigh", 1, 7, 99)];
    expect(hintLevelsForAttempt(records, { mission: 2, attemptNo: 1, inProgress: true })).toEqual({ "s2.weigh": 2 });
    expect(hintLevelsForAttempt(records, { mission: 2, attemptNo: 1, endedAtMs: null })).toEqual({ "s2.weigh": 2 });
    expect(hintLevelsForAttempt(records, { mission: 2, attemptNo: 1, endedAtMs: null, inProgress: false })).toEqual({});
  });

  it("ด่านอื่น/ข้อแปลก/ระดับแปลกไม่ปน", () => {
    const records = [rec("s3.swirl", 1, 1, 10, 3), rec("s9.x", 1, 1, 10), rec("s2.weigh", 4 as HintLevel, 1, 10), rec("s2.weigh", 1, 1, 10)];
    expect(hintLevelsForAttempt(records, { mission: 2, attemptNo: 1, endedAtMs: 20, inProgress: false })).toEqual({ "s2.weigh": 1 });
  });
});
