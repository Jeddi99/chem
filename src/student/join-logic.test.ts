import { describe, expect, it } from "vitest";
import { isPinComplete, normalizeNumberInput, normalizePin, numberFailureText, parseStudentNumber, PIN_NOT_FOUND, pinFromQuery } from "./join-logic";
import { NET_BACK_BANNER_MS, NET_INITIAL_STATE, NET_RETRY_EVERY_SEC, netReducer } from "./hooks";

describe("PIN และเลขที่", () => {
  it("PIN เก็บเฉพาะตัวเลข ตัดที่ 6 หลัก ปุ่มกดได้เมื่อครบ 6", () => {
    expect(normalizePin("48a2 9-0177")).toBe("482901");
    expect(isPinComplete("48290")).toBe(false);
    expect(isPinComplete("482901")).toBe(true);
    expect(isPinComplete("48290a")).toBe(false);
  });

  it("เลขที่ 1-99 เท่านั้น (0, ว่าง, ทศนิยม, ตัวอักษรใช้ไม่ได้)", () => {
    expect(normalizeNumberInput("1x4")).toBe("14");
    expect(normalizeNumberInput("123")).toBe("12");
    expect(parseStudentNumber("14")).toBe(14);
    expect(parseStudentNumber("7")).toBe(7);
    expect(parseStudentNumber("99")).toBe(99);
    for (const bad of ["", "0", "00", "100", "1.5", "-3", "ก"]) expect(parseStudentNumber(bad), bad).toBeNull();
  });

  it("PIN จากลิงก์ QR ใช้ได้เฉพาะ 6 หลักพอดี", () => {
    expect(pinFromQuery("482917")).toBe("482917");
    expect(pinFromQuery("482 917")).toBe("482917");
    for (const bad of [null, "", "12345", "1234567", "abcdef"]) expect(pinFromQuery(bad)).toBeNull();
  });

  it("ข้อความเลขที่ซ้ำไม่กล่าวหาใคร; ห้องปิดกับไม่มีห้องใช้ข้อความเดียวกัน (ไม่เปิดเผยข้อมูลห้อง)", () => {
    const t = numberFailureText("number-taken", 14);
    expect(t.title).toBe("เลขที่ 14 มีเครื่องอื่นใช้อยู่แล้ว");
    expect(t.body).toContain("เครื่องที่เข้ามาก่อน");
    expect(numberFailureText("room-closed", 14)).toEqual(PIN_NOT_FOUND);
    expect(numberFailureText("no-room", 14)).toEqual(PIN_NOT_FOUND);
    expect(numberFailureText("room-full", 3).title).toContain("60");
  });
});

describe("สถานะเน็ต (เน็ตหลุด → ลองต่อ → กลับเข้าเอง)", () => {
  it("หลุด: ลองต่อครั้งที่ 1 อีก 5 วินาที, นับถอยหลังแล้วครั้งถัดไป, ต่อกลับได้ → justBack แล้วหายเอง", () => {
    let s = netReducer(NET_INITIAL_STATE, { t: "status", online: false });
    expect(s).toMatchObject({ online: false, attempt: 1, secondsToRetry: NET_RETRY_EVERY_SEC, justBack: false });
    for (let i = 0; i < NET_RETRY_EVERY_SEC - 1; i++) s = netReducer(s, { t: "tick" });
    expect(s).toMatchObject({ attempt: 1, secondsToRetry: 1 });
    s = netReducer(s, { t: "tick" });
    expect(s).toMatchObject({ attempt: 2, secondsToRetry: NET_RETRY_EVERY_SEC });
    s = netReducer(s, { t: "retry" });
    expect(s.attempt).toBe(3);
    s = netReducer(s, { t: "status", online: true });
    expect(s).toMatchObject({ online: true, justBack: true, attempt: 0 });
    s = netReducer(s, { t: "hide-back" });
    expect(s.justBack).toBe(false);
    expect(NET_BACK_BANNER_MS).toBeLessThanOrEqual(5000);
  });

  it("ออนไลน์อยู่แล้วแจ้งออนไลน์ซ้ำ = ไม่เปลี่ยน; tick/retry ตอนออนไลน์ไม่ทำอะไร", () => {
    expect(netReducer(NET_INITIAL_STATE, { t: "status", online: true })).toBe(NET_INITIAL_STATE);
    expect(netReducer(NET_INITIAL_STATE, { t: "tick" })).toBe(NET_INITIAL_STATE);
    expect(netReducer(NET_INITIAL_STATE, { t: "retry" })).toBe(NET_INITIAL_STATE);
  });
});
