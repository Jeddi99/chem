import { describe, expect, it } from "vitest";
import type { RoomState } from "@/store";
import { activeClosing, closingAnnounceSec } from "./closing-logic";

type R = Pick<RoomState, "phase" | "closing" | "closedMissions">;
const room = (over: Partial<R> = {}): R => ({ phase: "mission-3", closing: { mission: 3, endsAtMs: 5000 }, closedMissions: [], ...over });

describe("แถบครูกำลังปิดด่าน (activeClosing)", () => {
  it("ครูนับถอยหลังด่านที่เปิดอยู่ → มีแถบ (ผู้เล่นทุกสถานะเห็นเหมือนกัน ไม่ขึ้นกับครั้งที่ค้าง/ยังไม่เริ่ม/อยู่หน้าผล)", () => {
    expect(activeClosing(room())).toEqual({ mission: 3, endsAtMs: 5000 });
    for (const m of [1, 2, 3, 4] as const) expect(activeClosing(room({ phase: `mission-${m}`, closing: { mission: m, endsAtMs: 9 } }))).toEqual({ mission: m, endsAtMs: 9 });
  });
  it("ไม่มีการนับถอยหลัง → ไม่มีแถบ", () => {
    expect(activeClosing(room({ closing: null }))).toBeNull();
  });
  it("นับถอยหลังของด่านอื่นที่ไม่ใช่ขั้นปัจจุบัน → ไม่มีแถบ", () => {
    expect(activeClosing(room({ closing: { mission: 2, endsAtMs: 5000 } }))).toBeNull();
  });
  it("ด่านนี้ปิดแล้ว → ไม่มีแถบ (เป็นหน้าหลังปิดด่านแทน)", () => {
    expect(activeClosing(room({ closedMissions: [3] }))).toBeNull();
  });
  it("ขั้นที่ไม่ใช่ด่าน (รอ/สอบ/จบเกม) → ไม่มีแถบ", () => {
    for (const phase of ["lobby", "pretest", "posttest", "closed"] as const) expect(activeClosing(room({ phase }))).toBeNull();
  });
});

describe("ตัวเลขที่ประกาศให้โปรแกรมอ่านจอ (closingAnnounceSec)", () => {
  it("เปลี่ยนเป็นช่วง 30 → 20 → 10 → 5 → 0 ไม่ใช่ทุกวินาที", () => {
    expect(closingAnnounceSec(null)).toBe(30);
    expect(closingAnnounceSec(30)).toBe(30);
    expect(closingAnnounceSec(21)).toBe(30);
    expect(closingAnnounceSec(20)).toBe(20);
    expect(closingAnnounceSec(11)).toBe(20);
    expect(closingAnnounceSec(10)).toBe(10);
    expect(closingAnnounceSec(6)).toBe(10);
    expect(closingAnnounceSec(5)).toBe(5);
    expect(closingAnnounceSec(1)).toBe(5);
    expect(closingAnnounceSec(0)).toBe(0);
    const distinct = new Set(Array.from({ length: 31 }, (_, i) => closingAnnounceSec(i)));
    expect(distinct.size).toBe(5);
  });
});
