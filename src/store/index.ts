/**
 * จุดเลือก implementation ของ GameStore (หน้าจอเรียก getStore() เท่านั้น หน้าจอไม่รู้ว่าใช้ตัวไหน)
 *  - มี NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_ANON_KEY ครบ → RemoteStore (คุยกับ /api/play → PostgreSQL ของ Supabase + Realtime Broadcast)
 *  - ไม่มี → mock (localStorage ในเบราว์เซอร์) — `npm run build` ผ่านโดยไม่ต้องมี ENV
 * ค่า NEXT_PUBLIC_* ถูกแทนค่าตอน build (ต้องเขียนเป็น process.env.NEXT_PUBLIC_X ตรง ๆ)
 */
import { mockStore } from "./mock-store";
import { RemoteStore } from "./remote-store";
import type { GameStore } from "./types";

let remote: RemoteStore | null = null;

export function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());
}

export function getStore(): GameStore {
  if (!supabaseConfigured()) return mockStore;
  if (!remote) {
    remote = new RemoteStore({ supabase: { url: process.env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/+$/, ""), anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim() } });
  }
  return remote;
}

export * from "./types";
export * from "./client-session";
