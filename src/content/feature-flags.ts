/**
 * ธง (feature flag) ของแอป — ตัวเดียวคือ Molecular X-Ray (ส่วนที่ตัดออกได้ ตามแบบ student/10-xray และ SPEC ข้อ 5)
 *
 * เปิด: ตั้ง `NEXT_PUBLIC_FEATURE_XRAY=1` (หรือ `true`) ตอน `next dev` / `next build` (ค่า NEXT_PUBLIC_* ถูกฝังตอน build)
 * ปิด (ค่าเริ่มต้น): ไม่ตั้ง หรือตั้งเป็นอย่างอื่น → ไม่มีปุ่ม ไม่มีหน้าต่าง และ build ไม่ฝังโค้ด X-Ray ลง `.next/static` เลย
 *
 * ต้องเป็นนิพจน์เทียบ `process.env.NEXT_PUBLIC_FEATURE_XRAY` ตรง ๆ แบบนี้เท่านั้น (ห้ามห่อด้วยฟังก์ชัน/ตัวแปรกลาง/trim):
 * Next.js แทนค่าตอน build แล้ว bundler ย่อเป็นค่าคงที่ ทำให้กิ่ง `FEATURE_FLAGS.xray ? lazy(import(XrayEntrySlot)) : null` (xray-entry.tsx) ถูกตัดทิ้งพร้อม chunk ที่ lazy-load
 * (ตรวจด้วย `scripts/check-xray-bundle.mjs` กับ build ทั้งสองสถานะ)
 */
export const FEATURE_FLAGS = {
  xray: process.env.NEXT_PUBLIC_FEATURE_XRAY === "1" || process.env.NEXT_PUBLIC_FEATURE_XRAY === "true",
} as const;
