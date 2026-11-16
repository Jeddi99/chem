"use client";
import { useEffect, useState } from "react";

/** สถานะเน็ตของเบราว์เซอร์ (online/offline event) — false = เน็ตหลุด */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return online;
}

/** เวลาปัจจุบัน (ms) อัปเดตทุก intervalMs — ใช้กับนับถอยหลัง (ห้ามใช้ในหน้าแล็บเพื่อแสดงนาฬิกา) */
export function useTick(intervalMs = 1000): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setT((x) => x + 1), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return t;
}
