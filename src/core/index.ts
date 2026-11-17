/**
 * ChemCraft Lab — แกนคำนวณเคมีและคะแนน (core)
 * ไม่ขึ้นกับ React, Next.js, Supabase หรือเบราว์เซอร์ — import ได้ทั้งฝั่งไคลเอนต์และเซิร์ฟเวอร์
 * ส่วนที่เป็นเฉลย/ตัวตรวจ (scoring, missions-key, exam-key, hints-pick, hints-text) ไม่อยู่ที่นี่ — อยู่ที่ ./server (เซิร์ฟเวอร์/mock เท่านั้น: Dev 8)
 */
export * from "./types";
export * from "./error-codes";
export * from "./scoring-config";
export * from "./factor-label";
export * from "./missions";
export * from "./answer-doc";
export * from "./lab-sim";
export * from "./hints";
export * from "./ranking";
export * from "./error-summary";
export * from "./exam";
export * from "./excel-rows";
export { createRng, hashSeed, shuffle } from "./rng";
export * from "./score-row-names";
