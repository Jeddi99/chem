"use client";
/**
 * กรอบครอบทุกหน้าของผู้เล่นหลังเข้าห้อง (การ์ด Dev 5): ระหว่างครูนับถอยหลังปิดด่าน แสดงแถบเล็ก "ครูกำลังปิดด่าน" ด้านบนที่เดียว
 * แล้วเนื้อหาของหน้าอยู่ใต้แถบ — ผู้เล่นอยู่หน้าเดิมต่อ ไม่สลับหน้า ไม่มีหน้าเต็มจอ ไม่มีปุ่มที่ต้องกดเพื่อทำต่อ
 *  - โครงต้นไม้คงที่ (แถบเป็นพี่น้องที่โผล่/หายไป) → หน้าข้างล่างไม่ถูก mount ใหม่ ข้อมูลที่กรอกค้างอยู่ไม่หาย
 *  - แถบอยู่ในขั้นตอนปกติ (ไม่ลอยทับ) ปุ่มและหัวจอของหน้าจึงไม่ถูกบัง; หน้าต่างทับ (ยืนยันส่งผล, Molecular X-Ray) เปิดภายในพื้นที่ใต้แถบ (#stu-body)
 */
import type { ReactNode } from "react";
import { ClosingBanner } from "./lab/parts";
import { STU_BODY_ID } from "./closing-logic";
import type { ActiveClosing } from "./closing-logic";

export function ClosingFrame({ closing, children }: { closing: ActiveClosing | null; children: ReactNode }) {
  return (
    <div className="stu-frame" data-closing={closing ? "1" : "0"}>
      {closing ? <ClosingBanner mission={closing.mission} endsAtMs={closing.endsAtMs} /> : null}
      <div className="stu-body" id={STU_BODY_ID}>
        {children}
      </div>
    </div>
  );
}
