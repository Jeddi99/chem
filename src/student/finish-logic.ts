/**
 * หน้าจบเกม (แบบ design/r3-hints/student/04-finish — การ์ด Dev 7c; คำตอบเจ้าของ: ด่านที่ขาดนับ 0, handoffs/OWNER_UX_R3_APPROVAL.md)
 * อันดับ/ผลรวมคะแนนด่าน/เวลารวมมาจาก GameStore.getStandings() (core rankOverall/rankMission) ไม่คำนวณซ้ำที่นี่ — ที่นี่แค่แปลงเป็นข้อความบนจอ
 * ตารางรายด่าน = คะแนนด่าน (หลังหักคำใบ้ ครั้งที่ดีที่สุด) · ความแม่นยำ · อันดับด่าน · คำใบ้ (ข้อ) · ผลรวมจาก 400
 * ไม่แสดงคะแนนสอบก่อน/หลัง (เจ้าของอนุมัติ)
 */
import { MISSION_IDS, hintCount } from "@/core";
import type { MissionId, RoomPhase } from "@/core";
import type { Standings, StoredAttempt } from "@/store";
import { attemptsOf, fmtDuration, fmtPct } from "./attempts";

export type FinishRowKind = "result" | "blank" | "incomplete";

export interface FinishRow {
  mission: MissionId;
  name: string;
  kind: FinishRowKind;
  /** kind = result: คะแนนด่านหลังหักคำใบ้ ทศนิยม 1 ตำแหน่งเสมอ (\"93.5\" \"100.0\") */
  score: string;
  /** kind = result: \"99.80 %\" */
  accuracy: string;
  /** kind = result: \"9/41\" */
  rank: string;
  /** kind = result: จำนวนข้อที่เปิดคำใบ้ในครั้งที่ดีที่สุด (นับข้อ ไม่ใช่ระดับ) */
  hints: string;
  /** ไม่ได้เปิดคำใบ้เลย (แสดงสีจางลง) */
  hintsNone: boolean;
  /** kind = blank/incomplete: ข้อความในช่องรวม (\"ค่าว่าง นับ 0 ในอันดับรวม\") */
  note: string;
}

export interface FinishModel {
  rankLabel: string;
  /** ตัวเลขใหญ่ (อันดับ) หรือข้อความแทนเมื่อไม่มีอันดับ */
  big: string;
  bigSuffix: string;
  /** ข้อความไม่มีอันดับ ใช้ตัวอักษรเล็กลง */
  bigIsText: boolean;
  sub: string;
  podium: boolean;
  podiumLine: string | null;
  rows: FinishRow[];
  totalLabel: string;
  totalValue: string;
  /** ด่านที่ขาด (ค่าว่าง/ไม่เสร็จ) ที่นับเป็น 0 */
  missing: MissionId[];
  rule: { title: string; items: readonly string[] };
  /** ด่านที่ปุ่มเฉลยเปิดก่อน */
  answersStart: MissionId;
  answersLabel: string;
}

/** กล่อง \"อันดับรวมคิดอย่างไร\" (ข้อความตามแบบ — เจ้าของอนุมัติ ADR 0003) */
export const FINISH_RULE = {
  title: "อันดับรวมคิดอย่างไร",
  items: [
    "เรียงจากผลรวมคะแนนด่านของ 4 ด่าน เต็ม 400",
    "คะแนนด่าน คือเฉลี่ยของคะแนนความคิดกับคะแนนทักษะปฏิบัติ หลังหักคำใบ้ ใช้ครั้งที่ได้สูงสุดของแต่ละด่าน",
    "ด่านที่ขาดนับ 0 ถ้าเท่ากัน ดูความแม่นยำรวม แล้วดูเวลารวม",
  ],
} as const;

/**
 * ปุ่มรอง \"กลับไปหน้าแรก\" ใต้ปุ่มดูเฉลย + หน้าต่างยืนยัน (การ์ด Dev 6, คำสั่งเจ้าของ 2026-11-17: เฉพาะหน้าจบเกม มียืนยัน)
 * detail เป็นข้อความตามที่เจ้าของสั่งตามตัวอักษร · ปุ่มที่ปลอดภัย (อยู่ต่อ) อยู่ซ้ายและเป็นปุ่มหลักของหน้าต่าง
 */
export const LEAVE_ROOM = {
  button: "กลับไปหน้าแรก",
  title: "ออกจากห้องเกมนี้ใช่ไหม",
  detail: "ออกจากห้องเกมนี้และกลับไปหน้าใส่ PIN คะแนนของเธอถูกบันทึกแล้ว แต่จะกลับมาดูอันดับและเฉลยในเครื่องนี้ไม่ได้",
  stay: "อยู่ต่อ",
  go: "ออกจากห้องเกม",
} as const;

/** คะแนนด่าน/ผลรวมในตารางจบเกม: ทศนิยม 1 ตำแหน่งเสมอ (แบบ: 100.0 · 93.5 · 384.5) ใช้แสดงเท่านั้น ไม่ปัดตอนจัดอันดับ */
export function fmt1(x: number): string {
  return (Math.round((Number.isFinite(x) ? x : 0) * 10 + 1e-7) / 10).toFixed(1);
}

function missionNumberOf(phase: RoomPhase | undefined): MissionId | null {
  const m = /^mission-(\d)$/.exec(phase ?? "");
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 4 ? (n as MissionId) : null;
}

export function buildFinishModel(studentNumber: number, standings: Standings, all: readonly StoredAttempt[], joinedPhase?: RoomPhase): FinishModel {
  const rows: FinishRow[] = MISSION_IDS.map((m) => {
    const st = standings.byMission[m];
    const tried = attemptsOf(all, m);
    if (st) {
      const best = tried.find((a) => a.attemptNo === st.bestAttemptNo);
      const n = hintCount(best?.hintLevels);
      return { mission: m, name: `ด่าน ${m}`, kind: "result", score: fmt1(st.score), accuracy: `${fmtPct(st.accuracyPct)} %`, rank: `${st.rank}/${st.of}`, hints: String(n), hintsNone: n === 0, note: "" };
    }
    const base = { mission: m, name: `ด่าน ${m}`, score: "", accuracy: "", rank: "", hints: "", hintsNone: false };
    return tried.length === 0 ? { ...base, kind: "blank", note: "ค่าว่าง นับ 0 ในอันดับรวม" } : { ...base, kind: "incomplete", note: "ไม่เสร็จ นับ 0 ในอันดับรวม" };
  });
  const missing = rows.filter((r) => r.kind !== "result").map((r) => r.mission);
  const blank = rows.filter((r) => r.kind === "blank").map((r) => r.mission);
  const incomplete = rows.filter((r) => r.kind === "incomplete").map((r) => r.mission);
  const o = standings.overall;

  // ประโยคอธิบายด่านที่ขาด (อยู่ในการ์ดอันดับ ตามแบบ) — บอกเหตุเข้าสายเมื่อรู้ว่าเข้าห้องตอนด่านใด
  let missingSentence = "";
  if (missing.length > 0) {
    const parts: string[] = [];
    if (blank.length) {
      const joined = missionNumberOf(joinedPhase);
      const why = joined !== null && blank.every((b) => b < joined) ? ` เพราะเข้าห้องตอนด่าน ${joined}` : "";
      parts.push(`มี ${blank.length} ด่านที่เป็นค่าว่าง${why}`);
    }
    if (incomplete.length) parts.push(`มี ${incomplete.length} ด่านที่ไม่เสร็จ (เริ่มทำแล้วแต่ไม่ได้ผลก่อนครูปิดด่าน)`);
    missingSentence = `${parts.join(" ")} ด่านที่ขาดนับ 0`;
  }

  const firstWithAttempt = MISSION_IDS.find((m) => attemptsOf(all, m).length > 0) ?? 1;
  const base = {
    rankLabel: `อันดับรวม 4 ด่านของเลขที่ ${studentNumber}`,
    rows,
    missing,
    rule: FINISH_RULE,
    answersStart: missing.length === 0 ? (1 as MissionId) : firstWithAttempt,
    answersLabel: missing.length === 0 ? "ดูเฉลยทุกด่าน" : "ดูเฉลยด่านที่ทำ",
    totalLabel: "รวม",
  };
  if (!o) {
    return {
      ...base,
      big: "ยังไม่มีอันดับรวม",
      bigSuffix: "",
      bigIsText: true,
      sub: "ยังไม่มีผลของด่านใดเลย ทั้ง 4 ด่านนับเป็น 0",
      podium: false,
      podiumLine: null,
      totalValue: `${fmt1(0)} จาก 400`,
    };
  }
  const time = missing.length === 0 ? ` เวลารวม ${fmtDuration(o.totalDurationSec)}` : "";
  return {
    ...base,
    big: String(o.rank),
    bigSuffix: ` จาก ${o.of} คน`,
    bigIsText: false,
    sub: missing.length === 0 ? `ผู้เล่นที่ทำอย่างน้อย 1 ด่าน${time}` : missingSentence,
    podium: o.onPodium,
    podiumLine: o.onPodium ? `เลขที่ ${studentNumber} อยู่บนแท่นรางวัลบนจอหน้าห้อง${time}` : null,
    totalValue: `${fmt1(o.totalScore)} จาก 400`,
  };
}
