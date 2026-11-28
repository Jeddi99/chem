/**
 * เฉลยวิธีคิด (หัวข้อ 5.1 ความเข้มข้นของสารละลาย) — ตรรกะบริสุทธิ์
 * - ล็อกจนกว่าครูปิดด่าน: ด่านอยู่ใน room.closedMissions หรือห้องจบเกมแล้ว (phase "closed")
 * - "สิ่งที่พบในครั้งแรกของเธอ" มาจากรหัสข้อผิดพลาดจริงที่ core บันทึกใน result.errors
 */
import { ERROR_CODE_INFO, MISSION_IDS, firstAttempt } from "@/core";
import type { ErrorDomain, MissionId } from "@/core";
import type { RoomState, StoredAttempt } from "@/store";
import { attemptsOf } from "./attempts";
import { firstAttemptHintNotes } from "./score-logic";

export function isAnswerUnlocked(room: Pick<RoomState, "closedMissions" | "phase">, mission: MissionId): boolean {
  return room.closedMissions.includes(mission) || room.phase === "closed";
}

export function unlockedMissions(room: Pick<RoomState, "closedMissions" | "phase">): MissionId[] {
  return MISSION_IDS.filter((m) => isAnswerUnlocked(room, m)).sort((a, b) => b - a);
}

const DOMAINS: Array<[ErrorDomain, string]> = [
  ["calculation", "แนวคิดและความหมายหน่วย"],
  ["equipment", "การตั้งแฟกเตอร์และหน่วย"],
  ["procedural", "คำตอบสุดท้าย"],
];

export interface MineRow {
  axis: string;
  text: string;
}

export function mineRows(mission: MissionId, all: readonly StoredAttempt[]): MineRow[] {
  const first = firstAttempt(attemptsOf(all, mission));
  if (!first) return [{ axis: "ผลของเธอ", text: "ด่านนี้เป็นค่าว่าง เพราะยังไม่ได้ทำ" }];
  if (first.result === null) {
    return [{ axis: "ผลของเธอ", text: "ครั้งแรกเป็น ไม่เสร็จ จึงไม่มีผลรายด้าน" }];
  }
  const errs = first.result.errors;
  const notes = firstAttemptHintNotes(mission, first);
  const used = new Set<string>();
  const out: MineRow[] = [];
  for (const [d, label] of DOMAINS) {
    const mine = errs.filter((e) => e.domain === d);
    const correct = notes.correct[d];
    const found = mine.map((e) => {
      const base = ERROR_CODE_INFO[e.code].labelTh;
      const p = notes.pending.find((x) => !used.has(x.rowId) && x.codes.includes(e.code));
      if (!p) return base;
      used.add(p.rowId);
      return `${base} ${p.note}`;
    });
    const text =
      found.length === 0 && correct.length === 0
        ? "ไม่พบข้อผิดพลาดในด้านนี้"
        : found.length === 0
          ? `${correct.join(" · ")} ข้ออื่นทำถูกเอง`
          : [...found, ...correct].join(" · ");
    out.push({ axis: label, text });
  }
  return out;
}
