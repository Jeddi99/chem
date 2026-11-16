"use client";
/**
 * ตัวช่วยของหน้าครู/จอโปรเจกเตอร์ (client) — เช็กสิทธิ์ครู และดึงข้อมูลห้องแบบ "กริ่ง + polling"
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getStore } from "@/store";
import { teacherSession, type TeacherSessionInfo } from "@/store/teacher-client";

export type GuardState = { status: "checking" } | { status: "locked"; info: TeacherSessionInfo } | { status: "authed"; info: TeacherSessionInfo };

/** ตรวจว่ามีคุกกี้ครูไหม (ไม่มี → locked ให้หน้าไปที่ /teacher) */
export function useTeacherGuard(): { guard: GuardState; recheck: () => void } {
  const [guard, setGuard] = useState<GuardState>({ status: "checking" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void teacherSession().then((info) => {
      if (alive) setGuard(info.authed ? { status: "authed", info } : { status: "locked", info });
    });
    return () => {
      alive = false;
    };
  }, [tick]);
  return { guard, recheck: useCallback(() => setTick((t) => t + 1), []) };
}

/**
 * โหลดข้อมูลของห้องเป็นระยะ: โหลดทันที + ทุกครั้งที่สถานะห้องเปลี่ยน (กริ่ง/storage) + ทุก intervalMs
 * (ไม่เรียกซ้อน และห่างกันอย่างน้อย minGapMs)
 */
export function useRoomData<T>(roomId: string | null, loader: (roomId: string) => Promise<T>, intervalMs = 4000, minGapMs = 700): { data: T | null; error: string | null; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });
  const reloadRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!roomId) return;
    let stopped = false;
    let busy = false;
    let again = false;
    let lastAt = 0;
    let gapTimer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      if (stopped) return;
      if (busy) {
        again = true;
        return;
      }
      const wait = lastAt + minGapMs - Date.now();
      if (wait > 0) {
        if (!gapTimer) gapTimer = setTimeout(() => ((gapTimer = undefined), void run()), wait);
        return;
      }
      busy = true;
      lastAt = Date.now();
      try {
        const v = await loaderRef.current(roomId);
        if (!stopped) {
          setData(v);
          setError(null);
        }
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ");
      } finally {
        busy = false;
        if (again && !stopped) {
          again = false;
          void run();
        }
      }
    };
    reloadRef.current = () => void run();
    void run();
    const unsub = getStore().subscribeRoom(roomId, () => void run());
    const timer = setInterval(() => void run(), intervalMs);
    return () => {
      stopped = true;
      unsub();
      clearInterval(timer);
      if (gapTimer) clearTimeout(gapTimer);
    };
  }, [roomId, intervalMs, minGapMs]);

  return { data, error, reload: useCallback(() => reloadRef.current(), []) };
}
