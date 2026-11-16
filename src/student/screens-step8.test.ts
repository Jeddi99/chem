import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MISSION_IDS, referenceSolution } from "@/core";
import type { AttemptResult, ErrorCode, MissionId } from "@/core";
import { toErrorRecord } from "@/core";
import type { RoomState, Standings, StoredAttempt } from "@/store";
import { ANSWER_NOTES } from "@/content/addendum";
import { isAnswerUnlocked, mineRows, unlockedMissions } from "./answers-logic";
import { buildBetweenModel, nextLabelOf } from "./between-logic";
import { buildFinishModel } from "./finish-logic";
import { AnswerContent } from "./screens/AnswerContent";

function att(mission: MissionId, no: number, over: Partial<StoredAttempt> = {}): StoredAttempt {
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
    result: null,
    inProgress: false,
    ...over,
  };
}
const result = (acc: number | null, codes: ErrorCode[] = []): AttemptResult => ({
  cognitive: 0,
  procedural: 0,
  accuracyPct: acc,
  errors: codes.map(toErrorRecord),
  concentrationMolL: null,
  finalVolumeMl: null,
  soluteMol: null,
  ownCalcValue: null,
  measuredValue: null,
  breakdown: [],
});
const done = (m: MissionId, no: number, acc: number, codes: ErrorCode[] = []) => att(m, no, { result: result(acc, codes) });
const open = (m: MissionId, no: number) => att(m, no, { status: "incomplete", inProgress: true, endedAtMs: null, durationSec: null });
const incomplete = (m: MissionId, no: number) => att(m, no, { status: "incomplete", inProgress: false });

describe("หน้ารอระหว่างด่าน (07-between)", () => {
  it("นับถอยหลัง: มีครั้งที่ค้าง → บอกครั้งที่และผลที่ได้แล้วยังนับ (แบบสถานะ 2)", () => {
    const m = buildBetweenModel(3, [done(3, 1, 99.77), open(3, 2)], { closed: false });
    expect(m).toMatchObject({ kind: "countdown", pendingNo: 2, neverStarted: false, keptLine: "ผลครั้งที่ 1 ที่ได้แล้ว ยังนับตามปกติ" });
  });
  it("นับถอยหลัง: ไม่มีครั้งที่ค้าง (แบบสถานะ 3) และไม่เคยเริ่มเลย", () => {
    expect(buildBetweenModel(3, [done(3, 1, 99.77)], { closed: false })).toMatchObject({ kind: "countdown", pendingNo: null, neverStarted: false });
    expect(buildBetweenModel(3, [], { closed: false })).toMatchObject({ kind: "countdown", pendingNo: null, neverStarted: true, keptLine: null });
  });
  it("เกินขีดแล้วยังไม่ทำใหม่ = ยังไม่ได้ผลเหมือนมีครั้งที่ค้าง", () => {
    const redo = att(3, 1, { status: "redo" });
    expect(buildBetweenModel(3, [redo], { closed: false })).toMatchObject({ kind: "countdown", pendingNo: 1 });
  });
  it("ครูปิดแล้ว ครั้งที่ 2 ไม่เสร็จ ครั้งที่ 1 มีผล (แบบสถานะ 4)", () => {
    const m = buildBetweenModel(3, [done(3, 1, 99.77), incomplete(3, 2)], { closed: true });
    expect(m).toMatchObject({ kind: "incomplete", title: "ครั้งที่ 2 บันทึกเป็น ไม่เสร็จ" });
    if (m.kind !== "incomplete") throw new Error("kind");
    expect(m.facts).toEqual([
      ["ครั้งที่ 1", "ผลแล้ว 99.77 %"],
      ["ครั้งที่ 2", "ไม่เสร็จ"],
    ]);
    expect(m.tail).toContain("ครั้งที่ 1 ที่ได้ผลแล้วยังนับตามปกติ");
  });
  it("ครูปิดแล้ว ครั้งแรกไม่เสร็จ → ด่านเป็น ไม่เสร็จ ไม่ใช่ค่าว่าง (แบบสถานะ 4b)", () => {
    const m = buildBetweenModel(3, [incomplete(3, 1)], { closed: true });
    expect(m).toMatchObject({ kind: "incomplete", title: "ด่าน 3 บันทึกเป็น ไม่เสร็จ" });
    if (m.kind !== "incomplete") throw new Error("kind");
    expect(m.tail).toContain("ไม่ใช่ค่าว่าง");
  });
  it("ครูปิดแล้ว ได้ผลครบ → รอด่านถัดไป (แบบสถานะ 5); ด่าน 4 ต่อด้วยสอบหลังเรียน; ไม่มีครั้งที่ทำ = ค่าว่าง", () => {
    expect(buildBetweenModel(3, [done(3, 1, 99)], { closed: true })).toMatchObject({ kind: "waiting-next", nextLabel: "ด่าน 4", blank: false });
    expect(buildBetweenModel(4, [done(4, 1, 99)], { closed: true })).toMatchObject({ nextLabel: "สอบหลังเรียน" });
    expect(buildBetweenModel(2, [], { closed: true })).toMatchObject({ kind: "waiting-next", blank: true });
    expect(nextLabelOf(1)).toBe("ด่าน 2");
  });
  it("ครั้งสุดท้ายเกินขีดตอนครูปิด → ไม่เสร็จ (ไม่มีคะแนน)", () => {
    const m = buildBetweenModel(2, [att(2, 1, { status: "redo" })], { closed: true });
    expect(m).toMatchObject({ kind: "incomplete" });
    if (m.kind !== "incomplete") throw new Error("kind");
    expect(m.facts).toEqual([["ครั้งที่ 1", "เกินขีด ไม่มีผล"]]);
  });
});

function standings(over: Partial<Standings> = {}): Standings {
  const byMission = { 1: null, 2: null, 3: null, 4: null } as Standings["byMission"];
  return { byMission, overall: null, ...over };
}
const st = (rank: number, of: number, acc: number, dur = 600) => ({ rank, of, bestAttemptNo: 1, accuracyPct: acc, durationSec: dur });

describe("หน้าจบเกม (09-finish)", () => {
  const full = standings({
    byMission: { 1: st(9, 41, 99.8), 2: st(7, 41, 99.98), 3: st(11, 38, 99.77), 4: st(14, 33, 99.33) },
    overall: { rank: 8, of: 33, totalAccuracy: 398.88, totalDurationSec: 35 * 60 + 7, onPodium: false },
  });
  const attemptsFull = [done(1, 1, 99.8), done(2, 1, 90), done(2, 2, 99.98), done(3, 1, 99.77), done(4, 1, 99.33)];
  it("ครบ 4 ด่าน: อันดับรวม ตารางรายด่าน ผลรวมและเวลารวมตรงแบบ", () => {
    const m = buildFinishModel(14, full, attemptsFull);
    expect(m.rankLabel).toBe("อันดับรวม 4 ด่านของเลขที่ 14");
    expect([m.big, m.bigSuffix]).toEqual(["8", " จาก 33 คน"]);
    expect(m.rows.map((r) => [r.accuracy, r.rank, r.tries])).toEqual([
      ["99.80 %", "9/41", "1"],
      ["99.98 %", "7/41", "2"],
      ["99.77 %", "11/38", "1"],
      ["99.33 %", "14/33", "1"],
    ]);
    expect(m.totalValue).toBe("398.88 จาก 400");
    expect([m.timeLabel, m.timeValue]).toEqual(["เวลารวม", "35:07"]);
    expect(m.missing).toEqual([]);
    expect(m.missingNote).toBeNull();
    expect(m.podium).toBe(false);
    expect(m.answersLabel).toBe("ดูเฉลยทุกด่าน");
  });
  it("ติด 3 อันดับแรก: บอกว่าอยู่บนแท่นรางวัลหน้าห้อง", () => {
    const m = buildFinishModel(14, { ...full, overall: { ...full.overall!, rank: 2, onPodium: true } }, attemptsFull);
    expect(m.podium).toBe(true);
    expect(m.podiumLine).toBe("เลขที่ 14 อยู่บนแท่นรางวัลบนจอหน้าห้อง");
  });
  it("เจ้าของตัดสิน: ขาดด่าน (เข้าสาย) มีอันดับรวม ด่านที่ขาดนับ 0 พร้อมข้อความ — ไม่ใช่ 'ยังไม่มีอันดับรวม'", () => {
    const late = standings({
      byMission: { 1: null, 2: null, 3: st(11, 38, 99.77), 4: st(14, 33, 99.33) },
      overall: { rank: 20, of: 33, totalAccuracy: 199.1, totalDurationSec: 1200, onPodium: false },
    });
    const m = buildFinishModel(14, late, [done(3, 1, 99.77), done(4, 1, 99.33)]);
    expect([m.big, m.bigSuffix, m.bigIsText]).toEqual(["20", " จาก 33 คน", false]);
    expect(m.missing).toEqual([1, 2]);
    expect(m.rows[0]).toMatchObject({ kind: "blank", note: "ค่าว่าง นับเป็น 0" });
    expect(m.missingNote).toContain("ด่านที่ขาดนับเป็น 0 ในอันดับรวม");
    expect(m.missingNote).toContain("ด่าน 1 และ 2 เป็นค่าว่าง (ไม่ได้ทำ)");
    expect(m.totalValue).toBe("199.10 จาก 400");
    expect(m.totalLabel).toBe("รวม (ด่านที่ขาดนับ 0)");
    expect(m.timeLabel).toBe("เวลารวมของด่านที่มีผล");
    expect(m.sub).toBe("มี 2 ด่านที่ไม่มีผล ด่านที่ขาดนับเป็น 0 ในอันดับรวม");
    expect(m.answersLabel).toBe("ดูเฉลยด่านที่ทำ");
    expect(m.answersStart).toBe(3);
  });
  it("ด่านไม่เสร็จ (เริ่มแล้วแต่ไม่ได้ผล) นับ 0 และบอกว่าไม่เสร็จ แยกจากค่าว่าง", () => {
    const s = standings({
      byMission: { 1: st(1, 5, 100), 2: st(1, 5, 100), 3: st(1, 5, 100), 4: null },
      overall: { rank: 1, of: 5, totalAccuracy: 300, totalDurationSec: 900, onPodium: true },
    });
    const m = buildFinishModel(14, s, [done(1, 1, 100), done(2, 1, 100), done(3, 1, 100), incomplete(4, 1)]);
    expect(m.rows[3]).toMatchObject({ kind: "incomplete", note: "ไม่เสร็จ นับเป็น 0" });
    expect(m.missingNote).toContain("ด่าน 4 เป็นไม่เสร็จ");
  });
  it("ไม่มีผลของด่านใดเลย: ไม่แต่งอันดับเอง บอกว่านับ 0 ทั้ง 4 ด่าน", () => {
    const m = buildFinishModel(14, standings(), []);
    expect([m.big, m.bigIsText]).toEqual(["ยังไม่มีอันดับรวม", true]);
    expect(m.totalValue).toBe("0.00 จาก 400");
    expect(m.missing).toEqual([1, 2, 3, 4]);
    expect(m.timeLabel).toBeNull();
  });
});

describe("เฉลยวิธีคิด (08-answers)", () => {
  const room = (closed: MissionId[], phase: RoomState["phase"] = "mission-3"): Pick<RoomState, "closedMissions" | "phase"> => ({ closedMissions: closed, phase });
  it("ล็อกจนกว่าครูปิดด่าน (สถานะ 0): ด่านที่ยังเล่นอยู่ล็อก ด่านที่ปิดแล้วเปิด", () => {
    const r = room([1, 2]);
    expect(MISSION_IDS.map((m) => isAnswerUnlocked(r, m))).toEqual([true, true, false, false]);
    expect(unlockedMissions(r)).toEqual([2, 1]);
  });
  it("จบเกมแล้ว (phase closed) เปิดทุกด่าน", () => {
    expect(MISSION_IDS.every((m) => isAnswerUnlocked(room([], "closed"), m))).toBe(true);
  });
  it("สิ่งที่พบในครั้งแรก: มาจากรหัสข้อผิดพลาดจริง แยกตามด้าน", () => {
    const rows = mineRows(2, [done(2, 1, 98, ["P-RINSE-B"]), done(2, 2, 100)]);
    expect(rows.map((r) => r.axis)).toEqual(["การคำนวณ", "อุปกรณ์", "ขั้นตอนปฏิบัติ"]);
    expect(rows[0].text).toBe("ไม่พบข้อผิดพลาดในด้านนี้");
    expect(rows[2].text).toBe("ไม่ชะบีกเกอร์ด้วยน้ำกลั่นแล้วเทลงขวด");
  });
  it("ใช้ครั้งแรกเสมอ ไม่ใช่ครั้งล่าสุด; ด่าน 1 ไม่มีแถวการคำนวณถ้าไม่พบ C-REASON", () => {
    const rows = mineRows(1, [done(1, 1, 80, ["E-BEAKER"]), done(1, 2, 100)]);
    expect(rows.map((r) => r.axis)).toEqual(["อุปกรณ์", "ขั้นตอนปฏิบัติ"]);
    expect(rows[0].text).toBe("ใช้บีกเกอร์แทนปิเปตต์ในการตวง");
    expect(mineRows(1, [done(1, 1, 80, ["C-REASON"])]).map((r) => r.axis)).toContain("การคำนวณ");
  });
  it("ไม่มีครั้งที่ทำ = ค่าว่าง · ครั้งแรกไม่เสร็จ/เกินขีด = ไม่มีผลรายด้าน", () => {
    expect(mineRows(3, [])[0].text).toContain("ค่าว่าง");
    expect(mineRows(3, [incomplete(3, 1)])[0].text).toContain("ไม่เสร็จ");
    expect(mineRows(3, [att(3, 1, { status: "redo" })])[0].text).toContain("เกินขีด");
  });

  const html = (m: MissionId) => renderToStaticMarkup(createElement(AnswerContent, { mission: m, mine: [{ axis: "อุปกรณ์", text: "ตัวอย่าง" }] }));
  const text = (m: MissionId) => html(m).replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
  it("ตัวเลขของเฉลยด่าน 2-4 ตรงกับ chain/ค่าเฉลยของ core (referenceSolution)", () => {
    for (const m of [2, 3, 4] as const) {
      const t = text(m);
      for (const s of referenceSolution(m).steps) {
        for (const b of s.chain) {
          for (const q of [b.numerator, b.denominator]) {
            if (!q) continue;
            // 0.0003 แสดงเป็น 3 × 10−4
            const shown = q.value === 0.0003 ? t.includes("3 × 10−4") : [...t.matchAll(/\d+(?:\.\d+)?/g)].some((x) => Number(x[0]) === q.value);
            expect(shown, `ด่าน ${m}: ไม่พบค่า ${q.value} ${q.unit} ในเฉลย`).toBe(true);
          }
        }
        const accepted = s.accepted.map((a) => Number(a.toPrecision(2)));
        const final = [...t.matchAll(/=\s*(\d+(?:\.\d+)?)/g)].map((x) => Number(x[1]));
        if (m !== 4) expect(final.some((v) => accepted.includes(v) || v === Number(s.exact.toPrecision(2))), `ด่าน ${m} ขั้น ${s.id}`).toBe(true);
      }
    }
    expect(text(2)).toContain("2.3 g NaCl");
    expect(text(2)).toContain("0.3936 mol/L (ความแม่นยำ 98.4 %)");
    expect(text(3)).toContain("0.0040 mol NaCl");
    expect(text(3)).toContain("10 mL sol");
    expect(text(4)).toContain("6 mL sol");
  });
  it("หมายเหตุ CONTENT-ADDENDUM ข้อ 4 ขึ้นในด่าน 1, 2, 4 (ด่าน 4 มีตัวห้อย KMnO₄) ด่าน 3 ไม่มี", () => {
    expect(text(1)).toContain(ANSWER_NOTES[1]!);
    expect(text(2)).toContain(ANSWER_NOTES[2]!);
    expect(html(4)).toContain("data-testid=\"answers-note\"");
    expect(text(4)).toContain("ไม่สามารถเตรียมสารละลาย KMnO4 ให้มีความเข้มข้นตามที่ต้องการได้");
    expect(html(4)).toContain("KMnO<sub>4</sub>");
    expect(html(3)).not.toContain("answers-note");
  });
  it("ไม่มีปุ่ม Molecular X-Ray (flag ปิด) และมีบล็อก 'สิ่งที่พบในครั้งแรกของเธอ' ทุกด่าน", () => {
    for (const m of MISSION_IDS) {
      expect(html(m)).not.toMatch(/X-Ray|Molecular/);
      expect(html(m)).toContain("สิ่งที่พบในครั้งแรกของเธอ");
    }
  });
});
