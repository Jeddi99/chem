/**
 * จุดเลือก implementation ของ GameStore (หน้าจอเรียก getStore() เท่านั้น หน้าจอไม่รู้ว่าใช้ตัวไหน)
 *  - มี NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_ANON_KEY ครบ → RemoteStore (คุยกับ /api/play → PostgreSQL ของ Supabase + Realtime Broadcast)
 *  - ไม่มี → mock (localStorage ในเบราว์เซอร์) — `npm run build` ผ่านโดยไม่ต้องมี ENV
 * ค่า NEXT_PUBLIC_* ถูกแทนค่าตอน build (ต้องเขียนเป็น process.env.NEXT_PUBLIC_X ตรง ๆ)
 *
 * Dev 8 — เนื้อหาลับต้องไม่อยู่ในบันเดิลโหมด Supabase: mock store รวมเฉลย/ตัวให้คะแนน/ข้อความคำใบ้ไว้ในเครื่อง (ใช้พัฒนา/สาธิตในเครื่องเท่านั้น)
 * จึงต้อง "ไม่ถูกรวมเข้าบันเดิล" เมื่อ build โดยตั้ง ENV ของ Supabase: เงื่อนไขด้านล่างเขียนด้วย process.env.NEXT_PUBLIC_* ตรง ๆ ในไฟล์เดียวกับ require("./mock-store")
 * เพื่อให้ bundler แทนค่าเป็นค่าคงที่แล้วตัดกิ่งที่ไม่ถูกใช้ออก (dead-branch elimination) — ตรวจซ้ำด้วย `npm run check:secrets` หลัง build (ต้องไม่เจอเนื้อหาลับ)
 * ห้ามเปลี่ยนเป็นเรียกฟังก์ชันช่วย/ตัวแปรกลาง (ทำให้ bundler ตัดกิ่งไม่ได้และ mock store หลุดเข้าบันเดิล)
 */
import { RemoteStore } from "./remote-store";
import type { GameStore } from "./types";

let remote: RemoteStore | null = null;

export function getStore(): GameStore {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    if (!remote) {
      remote = new RemoteStore({ supabase: { url: process.env.NEXT_PUBLIC_SUPABASE_URL.trim().replace(/\/+$/, ""), anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY.trim() } });
    }
    return remote;
  }
  // โหมด mock (ไม่มี ENV ของ Supabase): โหลด mock store แบบ require เพื่อให้ตัดออกจากบันเดิลโหมด Supabase ได้
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require("./mock-store") as typeof import("./mock-store")).mockStore;
}

export * from "./types";
export * from "./client-session";
export * from "./exam-clock";
