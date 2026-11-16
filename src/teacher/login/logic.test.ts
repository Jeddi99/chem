import { describe, expect, it } from "vitest";
import type { RoomState } from "@/store/types";
import { CLASSROOM_MAX_LENGTH, canResume, checkClassroom, checkTeacherCode, controlHref, phaseLabel, projectorHref, resultsHref, roomLine, thaiDate } from "./logic";

function room(over: Partial<RoomState> = {}): RoomState {
  return { id: "room-1", pin: "482917", classroom: "ม.4/2", phase: "lobby", closedMissions: [], closing: null, joinedCount: 0, full: false, serverNowMs: 0, ...over };
}

describe("ตรวจชื่อห้องเรียน (checkClassroom)", () => {
  it("ว่าง/มีแต่ช่องว่าง → ข้อความตามแบบ (ไม่สร้างห้อง)", () => {
    expect(checkClassroom("")).toEqual({ ok: false, message: "ต้องพิมพ์ชื่อห้องเรียนก่อนสร้างห้องเกม" });
    expect(checkClassroom("   ")).toEqual({ ok: false, message: "ต้องพิมพ์ชื่อห้องเรียนก่อนสร้างห้องเกม" });
  });
  it("ตัดช่องว่างหัวท้ายและช่องว่างซ้อน", () => {
    expect(checkClassroom("  ม.4/2  ")).toEqual({ ok: true, value: "ม.4/2" });
    expect(checkClassroom("ม.4   /2")).toEqual({ ok: true, value: "ม.4 /2" });
  });
  it(`ยาวเกิน ${CLASSROOM_MAX_LENGTH} ตัวอักษรไม่ผ่าน, พอดีผ่าน`, () => {
    expect(checkClassroom("ก".repeat(CLASSROOM_MAX_LENGTH)).ok).toBe(true);
    const r = checkClassroom("ก".repeat(CLASSROOM_MAX_LENGTH + 1));
    expect(r.ok).toBe(false);
  });
});

describe("รหัสครู (checkTeacherCode) — ตรวจแค่ว่าไม่ว่าง ส่วนถูกผิดเซิร์ฟเวอร์ตรวจ", () => {
  it("ว่างถูกปฏิเสธก่อนส่ง; มีค่า (แม้เว้นวรรค) ส่งไปให้เซิร์ฟเวอร์ตัดสิน", () => {
    expect(checkTeacherCode("")).toEqual({ ok: false, message: "ต้องพิมพ์รหัสครูก่อนเข้าสู่ระบบ" });
    expect(checkTeacherCode("x")).toEqual({ ok: true });
    expect(checkTeacherCode(" ")).toEqual({ ok: true });
  });
});

describe("วันที่และบรรทัดรายการห้อง", () => {
  it("วันที่เป็น พ.ศ. แบบย่อ", () => {
    expect(thaiDate(new Date(2026, 10, 12, 9, 30).getTime())).toBe("12 พ.ย. 2569");
    expect(thaiDate(new Date(2026, 0, 3, 23, 59).getTime())).toBe("3 ม.ค. 2569");
    expect(thaiDate(new Date(2027, 11, 31, 0, 0).getTime())).toBe("31 ธ.ค. 2570");
  });
  it("ขั้นของห้องเป็นข้อความ", () => {
    expect(phaseLabel(room({ phase: "lobby" }))).toBe("ยังไม่เริ่ม");
    expect(phaseLabel(room({ phase: "pretest" }))).toBe("กำลังสอบก่อนเรียน");
    expect(phaseLabel(room({ phase: "mission-2" }))).toBe("กำลังเล่นด่าน 2");
    expect(phaseLabel(room({ phase: "mission-2", closing: { mission: 2, endsAtMs: 1 } }))).toBe("กำลังปิดด่าน 2");
    expect(phaseLabel(room({ phase: "mission-2", closedMissions: [1, 2] }))).toBe("ปิดด่าน 2 แล้ว");
    expect(phaseLabel(room({ phase: "posttest" }))).toBe("กำลังสอบหลังเรียน");
    expect(phaseLabel(room({ phase: "closed" }))).toBe("จบเกมแล้ว");
  });
  it("บรรทัดตามแบบ: สร้างเมื่อ …, ผู้เล่น N คน, จบเกมแล้ว", () => {
    const ms = new Date(2026, 10, 12, 10, 0).getTime();
    expect(roomLine(room({ phase: "closed", joinedCount: 52, createdAtMs: ms }))).toBe("สร้างเมื่อ 12 พ.ย. 2569, ผู้เล่น 52 คน, จบเกมแล้ว");
    expect(roomLine(room({ joinedCount: 0 }))).toBe("ผู้เล่น 0 คน, ยังไม่เริ่ม");
  });
  it("ห้องที่จบแล้วไม่มีปุ่มเปิดต่อ", () => {
    expect(canResume(room({ phase: "closed" }))).toBe(false);
    expect(canResume(room({ phase: "mission-3" }))).toBe(true);
    expect(canResume(room({ phase: "lobby" }))).toBe(true);
  });
});

describe("ลิงก์ของห้อง", () => {
  it("แผงควบคุม / แดชบอร์ด / จอโปรเจกเตอร์ ใช้ ?room=<id> และเข้ารหัสอักขระพิเศษ", () => {
    expect(controlHref("room-1-abc")).toBe("/teacher/control?room=room-1-abc");
    expect(resultsHref("room-1-abc")).toBe("/teacher/results?room=room-1-abc");
    expect(projectorHref("room-1-abc")).toBe("/projector?room=room-1-abc");
    expect(controlHref("a b&c")).toBe("/teacher/control?room=a%20b%26c");
  });
});
