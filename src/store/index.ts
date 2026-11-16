/**
 * จุดเลือก implementation ของ GameStore (หน้าจอเรียก getStore() เท่านั้น)
 * ตอนนี้มีเฉพาะ mock (localStorage) การ์ด Dev 3 เพิ่ม Supabase ที่นี่โดยเลือกอัตโนมัติเมื่อมี ENV ครบ — หน้าจอไม่ต้องแก้
 */
import { mockStore } from "./mock-store";
import type { GameStore } from "./types";

export function getStore(): GameStore {
  return mockStore;
}

export * from "./types";
export * from "./client-session";
