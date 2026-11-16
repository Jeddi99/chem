/**
 * ตรรกะล้วนของหน้า /teacher (ใส่รหัส + สร้างห้อง + รายการห้องเก่า) — เทสต์ได้โดยไม่ต้องมีเบราว์เซอร์
 * ข้อความตามแบบ design/r2-full/teacher/01-login-create.html
 */
import { missionOfPhase } from "@/store/types";
import type { RoomState } from "@/store/types";

export const CLASSROOM_MAX_LENGTH = 40;

export type ClassroomCheck = { ok: true; value: string } | { ok: false; message: string };

/** ตรวจชื่อห้องเรียนก่อนสร้างห้องเกม (ตัดช่องว่างหัวท้าย/ซ้อน) */
export function checkClassroom(raw: string): ClassroomCheck {
  const value = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!value) return { ok: false, message: "ต้องพิมพ์ชื่อห้องเรียนก่อนสร้างห้องเกม" };
  if (value.length > CLASSROOM_MAX_LENGTH) return { ok: false, message: `ชื่อห้องเรียนยาวเกินไป (ไม่เกิน ${CLASSROOM_MAX_LENGTH} ตัวอักษร)` };
  return { ok: true, value };
}

export function checkTeacherCode(raw: string): { ok: true } | { ok: false; message: string } {
  return raw.length === 0 ? { ok: false, message: "ต้องพิมพ์รหัสครูก่อนเข้าสู่ระบบ" } : { ok: true };
}

const MONTHS_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."] as const;

/** "12 พ.ย. 2569" (ปี พ.ศ. ตามเวลาท้องถิ่นของเครื่อง) */
export function thaiDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS_TH[d.getMonth()]} ${d.getFullYear() + 543}`;
}

/** ขั้นของห้องเป็นข้อความสั้นในรายการห้อง */
export function phaseLabel(room: Pick<RoomState, "phase" | "closedMissions" | "closing">): string {
  const m = missionOfPhase(room.phase);
  switch (room.phase) {
    case "lobby":
      return "ยังไม่เริ่ม";
    case "pretest":
      return "กำลังสอบก่อนเรียน";
    case "posttest":
      return "กำลังสอบหลังเรียน";
    case "closed":
      return "จบเกมแล้ว";
    default:
      if (!m) return "";
      if (room.closedMissions.includes(m)) return `ปิดด่าน ${m} แล้ว`;
      if (room.closing) return `กำลังปิดด่าน ${m}`;
      return `กำลังเล่นด่าน ${m}`;
  }
}

/** "สร้างเมื่อ 12 พ.ย. 2569, ผู้เล่น 52 คน, จบเกมแล้ว" */
export function roomLine(room: Pick<RoomState, "phase" | "closedMissions" | "closing" | "joinedCount" | "createdAtMs">): string {
  const parts: string[] = [];
  if (typeof room.createdAtMs === "number") parts.push(`สร้างเมื่อ ${thaiDate(room.createdAtMs)}`);
  parts.push(`ผู้เล่น ${room.joinedCount} คน`);
  parts.push(phaseLabel(room));
  return parts.join(", ");
}

/** ห้องที่ยังเล่นไม่จบ = มีปุ่ม "เปิดต่อ" (ห้องที่จบแล้วดูผลวิจัยได้อย่างเดียว) */
export function canResume(room: Pick<RoomState, "phase">): boolean {
  return room.phase !== "closed";
}

export function controlHref(roomId: string): string {
  return `/teacher/control?room=${encodeURIComponent(roomId)}`;
}
export function resultsHref(roomId: string): string {
  return `/teacher/results?room=${encodeURIComponent(roomId)}`;
}
export function projectorHref(roomId: string): string {
  return `/projector?room=${encodeURIComponent(roomId)}`;
}
