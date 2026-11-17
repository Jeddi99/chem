/**
 * หน้าจบเกม (แบบ student/09-finish + คำตอบเจ้าของ: ด่านที่ขาดนับ 0 พร้อมข้อความบอก, handoffs/OWNER_UX_R2_APPROVAL.md)
 * อันดับ/ผลรวม/เวลารวมมาจาก GameStore.getStandings() (core rankOverall/rankMission) ไม่คำนวณซ้ำที่นี่ — ที่นี่แค่แปลงเป็นข้อความบนจอ
 * ไม่แสดงคะแนนสอบก่อน/หลัง (เจ้าของอนุมัติ)
 */
import { MISSION_IDS } from "@/core";
import type { MissionId } from "@/core";
import type { Standings, StoredAttempt } from "@/store";
import { attemptsOf, fmtDuration, fmtPct } from "./attempts";

export type FinishRowKind = "result" | "blank" | "incomplete";

export interface FinishRow {
  mission: MissionId;
  name: string;
  kind: FinishRowKind;
  /** kind = result: "99.80 %" */
  accuracy: string;
  /** kind = result: "9/41" */
  rank: string;
  /** จำนวนครั้งที่ทำ (kind = result) */
  tries: string;
  /** kind = blank/incomplete: ข้อความในช่องรวม ("ค่าว่าง นับเป็น 0") */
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
  timeLabel: string | null;
  timeValue: string | null;
  /** ด่านที่ขาด (ค่าว่าง/ไม่เสร็จ) ที่นับเป็น 0 */
  missing: MissionId[];
  /** ข้อความอธิบายด่านที่ขาด (null = ครบทั้ง 4 ด่าน) */
  missingNote: string | null;
  rule: string;
  /** ด่านที่ปุ่มเฉลยเปิดก่อน */
  answersStart: MissionId;
  answersLabel: string;
}

export const FINISH_RULE = "อันดับรวม = ผลรวมความแม่นยำของครั้งที่ดีที่สุดในแต่ละด่าน ถ้าเท่ากัน ดูเวลารวมของครั้งเหล่านั้น";

/**
 * ปุ่มรอง "กลับไปหน้าแรก" ใต้ปุ่มดูเฉลย + หน้าต่างยืนยัน (การ์ด Dev 6, คำสั่งเจ้าของ 2026-11-17: เฉพาะหน้าจบเกม มียืนยัน)
 * detail เป็นข้อความตามที่เจ้าของสั่งตามตัวอักษร · ปุ่มที่ปลอดภัย (อยู่ต่อ) อยู่ซ้ายและเป็นปุ่มหลักของหน้าต่าง
 */
export const LEAVE_ROOM = {
  button: "กลับไปหน้าแรก",
  title: "ออกจากห้องเกมนี้ใช่ไหม",
  detail: "ออกจากห้องเกมนี้และกลับไปหน้าใส่ PIN คะแนนของเธอถูกบันทึกแล้ว แต่จะกลับมาดูอันดับและเฉลยในเครื่องนี้ไม่ได้",
  stay: "อยู่ต่อ",
  go: "ออกจากห้องเกม",
} as const;

function missionNames(list: readonly MissionId[]): string {
  return list.length === 1 ? `ด่าน ${list[0]}` : `ด่าน ${list.join(" และ ")}`;
}

export function buildFinishModel(studentNumber: number, standings: Standings, all: readonly StoredAttempt[]): FinishModel {
  const rows: FinishRow[] = MISSION_IDS.map((m) => {
    const st = standings.byMission[m];
    const tried = attemptsOf(all, m);
    if (st) {
      return { mission: m, name: `ด่าน ${m}`, kind: "result", accuracy: `${fmtPct(st.accuracyPct)} %`, rank: `${st.rank}/${st.of}`, tries: String(tried.length), note: "" };
    }
    return tried.length === 0
      ? { mission: m, name: `ด่าน ${m}`, kind: "blank", accuracy: "", rank: "", tries: "", note: "ค่าว่าง นับเป็น 0" }
      : { mission: m, name: `ด่าน ${m}`, kind: "incomplete", accuracy: "", rank: "", tries: "", note: "ไม่เสร็จ นับเป็น 0" };
  });
  const missing = rows.filter((r) => r.kind !== "result").map((r) => r.mission);
  const blank = rows.filter((r) => r.kind === "blank").map((r) => r.mission);
  const incomplete = rows.filter((r) => r.kind === "incomplete").map((r) => r.mission);
  const o = standings.overall;

  let missingNote: string | null = null;
  if (missing.length > 0) {
    const parts: string[] = [];
    if (blank.length) parts.push(`${missionNames(blank)} เป็นค่าว่าง (ไม่ได้ทำ)`);
    if (incomplete.length) parts.push(`${missionNames(incomplete)} เป็นไม่เสร็จ (เริ่มทำแล้วแต่ไม่ได้ผลก่อนครูปิดด่าน)`);
    missingNote = `ด่านที่ขาดนับเป็น 0 ในอันดับรวม: ${parts.join(" · ")} ผลของด่านที่ทำยังนับและดูอันดับของแต่ละด่านได้`;
  }

  const firstWithAttempt = MISSION_IDS.find((m) => attemptsOf(all, m).length > 0) ?? 1;
  const base = {
    rankLabel: `อันดับรวม 4 ด่านของเลขที่ ${studentNumber}`,
    rows,
    missing,
    missingNote,
    rule: FINISH_RULE,
    answersStart: missing.length === 0 ? (1 as MissionId) : firstWithAttempt,
    answersLabel: missing.length === 0 ? "ดูเฉลยทุกด่าน" : "ดูเฉลยด่านที่ทำ",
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
      totalLabel: missing.length ? "รวม (ด่านที่ขาดนับ 0)" : "รวม",
      totalValue: "0.00 จาก 400",
      timeLabel: null,
      timeValue: null,
    };
  }
  return {
    ...base,
    big: String(o.rank),
    bigSuffix: ` จาก ${o.of} คน`,
    bigIsText: false,
    sub: missing.length === 0 ? "เทียบกับผู้เล่นทั้งห้องที่มีผลอย่างน้อย 1 ด่าน" : `มี ${missing.length} ด่านที่ไม่มีผล ด่านที่ขาดนับเป็น 0 ในอันดับรวม`,
    podium: o.onPodium,
    podiumLine: o.onPodium ? `เลขที่ ${studentNumber} อยู่บนแท่นรางวัลบนจอหน้าห้อง` : null,
    totalLabel: missing.length ? "รวม (ด่านที่ขาดนับ 0)" : "รวม",
    totalValue: `${fmtPct(o.totalAccuracy)} จาก 400`,
    timeLabel: missing.length ? "เวลารวมของด่านที่มีผล" : "เวลารวม",
    timeValue: fmtDuration(o.totalDurationSec),
  };
}
