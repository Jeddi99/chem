import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as core from "./index";
import { buildExamForm } from "./exam";
import { answerKey } from "./exam-key";
import { buildExportSheets, type ExamSubmission } from "./excel-rows";
import { rankMission, rankOverall } from "./ranking";
import { recommendByDomain, summarizeErrors } from "./error-summary";
import { scoreAttempt } from "./scoring";
import { calc2, calc34, dilActions, graded, s1Actions, s2Actions } from "./test-helpers";
import * as server from "./server";
import type { Attempt, LabAction, MissionId, PlayerRef } from "./types";

describe("core ไม่ขึ้นกับ React / Next / Supabase", () => {
  const dir = __dirname;
  const sources = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "test-helpers.ts");

  it("ไฟล์ผลิตภัณฑ์ใน src/core import เฉพาะไฟล์ในโฟลเดอร์เดียวกัน (ไม่มี package ภายนอก ไม่มี node:*)", () => {
    expect(sources.length).toBeGreaterThanOrEqual(12);
    for (const f of sources) {
      const text = readFileSync(path.join(dir, f), "utf8");
      const specs = [...text.matchAll(/(?:from|import)\s+["']([^"']+)["']/g)].map((m) => m[1]);
      for (const s of specs) expect(s.startsWith("./"), `${f} import "${s}"`).toBe(true);
      // ตัดคอมเมนต์ก่อน แล้วตรวจว่าไม่มีการใช้ API ของเบราว์เซอร์/สภาพแวดล้อม
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(code, f).not.toMatch(/\b(window|document|localStorage|sessionStorage|process\.env|fetch\()\b|supabase/i);
    }
  });

  it("barrel index ส่งออกฟังก์ชันหลักครบ", () => {
    for (const name of [
      "runLab", "applyAction", "createLab", "analyzeChain", "describeChain", "rankMission", "rankOverall",
      "summarizeErrors", "recommendByDomain", "buildExamForm", "buildExportSheets", "SCORE_TABLE", "MISSIONS", "playerKey",
    ]) {
      expect((core as Record<string, unknown>)[name], name).toBeDefined();
    }
  });

  it("ตัวให้คะแนน/ตรวจข้อสอบ/เฉลยอยู่ใน core/server เท่านั้น ไม่อยู่ใน barrel สาธารณะ (Dev 8: ไม่ให้เฉลยเข้าบันเดิลฝั่ง client)", () => {
    for (const name of ["scoreAttempt", "gradeExam", "answerKey", "correctOptionId", "TEST_ITEMS", "ACCEPTED_ANSWERS", "STAGE1_CORRECT_REASON_ID", "referenceSolution", "ANSWER_DOCS", "answerDocOf", "pickHintRowId", "hintTextOf"]) {
      expect((core as Record<string, unknown>)[name], `${name} ต้องไม่อยู่ใน core/index`).toBeUndefined();
    }
    for (const name of ["scoreAttempt", "gradeExam", "answerKey", "TEST_ITEMS", "ACCEPTED_ANSWERS", "ANSWER_DOCS", "pickHintRowId", "hintTextOf"]) {
      expect((server as Record<string, unknown>)[name], `${name} ต้องอยู่ใน core/server`).toBeDefined();
    }
  });
});

// ───────── ห้องเรียนจำลองทั้งระบบ: ทำแล็บ → ให้คะแนน → อันดับ → สรุป → Excel ─────────
function playAttempt(player: PlayerRef, mission: MissionId, attemptNo: number, input: Parameters<typeof scoreAttempt>[0], durationSec: number): Attempt {
  const { status, result } = scoreAttempt(input);
  return {
    id: `${player.studentNumber}-${mission}-${attemptNo}`,
    roomId: "R1",
    player,
    mission,
    attemptNo,
    seed: String(input.seed),
    calc: input.calc,
    actions: [...input.actions],
    startedAtMs: 0,
    endedAtMs: durationSec * 1000,
    durationSec,
    status,
    result,
  };
}

describe("ทดสอบรวม: ห้องเรียนจำลอง 4 คน", () => {
  const P = (n: number): PlayerRef => ({ classroom: "ม.4/2", studentNumber: n });
  const attempts: Attempt[] = [];

  // เลขที่ 1: ทำถูกทั้ง 4 ด่านในครั้งแรก
  attempts.push(playAttempt(P(1), 1, 1, { mission: 1, calc: null, actions: s1Actions(), seed: "1-1" }, 30));
  attempts.push(playAttempt(P(1), 2, 1, { mission: 2, calc: calc2(2.338), actions: s2Actions({ mass: 2.338 }), seed: "1-2" }, 400));
  attempts.push(playAttempt(P(1), 3, 1, { mission: 3, calc: calc34(3), actions: dilActions(3), seed: "1-3" }, 300));
  attempts.push(playAttempt(P(1), 4, 1, { mission: 4, calc: calc34(4), actions: dilActions(4), seed: "1-4" }, 350));

  // เลขที่ 2: ด่าน 2 ครั้งแรกไม่ชะบีกเกอร์ + เกินขีดครั้งที่ 2 + ครั้งที่ 3 ทำถูก
  attempts.push(playAttempt(P(2), 2, 1, { mission: 2, calc: calc2(2.3), actions: s2Actions({ mass: 2.3, rinseBeaker: false }), seed: "2-2a" }, 380));
  attempts.push(playAttempt(P(2), 2, 2, { mission: 2, calc: calc2(2.3), actions: s2Actions({ mass: 2.3, finalLevel: 100.3 }), seed: "2-2b" }, 200));
  attempts.push(playAttempt(P(2), 2, 3, { mission: 2, calc: calc2(2.3), actions: s2Actions({ mass: 2.3 }), seed: "2-2c" }, 350));

  // เลขที่ 3: ด่าน 2 เหมือนเลขที่ 1 เป๊ะ แต่เร็วกว่า (เสมอความแม่นยำ → เวลาตัดสิน)
  attempts.push(playAttempt(P(3), 2, 1, { mission: 2, calc: calc2(2.338), actions: s2Actions({ mass: 2.338 }), seed: "3-2" }, 399));

  // เลขที่ 4: ด่าน 2 ยังไม่เสร็จ (ไม่สั่ง finish)
  attempts.push(playAttempt(P(4), 2, 1, { mission: 2, calc: calc2(2.3), actions: s2Actions({ finish: false }), seed: "4-2" }, 500));

  it("ให้คะแนนครบทุกครั้งที่ทำ: สถานะตามที่ควรเป็น", () => {
    expect(attempts.map((a) => a.status)).toEqual([
      "completed", "completed", "completed", "completed", // เลขที่ 1
      "completed", "redo", "completed", // เลขที่ 2
      "completed", // เลขที่ 3
      "incomplete", // เลขที่ 4
    ]);
    expect(attempts[5].result?.accuracyPct).toBeNull();
    expect(attempts[7].result?.accuracyPct).toBe(attempts[1].result?.accuracyPct); // เสมอกันเป๊ะ
  });

  it("อันดับด่าน 2: เลขที่ 1 กับ 3 เสมอความแม่นยำ (99.98%) เลขที่ 3 เร็วกว่าจึงได้ที่ 1", () => {
    const r = rankMission(attempts, 2);
    expect(r.entries.map((e) => [e.player.studentNumber, e.rank])).toEqual([
      [3, 1],
      [1, 2],
      [2, 3],
    ]);
    expect(r.total).toBe(3); // เลขที่ 4 ไม่เสร็จ ไม่ติดอันดับ
  });

  it("อันดับรวม: เลขที่ 1 ทำครบ 4 ด่านนำ", () => {
    const o = rankOverall(attempts);
    expect(o.entries[0].player.studentNumber).toBe(1);
    expect(o.entries[0].rank).toBe(1);
    expect(o.entries[0].score).toBeGreaterThan(300);
    expect(o.entries.map((e) => e.player.studentNumber)).toEqual([1, 3, 2]);
  });

  it("สรุปข้อผิดพลาดนับจากครั้งแรก: P-RINSE-B 1 คน (เลขที่ 2), ไม่นับ P-OVER ของครั้งที่ 2", () => {
    const s = summarizeErrors(attempts);
    const c = (code: string) => s.rows.find((r) => r.mission === 2 && r.code === code)?.playerCount;
    expect(c("P-RINSE-B")).toBe(1);
    expect(c("P-OVER")).toBe(0);
    const proc = recommendByDomain(s, 2)[2];
    expect(proc.topCode).toBe("P-RINSE-B");
    expect(proc.advice).toContain("สาธิตการชะบีกเกอร์");
  });

  it("Excel 4 แผ่นจากข้อมูลชุดเดียวกัน", () => {
    const keyAnswers = Object.entries(answerKey()).map(([id, optionId]) => ({ itemId: Number(id), optionId }));
    const exams: ExamSubmission[] = [
      { player: P(1), phase: "pre", answers: keyAnswers.slice(0, 5) },
      { player: P(1), phase: "post", answers: keyAnswers },
    ];
    const sheets = buildExportSheets({ players: [P(1), P(2), P(3), P(4), P(5)], attempts, exams: graded(exams) });
    const ind = sheets["รายบุคคล"];
    expect(ind).toHaveLength(5);
    expect(ind[0]).toMatchObject({ เลขที่: 1, คะแนนสอบก่อน: 5, คะแนนสอบหลัง: 10, "ด่าน 2 สถานะ": "เสร็จ", "ด่าน 4 สถานะ": "เสร็จ" });
    expect(ind[1]).toMatchObject({ เลขที่: 2, "ด่าน 2 จำนวนครั้งที่ทำ": 3, "ด่าน 2 สถานะ": "เสร็จ" });
    expect(ind[3]).toMatchObject({ เลขที่: 4, "ด่าน 2 สถานะ": "ไม่เสร็จ" });
    expect(ind[4]).toMatchObject({ เลขที่: 5, "ด่าน 1 สถานะ": "ไม่ได้ทำ" });
    expect(sheets["ทุกครั้งที่ทำ"]).toHaveLength(attempts.length);
    expect(sheets["ข้อสอบ"]).toHaveLength(5);
    expect(sheets["สรุปข้อผิดพลาด"].length).toBeGreaterThan(20);
  });

  it("ผลซ้ำได้: ให้คะแนนจากการกระทำเดิมซ้ำ ได้ผลเดิมทุกประการ", () => {
    for (const a of attempts) {
      const again = scoreAttempt({ mission: a.mission, calc: a.calc, actions: a.actions as LabAction[], seed: a.seed });
      expect(again.result).toEqual(a.result);
    }
  });

  it("แบบสอบสลับด้วย seed ห้อง:เลขที่:ก่อน/หลัง ซ้ำได้", () => {
    expect(buildExamForm("R1:1:pre")).toEqual(buildExamForm("R1:1:pre"));
    expect(buildExamForm("R1:1:pre")).not.toEqual(buildExamForm("R1:1:post"));
  });
});
