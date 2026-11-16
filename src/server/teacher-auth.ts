/**
 * รหัสครู + คุกกี้เซสชันครู (ตรวจฝั่งเซิร์ฟเวอร์เท่านั้น)
 *  - รหัสมาจาก ENV TEACHER_CODE ไม่อยู่ในโค้ด/บันเดิลฝั่ง client เลย; ไม่ตั้ง ENV = ปฏิเสธทุกรหัส (fail closed)
 *  - เทียบรหัสแบบเวลาคงที่ (timingSafeEqual บน sha256) กันการเดาจากเวลาตอบ
 *  - คุกกี้ = v1.<หมดอายุ ms>.<HMAC-SHA256(secret, "teacher.v1." + หมดอายุ)> httpOnly SameSite=Strict
 *  - จำกัดการลองรหัสผิดต่อ IP (ในหน่วยความจำของอินสแตนซ์ — กันเดาแบบง่าย ไม่ใช่ rate limit ระดับระบบ)
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { sessionSecret, teacherCode } from "./env";

export const TEACHER_COOKIE = "cc_teacher";
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const sha = (s: string): Buffer => createHash("sha256").update(s).digest();

export function checkTeacherCode(input: unknown): boolean {
  const expected = teacherCode();
  if (!expected || typeof input !== "string" || input.length === 0 || input.length > 200) return false;
  return timingSafeEqual(sha(input), sha(expected));
}

function sign(exp: number, secret: string): string {
  return createHmac("sha256", secret).update(`teacher.v1.${exp}`).digest("hex");
}

export function issueSession(nowMs: number = Date.now()): { value: string; maxAgeSec: number } | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const exp = nowMs + SESSION_TTL_MS;
  return { value: `v1.${exp}.${sign(exp, secret)}`, maxAgeSec: Math.floor(SESSION_TTL_MS / 1000) };
}

export function verifySession(value: string | undefined | null, nowMs: number = Date.now()): boolean {
  const secret = sessionSecret();
  if (!secret || typeof value !== "string") return false;
  const m = /^v1\.(\d{10,16})\.([0-9a-f]{64})$/.exec(value);
  if (!m) return false;
  const exp = Number(m[1]);
  if (!Number.isFinite(exp) || exp < nowMs) return false;
  const want = Buffer.from(sign(exp, secret), "hex");
  const got = Buffer.from(m[2], "hex");
  return want.length === got.length && timingSafeEqual(want, got);
}

// ───────── จำกัดการลองรหัสผิด ─────────
const WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILS = 10;
const fails = new Map<string, { n: number; resetAt: number }>();

export function loginBlocked(key: string, nowMs: number = Date.now()): boolean {
  const f = fails.get(key);
  if (!f) return false;
  if (f.resetAt < nowMs) {
    fails.delete(key);
    return false;
  }
  return f.n >= MAX_FAILS;
}

export function noteLoginFailure(key: string, nowMs: number = Date.now()): void {
  const f = fails.get(key);
  if (!f || f.resetAt < nowMs) fails.set(key, { n: 1, resetAt: nowMs + WINDOW_MS });
  else f.n += 1;
}

export function noteLoginSuccess(key: string): void {
  fails.delete(key);
}

export function resetLoginThrottleForTests(): void {
  fails.clear();
}
