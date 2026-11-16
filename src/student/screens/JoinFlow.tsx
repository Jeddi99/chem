"use client";
/** STUB — ผู้รับงานหน้านี้แทนไฟล์นี้ทั้งไฟล์ (คงชื่อ export และชนิดของ props ตามสัญญาที่ระบุไว้ในการ์ด/คอมเมนต์) */
import type { GameStore, PlayerSession } from "@/store";
export function JoinFlow(props: { store: GameStore; deviceToken: string; initialPin: string | null; onJoined: (s: PlayerSession) => void }) {
  return <section className="screen" data-active aria-label="เข้าห้องเกม (ยังไม่เสร็จ)"><div className="col"><h1 className="h1">เข้าห้องเกม</h1><p className="lead">ยังไม่เสร็จ</p></div></section>;
}
