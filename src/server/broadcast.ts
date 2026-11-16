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

export function makeDoorbell(fetchImpl: typeof fetch = fetch): ((roomId: string, rev: number) => void) | undefined {
  return (roomId, rev) => {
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
}

/** รอกริ่งที่ค้างอยู่ก่อนตอบ HTTP (บนเซิร์ฟเวอร์แบบ serverless งานค้างอาจถูกตัดเมื่อฟังก์ชันจบ) */
export async function flushDoorbells(): Promise<void> {
  if (pending.size) await Promise.allSettled([...pending]);
}
