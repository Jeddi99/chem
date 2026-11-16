"use client";
/** ส่วนประกอบหน้าจอนักเรียนที่ใช้ซ้ำหลายหน้า (ตรงกับแบบที่อนุมัติ student/01-join, 02-test) */
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "@/ui/icons";
import type { NetStatus } from "./hooks";

/** ตราแอป (บนสุดของหน้าเข้าห้อง/รอครู/เข้าสาย) */
export function Brand() {
  return (
    <div className="brand">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 001.3 2.2h12.4a1.5 1.5 0 001.3-2.2L14 9V3" />
        <path d="M7.5 15h9" />
      </svg>
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.25 }}>
        <b>ChemCraft Lab</b>
        <span>แล็บเตรียมสารละลาย</span>
      </div>
    </div>
  );
}

/** ปุ่มหลักเต็มความกว้างตามแบบ (สูง 56px ตัวใหญ่) */
export const BIG_BTN_STYLE: CSSProperties = { justifyContent: "center", minHeight: 56, fontSize: "var(--text-lg)" };
export const MID_BTN_STYLE: CSSProperties = { justifyContent: "center", minHeight: 52 };

export function RoomChip({ classroom, studentNumber }: { classroom: string; studentNumber?: number }) {
  return (
    <span className="chip-room">
      <Icon name="flask" size={18} /> ห้อง {classroom}
      {studentNumber !== undefined ? ` เลขที่ ${studentNumber}` : ""}
    </span>
  );
}

/**
 * แถบเน็ต (R-12) — เน็ตหลุด: สีส้ม บอกลองต่อครั้งที่เท่าไร/อีกกี่วินาที และเลขที่ยังจองไว้; ต่อกลับได้: สีเขียว หายเองใน 4 วินาที
 * inGame = อยู่ระหว่างทำด่าน/สอบ (บอกเพิ่มว่าสิ่งที่ทำไว้ยังอยู่ในเครื่อง)
 */
export function NetBanner({ net, studentNumber, classroom, inGame = false, style }: { net: NetStatus; studentNumber: number; classroom: string; inGame?: boolean; style?: CSSProperties }): ReactNode {
  if (!net.online) {
    return (
      <div className="net off" role="alert" data-testid="net-off" style={style}>
        <Icon name="wifiOff" size={22} />
        <div>
          <b>เน็ตหลุด กำลังต่อใหม่</b>
          <span>
            ลองต่อครั้งที่ {net.attempt} อีก {net.secondsToRetry} วินาที เลขที่ {studentNumber} ยังจองไว้ให้เครื่องนี้
            {inGame ? " สิ่งที่ทำไว้ยังอยู่ในเครื่อง ไม่ต้องกรอกใหม่" : " ไม่ต้องกรอกใหม่"}
          </span>
        </div>
      </div>
    );
  }
  if (net.justBack) {
    return (
      <div className="net on" role="status" data-testid="net-on" style={style}>
        <Icon name="wifi" size={22} />
        <div>
          <b>กลับเข้าห้องแล้ว</b>
          <span>
            ต่อเน็ตได้เอง เลขที่ {studentNumber} ห้อง {classroom} ไม่ต้องกรอกใหม่
          </span>
        </div>
      </div>
    );
  }
  return null;
}
