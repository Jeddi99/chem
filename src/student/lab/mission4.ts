/**
 * ตรรกะบริสุทธิ์เฉพาะด่าน 4 (แผนการเตรียม + แบ่งใช้ 75 mL) — ไม่มีสูตรคะแนน (core `scoreAttempt` ตัดสิน)
 *
 * แผนที่เลือก (ข้อความมาจาก src/content/addendum.ts) แมปเป็นการกระทำ `select-vessel` ของ core ตัวแรกของครั้งที่ทำ:
 * - flask100-split         → volumetric-100 (ภาชนะที่ถูก)
 * - beaker75               → beaker  (ขีด 75 mL ของบีกเกอร์ → vesselChoice "beaker" → E-NO75)
 * - flask100-threequarter  → beaker  (core ไม่มีภาชนะ "ขวด 100 mL เติมถึง 3/4"; ใช้ภาชนะที่มีขีด 75 mL เหมือนกัน → E-NO75 ตามที่ CONTENT-ADDENDUM กำหนด)
 *   ข้อจำกัดนี้บันทึกเป็น Q30 ใน OPEN-QUESTIONS.md
 * แผนถูกเก็บใน attempt.ui.plan ทำให้ครั้งที่ทำใหม่หลังเกินขีด/เททิ้งเริ่มด้วยการกระทำเดิมได้ (planActions)
 */
import { CORRECT_VESSEL, STAGE4_SPLIT_VOLUME_ML } from "@/core";
import type { LabAction, LabState, VesselId } from "@/core";
import { STAGE4_PLANS } from "@/content/addendum";
import type { Stage4PlanId } from "@/content/addendum";

export const PLAN_IDS: readonly Stage4PlanId[] = STAGE4_PLANS.map((p) => p.id);

/** อ่านแผนที่เก็บไว้ (ค่าที่ไม่รู้จัก → null) */
export function readPlan(raw: unknown): Stage4PlanId | null {
  return typeof raw === "string" && (PLAN_IDS as readonly string[]).includes(raw) ? (raw as Stage4PlanId) : null;
}

export function planVessel(plan: Stage4PlanId): VesselId {
  return plan === "flask100-split" ? CORRECT_VESSEL : "beaker";
}

/** การกระทำแรกของครั้งที่ทำตามแผน (ไม่มีแผน → ไม่มี; การใช้ขวดครั้งแรกจะบันทึกขวด 100 mL ให้เอง ดู lab-logic.ensureVessel) */
export function planActions(plan: Stage4PlanId | null): LabAction[] {
  return plan ? [{ type: "select-vessel", vessel: planVessel(plan) }] : [];
}

export interface SplitSummary {
  /** ปริมาตรที่แบ่งใช้ (mL) */
  usedMl: number;
  /** ที่เหลือในขวดหลังแบ่ง (mL, ไม่ติดลบ) */
  leftMl: number;
}

/** สรุปหลังแบ่งใช้ (null = ยังไม่แบ่ง) */
export function splitSummary(lab: LabState): SplitSummary | null {
  if (!lab.split) return null;
  const used = lab.split.volumeMl > 0 ? lab.split.volumeMl : STAGE4_SPLIT_VOLUME_ML;
  return { usedMl: Number(used.toFixed(1)), leftMl: Math.max(0, Number((lab.flask.levelMl - used).toFixed(1))) };
}
