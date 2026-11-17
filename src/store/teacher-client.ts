/**
 * ฝั่ง client ของคำสั่งครู — ทุกคำสั่งไปผ่านเซิร์ฟเวอร์ (`/api/teacher/op`) ซึ่งตรวจคุกกี้รหัสครูก่อนเสมอ
 *  - รหัสครูไม่อยู่ในโค้ดฝั่งนี้ (ส่งไปตรวจที่ `/api/teacher/login` แล้วได้คุกกี้ httpOnly กลับมา)
 *  - โหมด Supabase: เซิร์ฟเวอร์ทำคำสั่งกับฐานข้อมูลจริงแล้วตอบผล
 *  - โหมด mock: เซิร์ฟเวอร์ตอบ `{local:true}` (แค่ยืนยันสิทธิ์) แล้วฝั่งนี้ทำคำสั่งกับ localStorage ของเบราว์เซอร์เอง
 *    (ข้อมูล mock อยู่ในเบราว์เซอร์ จึงบังคับสิทธิ์จริงไม่ได้ — บังคับจริงเฉพาะโหมด Supabase)
 */
import type { TeacherOps } from "./types";

export class TeacherUnauthorizedError extends Error {
  constructor(message = "ต้องใส่รหัสครูก่อน") {
    super(message);
    this.name = "TeacherUnauthorizedError";
  }
}

export interface TeacherSessionInfo {
  authed: boolean;
  mode: "supabase" | "mock";
  /** เซิร์ฟเวอร์ตั้ง TEACHER_CODE แล้วหรือยัง */
  configured: boolean;
}

export type TeacherLoginResult = { ok: true; mode: "supabase" | "mock" } | { ok: false; error: "bad-code" | "not-configured" | "too-many" | "network"; message: string };

export async function teacherSession(): Promise<TeacherSessionInfo> {
  try {
    const res = await fetch("/api/teacher/session", { method: "POST", cache: "no-store" });
    const j = (await res.json()) as Partial<TeacherSessionInfo>;
    return { authed: j.authed === true, mode: j.mode === "supabase" ? "supabase" : "mock", configured: j.configured === true };
  } catch {
    return { authed: false, mode: "mock", configured: false };
  }
}

export async function teacherLogin(code: string): Promise<TeacherLoginResult> {
  try {
    const res = await fetch("/api/teacher/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    const j = (await res.json()) as { ok?: boolean; mode?: string; error?: string; message?: string };
    if (res.ok && j.ok) return { ok: true, mode: j.mode === "supabase" ? "supabase" : "mock" };
    const error = j.error === "not-configured" || j.error === "too-many" ? j.error : "bad-code";
    return { ok: false, error, message: j.message ?? "รหัสครูไม่ถูกต้อง" };
  } catch {
    return { ok: false, error: "network", message: "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง" };
  }
}

export async function teacherLogout(): Promise<void> {
  try {
    await fetch("/api/teacher/logout", { method: "POST" });
  } catch {
    /* ออกจากระบบไม่สำเร็จ = คุกกี้หมดอายุเอง (12 ชม.) */
  }
}

async function callTeacher(op: string, args: unknown[]): Promise<{ local: true } | { local: false; result: unknown }> {
  const res = await fetch("/api/teacher/op", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, args }), cache: "no-store" });
  if (res.status === 401) throw new TeacherUnauthorizedError();
  const j = (await res.json().catch(() => null)) as { ok?: boolean; local?: boolean; result?: unknown; message?: string } | null;
  if (!res.ok || !j?.ok) throw new Error(j?.message ?? `คำสั่งครูล้มเหลว (${res.status})`);
  return j.local ? { local: true } : { local: false, result: j.result };
}

/**
 * โหมด mock เท่านั้น: เซิร์ฟเวอร์ตอบ `{local:true}` แล้วทำคำสั่งกับ mock store ในเบราว์เซอร์ — โหลดด้วย require ในกิ่งที่ตัดออกได้เมื่อ build โหมด Supabase
 * (เงื่อนไขเขียนด้วย process.env.NEXT_PUBLIC_* ตรง ๆ ในไฟล์นี้ — ดูเหตุผลที่ store/index.ts; Dev 8: mock store มีเนื้อหาลับ ห้ามอยู่ในบันเดิลโหมด Supabase)
 */
function localTeacherOps(): Record<string, (...a: unknown[]) => Promise<unknown>> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require("./mock-store") as typeof import("./mock-store")).mockStore.teacher as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
  }
  throw new Error("เซิร์ฟเวอร์ตอบโหมด mock แต่แอปถูก build โหมด Supabase");
}

const OPS = ["createRoom", "listRooms", "openNextPhase", "startClosing", "finalizeClosing", "closeNow", "unlockNumber", "deleteRoom", "listPlayers", "getSnapshot", "getProjectorState", "setProjectorView"] as const;

/** คำสั่งครูทั้งชุด — ผ่านเซิร์ฟเวอร์ทุกครั้ง (ไม่มีคุกกี้ = TeacherUnauthorizedError และไม่แตะข้อมูลเลย แม้โหมด mock) */
export function getTeacherOps(): TeacherOps {
  const ops: Record<string, (...args: unknown[]) => Promise<unknown>> = {};
  for (const op of OPS) {
    ops[op] = async (...args: unknown[]) => {
      const r = await callTeacher(op, args);
      if (r.local) return localTeacherOps()[op](...args);
      return r.result;
    };
  }
  return ops as unknown as TeacherOps;
}
