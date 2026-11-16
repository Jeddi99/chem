"use client";
/** STUB — ผู้รับงานหน้านี้แทนไฟล์นี้ทั้งไฟล์ (คงชื่อ export และชนิดของ props ตามสัญญาที่ระบุไว้ในการ์ด/คอมเมนต์) */
import type { MissionId } from "@/core";
export function BetweenScreen(props: { mission: MissionId; onOpenAnswers: (m: MissionId) => void; onBackToLab: () => void }) {
  return <section className="screen" data-active aria-label="รอระหว่างด่าน (ยังไม่เสร็จ)"><div className="col"><h1 className="h1">รอระหว่างด่าน</h1><p className="lead">ยังไม่เสร็จ</p></div></section>;
}
