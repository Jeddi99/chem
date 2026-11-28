import { describe, expect, it } from "vitest";
import type { HintOpenRecord } from "@/core";
import { HINT_LEVEL_NAME, hintButtonLabel, hintCountOf, nextOffer, sheetTitle, sheetViewOf } from "./hint-logic";

const rec = (mission: 1 | 2 | 3 | 4, rowId: string, level: 1 | 2 | 3, attemptNo: number): HintOpenRecord => ({ mission, rowId, level, attemptNo, atMs: 1 });

describe("ตรรกะแผ่นคำใบ้ (Dev 7b)", () => {
  it("ตัวเลขบนปุ่มนับ 'ข้อ' ไม่ใช่ระดับ แยกด่าน ไม่มีเลข 0; ชื่อปุ่มบอกจำนวนให้โปรแกรมอ่านจอ", () => {
    const recs = [rec(2, "s2.factors", 1, 1), rec(2, "s2.factors", 2, 1), rec(2, "s2.answer", 1, 2), rec(3, "s3.moles", 1, 1)];
    expect(hintCountOf(recs, 2)).toBe(2);
    expect(hintCountOf(recs, 3)).toBe(1);
    expect(hintCountOf(recs, 1)).toBe(0);
    expect(hintButtonLabel(0)).toBe("ขอคำใบ้ ยังไม่เปิดในด่านนี้");
    expect(hintButtonLabel(11)).toBe("ขอคำใบ้ เปิดแล้ว 11 ข้อในด่านนี้");
  });

  it("ราคาระดับถัดไปมาจากแกนคะแนน (15/30/50) ไม่บวกกัน; เปิดครบแล้วไม่มีปุ่มถัดไป", () => {
    expect(nextOffer(0)).toEqual({ level: 1, pct: 15, nowPct: 0 });
    expect(nextOffer(1)).toEqual({ level: 2, pct: 30, nowPct: 15 });
    expect(nextOffer(2)).toEqual({ level: 3, pct: 50, nowPct: 30 });
    expect(nextOffer(3)).toBeNull();
    expect(Object.values(HINT_LEVEL_NAME)).toEqual(["ทวนหลักการ", "ชี้ส่วนที่ควรดู", "บอกเกือบครบ"]);
  });

  it("คำตอบของที่เก็บ → สถานะแผ่น: ก่อนเปิด / ไม่มีคำใบ้ / ติดมาจากครั้งก่อน (แบบ 5) / เปิดในครั้งนี้ (แบบ 2-4) / ข้ามลำดับ = อ่านใหม่", () => {
    expect(sheetViewOf({ kind: "row", level: 0, texts: [], firstAttemptNo: null }, 1)).toEqual({ kind: "pre" });
    expect(sheetViewOf({ kind: "none" }, 1)).toEqual({ kind: "none" });
    expect(sheetViewOf({ kind: "unavailable" }, 1)).toEqual({ kind: "none" });
    expect(sheetViewOf({ kind: "refused" }, 1)).toBeNull();
    const carried = sheetViewOf({ kind: "row", level: 2, texts: ["a", "b"], firstAttemptNo: 1 }, 2);
    expect(carried).toEqual({ kind: "row", level: 2, texts: ["a", "b"], carriedFrom: 1 });
    const same = sheetViewOf({ kind: "row", level: 1, texts: ["a"], firstAttemptNo: 2 }, 2);
    expect(same).toEqual({ kind: "row", level: 1, texts: ["a"], carriedFrom: null });
    expect([sheetTitle({ kind: "pre" }), sheetTitle({ kind: "none" }), sheetTitle(carried!), sheetTitle(same!)]).toEqual(["ขอคำใบ้", "ไม่มีคำใบ้ตอนนี้", "คำใบ้ที่เปิดไว้แล้ว", "คำใบ้"]);
  });
});
