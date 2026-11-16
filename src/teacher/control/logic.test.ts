import { describe, expect, it } from "vitest";
import type { Attempt, MissionId, PlayerRef, RoomPhase } from "@/core";
import { remainingForCurrent } from "@/store/derive";
import type { RoomState, TeacherSnapshot } from "@/store/types";
import { CLOSING_COUNTDOWN_MS } from "@/store/types";
import {
  MISSION_NEXT_HINT,
  chipKind,
  clockSkewMs,
  closedMissionStats,
  countdownInfo,
  deleteNameMatches,
  finishedStats,
  formatPin,
  joinUrl,
  nowHeading,
  numberPreview,
  primaryAction,
  stepViews,
} from "./logic";

const CLASSROOM = "ม.4/2";

function room(over: Partial<RoomState> = {}): RoomState {
  return { id: "room-1", pin: "482917", classroom: CLASSROOM, phase: "lobby", closedMissions: [], closing: null, joinedCount: 0, full: false, serverNowMs: 1_000_000, ...over };
}

function done(n: number, mission: MissionId): Attempt {
  return { id: `a-${n}-${mission}`, player: { classroom: CLASSROOM, studentNumber: n }, mission, status: "completed", result: { accuracyPct: 90 } } as unknown as Attempt;
}

function snap(r: RoomState, players: Array<{ n: number; joined?: RoomPhase }>, attempts: Attempt[] = [], examsDone: Array<{ n: number; phase: "pre" | "post" }> = []): TeacherSnapshot {
  return {
    room: r,
    players: players.map((p): PlayerRef & { deviceLocked: boolean; joinedPhase: RoomPhase } => ({ classroom: CLASSROOM, studentNumber: p.n, deviceLocked: true, joinedPhase: p.joined ?? "lobby" })),
    attempts,
    exams: examsDone.map((e) => ({ player: { classroom: CLASSROOM, studentNumber: e.n }, phase: e.phase, answers: [] })),
    examDrafts: [],
  };
}

describe("แถบลำดับของคาบ (stepViews)", () => {
  const pills = (r: Partial<RoomState>) => stepViews(room(r)).map((s) => s.pill);

  it("ก่อนเริ่ม: ทั้ง 6 ช่องยังไม่เปิด", () => {
    expect(pills({ phase: "lobby" })).toEqual(Array(6).fill("ยังไม่เปิด"));
  });
  it("สอบก่อนเรียน = กำลังสอบ ที่เหลือยังไม่เปิด", () => {
    expect(pills({ phase: "pretest" })).toEqual(["กำลังสอบ", ...Array(5).fill("ยังไม่เปิด")]);
  });
  it("ด่าน 3 กำลังเล่น: ก่อนหน้าปิดแล้ว ถัดไปยังไม่เปิด (ตามภาพแบบ)", () => {
    expect(pills({ phase: "mission-3", closedMissions: [1, 2] })).toEqual(["ปิดแล้ว", "ปิดแล้ว", "ปิดแล้ว", "กำลังเล่น", "ยังไม่เปิด", "ยังไม่เปิด"]);
  });
  it("ด่าน 3 กำลังนับถอยหลัง = กำลังปิด; ปิดแล้ว = ปิดแล้ว (ไม่มีช่องที่ active)", () => {
    expect(pills({ phase: "mission-3", closedMissions: [1, 2], closing: { mission: 3, endsAtMs: 5 } })[3]).toBe("กำลังปิด");
    const closed = stepViews(room({ phase: "mission-3", closedMissions: [1, 2, 3] }));
    expect(closed.map((s) => s.status)).toEqual(["done", "done", "done", "done", "upcoming", "upcoming"]);
  });
  it("สอบหลังเรียนกำลังสอบ และจบเกม = ปิดแล้วทั้ง 6", () => {
    expect(pills({ phase: "posttest", closedMissions: [1, 2, 3, 4] })).toEqual([...Array(5).fill("ปิดแล้ว"), "กำลังสอบ"]);
    expect(pills({ phase: "closed", closedMissions: [1, 2, 3, 4] })).toEqual(Array(6).fill("ปิดแล้ว"));
  });
  it("ชื่อช่องตรงตามแบบ", () => {
    expect(stepViews(room()).map((s) => s.label)).toEqual(["สอบก่อนเรียน", "ด่าน 1 เลือกอุปกรณ์ตวง", "ด่าน 2 เตรียม NaCl", "ด่าน 3 เจือจาง NaCl", "ด่าน 4 เตรียม KMnO₄", "สอบหลังเรียน"]);
  });
});

describe("ปุ่มหลักตามขั้น (primaryAction) — ปุ่มเดียวเสมอ", () => {
  it("ล็อบบี้ → เปิดสอบก่อนเรียน", () => {
    expect(primaryAction(room({ phase: "lobby" }))).toMatchObject({ kind: "open", label: "เปิดสอบก่อนเรียน", hint: "นักเรียนเห็นข้อสอบทันที มีเวลา 10 นาที ไม่เฉลยหลังสอบ" });
  });
  it("สอบก่อนเรียน → ปิดสอบ และเปิดด่าน 1 (กดแล้วเปิดขั้นถัดไปเลย ไม่มีหน้าต่างยืนยัน)", () => {
    expect(primaryAction(room({ phase: "pretest" }))).toEqual({ kind: "open", label: "ปิดสอบ และเปิดด่าน 1", hint: "ข้อที่ยังไม่ตอบนับเป็นผิด ไม่แสดงเฉลย" });
  });
  it("ด่านกำลังเล่น → ปิดด่าน N และเปิดเฉลย (ต้องยืนยัน) พร้อมบอกว่ามีนับถอยหลัง 30 วินาที", () => {
    expect(primaryAction(room({ phase: "mission-3", closedMissions: [1, 2] }))).toEqual({
      kind: "close-mission",
      mission: 3,
      label: "ปิดด่าน 3 และเปิดเฉลย",
      hint: "มีนับถอยหลัง 30 วินาที ครั้งที่ค้างบันทึกเป็น ไม่เสร็จ จากนั้นกดเปิดด่าน 4 เองอีกครั้ง",
    });
    expect(primaryAction(room({ phase: "mission-4", closedMissions: [1, 2, 3] }))).toMatchObject({ kind: "close-mission", hint: expect.stringContaining("กดเปิดสอบหลังเรียน เองอีกครั้ง") });
  });
  it("ระหว่างนับถอยหลัง → ปุ่มปิดใช้งาน ไม่มีทางยกเลิก", () => {
    const a = primaryAction(room({ phase: "mission-3", closing: { mission: 3, endsAtMs: 9 } }));
    expect(a).toEqual({ kind: "counting", label: "กำลังนับถอยหลัง" });
    expect(JSON.stringify(a)).not.toContain("ยกเลิก");
  });
  it("ด่านปิดแล้ว → เปิดด่านถัดไป (ด่าน 4 → เปิดสอบหลังเรียน) พร้อมคำอธิบายด่านถัดไป", () => {
    expect(primaryAction(room({ phase: "mission-3", closedMissions: [1, 2, 3] }))).toEqual({ kind: "open", label: "เปิดด่าน 4", hint: "ด่าน 4: KMnO₄ 0.003 mol/L 75 mL ผู้เล่นเริ่มเมื่อครูกดเปิด" });
    expect(primaryAction(room({ phase: "mission-1", closedMissions: [1] }))).toMatchObject({ label: "เปิดด่าน 2", hint: MISSION_NEXT_HINT[2] });
    expect(primaryAction(room({ phase: "mission-4", closedMissions: [1, 2, 3, 4] }))).toMatchObject({ kind: "open", label: "เปิดสอบหลังเรียน" });
  });
  it("สอบหลังเรียน → ปิดสอบ และจบเกม; จบเกมแล้ว → finished", () => {
    expect(primaryAction(room({ phase: "posttest" }))).toMatchObject({ kind: "open", label: "ปิดสอบ และจบเกม" });
    expect(primaryAction(room({ phase: "closed" }))).toEqual({ kind: "finished" });
  });
  it("ลำดับ: ไล่กดปุ่มหลักตามคาบได้ทุกขั้นโดยไม่ข้าม (ทุกขั้นมีปุ่มเดียวที่ไม่ว่าง)", () => {
    const phases: RoomPhase[] = ["lobby", "pretest", "mission-1", "mission-2", "mission-3", "mission-4", "posttest", "closed"];
    for (const p of phases) expect(primaryAction(room({ phase: p }))).toBeTruthy();
  });
});

describe("หัวการ์ดตอนนี้ (nowHeading)", () => {
  it("แต่ละขั้น", () => {
    expect(nowHeading(room({ phase: "lobby" }))).toEqual({ title: "รอผู้เล่นเข้าห้อง", pill: null });
    expect(nowHeading(room({ phase: "mission-3" }))).toMatchObject({ title: "ด่าน 3 เจือจาง NaCl", pill: { text: "กำลังเล่น", className: "info" } });
    expect(nowHeading(room({ phase: "mission-3", closing: { mission: 3, endsAtMs: 1 } }))).toMatchObject({ pill: { text: "กำลังปิดด่าน", className: "warn" } });
    expect(nowHeading(room({ phase: "mission-3", closedMissions: [3] }))).toMatchObject({ title: "ด่าน 3 ปิดแล้ว", pill: { text: "เฉลยเปิดบนมือถือแล้ว", check: true } });
    expect(nowHeading(room({ phase: "closed" }))).toMatchObject({ title: "จบเกมแล้ว", pill: { text: "ปิดสอบหลังเรียนแล้ว" } });
  });
});

describe("นับถอยหลัง 30 วินาที (countdownInfo / clockSkewMs)", () => {
  it("เริ่ม = 30 วินาที แถบเต็ม; ครบเวลา = 0 และ expired", () => {
    const ends = 1_030_000;
    expect(countdownInfo(ends, 0, 1_000_000)).toMatchObject({ seconds: 30, pct: 100, expired: false });
    expect(countdownInfo(ends, 0, 1_030_000)).toMatchObject({ seconds: 0, remainingMs: 0, pct: 0, expired: true });
    expect(countdownInfo(ends, 0, 1_099_999).expired).toBe(true);
  });
  it("ปัดวินาทีขึ้น: เหลือ 21.2 วินาที แสดง 22 แถบ ≈ 70.7%", () => {
    const c = countdownInfo(1_030_000, 0, 1_008_800);
    expect(c.seconds).toBe(22);
    expect(c.pct).toBeCloseTo(70.67, 1);
  });
  it("ชดเชยนาฬิกาเครื่อง: เครื่องครูช้ากว่าเซิร์ฟเวอร์ 5 วินาที ต้องไม่ปิดช้า/เร็ว", () => {
    // เซิร์ฟเวอร์อ่านได้ 1,000,000 ขณะเครื่องนี้เห็น 995,000 (ช้า 5 วินาที) → skew = +5,000
    const skew = clockSkewMs(1_000_000, 994_900, 995_100);
    expect(skew).toBe(5000);
    const ends = 1_030_000;
    // ผ่านไป 10 วินาทีจริง: เครื่องนี้ = 1,005,000 → เหลือ 20 วินาที (ไม่ใช่ 25)
    expect(countdownInfo(ends, skew, 1_005_000).seconds).toBe(20);
    // เครื่องครูเร็วกว่าเซิร์ฟเวอร์ 5 วินาที
    const skew2 = clockSkewMs(1_000_000, 1_004_900, 1_005_100);
    expect(skew2).toBe(-5000);
    expect(countdownInfo(ends, skew2, 1_015_000).seconds).toBe(20);
  });
  it("ไม่เกิน 30 และไม่ติดลบ แม้ endsAt ไกลกว่า 30 วินาทีหรือเลยไปแล้ว", () => {
    expect(countdownInfo(1_000_000 + CLOSING_COUNTDOWN_MS * 3, 0, 1_000_000).seconds).toBe(30);
    expect(countdownInfo(1_000_000 + CLOSING_COUNTDOWN_MS * 3, 0, 1_000_000).pct).toBe(100);
    expect(countdownInfo(0, 0, 1_000_000).seconds).toBe(0);
  });
});

describe("สถานะเลขที่ในห้อง (chipKind) และตัวเลขบนการ์ด", () => {
  const players = [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4, joined: "mission-3" as RoomPhase }];

  it("ด่านกำลังเล่น: ส่งแล้ว = done, ยังทำ = work, เข้าห้องสาย = blank", () => {
    const s = snap(room({ phase: "mission-2", closedMissions: [1] }), players.map((p) => ({ ...p, joined: p.n === 4 ? ("mission-3" as RoomPhase) : ("lobby" as RoomPhase) })), [done(1, 2)]);
    expect(chipKind(s, 1, "lobby")).toBe("done");
    expect(chipKind(s, 2, "lobby")).toBe("work");
    expect(chipKind(s, 4, "mission-3")).toBe("blank");
  });
  it("ด่านปิดแล้ว: คนที่ไม่มีผล = skip (ไม่เสร็จ)", () => {
    const s = snap(room({ phase: "mission-2", closedMissions: [1, 2] }), players, [done(1, 2)]);
    expect(chipKind(s, 2, "lobby")).toBe("skip");
    expect(chipKind(s, 1, "lobby")).toBe("done");
  });
  it("ระหว่างนับถอยหลัง คนที่ยังไม่เสร็จยังเป็น work (จะกลายเป็น ไม่เสร็จหลังปิด)", () => {
    const s = snap(room({ phase: "mission-2", closedMissions: [1], closing: { mission: 2, endsAtMs: 9 } }), players, []);
    expect(chipKind(s, 2, "lobby")).toBe("work");
  });
  it("ช่วงสอบ: ส่งข้อสอบของขั้นนั้นแล้ว = done (ข้อสอบอีกชุดไม่นับ); จบเกมแล้วที่ไม่ส่งสอบหลัง = skip", () => {
    const pre = snap(room({ phase: "pretest" }), players, [], [{ n: 1, phase: "pre" }, { n: 2, phase: "post" }]);
    expect(chipKind(pre, 1, "lobby")).toBe("done");
    expect(chipKind(pre, 2, "lobby")).toBe("work");
    const fin = snap(room({ phase: "closed", closedMissions: [1, 2, 3, 4] }), players, [], [{ n: 1, phase: "post" }]);
    expect(chipKind(fin, 1, "lobby")).toBe("done");
    expect(chipKind(fin, 3, "lobby")).toBe("skip");
  });
  it("ล็อบบี้: ทุกคน work", () => {
    expect(chipKind(snap(room(), players), 1, "lobby")).toBe("work");
  });

  it("จำนวนที่ยังไม่เสร็จ + เลขที่ในหน้าต่างยืนยันมาจาก remainingForCurrent (เฉพาะคนที่เข้าทันด่าน)", () => {
    const s = snap(room({ phase: "mission-3", closedMissions: [1, 2] }), [{ n: 2 }, { n: 3 }, { n: 7 }, { n: 9, joined: "mission-4" }], [done(3, 3)]);
    const r = remainingForCurrent(s);
    expect(r).toMatchObject({ kind: "mission", mission: 3, total: 3, done: 1, remaining: 2, remainingNumbers: [2, 7] });
  });

  it("สถิติด่านที่ปิดแล้ว (ส่งผล/ไม่เสร็จ/เข้าสาย) และจบเกม (ส่งสอบหลัง/ครบ 4 ด่าน)", () => {
    // 1-3 อยู่ตั้งแต่ล็อบบี้, 4 เข้าตอนด่าน 3 เริ่ม (ทัน), 5 เข้าตอนด่าน 4 (สาย = ค่าว่างของด่าน 3)
    const ps = [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4, joined: "mission-3" as RoomPhase }, { n: 5, joined: "mission-4" as RoomPhase }];
    const attempts = ([1, 2, 3, 4] as MissionId[]).map((m) => done(1, m)).concat([done(2, 1), done(2, 2), done(2, 3), done(3, 3)]);
    const s = snap(room({ phase: "mission-4", closedMissions: [1, 2, 3] }), ps, attempts);
    expect(closedMissionStats(s, 3)).toEqual({ submitted: 3, incomplete: 1, blank: 1 });
    const s1 = snap(room({ phase: "mission-1", closedMissions: [1] }), [{ n: 1 }, { n: 2 }, { n: 3 }], [done(1, 1)]);
    expect(closedMissionStats(s1, 1)).toEqual({ submitted: 1, incomplete: 2, blank: 0 });
    const fin = snap(room({ phase: "closed", closedMissions: [1, 2, 3, 4] }), ps, attempts, [{ n: 1, phase: "post" }, { n: 2, phase: "post" }]);
    expect(finishedStats(fin)).toEqual({ postSubmitted: 2, total: 5, completedAllMissions: 1 });
  });
});

describe("รายการเลขที่ในหน้าต่างยืนยัน (numberPreview)", () => {
  it("เกิน 12 ตัว → แสดง 12 + '+N' (ตามแบบ: 18 คน = 12 + 6)", () => {
    const nums = [2, 3, 4, 6, 8, 9, 11, 16, 20, 24, 27, 29, 30, 31, 32, 33, 34, 35];
    const p = numberPreview(nums);
    expect(p.shown).toEqual(nums.slice(0, 12));
    expect(p.more).toBe(6);
  });
  it("ไม่เกิน 12 ไม่มี +N", () => {
    expect(numberPreview([5, 6])).toEqual({ shown: [5, 6], more: 0 });
    expect(numberPreview([])).toEqual({ shown: [], more: 0 });
  });
});

describe("ยืนยันลบห้อง ชั้นที่ 3: พิมพ์ชื่อห้องเรียนให้ตรง (deleteNameMatches)", () => {
  it("ตรงเป๊ะจึงผ่าน", () => {
    expect(deleteNameMatches("ม.4/2", "ม.4/2")).toBe(true);
  });
  it("ยังพิมพ์ไม่ครบ/ผิด/เลขอื่น = ไม่ผ่าน", () => {
    expect(deleteNameMatches("", "ม.4/2")).toBe(false);
    expect(deleteNameMatches("ม.4/", "ม.4/2")).toBe(false);
    expect(deleteNameMatches("ม.4/3", "ม.4/2")).toBe(false);
    expect(deleteNameMatches("ม.4/22", "ม.4/2")).toBe(false);
  });
  it("ช่องว่างหัวท้ายและช่องว่างซ้อนไม่ทำให้พลาด แต่ตัวอักษรต้องตรงทุกตัว (ตัวพิมพ์ใหญ่/เล็กต่างกัน = ไม่ผ่าน)", () => {
    expect(deleteNameMatches("  ม.4/2 ", "ม.4/2")).toBe(true);
    expect(deleteNameMatches("M4  /2", "M4 /2")).toBe(true);
    expect(deleteNameMatches("m4/2", "M4/2")).toBe(false);
  });
  it("สระ/วรรณยุกต์ที่ประกอบต่างรูป (NFC) ถือว่าตรง", () => {
    expect(deleteNameMatches("ม.4/ห้องเก\u0E4B", "ม.4/ห้องเก\u0E4B")).toBe(true);
    expect(deleteNameMatches("\u00E9", "e\u0301")).toBe(true);
  });
  it("ชื่อห้องว่าง (ไม่ควรมี) ไม่มีวันผ่านด้วยช่องว่าง", () => {
    expect(deleteNameMatches("   ", "")).toBe(false);
    expect(deleteNameMatches("", "")).toBe(false);
  });
});

describe("PIN และลิงก์เข้าห้อง", () => {
  it("PIN 6 หลักแสดงเป็น 3+3", () => {
    expect(formatPin("482917")).toBe("482 917");
    expect(formatPin("123")).toBe("123");
  });
  it("ลิงก์ QR = หน้านักเรียน + ?pin= (ไม่มีเครื่องหมาย / ซ้อน)", () => {
    expect(joinUrl("http://localhost:3100", "482917")).toBe("http://localhost:3100/?pin=482917");
    expect(joinUrl("https://x.example/", "482917")).toBe("https://x.example/?pin=482917");
  });
});
