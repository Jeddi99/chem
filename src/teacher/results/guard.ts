"use client";
/**
 * ตรวจสิทธิ์ครูของหน้าผลวิจัย (คุกกี้ httpOnly ที่เซิร์ฟเวอร์ตั้งให้ตอนล็อกอิน)
 *
 * ทำไมไม่ใช้ useTeacherGuard() ของ src/teacher/hooks.ts: `/api/teacher/session` รับเฉพาะ POST (route.ts export POST)
 * แต่ teacherSession() ใน src/store/teacher-client.ts เรียกด้วย GET → 405 → ถูกตีความว่า "ยังไม่ล็อกอิน" เสมอ
 * (บั๊กต้นทาง — ไฟล์นอกขอบเขตการ์ดนี้ ไม่แก้ รายงานผู้ประสานงานแล้ว) ที่นี่เรียกด้วย POST ตรง ๆ
 * เมื่อแก้ teacherSession() แล้วเปลี่ยนกลับไปใช้ useTeacherGuard() ได้เลย (ชนิดผลลัพธ์ใกล้เคียงกัน)
 */
import { useCallback, useEffect, useState } from "react";

export type Gate = { status: "checking" } | { status: "locked" } | { status: "authed" };

/** null = ต่อเซิร์ฟเวอร์ไม่ได้ (ไม่ใช่ "ยังไม่ล็อกอิน") */
async function fetchAuthed(): Promise<boolean | null> {
  try {
    const res = await fetch("/api/teacher/session", { method: "POST", cache: "no-store" });
    const j = (await res.json()) as { authed?: boolean };
    return j.authed === true;
  } catch {
    return null;
  }
}

/** ต่อเครือข่ายไม่ได้ = ลองใหม่ทุก 3 วินาที (ไม่ถือว่าล็อกเอาท์) */
export function useTeacherGate(): { gate: Gate; recheck: () => void } {
  const [gate, setGate] = useState<Gate>({ status: "checking" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      const authed = await fetchAuthed();
      if (!alive) return;
      if (authed === null) {
        timer = setTimeout(() => void run(), 3000);
        return;
      }
      setGate(authed ? { status: "authed" } : { status: "locked" });
    };
    void run();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [tick]);
  return { gate, recheck: useCallback(() => setTick((t) => t + 1), []) };
}
