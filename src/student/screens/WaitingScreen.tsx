"use client";
/** STUB — ผู้รับงานหน้านี้แทนไฟล์นี้ทั้งไฟล์ (คงชื่อ export และชนิดของ props ตามสัญญาที่ระบุไว้ในการ์ด/คอมเมนต์) */

export function WaitingScreen() {
  return <section className="screen" data-active aria-label="รอครูเริ่ม (ยังไม่เสร็จ)"><div className="col"><h1 className="h1">รอครูเริ่ม</h1><p className="lead">ยังไม่เสร็จ</p></div></section>;
}

export function LateJoinScreen(props: { onStart: () => void }) {
  return <section className="screen" data-active><div className="col"><button className="act primary" onClick={props.onStart}>เริ่ม</button></div></section>;
}
