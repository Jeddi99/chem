/**
 * กริ่งห้อง (Realtime Broadcast) — ส่งจากเซิร์ฟเวอร์หลังครูเปลี่ยนสถานะห้อง เพื่อให้ผู้เล่น/จอโปรเจกเตอร์/หน้าครูไปอ่านสถานะใหม่
 *  - ส่งผ่าน REST ของ Supabase Realtime (POST {URL}/realtime/v1/api/broadcast) ด้วย anon key บนช่องสาธารณะ `room:<roomId>`
 *  - เนื้อหา = เลขรุ่น (rev) เท่านั้น เป็นแค่คำใบ้: ผู้รับต้องไปอ่านสถานะจริงจากเซิร์ฟเวอร์เสมอ ดังนั้นใครปลอมกริ่งได้ก็สั่งได้แค่ให้เครื่องอื่นอ่านซ้ำ
 *  - ไม่มี ENV Supabase = ไม่ส่ง (โหมด mock) ความล้มเหลวของกริ่งไม่ทำให้งานจริงล้ม (ผู้รับมี polling สำรอง)
 */
import { publicSupabaseEnv } from "./env";

export const ROOM_TOPIC = (roomId: string) => `room:${roomId}`;
export const ROOM_EVENT = "rev";

const pending = new Set<Promise<unknown>>();

/** กริ่งห่างกันอย่างน้อยเท่านี้ต่อเซิร์ฟเวอร์หนึ่งตัว — 1 กริ่ง = 1 ข้อความเข้า + ผู้รับทุกคนในห้อง (≤ 62) ข้อความ ถ้าครูสองห้องกดพร้อมกันจะไม่ถึงผู้รับของทั้งสองห้องในวินาทีเดียว */
export const BELL_SPACING_MS = 1000;

/**
 * ตัวจำกัดกริ่ง (ล้วน ๆ ไม่มีเครือข่าย — เทสต์และ load-sim ใช้ตัวเดียวกับเซิร์ฟเวอร์จริง)
 *  - กริ่งของห้องเดียวกันที่ยังรอส่งอยู่ → รวมเป็นกริ่งเดียว (ผู้รับอ่านสถานะล่าสุดอยู่แล้ว)
 *  - กริ่งต่างห้องห่างกัน ≥ spacingMs (ความหน่วงเกิดเฉพาะตอนมีกริ่งชนกันในวินาทีเดียว; polling สำรอง 12 วินาทีรับประกันความถูกต้อง)
 */
export class BellLimiter {
  private nextFreeMs = 0;
  private readonly waiting = new Set<string>();
  constructor(readonly spacingMs: number = BELL_SPACING_MS) {}
  plan(roomId: string, nowMs: number): { delayMs: number } | "coalesced" {
    if (this.waiting.has(roomId)) return "coalesced";
    const at = Math.max(nowMs, this.nextFreeMs);
    this.nextFreeMs = at + this.spacingMs;
    const delayMs = at - nowMs;
    if (delayMs > 0) this.waiting.add(roomId);
    return { delayMs };
  }
  release(roomId: string): void {
    this.waiting.delete(roomId);
  }
}

export function makeDoorbell(fetchImpl: typeof fetch = fetch, limiter: BellLimiter = new BellLimiter()): ((roomId: string, rev: number) => void) | undefined {
  const latest = new Map<string, number>();
  const send = (roomId: string, rev: number): void => {
    const env = publicSupabaseEnv();
    if (!env) return;
    const p = fetchImpl(`${env.url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: env.anonKey, Authorization: `Bearer ${env.anonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ topic: ROOM_TOPIC(roomId), event: ROOM_EVENT, payload: { rev }, private: false }] }),
      signal: AbortSignal.timeout(3000),
    })
      .catch(() => undefined)
      .finally(() => pending.delete(p));
    pending.add(p);
  };
  return (roomId, rev) => {
    latest.set(roomId, rev);
    const plan = limiter.plan(roomId, Date.now());
    if (plan === "coalesced") return;
    if (plan.delayMs <= 0) {
      send(roomId, rev);
      return;
    }
    const p = new Promise<void>((resolve) => {
      setTimeout(() => {
        limiter.release(roomId);
        send(roomId, latest.get(roomId) ?? rev);
        resolve();
      }, plan.delayMs);
    }).finally(() => pending.delete(p));
    pending.add(p);
  };
}

/** รอกริ่งที่ค้างอยู่ก่อนตอบ HTTP (บนเซิร์ฟเวอร์แบบ serverless งานค้างอาจถูกตัดเมื่อฟังก์ชันจบ) */
export async function flushDoorbells(): Promise<void> {
  if (pending.size) await Promise.allSettled([...pending]);
}
