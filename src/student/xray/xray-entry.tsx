"use client";
/**
 * ทางเข้าเดียวของ Molecular X-Ray สำหรับหน้าอื่น (ResultScreen / AnswersScreen)
 * ธงเปิด: lazy-import XrayEntrySlot (ปุ่ม) ซึ่งจะ lazy-import ตัวหน้าต่างอีกชั้นตอนผู้เล่นกดเท่านั้น
 * ธงปิด: เงื่อนไขย่อเป็นค่าคงที่ false ตอน build → `import()` ตรงนี้ถูกตัดทิ้ง ไม่มี chunk X-Ray ใน .next/static เลย
 * (ต้องเป็นนิพจน์ `process.env.NEXT_PUBLIC_FEATURE_XRAY` ในไฟล์เดียวกับ import() — ถ้าอ้างค่าข้ามไฟล์ผ่าน FEATURE_FLAGS ตัวโค้ดถูกย่อเป็น null
 * แต่ chunk ยังถูกปล่อยออกมา และ import คงที่ของ XrayEntrySlot ก็ดึงโค้ดเข้า bundle · ตรวจด้วย scripts/check-xray-bundle.mjs)
 */
import { Suspense, lazy } from "react";
import type { XrayMission } from "./xray-logic";

// เงื่อนไขซ้ำกับ src/content/feature-flags.ts โดยตั้งใจ (ต้องอยู่ไฟล์เดียวกับ import() ให้ Turbopack รู้ค่าตอนวิเคราะห์โมดูล)
const LazyEntry =
  process.env.NEXT_PUBLIC_FEATURE_XRAY === "1" || process.env.NEXT_PUBLIC_FEATURE_XRAY === "true" ? lazy(() => import("./XrayEntrySlot")) : null;

export function XrayEntry({ mission }: { mission: XrayMission }) {
  if (!LazyEntry) return null;
  return (
    <Suspense fallback={null}>
      <LazyEntry mission={mission} />
    </Suspense>
  );
}
