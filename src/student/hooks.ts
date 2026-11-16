"use client";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

/** สถานะเน็ตของเบราว์เซอร์ (online/offline event) — false = เน็ตหลุด */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    // เปิดหน้ามาตอนเน็ตหลุดอยู่แล้ว (อ่านค่าใน timer ไม่ setState ตรง ๆ ใน effect)
    const t = window.setTimeout(sync, 0);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return online;
}

/** ช่วงลองต่อเน็ตใหม่ (วินาที) และเวลาที่แถบ "กลับเข้าห้องแล้ว" ค้างอยู่ก่อนหายเอง */
export const NET_RETRY_EVERY_SEC = 5;
export const NET_BACK_BANNER_MS = 4000;

export interface NetStatus {
  /** เบราว์เซอร์รายงานว่ามีเน็ต */
  online: boolean;
  /** เพิ่งต่อกลับได้ (แถบเขียว "กลับเข้าห้องแล้ว" แสดงไม่กี่วินาทีแล้วหายเอง) */
  justBack: boolean;
  /** ลองต่อครั้งที่เท่าไร (นับตั้งแต่หลุดครั้งล่าสุด) */
  attempt: number;
  /** อีกกี่วินาทีจะลองต่อครั้งถัดไป */
  secondsToRetry: number;
  /** กดลองต่อทันที (ไม่ต้องกดก็ต่อเอง) */
  retryNow: () => void;
}

interface NetState {
  online: boolean;
  justBack: boolean;
  attempt: number;
  secondsToRetry: number;
}
type NetAction = { t: "status"; online: boolean } | { t: "tick" } | { t: "retry" } | { t: "hide-back" };

const NET_INIT: NetState = { online: true, justBack: false, attempt: 0, secondsToRetry: NET_RETRY_EVERY_SEC };

/** ตัวลดสถานะเน็ต (ฟังก์ชันบริสุทธิ์ — ทดสอบได้) */
export function netReducer(s: NetState, a: NetAction): NetState {
  switch (a.t) {
    case "status":
      if (a.online === s.online) return s;
      return a.online ? { online: true, justBack: true, attempt: 0, secondsToRetry: NET_RETRY_EVERY_SEC } : { online: false, justBack: false, attempt: 1, secondsToRetry: NET_RETRY_EVERY_SEC };
    case "tick":
      if (s.online) return s;
      return s.secondsToRetry <= 1 ? { ...s, attempt: s.attempt + 1, secondsToRetry: NET_RETRY_EVERY_SEC } : { ...s, secondsToRetry: s.secondsToRetry - 1 };
    case "retry":
      return s.online ? s : { ...s, attempt: s.attempt + 1, secondsToRetry: NET_RETRY_EVERY_SEC };
    case "hide-back":
      return s.justBack ? { ...s, justBack: false } : s;
  }
}
export const NET_INITIAL_STATE = NET_INIT;
export type { NetState, NetAction };

/**
 * สถานะเน็ตสำหรับแถบ "เน็ตหลุด กำลังต่อใหม่" / "กลับเข้าห้องแล้ว" (R-12)
 * ข้อมูลของผู้เล่นเก็บในเครื่องทุกการกระทำอยู่แล้ว เน็ตหลุดจึงไม่ทำให้อะไรหาย — hook นี้แค่บอกสถานะให้ผู้เล่นรู้
 * เรียกครั้งเดียวต่อแอป (ที่ StudentProvider) แล้วอ่านจาก useStudent().net
 */
export function useNetStatus(): NetStatus {
  const [s, dispatch] = useReducer(netReducer, NET_INIT);

  useEffect(() => {
    const sync = () => dispatch({ t: "status", online: navigator.onLine });
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    const t0 = window.setTimeout(sync, 0);
    return () => {
      window.clearTimeout(t0);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    if (s.online) return;
    const id = window.setInterval(() => dispatch({ t: "tick" }), 1000);
    return () => window.clearInterval(id);
  }, [s.online]);

  useEffect(() => {
    if (!s.justBack) return;
    const t = window.setTimeout(() => dispatch({ t: "hide-back" }), NET_BACK_BANNER_MS);
    return () => window.clearTimeout(t);
  }, [s.justBack]);

  const retryNow = useCallback(() => {
    dispatch({ t: "retry" });
    dispatch({ t: "status", online: navigator.onLine });
  }, []);

  return useMemo(() => ({ online: s.online, justBack: s.justBack, attempt: s.attempt, secondsToRetry: s.secondsToRetry, retryNow }), [s.online, s.justBack, s.attempt, s.secondsToRetry, retryNow]);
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

/**
 * เวลาที่เหลือ (วินาที ปัดขึ้น) จนถึง endsAtMs ตามนาฬิกา now() — null เมื่อ endsAtMs เป็น null (ยังไม่เริ่ม)
 * ค่าเป็น 0 เมื่อหมดเวลา อัปเดตจาก timer (ไม่เรียกฟังก์ชันไม่บริสุทธิ์ตอน render)
 */
export function useRemainingSec(endsAtMs: number | null, now: () => number): number | null {
  const [sec, setSec] = useState<number | null>(null);
  const nowRef = useRef(now);
  useEffect(() => {
    nowRef.current = now;
  }, [now]);
  useEffect(() => {
    if (endsAtMs === null) return;
    const calc = () => Math.max(0, Math.ceil((endsAtMs - nowRef.current()) / 1000));
    const first = window.setTimeout(() => setSec(calc()), 0);
    const id = window.setInterval(() => setSec(calc()), 250);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [endsAtMs]);
  return endsAtMs === null ? null : sec;
}
