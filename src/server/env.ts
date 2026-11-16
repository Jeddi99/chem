/**
 * ตัวแปรแวดล้อมฝั่งเซิร์ฟเวอร์ (ห้าม import จากโค้ดฝั่ง client — ไฟล์ใน src/server/ ใช้ได้เฉพาะ route handler / เทสต์)
 *
 *  NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY  → ฝั่ง client (Realtime Broadcast เท่านั้น ไม่แตะตาราง) — ค่าสาธารณะโดยออกแบบ
 *  SUPABASE_DB_URL      → เซิร์ฟเวอร์เท่านั้น: connection string ของ PostgreSQL (ใช้ pooler แบบ transaction ของ Supabase ได้)
 *  TEACHER_CODE         → เซิร์ฟเวอร์เท่านั้น: รหัสครู (ไม่มีค่าเริ่มต้น ไม่มี = ล็อกอินครูไม่ได้)
 *  TEACHER_SESSION_SECRET (ไม่บังคับ) → ความลับเซ็นคุกกี้ ถ้าไม่ตั้งใช้ TEACHER_CODE
 *  SUPABASE_DB_SSL      → disable | require | no-verify (ค่าเริ่มต้น no-verify เมื่อ host ไม่ใช่ localhost)
 */
export interface PublicSupabaseEnv {
  url: string;
  anonKey: string;
}

export function publicSupabaseEnv(): PublicSupabaseEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return url && anonKey ? { url: url.replace(/\/+$/, ""), anonKey } : null;
}

export function dbUrl(): string | null {
  const v = process.env.SUPABASE_DB_URL?.trim();
  return v ? v : null;
}

export function teacherCode(): string | null {
  const v = process.env.TEACHER_CODE;
  return v && v.length > 0 ? v : null;
}

export function sessionSecret(): string | null {
  const v = process.env.TEACHER_SESSION_SECRET;
  return v && v.length >= 16 ? v : teacherCode();
}

/** "supabase" เมื่อมี ENV ครบทั้งสองฝั่ง (client: URL+anon, server: DB URL) — ไม่ครบ = mock (เหมือนฝั่ง client ที่ตัดสินจาก NEXT_PUBLIC_*) */
export function serverMode(): "supabase" | "mock" {
  return publicSupabaseEnv() && dbUrl() ? "supabase" : "mock";
}
