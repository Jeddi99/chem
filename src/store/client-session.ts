/**
 * ตัวตนของ "เครื่อง" นี้ + เซสชันผู้เล่นที่เก็บในเครื่อง (localStorage) — ใช้กลับเข้าห้องเองหลังรีเฟรช/ปิดเปิดแท็บ/เน็ตหลุด
 * mock เท่านั้น: เปิดแท็บเพิ่มเป็น "เครื่องอื่น" ด้วย ?device=<ชื่อ> (แต่ละชื่อมี token และเซสชันของตัวเอง)
 */
import type { PlayerSession } from "./types";

const PREFIX = "chemcraft:device:";

export function deviceName(): string {
  if (typeof window === "undefined") return "main";
  const q = new URLSearchParams(window.location.search).get("device");
  return q && /^[a-z0-9_-]{1,24}$/i.test(q) ? q : "main";
}

interface DeviceRecord {
  token: string;
  session: PlayerSession | null;
  /** แฟลกหน้าจอที่ต้องจำข้ามรีเฟรช (เช่น รับทราบหน้าเข้าสาย) เก็บเป็นคู่ key/ค่า */
  flags: Record<string, string>;
}

function read(name: string): DeviceRecord {
  try {
    const raw = window.localStorage.getItem(PREFIX + name);
    if (raw) {
      const rec = JSON.parse(raw) as DeviceRecord;
      if (rec && typeof rec.token === "string") return { token: rec.token, session: rec.session ?? null, flags: rec.flags ?? {} };
    }
  } catch {
    /* ข้อมูลเสีย → สร้างใหม่ */
  }
  const token = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return { token, session: null, flags: {} };
}

function write(name: string, rec: DeviceRecord): void {
  window.localStorage.setItem(PREFIX + name, JSON.stringify(rec));
}

export function getDeviceToken(): string {
  const name = deviceName();
  const rec = read(name);
  write(name, rec); // เก็บ token ที่เพิ่งสร้างไว้ด้วย
  return rec.token;
}

export function loadSession(): PlayerSession | null {
  return read(deviceName()).session;
}

export function saveSession(session: PlayerSession): void {
  const name = deviceName();
  const rec = read(name);
  rec.session = session;
  write(name, rec);
}

export function clearSession(): void {
  const name = deviceName();
  const rec = read(name);
  rec.session = null;
  rec.flags = {};
  write(name, rec);
}

export function getFlag(key: string): string | null {
  return read(deviceName()).flags[key] ?? null;
}

export function setFlag(key: string, value: string): void {
  const name = deviceName();
  const rec = read(name);
  rec.flags[key] = value;
  write(name, rec);
}
