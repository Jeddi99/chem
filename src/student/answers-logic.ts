/**
 * เฉลยวิธีคิด (แบบ student/08-answers) — ตรรกะบริสุทธิ์
 *  - ล็อกจนกว่าครูปิดด่าน (REQUIREMENTS ข้อ 5): ด่านอยู่ใน room.closedMissions หรือห้องจบเกมแล้ว (phase "closed")
 *  - "สิ่งที่พบในครั้งแรกของเธอ" มาจากรหัสข้อผิดพลาดจริงที่ core บันทึกใน result.errors (ไม่ใช่ข้อมูลสมมติของแบบ)
 */
import { ERROR_CODE_INFO, MISSION_IDS, firstAttempt } from "@/core";
import type { ErrorDomain, MissionId } from "@/core";
import type { RoomState, StoredAttempt } from "@/store";
import { attemptsOf } from "./attempts";
import { firstAttemptHintNotes } from "./score-logic";

export function isAnswerUnlocked(room: Pick<RoomState, "closedMissions" | "phase">, mission: MissionId): boolean {
  return room.closedMissions.includes(mission) || room.phase === "closed";
}

/** ด่านที่เปิดเฉลยได้แล้ว เรียงจากมากไปน้อย (ใช้ในปุ่มทางลัดของหน้าล็อก) */
export function unlockedMissions(room: Pick<RoomState, "closedMissions" | "phase">): MissionId[] {
  return MISSION_IDS.filter((m) => isAnswerUnlocked(room, m)).sort((a, b) => b - a);
}

const DOMAINS: Array<[ErrorDomain, string]> = [
  ["calculation", "การคำนวณ"],
  ["equipment", "อุปกรณ์"],
  ["procedural", "ขั้นตอนปฏิบัติ"],
];

export interface MineRow {
  axis: string;
  text: string;
}

/**
 * สิ่งที่พบในครั้งแรกของผู้เล่นในด่านนี้ แยกตามด้าน (Calculation / Equipment / Procedural)
 * - ไม่มีครั้งที่ทำ = ค่าว่าง · ครั้งแรกไม่เสร็จ/เกินขีด = ไม่มีผลรายด้าน
 * - ด่าน 1 ไม่มีด้านการคำนวณ (เหตุผล C-REASON แสดงเมื่อพบเท่านั้น)
 */
export function mineRows(mission: MissionId, all: readonly StoredAttempt[]): MineRow[] {
  const first = firstAttempt(attemptsOf(all, mission));
  if (!first) return [{ axis: "ผลของเธอ", text: "ด่านนี้เป็นค่าว่าง เพราะยังไม่ได้ทำ" }];
  if (first.result === null) {
    if (first.status === "redo") return [{ axis: "ขั้นตอนปฏิบัติ", text: "ปรับปริมาตรเกินขีด ครั้งนั้นต้องเททิ้งทำใหม่ จึงไม่มีผลรายด้าน" }];
    return [{ axis: "ผลของเธอ", text: "ครั้งแรกเป็น ไม่เสร็จ จึงไม่มีผลรายด้าน" }];
  }
  const errs = first.result.errors;
  const notes = firstAttemptHintNotes(mission, first);
  const used = new Set<string>();
  const out: MineRow[] = [];
  for (const [d, label] of DOMAINS) {
    const mine = errs.filter((e) => e.domain === d);
    const correct = notes.correct[d];
    if (d === "calculation" && mission === 1 && mine.length === 0 && correct.length === 0) continue;
    const found = mine.map((e) => {
      const base = ERROR_CODE_INFO[e.code].labelTh;
      const p = notes.pending.find((x) => !used.has(x.rowId) && x.codes.includes(e.code));
      if (!p) return base;
      used.add(p.rowId);
      return `${base} ${p.note}`;
    });
    // ทำถูกหลังเปิดคำใบ้ (ครั้งแรกของด่าน เรียกชื่อข้อได้เพราะอยู่ในเฉลย) — บอกระดับที่เปิดเป็นตัวหนังสือ
    const text = found.length === 0 && correct.length === 0 ? "ไม่พบข้อผิดพลาดในด้านนี้" : found.length === 0 ? `${correct.join(" · ")} ข้ออื่นทำถูกเอง` : [...found, ...correct].join(" · ");
    out.push({ axis: label, text });
  }
  return out;
}
