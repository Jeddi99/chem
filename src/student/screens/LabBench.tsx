"use client";
/** STUB — ผู้รับงานแทนทั้งไฟล์ คงชื่อ export `LabBench` และ interface `LabBenchProps` ตามที่ระบุ */
import type { ReactNode } from "react";
import type { LabAction, LabState } from "@/core";

export interface LabBenchProps {
  mission: 2 | 3 | 4;
  /** สถานะแล็บจาก core (labOf(attempt)) อ่านอย่างเดียว */
  lab: LabState;
  /** สถานะหน้าจอที่ต้องกู้คืนหลังรีเฟรช (เก็บใน attempt.ui.bench โดยผู้เรียก) */
  ui: Record<string, unknown>;
  onUi: (patch: Record<string, unknown>) => void;
  /** ทุกการกระทำของผู้เล่น → ส่ง LabAction ของ core ให้ผู้เรียกบันทึก (recordAction) */
  dispatch: (action: LabAction) => void;
  /** แถบหัวจอ: ชื่อด่าน + บรรทัดรอง (เช่น "เลขที่ 14 ครั้งที่ 1") */
  title: string;
  subtitle: string;
  /** การ์ดเป้าหมาย: g1 = [ป้าย, ค่าหนา, บรรทัดรอง] และ calc = [ป้าย, ค่า] เช่น ["เป้าหมายของด่าน","NaCl 0.40 mol/L","ปริมาตร 100 mL จากผลึก"] / ["มวลที่เธอคำนวณ","2.3 g"] */
  goal: { label: string; strong: string; sub: string };
  own: { label: string; value: string };
  /** ค่าที่ผู้เล่นคำนวณเอง (ตัวเลข): ด่าน 2 = มวล g, ด่าน 3-4 = ปริมาตรปิเปตต์ mL — ใช้วาดขีดหนาบนปิเปตต์/ค่าเริ่มต้นเครื่องชั่ง */
  ownValue: number | null;
  /** แถบนับถอยหลังปิดด่านที่ต้องแสดงเหนือหน้าแล็บ (ถ้ามี) */
  banner?: ReactNode;
  onSubmitRequest: () => void;
  /** กด "เททิ้ง ทำใหม่" ตอนท้องน้ำเกินขีด (lab.status === "redo-required") */
  onDiscard: () => void;
  onExit: () => void;
  /** ครอบทับ (หน้าต่างยืนยันส่งผล) */
  overlay?: ReactNode;
}

export function LabBench(props: LabBenchProps) {
  return <section className="screen" data-active aria-label={`${props.title} (ยังไม่เสร็จ)`}><div className="col"><h1 className="h1">{props.title}</h1></div></section>;
}
