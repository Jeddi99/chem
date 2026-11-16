/**
 * ตัวจัดการคำขอ HTTP (route handler เรียกฟังก์ชันเหล่านี้) — เขียนเป็นฟังก์ชัน Request → Response เพื่อเทสต์ได้โดยไม่ต้องมี Next runtime
 *  - /api/teacher/*  ต้องมีคุกกี้เซสชันครู (ออกให้เมื่อใส่ TEACHER_CODE ถูก) ตรวจก่อนอ่านเนื้อหาคำขอ
 *  - /api/play       คำสั่งผู้เล่น (ยืนยันด้วย token เครื่องใน PgStore)
 */
import { SESSION_TTL_MS, TEACHER_COOKIE, checkTeacherCode, issueSession, loginBlocked, noteLoginFailure, noteLoginSuccess, verifySession } from "./teacher-auth";
import { dispatchPlayer, dispatchTeacher, flushDoorbells, getPgStore, isTeacherOp } from "./dispatch";
import type { PgStore } from "./pg-store";
import { ForbiddenError } from "./pg-store";
import { BadRequestError } from "./validate";
import { serverMode, teacherCode } from "./env";

const BASE_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...extra } });
}

function cookieOf(request: Request, name: string): string | undefined {
  const raw = request.headers.get("cookie");
  if (!raw) return undefined;
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

/** คำขอข้ามเว็บ (CSRF): ถ้าเบราว์เซอร์ส่ง Origin มา ต้องตรงกับโฮสต์ของเรา (คุกกี้เป็น SameSite=Strict อยู่แล้ว นี่เป็นชั้นที่สอง) */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // ไม่ใช่เบราว์เซอร์ข้ามเว็บ (เช่น curl/เทสต์) — ยังต้องมีคุกกี้อยู่ดี
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return !host || new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function readJson(request: Request, maxBytes = 1_000_000): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > maxBytes) throw new BadRequestError("คำขอใหญ่เกินไป");
  try {
    const v = JSON.parse(text || "{}");
    if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error("not object");
    return v as Record<string, unknown>;
  } catch {
    throw new BadRequestError("รูปแบบคำขอไม่ถูกต้อง");
  }
}

function errorResponse(e: unknown): Response {
  if (e instanceof BadRequestError) return json({ ok: false, error: "bad-request", message: e.message }, 400);
  if (e instanceof ForbiddenError) return json({ ok: false, error: "forbidden", message: e.message }, 403);
  console.error("[chemcraft] server error", e instanceof Error ? e.message : e);
  return json({ ok: false, error: "server-error", message: "เซิร์ฟเวอร์ขัดข้อง ลองใหม่อีกครั้ง" }, 500);
}

const clientKey = (request: Request): string => (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim() || "local";
const isHttps = (request: Request): boolean => {
  try {
    return new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
  } catch {
    return false;
  }
};

export const isTeacherRequest = (request: Request): boolean => verifySession(cookieOf(request, TEACHER_COOKIE));

// ───────── ครู ─────────
export async function handleTeacherLogin(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  if (!teacherCode()) return json({ ok: false, error: "not-configured", message: "ยังไม่ได้ตั้งรหัสครูบนเซิร์ฟเวอร์ (ENV TEACHER_CODE)" }, 503);
  const key = clientKey(request);
  if (loginBlocked(key)) return json({ ok: false, error: "too-many", message: "ลองรหัสผิดหลายครั้ง รอสักครู่แล้วลองใหม่" }, 429);
  let body: Record<string, unknown>;
  try {
    body = await readJson(request, 2000);
  } catch (e) {
    return errorResponse(e);
  }
  if (!checkTeacherCode(body.code)) {
    noteLoginFailure(key);
    await new Promise((r) => setTimeout(r, 400)); // หน่วงเล็กน้อย ลดการเดา
    return json({ ok: false, error: "bad-code", message: "รหัสครูไม่ถูกต้อง" }, 401);
  }
  const session = issueSession();
  if (!session) return json({ ok: false, error: "not-configured" }, 503);
  noteLoginSuccess(key);
  const cookie = [`${TEACHER_COOKIE}=${session.value}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${session.maxAgeSec}`, ...(isHttps(request) ? ["Secure"] : [])].join("; ");
  return json({ ok: true, mode: serverMode(), ttlMs: SESSION_TTL_MS }, 200, { "Set-Cookie": cookie });
}

export async function handleTeacherLogout(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const cookie = [`${TEACHER_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0"].join("; ");
  return json({ ok: true }, 200, { "Set-Cookie": cookie });
}

export async function handleTeacherSession(request: Request): Promise<Response> {
  return json({ ok: true, authed: isTeacherRequest(request), mode: serverMode(), configured: teacherCode() !== null });
}

export async function handleTeacherOp(request: Request, getStore: () => Promise<PgStore | null> = getPgStore): Promise<Response> {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  // ตรวจรหัสครู (คุกกี้) ก่อนอย่างอื่นทั้งหมด — ไม่อ่านเนื้อหาคำขอ ไม่แตะฐานข้อมูล
  if (!isTeacherRequest(request)) return json({ ok: false, error: "unauthorized", message: "ต้องใส่รหัสครูก่อน" }, 401);
  try {
    const body = await readJson(request);
    if (!isTeacherOp(body.op)) throw new BadRequestError("คำสั่งครูไม่ถูกต้อง");
    const store = await getStore();
    if (!store) return json({ ok: true, local: true }); // โหมด mock: ข้อมูลอยู่ในเบราว์เซอร์ เซิร์ฟเวอร์แค่ยืนยันสิทธิ์ครู
    const result = await dispatchTeacher(store, body.op, body.args);
    await flushDoorbells();
    return json({ ok: true, result: result ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}

// ───────── ผู้เล่น ─────────
// จำกัดการค้น PIN/เข้าห้องต่อ IP (กันไล่เดา PIN 6 หลัก) — เพดานสูงพอให้ทั้งห้องที่ใช้ Wi-Fi เดียวกัน (NAT) เข้าพร้อมกันได้
const PIN_WINDOW_MS = 60_000;
const PIN_MAX_PER_WINDOW = 400;
const pinHits = new Map<string, { n: number; resetAt: number }>();
export function pinLookupBlocked(key: string, nowMs: number = Date.now()): boolean {
  const h = pinHits.get(key);
  if (!h || h.resetAt < nowMs) {
    pinHits.set(key, { n: 1, resetAt: nowMs + PIN_WINDOW_MS });
    return false;
  }
  h.n += 1;
  return h.n > PIN_MAX_PER_WINDOW;
}

export async function handlePlayerOp(request: Request, getStore: () => Promise<PgStore | null> = getPgStore): Promise<Response> {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  try {
    const body = await readJson(request);
    if ((body.op === "findRoomByPin" || body.op === "joinRoom") && pinLookupBlocked(clientKey(request))) return json({ ok: false, error: "too-many", message: "ลองหลายครั้งเกินไป รอสักครู่" }, 429);
    const store = await getStore();
    if (!store) return json({ ok: false, error: "not-configured", message: "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า Supabase" }, 503);
    const result = await dispatchPlayer(store, body.op, body.args);
    await flushDoorbells();
    return json({ ok: true, result: result ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}
