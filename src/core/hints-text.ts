/**
 * ทางเข้าเดียวของข้อความคำใบ้ (ข้อมูลสร้างจาก docs/HINTS.md → hints.data.ts)
 * ผู้ใช้ที่ถูกต้องคือ GameStore (mock และฝั่งเซิร์ฟเวอร์) เท่านั้น — component ห้าม import ไฟล์นี้หรือ hints.data.ts
 * ไม่ถูก export ผ่าน core/index.ts โดยตั้งใจ (ดูหัวไฟล์ hints.data.ts)
 */
import { HINT_TEXTS, HINTS_SOURCE } from "./hints.data";
import type { HintLevel } from "./types";

export { HINTS_SOURCE };

/** ข้อความคำใบ้ของข้อและระดับ — null ถ้าไม่มีข้อนั้น (ไม่ throw: ค่านำเข้ามาจากคำขอของผู้เล่น) */
export function hintTextOf(rowId: string, level: HintLevel): string | null {
  const row = Object.prototype.hasOwnProperty.call(HINT_TEXTS, rowId) ? HINT_TEXTS[rowId] : undefined;
  return row ? (row[level - 1] ?? null) : null;
}

/** id ข้อทั้งหมดที่มีข้อความ (ใช้ตรวจความครบ) */
export function hintTextRowIds(): string[] {
  return Object.keys(HINT_TEXTS);
}
