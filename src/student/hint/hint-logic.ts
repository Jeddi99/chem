/**
 * แผ่นคำใบ้ — ตรรกะบริสุทธิ์ (การ์ด Dev 7b; แบบ design/r3-hints/student/01-02) ทดสอบได้โดยไม่ต้องมีหน้าจอ
 * ไม่มีข้อความคำใบ้ที่นี่ (ข้อความคำใบ้มาจาก GameStore.peekHint/openHint เท่านั้น) — มีแต่ชื่อระดับและตัวเลขราคาที่แบบกำหนด
 * ราคา/ชื่อระดับใช้ค่าเดียวกับแกนคะแนน (core hintDeductPct) ไม่พิมพ์ตัวเลขซ้ำ
 */
import { HINT_LEVEL_LIST, hintCount, hintDeductPct, hintLevelsAt } from "@/core";
import type { HintLevel, HintOpenRecord, MissionId } from "@/core";
import type { HintReply, StoredAttempt } from "@/store";
import { openAttempt, pendingRedo } from "../attempts";

/** ชื่อระดับตามแบบ (ADR 0003 ข้อ 3) — ไม่ใช่ข้อความคำใบ้ */
export const HINT_LEVEL_NAME: Readonly<Record<HintLevel, string>> = { 1: "ทวนหลักการ", 2: "ชี้ส่วนที่ควรดู", 3: "บอกเกือบครบ" };

/** กันแตะซ้ำแล้วข้ามระดับ: ปุ่มเปิดระดับถัดไปกดไม่ได้ช่วงแรกหลังเปลี่ยนระดับ (แบบ: 0.6 วินาที ใช้ aria-disabled ไม่ใช้ disabled) */
export const HINT_GUARD_MS = 600;

export { HINT_LEVEL_LIST };

/** จำนวนข้อที่เปิดคำใบ้แล้วในด่านนี้ (นับข้อ ไม่ใช่ระดับ) — ตัวเลขบนปุ่ม ไม่มีเลข 0 */
export function hintCountOf(records: readonly HintOpenRecord[], mission: MissionId): number {
  return hintCount(hintLevelsAt(records, mission));
}

/** ชื่อปุ่มสำหรับโปรแกรมอ่านจอ (ตัวเลขบนปุ่มซ่อนจากโปรแกรมอ่านจอไม่ให้อ่านซ้ำ) */
export function hintButtonLabel(count: number): string {
  return count > 0 ? `ขอคำใบ้ เปิดแล้ว ${count} ข้อในด่านนี้` : "ขอคำใบ้ ยังไม่เปิดในด่านนี้";
}

/** ครั้งที่ทำที่ขอคำใบ้ได้: ครั้งที่กำลังทำ หรือครั้งที่เกินขีดรอเททิ้ง (ครั้งที่จบมีผลแล้วไม่มีปุ่มคำใบ้) */
export function hintAttemptOf(attempts: readonly StoredAttempt[], mission: MissionId): StoredAttempt | null {
  return openAttempt(attempts, mission) ?? pendingRedo(attempts, mission);
}

export type SheetView =
  | { kind: "pre" }
  | { kind: "none" }
  | {
      kind: "row";
      level: HintLevel;
      texts: string[];
      /** เปิดไว้ตั้งแต่ครั้งก่อน ๆ ติดมาในครั้งที่ทำนี้ (แบบ 5, 5b) — null = เปิดในครั้งที่ทำนี้ (แบบ 2-4) */
      carriedFrom: number | null;
    };

/** แปลงคำตอบของที่เก็บเป็นสิ่งที่แผ่นแสดง — null = ต้องอ่านใหม่ (ระดับที่ขอข้ามลำดับ) */
export function sheetViewOf(reply: HintReply, attemptNo: number): SheetView | null {
  switch (reply.kind) {
    case "none":
    case "unavailable":
      return { kind: "none" };
    case "refused":
      return null;
    case "row": {
      if (reply.level === 0) return { kind: "pre" };
      const carried = reply.firstAttemptNo !== null && reply.firstAttemptNo < attemptNo ? reply.firstAttemptNo : null;
      return { kind: "row", level: reply.level, texts: reply.texts, carriedFrom: carried };
    }
  }
}

export function sheetTitle(v: SheetView): string {
  if (v.kind === "pre") return "ขอคำใบ้";
  if (v.kind === "none") return "ไม่มีคำใบ้ตอนนี้";
  return v.carriedFrom !== null ? "คำใบ้ที่เปิดไว้แล้ว" : "คำใบ้";
}

/** ระดับถัดไปที่เปิดได้ + ราคา (null = เปิดครบ 3 ระดับแล้ว) · levelNow = ระดับสูงสุดที่เปิดแล้ว (0 = ยังไม่เปิด) */
export function nextOffer(levelNow: 0 | HintLevel): { level: HintLevel; pct: number; nowPct: number } | null {
  if (levelNow >= 3) return null;
  const level = (levelNow + 1) as HintLevel;
  return { level, pct: hintDeductPct(level), nowPct: hintDeductPct(levelNow) };
}

/** ร้อยละที่ข้อนี้ถูกหักตามระดับสูงสุดที่เปิด */
export function levelPct(level: HintLevel): number {
  return hintDeductPct(level);
}
