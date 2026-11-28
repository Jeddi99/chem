import { describe, expect, it } from "vitest";
import { CLOSING_COUNTDOWN_MS } from "@/store/types";
import type { MissionId, RoomPhase } from "@/core";
import type { MissionProgress, PodiumScope, ProjectorState, RoomState } from "@/store/types";
import {
  PODIUM_TIMELINE_MS,
  RING_CIRCUMFERENCE,
  announcedRanks,
  buildPodium,
  buildProgress,
  chipNumbers,
  chooseScreen,
  closingRemainingMs,
  closingSeconds,
  estimateOffsetMs,
  isStale,
  joinUrl,
  missionTitle,
  pinGroups,
  pinSpaced,
  pinSpoken,
  podiumElapsedMs,
  podiumMode,
  podiumSlots,
  ringDash,
  stepperOf,
  tagFontPx,
  tubeLayout,
} from "./logic";
import { makeQrPath } from "./qr";
import { pinFromQuery } from "@/student/join-logic";

const zero = (): MissionProgress => ({ submitted: 0, working: 0, incomplete: 0, blank: 0 });

function room(over: Partial<RoomState> = {}): RoomState {
  return { id: "r1", pin: "482917", classroom: "ม.4/2", phase: "lobby", closedMissions: [], closing: null, joinedCount: 0, full: false, serverNowMs: 1_000_000, projector: { mode: "auto" }, ...over };
}

function state(over: Omit<Partial<ProjectorState>, "room"> & { room?: Partial<RoomState>; m?: Partial<Record<MissionId, Partial<MissionProgress>>> } = {}): ProjectorState {
  const { room: ro, m, ...rest } = over;
  const missions = { 1: zero(), 2: zero(), 3: zero(), 4: zero() };
  for (const k of [1, 2, 3, 4] as const) Object.assign(missions[k], m?.[k] ?? {});
  return { room: room(ro), joinedNumbers: [], exam: { pre: { submitted: 0, total: 0 }, post: { submitted: 0, total: 0 } }, missions, podium: null, ...rest };
}

describe("chooseScreen — เลือก view อัตโนมัติ", () => {
  it("ขั้น lobby → lobby", () => {
    expect(chooseScreen(state())).toBe("lobby");
  });
  it.each<RoomPhase>(["pretest", "mission-1", "mission-2", "mission-3", "mission-4", "posttest", "closed"])("ขั้น %s → progress", (phase) => {
    expect(chooseScreen(state({ room: { phase } }))).toBe("progress");
  });
  it("ครูเปิดแท่นรางวัล (podium ไม่ว่าง) → podium ชนะทุกขั้น รวมถึงขณะนับถอยหลังปิดด่าน", () => {
    const podium = { scope: 3 as PodiumScope, entries: [{ rank: 1, studentNumber: 5 }] };
    for (const phase of ["lobby", "mission-3", "closed"] as RoomPhase[]) expect(chooseScreen(state({ room: { phase }, podium }))).toBe("podium");
    expect(chooseScreen(state({ room: { phase: "mission-3", closing: { mission: 3, endsAtMs: 5 } }, podium }))).toBe("podium");
  });
  it("podium ว่างแต่ครูสั่งเปิด (ยังไม่มีใครติดอันดับ) ยังเป็น podium เมื่อ state.podium ไม่ null", () => {
    expect(chooseScreen(state({ room: { phase: "mission-2" }, podium: { scope: 2, entries: [] } }))).toBe("podium");
  });
});

describe("PIN / QR", () => {
  it("แบ่ง 3+3 และอ่านออกเสียงทีละหลัก", () => {
    expect(pinGroups("482917")).toEqual([["4", "8", "2"], ["9", "1", "7"]]);
    expect(pinSpaced("482917")).toBe("482 917");
    expect(pinSpoken("482917")).toBe("PIN 4 8 2 9 1 7");
  });
  it("PIN ที่ไม่ใช่ 6 หลักไม่ทำให้พัง", () => {
    expect(pinGroups("12345")).toEqual([["1", "2", "3"], ["4", "5"]]);
    expect(pinSpaced("")).toBe("");
  });
  it("ลิงก์ QR ใช้รูปแบบที่หน้านักเรียนรับ (?pin=6 หลัก)", () => {
    const url = joinUrl("http://localhost:3100/", "482 917");
    expect(url).toBe("http://localhost:3100/?pin=482917");
    expect(pinFromQuery(new URL(url).searchParams.get("pin"))).toBe("482917");
  });
  it("QR: สร้างได้ ขนาดโมดูลสมเหตุผล และ path ไม่ว่าง (ลิงก์ต่างกัน → รูปต่างกัน)", () => {
    const a = makeQrPath("http://localhost:3100/?pin=482917");
    const b = makeQrPath("http://localhost:3100/?pin=482918");
    expect(a.modules).toBeGreaterThanOrEqual(21);
    expect(a.size).toBe(a.modules + 4);
    expect(a.d.startsWith("M")).toBe(true);
    expect(a.d).not.toBe(b.d);
  });
  it("ชิปเลขที่: น้อยไปมาก ไม่ซ้ำ ตัดค่าเสีย", () => {
    expect(chipNumbers([5, 1, 3, 3, 0, -2, 2.5, 60])).toEqual([1, 3, 5, 60]);
  });
});

describe("นาฬิกา/นับถอยหลังปิดด่าน", () => {
  it("offset = เวลาเซิร์ฟเวอร์ − จุดกึ่งกลางคำขอ", () => {
    expect(estimateOffsetMs(10_000, 1_000, 1_000)).toBe(9_000);
    expect(estimateOffsetMs(10_000, 900, 1_100)).toBe(9_000);
  });
  it("นาฬิกาเครื่องเร็วกว่าเซิร์ฟเวอร์ 5 นาที: ยังนับตามเวลาเซิร์ฟเวอร์ (ไม่ใช่นาฬิกาเครื่องล้วน)", () => {
    const clientNow = 2_000_000; // เครื่องนี้
    const serverNowMs = clientNow - 300_000; // เซิร์ฟเวอร์ช้ากว่า 5 นาที
    const offset = estimateOffsetMs(serverNowMs, clientNow, clientNow);
    const endsAtMs = serverNowMs + 21_000;
    expect(closingRemainingMs(endsAtMs, clientNow, offset)).toBe(21_000);
    expect(closingSeconds(closingRemainingMs(endsAtMs, clientNow, offset))).toBe(21);
    // ถ้าใช้นาฬิกาเครื่องล้วนจะได้ 0 (ปิดด่านไปแล้ว) — ยืนยันว่าต่างกันจริง
    expect(closingRemainingMs(endsAtMs, clientNow, 0)).toBe(0);
  });
  it("เวลาผ่านไปแล้ววินาทีลดลงตามจริง", () => {
    const endsAtMs = 100_000;
    expect(closingSeconds(closingRemainingMs(endsAtMs, 70_000, 0))).toBe(30);
    expect(closingSeconds(closingRemainingMs(endsAtMs, 79_000, 0))).toBe(21);
    expect(closingSeconds(closingRemainingMs(endsAtMs, 99_001, 0))).toBe(1);
    expect(closingSeconds(closingRemainingMs(endsAtMs, 100_000, 0))).toBe(0);
    expect(closingSeconds(closingRemainingMs(endsAtMs, 150_000, 0))).toBe(0);
  });
  it("ไม่เกิน 30 วินาทีแม้นาฬิกาเพี้ยนไปข้างหลัง", () => {
    expect(closingSeconds(closingRemainingMs(100_000, 0, 0))).toBe(CLOSING_COUNTDOWN_MS / 1000);
  });
  it("วงแหวนตรงกับแบบ: เหลือ 21 วินาที = เส้นโค้ง 659.7 จาก 942.5", () => {
    expect(RING_CIRCUMFERENCE).toBeCloseTo(942.48, 1);
    expect(ringDash(21_000, true)).toBeCloseTo(659.7, 0);
    expect(ringDash(30_000, true)).toBeCloseTo(RING_CIRCUMFERENCE, 5);
    expect(ringDash(0, true)).toBe(0);
  });
  it("ลดการเคลื่อนไหว: วงแหวนขยับทีละวินาที (20.4 วินาที = ค่าเดียวกับ 21 วินาที)", () => {
    expect(ringDash(20_400, false)).toBeCloseTo(ringDash(21_000, true), 6);
    expect(ringDash(20_400, true)).toBeLessThan(ringDash(21_000, true));
  });
  it("ข้อมูลค้างเกินกำหนด = ขาดการเชื่อมต่อ; ยังไม่เคยได้ข้อมูล = ไม่ใช่ stale (ใช้หน้าโหลด)", () => {
    expect(isStale(20_000, 10_000, 12_000)).toBe(false);
    expect(isStale(22_001, 10_000, 12_000)).toBe(true);
    expect(isStale(99_999, null, 12_000)).toBe(false);
  });
});

describe("แถบขั้นตอน", () => {
  const s = (phase: RoomPhase) => stepperOf(phase).map((x) => `${x.label}:${x.status}`);
  it("ด่าน 3 = สอบก่อน/1/2 ผ่าน, 3 ปัจจุบัน, 4/สอบหลัง ยังไม่ถึง", () => {
    expect(s("mission-3")).toEqual(["สอบก่อน:past", "ด่าน 1:past", "ด่าน 2:past", "ด่าน 3:now", "ด่าน 4:future", "สอบหลัง:future"]);
  });
  it("สอบก่อน = ปัจจุบันที่ขั้นแรก; สอบหลัง = ปัจจุบันที่ขั้นสุดท้าย; จบเกม = ผ่านครบ", () => {
    expect(s("pretest")[0]).toBe("สอบก่อน:now");
    expect(s("posttest")).toEqual(["สอบก่อน:past", "ด่าน 1:past", "ด่าน 2:past", "ด่าน 3:past", "ด่าน 4:past", "สอบหลัง:now"]);
    expect(s("closed").every((x) => x.endsWith(":past"))).toBe(true);
  });
});

describe("buildProgress", () => {
  it("กำลังเล่น: 23 จาก 41 คน (ยังทำอยู่ 18)", () => {
    const m = buildProgress(state({ room: { phase: "mission-3" }, m: { 3: { submitted: 23, working: 18 } } }));
    expect(m).toMatchObject({ status: "playing", title: "ด่าน 3 โมแลล & เศษส่วนโมล", done: 23, working: 18, total: 41, pct: 56 });
    expect(m.tubes.filter((t) => t === "done")).toHaveLength(23);
    expect(m.tubes.filter((t) => t === "work")).toHaveLength(18);
  });
  it("ครูกดปิดด่าน (room.closing) → closing และหลอดเหลือ done+work", () => {
    const m = buildProgress(state({ room: { phase: "mission-3", closing: { mission: 3, endsAtMs: 1_021_000 } }, m: { 3: { submitted: 38, working: 3 } } }));
    expect(m.status).toBe("closing");
    expect(m.tubes).toHaveLength(41);
  });
  it("ปิดด่านแล้ว → closed: ไม่เสร็จเป็นหลอด skip ต่อท้าย", () => {
    const m = buildProgress(state({ room: { phase: "mission-3", closedMissions: [3] }, m: { 3: { submitted: 38, incomplete: 3 } } }));
    expect(m.status).toBe("closed");
    expect(m.tubes.slice(-3)).toEqual(["skip", "skip", "skip"]);
    expect(m.incomplete).toBe(3);
  });
  it("ค่าว่าง (เข้าห้องหลังด่านเริ่ม) ไม่นับเป็นหลอดและไม่อยู่ในจำนวนรวม", () => {
    const m = buildProgress(state({ room: { phase: "mission-2" }, m: { 2: { submitted: 5, working: 2, blank: 4 } } }));
    expect(m.total).toBe(7);
    expect(m.tubes).toHaveLength(7);
  });
  it("ขั้นสอบ: ส่งแล้ว 31 จาก 38; สอบหลังใช้ exam.post", () => {
    const pre = buildProgress(state({ room: { phase: "pretest" }, exam: { pre: { submitted: 31, total: 38 }, post: { submitted: 0, total: 38 } } }));
    expect(pre).toMatchObject({ status: "exam", mission: null, examPhase: "pre", done: 31, working: 7, total: 38, pct: 82 });
    const post = buildProgress(state({ room: { phase: "posttest" }, exam: { pre: { submitted: 38, total: 38 }, post: { submitted: 2, total: 38 } } }));
    expect(post).toMatchObject({ examPhase: "post", done: 2, title: "สอบหลังเรียน 10 ข้อ" });
  });
  it("จบเกมโดยไม่ได้เปิดแท่นรางวัล → ended: ที่ยังไม่ส่งสอบหลังเรียนเป็น 'ไม่เสร็จ' (หลอด skip) ไม่ใช่ 'ยังทำอยู่'", () => {
    const m = buildProgress(state({ room: { phase: "closed" }, exam: { pre: { submitted: 5, total: 5 }, post: { submitted: 3, total: 5 } } }));
    expect(m).toMatchObject({ status: "ended", examPhase: "post", done: 3, working: 0, incomplete: 2, total: 5 });
    expect(m.tubes).toEqual(["done", "done", "done", "skip", "skip"]);
    expect(buildProgress(state({ room: { phase: "closed" }, exam: { pre: { submitted: 3, total: 3 }, post: { submitted: 3, total: 3 } } })).tubes.every((t) => t === "done")).toBe(true);
  });
  it("ไม่มีผู้เล่น → pct 0 ไม่หารศูนย์", () => {
    expect(buildProgress(state({ room: { phase: "mission-1" } })).pct).toBe(0);
  });
});

describe("tubeLayout — 1 หลอด = 1 คน", () => {
  const n = (k: number) => Array<"done">(k).fill("done");
  it("41 คน: 14/14/13 ขนาดใหญ่", () => {
    const l = tubeLayout(n(41));
    expect(l.size).toBe("lg");
    expect(l.rows.map((r) => r.length)).toEqual([14, 14, 13]);
  });
  it("60 คน: 15 ต่อแถว 4 แถว ขนาดเล็ก", () => {
    const l = tubeLayout(n(60));
    expect(l.size).toBe("sm");
    expect(l.rows.map((r) => r.length)).toEqual([15, 15, 15, 15]);
  });
  it("ขอบเขต 42/43 และไม่มีคน", () => {
    expect(tubeLayout(n(42)).size).toBe("lg");
    expect(tubeLayout(n(43)).size).toBe("sm");
    expect(tubeLayout([]).rows).toEqual([]);
  });
  it("จำนวนหลอดรวมเท่ากับจำนวนคนเสมอ", () => {
    for (const k of [1, 13, 14, 15, 42, 43, 59, 60]) expect(tubeLayout(n(k)).rows.flat()).toHaveLength(k);
  });
});

describe("แท่นรางวัล: จัดกลุ่มอันดับ/เสมอ", () => {
  it("ปกติ 3 คน", () => {
    expect(podiumSlots([{ rank: 1, studentNumber: 27 }, { rank: 2, studentNumber: 9 }, { rank: 3, studentNumber: 33 }])).toEqual({ 1: [27], 2: [9], 3: [33] });
  });
  it("เสมออันดับ 1 สองคน (อันดับถัดไปเป็น 3 ตามกติกา 1,1,3) → แท่น 2 ว่าง", () => {
    expect(podiumSlots([{ rank: 1, studentNumber: 14 }, { rank: 1, studentNumber: 9 }, { rank: 3, studentNumber: 5 }])).toEqual({ 1: [9, 14], 2: [], 3: [5] });
  });
  it("เสมออันดับ 2 → สองเลขบนแท่นเดียวกัน เรียงน้อยไปมาก", () => {
    expect(podiumSlots([{ rank: 1, studentNumber: 1 }, { rank: 2, studentNumber: 20 }, { rank: 2, studentNumber: 7 }])[2]).toEqual([7, 20]);
  });
  it("น้อยกว่า 3 คน: แท่นที่เหลือว่าง", () => {
    expect(podiumSlots([{ rank: 1, studentNumber: 4 }])).toEqual({ 1: [4], 2: [], 3: [] });
    expect(podiumSlots([])).toEqual({ 1: [], 2: [], 3: [] });
  });
  it("ไม่แสดงอันดับ > 3 หรือ < 1 แม้ข้อมูลหลุดมา (R-08) และไม่ซ้ำเลข", () => {
    const out = podiumSlots([
      { rank: 1, studentNumber: 3 },
      { rank: 1, studentNumber: 3 },
      { rank: 4, studentNumber: 8 },
      { rank: 5, studentNumber: 9 },
      { rank: 0, studentNumber: 10 },
    ]);
    expect(out).toEqual({ 1: [3], 2: [], 3: [] });
    expect(Object.values(out).flat()).toHaveLength(1);
  });
  it("buildPodium: หัวเรื่องรายด่านและอันดับรวม + เวลาเริ่มจาก room.projector", () => {
    const entries = [{ rank: 1, studentNumber: 27 }];
    const m3 = buildPodium(state({ room: { phase: "mission-3", projector: { mode: "podium", scope: 3, startedAtMs: 123 } }, podium: { scope: 3, entries } }));
    expect(m3).toMatchObject({ title: "แท่นรางวัล ด่าน 3 โมแลล & เศษส่วนโมล", headerNote: "เรียงตามคะแนนด่าน หลังหักคำใบ้", startedAtMs: 123, empty: false });
    const all = buildPodium(state({ room: { phase: "closed", projector: { mode: "podium", scope: "overall", startedAtMs: 9 } }, podium: { scope: "overall", entries } }));
    expect(all).toMatchObject({ title: "แท่นรางวัล อันดับรวม 4 ด่าน", headerNote: "เรียงตามผลรวมคะแนนด่าน เต็ม 400", scope: "overall" });
    expect(buildPodium(state())).toBeNull();
    expect(buildPodium(state({ podium: { scope: 1, entries: [] } }))?.empty).toBe(true);
  });
  it("missionTitle ตรงกับชื่อด่านในแบบ", () => {
    expect(missionTitle(2)).toBe("ด่าน 2 โมลาริตี (M)");
    expect(missionTitle(4)).toBe("ด่าน 4 เปลี่ยนหน่วยความเข้มข้น");
  });
  it("ขนาดเลขบนป้าย: 1 เลข = ตามแบบ (190/150), เสมอ = ย่อลง แต่ไม่เล็กกว่า 52px (ไกลสุดต้องอ่านออก)", () => {
    expect(tagFontPx(1, 1)).toBe(190);
    expect(tagFontPx(1, 2)).toBe(150);
    expect(tagFontPx(2, 1)).toBeLessThan(190);
    expect(tagFontPx(2, 3)).toBeLessThan(150);
    for (const c of [1, 2, 3, 4, 6, 7, 20]) for (const r of [1, 2, 3] as const) expect(tagFontPx(c, r)).toBeGreaterThanOrEqual(52);
  });
});

describe("ลำดับเวลาของแท่นรางวัล (SPEC ข้อ 6)", () => {
  it("ประกาศ 3 → 2 → 1 ตามเวลา", () => {
    expect(announcedRanks(0)).toEqual([]);
    expect(announcedRanks(1_999)).toEqual([]);
    expect(announcedRanks(2_000)).toEqual([3]);
    expect(announcedRanks(4_899)).toEqual([3]);
    expect(announcedRanks(4_900)).toEqual([3, 2]);
    expect(announcedRanks(8_199)).toEqual([3, 2]);
    expect(announcedRanks(8_200)).toEqual([3, 2, 1]);
  });
  it("เวลาแท่นเรียงจาก 3 ไป 1 และข้อความท้ายจอมาหลังสุด", () => {
    const t = PODIUM_TIMELINE_MS;
    expect(t.rise3).toBeLessThan(t.drop3);
    expect(t.drop3).toBeLessThan(t.rise2);
    expect(t.rise2).toBeLessThan(t.drop2);
    expect(t.drop2).toBeLessThan(t.rise1);
    expect(t.rise1).toBeLessThan(t.drop1);
    expect(t.drop1).toBeLessThan(t.lift1);
    expect(t.lift1).toBeLessThan(t.foot);
    expect(t.foot).toBeLessThan(t.end);
  });
  it("elapsed ตามนาฬิกาเซิร์ฟเวอร์, ไม่ติดลบ, ไม่มี startedAt = ภาพจบ", () => {
    expect(podiumElapsedMs(1_000, 5_000, 0)).toBe(4_000);
    expect(podiumElapsedMs(1_000, 5_000, -2_000)).toBe(2_000);
    expect(podiumElapsedMs(10_000, 5_000, 0)).toBe(0);
    expect(podiumElapsedMs(null, 5_000, 0)).toBe(PODIUM_TIMELINE_MS.end);
  });
  it("โหมด: เล่นจากต้น/กลางทาง, ภาพจบเมื่อเล่นเสร็จ, ลดการเคลื่อนไหว = ภาพจบทันที, ไม่มีใครติดอันดับ = ภาพจบ", () => {
    expect(podiumMode(0, false, false)).toBe("play");
    expect(podiumMode(5_000, false, false)).toBe("play");
    expect(podiumMode(PODIUM_TIMELINE_MS.end - 1, false, false)).toBe("play");
    expect(podiumMode(PODIUM_TIMELINE_MS.end, false, false)).toBe("final");
    expect(podiumMode(0, true, false)).toBe("final");
    expect(podiumMode(0, false, true)).toBe("final");
  });
});
