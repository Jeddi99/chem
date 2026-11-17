/**
 * core ฝั่งเซิร์ฟเวอร์/mock เท่านั้น — รวมทุกอย่างที่เป็น "เนื้อหาลับ" (เฉลยข้อสอบ ค่าคำตอบที่รับของด่าน ตัวให้คะแนน ข้อความคำใบ้)
 * ห้ามนำเข้าไฟล์นี้ (หรือไฟล์ที่ export ออกมา) จาก component/หน้าจอ/โค้ดที่เข้าบันเดิลฝั่ง client
 * ผู้ใช้ที่ถูกต้อง: src/server/*, src/store/mock-store.ts (+ hint-ops.ts, mock-answers), เทสต์, สคริปต์ — ตรวจด้วย `npm run check:secrets`
 */
export * from "./scoring";
export * from "./missions-key";
export * from "./exam-key";
export * from "./hints-pick";
export { hintTextOf, hintTextRowIds, HINTS_SOURCE } from "./hints-text";
export * from "./answer-docs";
