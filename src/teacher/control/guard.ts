"use client";
/**
 * ตรวจสิทธิ์ครู (คุกกี้ httpOnly ที่เซิร์ฟเวอร์ตั้งให้) ของหน้าครู
 *
 * ทำไมไม่ใช้ teacherSession()/useTeacherGuard() ที่มีอยู่: `/api/teacher/session` ตอบเฉพาะ POST (route.ts export POST)
 * แต่ teacherSession() ใน store/teacher-client.ts เรียกด้วย GET → ได้ 405 → ถูกตีความว่า "ยังไม่ล็อกอิน" เสมอ
 * (จดไว้ในรายงานให้ผู้ประสานงานแก้ที่ต้นทาง) — ที่นี่เรียกด้วย POST ตรง ๆ และแยก "ไม่ได้ล็อกอิน" ออกจาก "ต่อเครือข่ายไม่ได้"
 */
import { useEffect, useState } from "react";
import type { TeacherSessionInfo } from "@/store/teacher-client";

/** null = ต่อเซิร์ฟเวอร์ไม่ได้ (ไม่ใช่ "ยังไม่ล็อกอิน") */
export async function fetchTeacherSession(): Promise<TeacherSessionInfo | null> {
  try {
    const res = await fetch("/api/teacher/session", { method: "POST", cache: "no-store" });
    const j = (await res.json()) as Partial<TeacherSessionInfo>;
    return { authed: j.authed === true, mode: j.mode === "supabase" ? "supabase" : "mock", configured: j.configured === true };
  } catch {
    return null;
  }
}

export type Gate = { status: "checking" } | { status: "locked" } | { status: "authed" };

/** ตรวจสิทธิ์ตอนเปิดหน้า; ต่อเครือข่ายไม่ได้ = ลองใหม่ทุก 3 วินาที (offline = true) */
export function useTeacherGate(): { gate: Gate; offline: boolean } {
  const [gate, setGate] = useState<Gate>({ status: "checking" });
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      const info = await fetchTeacherSession();
      if (!alive) return;
      if (info === null) {
        setOffline(true);
        timer = setTimeout(() => void run(), 3000);
        return;
      }
      setOffline(false);
      setGate(info.authed ? { status: "authed" } : { status: "locked" });
    };
    void run();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  return { gate, offline };
}
