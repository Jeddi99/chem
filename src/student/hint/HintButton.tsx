"use client";
/**
 * ปุ่มคำใบ้ที่หัวจอแล็บ (การ์ด Dev 7b; แบบ design/r3-hints/student/01-hint-button) — ปุ่มเดียว ขวาสุดก่อนปุ่ม "ส่งผล"
 *  - หลอดไฟ + คำว่า "คำใบ้" (ไม่ใช้ไอคอนอย่างเดียว) สูง 48 กว้างไม่น้อยกว่า 52 (48 ที่จอ ≤ 340 px)
 *  - ตัวเลขเล็กมุมขวาบน = จำนวน "ข้อ" ที่เปิดแล้วในด่านนี้ (ไม่มีเลข 0 · ไม่ใช่จำนวนระดับ · ไม่บอกชื่อข้อ/จำนวนที่เหลือ) ซ่อนจากโปรแกรมอ่านจอ ชื่อปุ่มบอกจำนวนแทน
 *  - กดแล้วเปิดแผ่นคำใบ้ (ไม่หักคะแนนจนกว่าจะกด "เปิดระดับ N" ในแผ่น) · แผ่นเปิดในพื้นที่ใต้แถบ "ครูกำลังปิดด่าน" (#stu-body) จึงกดได้ตลอดเวลานับถอยหลัง
 */
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MissionId } from "@/core";
import { Icon } from "@/ui/icons";
import { useStudent } from "../context";
import { STU_BODY_ID } from "../closing-logic";
import { HintSheet } from "./HintSheet";
import { hintAttemptOf, hintButtonLabel, hintCountOf } from "./hint-logic";

export function HintButton({ mission }: { mission: MissionId }) {
  const { attempts, hintOpens } = useStudent();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const attempt = hintAttemptOf(attempts, mission);
  const count = hintCountOf(hintOpens, mission);
  return (
    <>
      <button ref={btn} className="hintbtn" type="button" aria-haspopup="dialog" aria-label={hintButtonLabel(count)} data-testid="hint-btn" data-count={count} onClick={() => setOpen(true)}>
        <Icon name="bulb" size={20} />
        <span className="hl">คำใบ้</span>
        {count > 0 ? (
          <span className="hb num" aria-hidden="true" data-testid="hint-count">
            {count}
          </span>
        ) : null}
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(<HintSheet mission={mission} attemptNo={attempt?.attemptNo ?? 0} onClose={() => setOpen(false)} returnFocusTo={btn} />, document.getElementById(STU_BODY_ID) ?? document.getElementById("phone") ?? document.body)
        : null}
    </>
  );
}
