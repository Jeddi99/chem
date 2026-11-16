"use client";
/** STUB — ผู้รับงานแทนทั้งไฟล์ คงชื่อ export `ResultScreen` และชนิด props */
import type { StoredAttempt } from "@/store";

export function ResultScreen(props: {
  /** ครั้งที่จบมีผล (status "completed") */
  attempt: StoredAttempt;
  /** ครูปิดด่านแล้วหรือกำลังนับถอยหลังปิด → ไม่แสดงปุ่มทำซ้ำ */
  canRepeat: boolean;
  onRepeat: () => void;
  onExit: () => void;
}) {
  return <section className="screen" data-active aria-label="ผล (ยังไม่เสร็จ)"><div className="col"><h1 className="h1">ผลครั้งที่ {props.attempt.attemptNo}</h1></div></section>;
}
