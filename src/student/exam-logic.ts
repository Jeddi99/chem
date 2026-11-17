/**
 * ตรรกะบริสุทธิ์ของหน้าสอบ (ไม่แตะ React/ที่เก็บ — ทดสอบได้)
 * การสลับข้อ/ตัวเลือกและการตรวจคะแนนอยู่ใน core (buildExamForm/gradeExam) หน้าจอไม่คำนวณคะแนนเอง และไม่แสดงคะแนนหรือเฉลย
 */
import { buildExamForm } from "@/core";
import type { ExamAnswer, ExamForm, OptionId } from "@/core";
import { EXAM_DURATION_MS, type ExamClock, type ExamPhaseId, type ExamState } from "@/store";

export { EXAM_DURATION_MS };

/** seed ต่อผู้เล่นต่อชุด: ห้อง + เลขที่ + ก่อน/หลัง (ตาม core/exam.ts) — เครื่องเดิมรีเฟรชแล้วเห็นแบบเดิม */
export const examSeed = (roomId: string, studentNumber: number, phase: ExamPhaseId): string => `${roomId}:${studentNumber}:${phase}`;

/** ฟอร์มข้อสอบของผู้เล่นคนนี้ (ไม่มีเฉลย) — จุดเดียวที่หน้าจอได้ฟอร์ม Dev 3 เปลี่ยนเป็นขอจากเซิร์ฟเวอร์ได้โดยไม่แก้หน้าจอ */
export function examFormFor(roomId: string, studentNumber: number, phase: ExamPhaseId): ExamForm {
  return buildExamForm(examSeed(roomId, studentNumber, phase));
}

/** optionId ที่เลือกไว้ของข้อ (null = ยังไม่ตอบ) */
export function chosenOption(answers: readonly ExamAnswer[], itemId: number): OptionId | null {
  let out: OptionId | null = null;
  for (const a of answers) if (a.itemId === itemId) out = a.optionId;
  return out;
}

/** ตั้งคำตอบของข้อ (ไม่แก้ array เดิม; ตอบซ้ำ = แทนที่) เก็บเฉพาะข้อที่ตอบ */
export function withAnswer(answers: readonly ExamAnswer[], itemId: number, optionId: OptionId): ExamAnswer[] {
  return [...answers.filter((a) => a.itemId !== itemId), { itemId, optionId }];
}

/** ตำแหน่ง (1-10) ของข้อที่ยังไม่ตอบ ตามลำดับที่แสดงให้ผู้เล่นคนนี้ */
export function unansweredPositions(form: ExamForm, answers: readonly ExamAnswer[]): number[] {
  return form.items.filter((it) => chosenOption(answers, it.itemId) === null).map((it) => it.position);
}

export function answeredCount(form: ExamForm, answers: readonly ExamAnswer[]): number {
  return form.items.length - unansweredPositions(form, answers).length;
}

/** เวลาที่ตัวนับจะหมด (null = ไม่รู้): นาฬิกาของห้อง (เวลาเซิร์ฟเวอร์ ทุกเครื่องหมดพร้อมกัน) ถ้ามี ไม่งั้น (ห้องเก่าที่ไม่มีนาฬิกา) นับจากที่ผู้เล่นกดเริ่ม */
export const examDeadlineMs = (clock: ExamClock | null, startedAtMs: number | null): number | null => (clock ? clock.endsAtMs : examEndsAtMs(startedAtMs));

/** เวลาที่ตัวนับจะหมดแบบเดิม (นับจากที่ผู้เล่นกดเริ่ม) — ใช้เป็นทางถอยสำหรับห้องที่ไม่มีนาฬิกาของห้อง (null = ยังไม่กดเริ่ม) */
export const examEndsAtMs = (startedAtMs: number | null): number | null => (startedAtMs === null ? null : startedAtMs + EXAM_DURATION_MS);

/** เหลือไม่ถึงหนึ่งนาที → ตัวนับเปลี่ยนเป็นสีส้มตัวหนา (ไม่มีเสียง/สั่น) */
export const isLowTime = (remainingSec: number): boolean => remainingSec <= 60;

/** 08:12 รูปแบบ mm:ss */
export function formatMmSs(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export type ExamView = "intro" | "question" | "summary" | "submitted";

/** หน้าที่ต้องแสดงจากสถานะที่เก็บไว้ (รีเฟรชแล้วกลับมาที่เดิม) summary เป็นสถานะของหน้าจอเท่านั้น */
export function examViewOf(state: ExamState, showSummary: boolean): ExamView {
  if (state.submittedAtMs !== null) return "submitted";
  if (state.startedAtMs === null) return "intro";
  return showSummary ? "summary" : "question";
}

/** ตัวคั่นข้อความตัวเลือกยาว: วงเล็บที่มี "/" (สูตรแฟกเตอร์) ไม่ตัดบรรทัดภายใน แต่ขึ้นบรรทัดใหม่ทั้งก้อนได้ ไม่ล้นที่ 320px */
export function splitNoBreak(text: string): Array<{ text: string; nowrap: boolean }> {
  const out: Array<{ text: string; nowrap: boolean }> = [];
  let last = 0;
  for (const m of text.matchAll(/\(([^()]{3,30})\)/g)) {
    if (m.index === undefined || m[1].indexOf("/") <= 0) continue;
    if (m.index > last) out.push({ text: text.slice(last, m.index), nowrap: false });
    out.push({ text: m[0].replace(/ /g, "\u00a0"), nowrap: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), nowrap: false });
  return out;
}
