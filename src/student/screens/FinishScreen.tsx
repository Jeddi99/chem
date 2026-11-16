"use client";
/** STUB — ผู้รับงานหน้านี้แทนไฟล์นี้ทั้งไฟล์ (คงชื่อ export และชนิดของ props ตามสัญญาที่ระบุไว้ในการ์ด/คอมเมนต์) */
import type { MissionId } from "@/core";
export function FinishScreen(props: { onOpenAnswers: (m: MissionId) => void }) {
  return <section className="screen" data-active aria-label="จบเกม (ยังไม่เสร็จ)"><div className="col"><h1 className="h1">จบเกม</h1><p className="lead">ยังไม่เสร็จ</p></div></section>;
}
