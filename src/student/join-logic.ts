/**
 * ตรรกะบริสุทธิ์ของหน้าเข้าห้อง (ไม่แตะ React/ที่เก็บ — ทดสอบได้) ข้อความตามแบบ student/01-join
 */
import type { JoinFailure } from "@/store";

export const PIN_LENGTH = 6;
export const MAX_NUMBER_DIGITS = 2;

/** เก็บเฉพาะตัวเลข (วางจากที่อื่นได้ มีช่องว่าง/ขีดคั่นก็ผ่าน) ตัดที่ 6 หลัก */
export function normalizePin(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, PIN_LENGTH);
}
export const isPinComplete = (pin: string): boolean => /^\d{6}$/.test(pin);

/**
 * ที่อยู่ปัจจุบันที่ตัด ?pin= ออก (ที่เหลือ เช่น ?device= ของ mock, hash คงเดิม) — ใช้ตอนออกจากห้องเกมบนเครื่องนี้
 * เพื่อให้รีเฟรชแล้วหน้า PIN ว่าง ไม่เติม PIN ของห้องที่จบแล้วกลับมาเอง
 */
export function urlWithoutPin(href: string): string {
  const u = new URL(href);
  u.searchParams.delete("pin");
  return u.toString();
}

/** เลขที่: เฉพาะตัวเลข ไม่เกิน 2 หลัก */
export function normalizeNumberInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, MAX_NUMBER_DIGITS);
}

/** แปลงเลขที่ที่พิมพ์เป็นจำนวนเต็ม 1-99 (null = ใช้ไม่ได้) */
export function parseStudentNumber(raw: string): number | null {
  if (!/^\d{1,2}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && n <= 99 ? n : null;
}

/** PIN จากลิงก์ QR (?pin=482917) — ใช้ได้เฉพาะ 6 หลักพอดี */
export function pinFromQuery(value: string | null): string | null {
  if (!value) return null;
  const v = value.replace(/\s/g, "");
  return /^\d{6}$/.test(v) ? v : null;
}

export interface FailureText {
  title: string;
  body: string;
}

/** ข้อความ PIN ไม่ถูก — ห้องปิด/ไม่มีห้อง ใช้ข้อความเดียวกัน (ไม่เปิดเผยข้อมูลห้องแก่คนเดา PIN) */
export const PIN_NOT_FOUND: FailureText = { title: "ไม่พบห้องเกมที่ใช้ PIN นี้", body: "ตรวจตัวเลขบนจอหน้าห้องอีกครั้ง ถ้ายังไม่ได้ ให้ถามครู" };

/** ข้อความเมื่อเข้าห้องด้วยเลขที่ไม่สำเร็จ (ไม่กล่าวหาใคร) */
export function numberFailureText(reason: JoinFailure, studentNumber: number | null): FailureText {
  switch (reason) {
    case "number-taken":
      return { title: `เลขที่ ${studentNumber} มีเครื่องอื่นใช้อยู่แล้ว`, body: "ระบบให้สิทธิ์แก่เครื่องที่เข้ามาก่อน เครื่องนี้ยังเข้าห้องไม่ได้" };
    case "bad-number":
      return { title: "เลขที่ต้องเป็นตัวเลข 1 ถึง 99", body: "ตรวจเลขที่ของเธอในห้องเรียนแล้วพิมพ์ใหม่" };
    case "room-full":
      return { title: "ห้องนี้เต็มแล้ว (60 คน)", body: "บอกครูให้ตรวจจำนวนผู้เล่นในห้อง" };
    case "room-closed":
    case "no-room":
      return PIN_NOT_FOUND;
  }
}
