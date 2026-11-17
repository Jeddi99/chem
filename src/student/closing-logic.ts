/**
 * แถบ "ครูกำลังปิดด่าน" ระหว่างนับถอยหลัง 30 วินาที — ตรรกะบริสุทธิ์ ทดสอบได้ (การ์ด Dev 5)
 * ผู้เล่นต้องอยู่หน้าเดิมและทำต่อได้ทันที: แถบเป็นแค่แถบเล็กด้านบน ไม่มีหน้าเต็มจอ ไม่มีปุ่มให้กด ไม่สลับหน้า
 */
import type { MissionId } from "@/core";
import { missionOfPhase } from "@/store";
import type { RoomState } from "@/store";

export interface ActiveClosing {
  mission: MissionId;
  endsAtMs: number;
}

/**
 * นับถอยหลังปิดด่านที่ผู้เล่นต้องเห็นเป็นแถบ: เฉพาะด่านที่เปิดอยู่ตอนนี้และยังไม่ปิด
 * (ครูปิดด่านแล้ว = หน้าหลังปิดด่าน "ไม่เสร็จ"/รอด่านถัดไป ไม่ใช่แถบ; ค่า closing ของด่านอื่นไม่เกี่ยวกับผู้เล่นขั้นนี้)
 */
export function activeClosing(room: Pick<RoomState, "phase" | "closing" | "closedMissions">): ActiveClosing | null {
  const mission = missionOfPhase(room.phase);
  if (mission === null || !room.closing || room.closing.mission !== mission) return null;
  if (room.closedMissions.includes(mission)) return null;
  return { mission, endsAtMs: room.closing.endsAtMs };
}

/**
 * ตัวเลขที่ประกาศให้โปรแกรมอ่านจอ — เปลี่ยนเป็นช่วง ๆ (30 → 20 → 10 → 5 → 0) ไม่ใช่ทุกวินาที
 * เพราะ aria-live polite ที่อ่านทุกวินาทีจะรบกวนผู้เล่นที่กำลังใช้โปรแกรมอ่านจอทำแล็บ (ตัวเลขบนจอยังเดินทุกวินาที)
 */
export function closingAnnounceSec(sec: number | null): number {
  if (sec === null || sec > 20) return 30;
  if (sec > 10) return 20;
  if (sec > 5) return 10;
  if (sec > 0) return 5;
  return 0;
}

/** id ของพื้นที่เนื้อหาใต้แถบ (ClosingFrame) — หน้าต่างทับที่ portal (Molecular X-Ray) เปิดในพื้นที่นี้เพื่อไม่ทับแถบ */
export const STU_BODY_ID = "stu-body";
