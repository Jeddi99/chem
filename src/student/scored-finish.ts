/**
 * ตัวช่วยสำหรับเทสต์เท่านั้น (ห้ามนำเข้าจากโค้ดที่เข้าบันเดิล): ส่งผลแบบที่ที่เก็บ (mock/PgStore) ทำให้ — ปิดครั้งที่ทำแล้วให้คะแนนด้วย core ฝั่งเซิร์ฟเวอร์
 * (Dev 8: `finishAttempt` ใน attempts.ts ไม่ให้คะแนนเองแล้ว เพราะเครื่องนักเรียนไม่มีเฉลย)
 */
import { scoreAttempt } from "@/core/server";
import type { StoredAttempt } from "@/store";
import { finishAttempt as finishRaw } from "./attempts";

/** ให้คะแนนครั้งที่ปิดแล้วเหมือนที่เก็บทำตอน saveAttempt */
export function scoreClosed(a: StoredAttempt): StoredAttempt {
  if (a.inProgress) return a;
  const s = scoreAttempt({ mission: a.mission, calc: a.calc, actions: a.actions, seed: a.seed });
  return { ...a, status: s.status, result: s.result };
}

/** finishAttempt + ให้คะแนน */
export function finishAttempt(a: StoredAttempt, nowMs: number): StoredAttempt {
  return scoreClosed(finishRaw(a, nowMs));
}
