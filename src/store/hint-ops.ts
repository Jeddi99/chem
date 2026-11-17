/**
 * คำใบ้แลกคะแนน — ตรรกะของ "การขอคำใบ้หนึ่งครั้ง" แบบบริสุทธิ์ (การ์ด Dev 7b; ADR 0003)
 * ใช้โดยที่เก็บ (mock ตอนนี้ · PgStore ฝั่งเซิร์ฟเวอร์ในการ์ด 7d) เท่านั้น — หน้าจอเรียกผ่าน GameStore.peekHint / openHint
 * ที่นี่คือจุดเดียวที่อ่านข้อความคำใบ้ (hints-text) และเลือกข้อ (pickHintRowId) → ย้ายไปอยู่หลังเซิร์ฟเวอร์ได้โดยไม่แก้หน้าจอ
 *
 * หลักการ
 *  - ผู้เล่นส่งมาแค่ (ด่าน, ครั้งที่ทำ, ระดับที่ขอ) — ข้อที่ถูกเลือกคิดจากครั้งที่ทำที่ "ที่เก็บบันทึกไว้เอง" (calc + actions + seed)
 *    ผู้เล่นจึงชี้ข้อเองไม่ได้ และปลอมว่ายังไม่เคยเปิดไม่ได้ (ระดับสะสมมาจากบันทึกการเปิดของที่เก็บ)
 *  - คำตอบไม่มีชื่อข้อ/รหัสข้อ มีแค่ระดับที่เปิดแล้ว ข้อความของระดับที่เปิดแล้ว และครั้งที่ทำที่เปิดข้อนี้ครั้งแรก
 *  - เปิดทีละระดับตามลำดับ: ขอระดับ ≤ ปัจจุบัน = อ่านซ้ำ (ไม่บันทึก ไม่เสียเพิ่ม) · ขอระดับ = ปัจจุบัน+1 = เปิดใหม่ (บันทึก 1 รายการ) · อื่น ๆ = ปฏิเสธ
 */
import { canOpenHintLevel, firstOpenedAttemptNo, hintLevelOf, hintLevelsAt, isHintLevel } from "@/core";
import { pickHintRowId } from "@/core/server";
import type { Attempt, HintLevel, HintOpenRecord } from "@/core";
import { hintTextOf } from "@/core/hints-text";
import type { HintReply } from "./types";

export interface HintContext {
  /** ครั้งที่ทำที่ที่เก็บบันทึกไว้ของ (ผู้เล่น, ด่าน, ครั้งที่) — null = ไม่มี */
  attempt: Pick<Attempt, "mission" | "attemptNo" | "calc" | "actions" | "seed"> & { inProgress: boolean } | null;
  /** บันทึกการเปิดคำใบ้ทั้งหมดของผู้เล่นคนนี้ในห้องนี้ (ทุกด่าน) */
  records: readonly HintOpenRecord[];
  /** ครูปิดด่านนี้แล้ว */
  missionClosed: boolean;
}

function rowReply(ctx: NonNullable<HintContext["attempt"]>, records: readonly HintOpenRecord[], rowId: string): HintReply {
  // ครั้งที่ขอคำใบ้ต้องยังไม่จบ → นับทุกการเปิดของด่าน ไม่ขึ้นกับเลขครั้ง (เปิดผ่านครั้งอื่นก็ต้องเห็น)
  const level = hintLevelOf(hintLevelsAt(records, ctx.mission), rowId);
  const texts: string[] = [];
  for (let l = 1; l <= level; l++) {
    const t = hintTextOf(rowId, l as HintLevel);
    if (t !== null) texts.push(t);
  }
  return { kind: "row", level, texts, firstAttemptNo: firstOpenedAttemptNo(records, ctx.mission, rowId) };
}

function pickRow(ctx: HintContext): { attempt: NonNullable<HintContext["attempt"]>; rowId: string } | "none" | "unavailable" {
  const a = ctx.attempt;
  if (!a || !a.inProgress || ctx.missionClosed) return "unavailable";
  const rowId = pickHintRowId({ mission: a.mission, calc: a.calc, actions: a.actions, seed: a.seed });
  return rowId === null ? "none" : { attempt: a, rowId };
}

/** ดูว่าตอนนี้ระบบจะให้คำใบ้ข้อไหนอยู่ในระดับใด (ไม่บันทึก ไม่หักคะแนน) */
export function peekHint(ctx: HintContext): HintReply {
  const p = pickRow(ctx);
  if (p === "none") return { kind: "none" };
  if (p === "unavailable") return { kind: "unavailable" };
  return rowReply(p.attempt, ctx.records, p.rowId);
}

/**
 * ขอเปิดระดับ level ของข้อที่ระบบเลือก — คืนคำตอบหลังเปิด + รายการที่ต้องบันทึก (null = ไม่มีอะไรต้องบันทึก)
 * "none" (ไม่มีข้อที่ขาด) ไม่บันทึกอะไร = ไม่หักคะแนน
 */
export function openHint(ctx: HintContext, level: unknown, nowMs: number): { reply: HintReply; record: HintOpenRecord | null } {
  const p = pickRow(ctx);
  if (p === "none") return { reply: { kind: "none" }, record: null };
  if (p === "unavailable") return { reply: { kind: "unavailable" }, record: null };
  const levels = hintLevelsAt(ctx.records, p.attempt.mission); // ทุกการเปิดของด่านนี้ ไม่ขึ้นกับเลขครั้ง → ไม่เปิดซ้ำ/ไม่ข้ามระดับ
  if (!isHintLevel(level) || !canOpenHintLevel(levels, p.rowId, level)) return { reply: { kind: "refused" }, record: null };
  if (level <= hintLevelOf(levels, p.rowId)) return { reply: rowReply(p.attempt, ctx.records, p.rowId), record: null }; // อ่านซ้ำ ไม่เสียเพิ่ม
  const record: HintOpenRecord = { mission: p.attempt.mission, rowId: p.rowId, level, attemptNo: p.attempt.attemptNo, atMs: nowMs };
  return { reply: rowReply(p.attempt, [...ctx.records, record], p.rowId), record };
}
