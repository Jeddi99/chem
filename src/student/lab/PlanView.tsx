"use client";
/**
 * หน้าวางแผนก่อนคำนวณของด่าน 4 (แบบ student/06 สถานะ 1): โจทย์ + ข้อเท็จจริงว่าไม่มีขวด 75 mL + ตัวเลือกแผน 3 ข้อ
 * ข้อความแผนมาจาก docs/CONTENT-ADDENDUM (src/content/addendum.ts) ลำดับสลับต่อผู้เล่นด้วย seed ไม่เน้นข้อใด ไม่บอกถูกผิด
 * ปุ่มยืนยันกดได้เมื่อเลือกแผนแล้ว (ระบบไม่ตรวจแผนตอนนี้ — การตรวจเป็นของ core ตอนส่งผล)
 */
import type { ReactNode } from "react";
import { Icon } from "@/ui/icons";
import { STAGE4_PLAN_PROBLEM } from "@/content/addendum";
import type { Stage4PlanId } from "@/content/addendum";
import { Sub } from "./parts";

export interface PlanOption {
  id: Stage4PlanId;
  textTh: string;
}

const LETTERS = "กขค";

export function PlanView({
  header,
  banner,
  goalStrip,
  options,
  value,
  onChange,
  onConfirm,
}: {
  header: ReactNode;
  banner?: ReactNode;
  goalStrip: ReactNode;
  /** เรียงตามที่แสดงแล้ว (สลับด้วย seed โดยผู้เรียก) */
  options: readonly PlanOption[];
  value: Stage4PlanId | null;
  onChange: (id: Stage4PlanId) => void;
  onConfirm: () => void;
}) {
  // โจทย์ในแบบแยกเป็น 2 ส่วน: โจทย์ และข้อเท็จจริงเรื่องขวด (ข้อความเดียวกับ STAGE4_PLAN_PROBLEM)
  const cut = STAGE4_PLAN_PROBLEM.indexOf(" มีขวด");
  const problem = cut > 0 ? STAGE4_PLAN_PROBLEM.slice(0, cut) : STAGE4_PLAN_PROBLEM;
  return (
    <div style={{ display: "contents" }} data-testid="plan-view">
      {header}
      {banner}
      {goalStrip}
      <div className="a-b-wrap">
        <div className="prob">
          <span className="lbl">โจทย์</span>
          <p>
            <Sub text={problem} />
          </p>
        </div>
        <div className="note">
          <Icon name="info" size={22} />
          <span>บนโต๊ะมีขวดกำหนดปริมาตรขนาด 100 mL เท่านั้น ไม่มีขวดขนาด 75 mL</span>
        </div>
        <div>
          <div className="tray-h">
            <h3>เธอจะเตรียมอย่างไร</h3>
            <small>เลือก 1 แผน</small>
          </div>
          <div className="opts" role="radiogroup" aria-label="แผนการเตรียม">
            {options.map((o, i) => (
              <button key={o.id} type="button" className="opt" role="radio" aria-checked={value === o.id} data-plan={o.id} onClick={() => onChange(o.id)}>
                <span className="mk">{LETTERS[i]}</span>
                <span className="tx">{o.textTh}</span>
                <svg className="ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 13l4 4 10-10" />
                </svg>
              </button>
            ))}
          </div>
          <p className="hint" style={{ marginTop: 8 }}>
            ลำดับแผนของแต่ละเครื่องไม่เหมือนกัน
          </p>
        </div>
      </div>
      <div className="cta">
        <button className="act primary" type="button" data-testid="confirm-plan" disabled={!value} onClick={onConfirm}>
          ยืนยันแผนนี้
        </button>
        <small>{value ? "ไปต่อได้เสมอ ระบบยังไม่ตรวจแผนตอนนี้" : "เลือก 1 แผนก่อน ระบบยังไม่ตรวจแผนตอนนี้"}</small>
      </div>
    </div>
  );
}
