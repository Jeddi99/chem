import { describe, expect, it } from "vitest";
import { gradeExam, TEST_ITEMS } from "@/core/server";
import type { ExamAnswer } from "@/core";
import type { ExamState } from "@/store";
import { answeredCount, chosenOption, EXAM_DURATION_MS, examDeadlineMs, examEndsAtMs, examFormFor, examSeed, examViewOf, formatMmSs, isLowTime, splitNoBreak, unansweredPositions, withAnswer } from "./exam-logic";

const state = (over: Partial<ExamState> = {}): ExamState => ({ phase: "pre", startedAtMs: null, answers: [], cursor: 0, submittedAtMs: null, submittedBy: null, ...over });

describe("ฟอร์มข้อสอบต่อผู้เล่น", () => {
  it("seed เดิม → แบบเดิม (รีเฟรชแล้วเห็นลำดับเดิม) seed ต่างกัน → ลำดับต่างกัน", () => {
    const a = examFormFor("room-1", 14, "pre");
    const b = examFormFor("room-1", 14, "pre");
    expect(b).toEqual(a);
    expect(a.seed).toBe(examSeed("room-1", 14, "pre"));
    const orders = new Set<string>();
    for (let n = 1; n <= 30; n++) orders.add(examFormFor("room-1", n, "pre").items.map((i) => i.itemId).join(","));
    expect(orders.size).toBeGreaterThan(20); // แต่ละเลขที่ได้ลำดับข้อต่างกัน
    expect(examFormFor("room-1", 14, "post").items.map((i) => i.itemId)).not.toEqual(a.items.map((i) => i.itemId));
  });

  it("10 ข้อ ตำแหน่ง 1-10 ทุกข้อมี 4 ตัวเลือก และไม่มีเฉลย/เหตุผลใน JSON ที่ส่งให้หน้าจอ", () => {
    const f = examFormFor("room-1", 7, "pre");
    expect(f.items).toHaveLength(10);
    expect(f.items.map((i) => i.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(f.items.map((i) => i.itemId))).toEqual(new Set(TEST_ITEMS.map((i) => i.id)));
    for (const it of f.items) expect(new Set(it.options.map((o) => o.optionId))).toEqual(new Set(["a", "b", "c", "d"]));
    const json = JSON.stringify(f);
    expect(json).not.toMatch(/correct|rationale|answerKey/i);
  });

  it("ตอบแล้วตรวจด้วย core ได้ตามรหัสตัวเลือกเดิม (ไม่ขึ้นกับตำแหน่งที่สลับ)", () => {
    const f = examFormFor("room-1", 3, "pre");
    let answers: ExamAnswer[] = [];
    // เลือกตัวเลือกที่ข้อความตรงกับตัวเลือกที่ถูกของแต่ละข้อ
    for (const it of f.items) {
      const item = TEST_ITEMS.find((t) => t.id === it.itemId)!;
      const right = it.options.find((o) => o.text === item.options[item.correctIndex])!;
      answers = withAnswer(answers, it.itemId, right.optionId);
    }
    expect(gradeExam(answers).score).toBe(10);
  });
});

describe("คำตอบ", () => {
  it("withAnswer ไม่แก้ array เดิม และตอบซ้ำแทนที่คำตอบเดิม", () => {
    const a0: ExamAnswer[] = [];
    const a1 = withAnswer(a0, 4, "b");
    const a2 = withAnswer(a1, 4, "d");
    expect(a0).toEqual([]);
    expect(a1).toEqual([{ itemId: 4, optionId: "b" }]);
    expect(a2).toEqual([{ itemId: 4, optionId: "d" }]);
    expect(chosenOption(a2, 4)).toBe("d");
    expect(chosenOption(a2, 5)).toBeNull();
  });

  it("นับข้อที่ตอบ/ยังไม่ตอบตามตำแหน่งที่แสดง", () => {
    const f = examFormFor("room-1", 14, "pre");
    let answers: ExamAnswer[] = [];
    answers = withAnswer(answers, f.items[0].itemId, "a");
    answers = withAnswer(answers, f.items[3].itemId, "c");
    expect(answeredCount(f, answers)).toBe(2);
    expect(unansweredPositions(f, answers)).toEqual([2, 3, 5, 6, 7, 8, 9, 10]);
    expect(unansweredPositions(f, [])).toHaveLength(10);
  });
});

describe("เวลา 10 นาที", () => {
  it("ทางถอย (ห้องเก่าไม่มีนาฬิกาของห้อง): เริ่มนับเมื่อกดเริ่ม — ยังไม่เริ่ม = ไม่มีเวลาหมด; เริ่มแล้ว = +10 นาที", () => {
    expect(EXAM_DURATION_MS).toBe(600_000);
    expect(examEndsAtMs(null)).toBeNull();
    expect(examEndsAtMs(1_000)).toBe(601_000);
    expect(examDeadlineMs(null, null)).toBeNull();
    expect(examDeadlineMs(null, 1_000)).toBe(601_000);
  });

  it("นาฬิกาของห้อง (Dev 8b): เวลาหมด = จุดสิ้นสุดของห้อง ไม่ขึ้นกับว่าผู้เล่นกดเริ่มเมื่อไร/ยังไม่ได้กดเริ่ม", () => {
    const clock = { phase: "pre", startedAtMs: 5_000, endsAtMs: 605_000 } as const;
    expect(examDeadlineMs(clock, null)).toBe(605_000);
    expect(examDeadlineMs(clock, 400_000)).toBe(605_000); // กดเริ่มช้า ไม่ได้เวลาเพิ่ม
    expect(examDeadlineMs(clock, 1)).toBe(605_000);
  });

  it("mm:ss และเกณฑ์ใกล้หมดเวลา (เหลือ 1 นาทีลงมา)", () => {
    expect(formatMmSs(492)).toBe("08:12");
    expect(formatMmSs(58)).toBe("00:58");
    expect(formatMmSs(0)).toBe("00:00");
    expect(formatMmSs(-3)).toBe("00:00");
    expect(isLowTime(58)).toBe(true);
    expect(isLowTime(60)).toBe(true);
    expect(isLowTime(61)).toBe(false);
  });
});

describe("เลือกหน้าจากสถานะที่เก็บไว้ (รีเฟรชแล้วกลับที่เดิม)", () => {
  it("ยังไม่เริ่ม → intro, เริ่มแล้ว → ข้อ, เปิดสรุป → summary, ส่งแล้ว → submitted (ชนะทุกอย่าง)", () => {
    expect(examViewOf(state(), false)).toBe("intro");
    expect(examViewOf(state({ startedAtMs: 5 }), false)).toBe("question");
    expect(examViewOf(state({ startedAtMs: 5 }), true)).toBe("summary");
    expect(examViewOf(state({ startedAtMs: 5, submittedAtMs: 9, submittedBy: "player" }), true)).toBe("submitted");
    expect(examViewOf(state({ submittedAtMs: 9, submittedBy: "timeout" }), false)).toBe("submitted");
  });
});

describe("ตัวเลือกยาวที่มีสูตรแฟกเตอร์", () => {
  it("วงเล็บที่มี / ไม่ตัดบรรทัดภายใน (ใช้ช่องว่างไม่ตัด) ข้อความอื่นปล่อยตามเดิม", () => {
    const parts = splitNoBreak("1.00 mol (58.44 g/1 mol) NaCl");
    expect(parts.map((p) => p.text).join("").replace(/\u00a0/g, " ")).toBe("1.00 mol (58.44 g/1 mol) NaCl");
    expect(parts.filter((p) => p.nowrap)).toHaveLength(1);
    expect(parts.find((p) => p.nowrap)!.text).toBe("(58.44\u00a0g/1\u00a0mol)");
    expect(splitNoBreak("ไม่มีวงเล็บ")).toEqual([{ text: "ไม่มีวงเล็บ", nowrap: false }]);
    expect(splitNoBreak("(เพิ่มเติม)")).toEqual([{ text: "(เพิ่มเติม)", nowrap: false }]);
  });
});
