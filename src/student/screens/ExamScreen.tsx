"use client";
/** STUB — ผู้รับงานหน้านี้แทนไฟล์นี้ทั้งไฟล์ (คงชื่อ export และชนิดของ props ตามสัญญาที่ระบุไว้ในการ์ด/คอมเมนต์) */
import type { ExamPhaseId } from "@/store";
export function ExamScreen(props: { phase: ExamPhaseId }) {
  return <section className="screen" data-active aria-label="สอบ (ยังไม่เสร็จ)"><div className="col"><h1 className="h1">สอบ</h1><p className="lead">ยังไม่เสร็จ</p></div></section>;
}
