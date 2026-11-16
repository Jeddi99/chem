"use client";
/**
 * hooks ของจอโปรเจกเตอร์ — ทั้งหมดอ่านค่าจากเบราว์เซอร์ผ่าน useSyncExternalStore / interval (ไม่เรียกฟังก์ชันไม่บริสุทธิ์ใน render)
 */
import { useEffect, useState, useSyncExternalStore } from "react";

export const STAGE_W = 1920;
export const STAGE_H = 1080;

const subscribeResize = (cb: () => void): (() => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

/** อัตราย่อ/ขยายของเวทีขนาดออกแบบ 1920×1080 ให้พอดีหน้าต่าง (หน้าต่าง 1920×1080 พอดี = 1) */
export function useStageScale(): number {
  return useSyncExternalStore(
    subscribeResize,
    () => Math.round(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H) * 10000) / 10000,
    () => 1,
  );
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

/** ผู้ใช้ตั้ง "ลดการเคลื่อนไหว" (R-13) */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(REDUCED_QUERY);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

/** เบราว์เซอร์รายงานว่าออฟไลน์ */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/** เวลาเครื่องนี้ (ms) อัปเดตทุก intervalMs — ใช้กับวงแหวนนับถอยหลังและเช็กข้อมูลค้าง */
export function useNowMs(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
