"use client";
/**
 * ตรวจสิทธิ์ครู (คุกกี้ httpOnly ที่เซิร์ฟเวอร์ตั้งให้) ของจอโปรเจกเตอร์
 *
 * ทำไมไม่ใช้ useTeacherGuard() ใน src/teacher/hooks.ts: `/api/teacher/session` ตอบเฉพาะ POST (route.ts export POST)
 * แต่ teacherSession() ใน src/store/teacher-client.ts เรียกด้วย GET → ได้ 405 → ถูกตีความว่า "ยังไม่ล็อกอิน" เสมอ
 * (แจ้งผู้ประสานงานให้แก้ที่ต้นทาง — เมื่อแก้แล้วเปลี่ยนกลับไปใช้ useTeacherGuard() ได้ ชนิดผลลัพธ์ใกล้เคียงกัน)
 * ที่นี่เรียก POST ตรง ๆ และแยก "ยังไม่ล็อกอิน" ออกจาก "ต่อเซิร์ฟเวอร์ไม่ได้"
 *  - locked: ตรวจซ้ำทุก 3 วินาที (ครูใส่รหัสที่แท็บอื่นของเครื่องนี้ → จอเปิดเอง)
 *  - offline: ลองใหม่ทุก 3 วินาที
 *  - authed: ไม่โพลต่อ (คุกกี้หมดอายุกลางคาบ → หน้าเรียก recheck เมื่อคำสั่งครูตอบ 401)
 */
import { useCallback, useEffect, useState } from "react";

export type ProjectorGuard = "checking" | "locked" | "offline" | "authed";

const RETRY_MS = 3000;

/** null = ต่อเซิร์ฟเวอร์ไม่ได้ (ไม่ใช่ "ยังไม่ล็อกอิน") */
export async function fetchTeacherAuthed(): Promise<boolean | null> {
  try {
    const res = await fetch("/api/teacher/session", { method: "POST", cache: "no-store" });
    const j = (await res.json()) as { authed?: boolean };
    return j.authed === true;
  } catch {
    return null;
  }
}

export function useProjectorGuard(): { guard: ProjectorGuard; recheck: () => void } {
  const [guard, setGuard] = useState<ProjectorGuard>("checking");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void fetchTeacherAuthed().then((authed) => {
      if (!alive) return;
      setGuard(authed === null ? "offline" : authed ? "authed" : "locked");
      if (authed !== true) timer = setTimeout(() => setTick((t) => t + 1), RETRY_MS);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [tick]);
  return { guard, recheck: useCallback(() => setTick((t) => t + 1), []) };
}
