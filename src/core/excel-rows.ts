/**
 * ตัวสร้างแถวข้อมูลสำหรับ Excel 4 แผ่น ตาม docs/SCORING.md ข้อ 7 (คืนเป็น array ของ object — ยังไม่เขียนไฟล์ .xlsx)
 * คีย์ของ object = หัวคอลัมน์ภาษาไทย เรียงตาม *_COLUMNS (ใช้เป็นลำดับหัวตารางเมื่อเขียนไฟล์ ถึงแม้แผ่นไม่มีแถว)
 * ช่องว่างใน Excel = null (ด่านที่พลาด/ยังไม่มีผล)
 */
import { ERROR_CODE_INFO } from "./error-codes";
import { summarizeErrors } from "./error-summary";
import { gradeExam, OPTION_IDS, OPTION_LABEL_TH, TEST_ITEMS, type ExamAnswer } from "./exam";
import { bestAttempt, firstAttempt, groupAttempts } from "./ranking";
import { EXPORT } from "./scoring-config";
import { MISSION_IDS, playerKey, type Attempt, type AttemptStatus, type ErrorDomain, type MissionId, type PlayerRef } from "./types";

export type Cell = string | number | null;
export type Row = Record<string, Cell>;

export const SHEET_NAMES = {
  individual: "รายบุคคล",
  attempts: "ทุกครั้งที่ทำ",
  exam: "ข้อสอบ",
  errors: "สรุปข้อผิดพลาด",
} as const;

export type ExamPhase = "pre" | "post";

/** คำตอบสอบของผู้เล่น 1 คน 1 ครั้ง — optionId เป็นรหัสตัวเลือกเดิม (a-d) ไม่ใช่ตำแหน่งที่สลับ */
export interface ExamSubmission {
  player: PlayerRef;
  phase: ExamPhase;
  answers: ExamAnswer[];
}

export interface ExportInput {
  /** ผู้เล่นทั้งหมดในห้องเกม (รวมคนที่ยังไม่ได้ทำอะไร) — ถ้าเว้นว่าง ใช้เฉพาะคนที่ปรากฏในครั้งที่ทำ/ข้อสอบ */
  players?: PlayerRef[];
  attempts: Attempt[];
  exams?: ExamSubmission[];
}

// ───────── คอลัมน์ ─────────
const STAGE_COLS = (m: MissionId): string[] => [
  `ด่าน ${m} Cognitive ครั้งแรก`,
  `ด่าน ${m} Procedural ครั้งแรก`,
  `ด่าน ${m} ความแม่นยำครั้งแรก`,
  `ด่าน ${m} Cognitive ครั้งดีสุด`,
  `ด่าน ${m} Procedural ครั้งดีสุด`,
  `ด่าน ${m} ความแม่นยำครั้งดีสุด`,
  `ด่าน ${m} จำนวนครั้งที่ทำ`,
  `ด่าน ${m} เวลาครั้งแรก (วินาที)`,
  `ด่าน ${m} สถานะ`,
];

export const INDIVIDUAL_COLUMNS: string[] = [
  "ห้องเรียน",
  "เลขที่",
  "คะแนนสอบก่อน",
  "คะแนนสอบหลัง",
  ...MISSION_IDS.flatMap(STAGE_COLS),
];

export const ATTEMPT_COLUMNS: string[] = [
  "เลขที่",
  "ด่าน",
  "ครั้งที่",
  "ค่าที่คำนวณ",
  "ค่าที่ชั่ง/ตวงจริง",
  "ความเข้มข้นที่ได้",
  "Cognitive",
  "Procedural",
  "ความแม่นยำ",
  "รหัสข้อผิดพลาด",
  "เวลา (วินาที)",
  "สถานะ",
];

const examCols = (prefix: string): string[] => TEST_ITEMS.map((it) => `${prefix} ข้อ ${it.id}`);
export const EXAM_COLUMNS: string[] = ["เลขที่", ...examCols("ก่อน"), ...examCols("หลัง")];

export const ERROR_COLUMNS: string[] = ["ด่าน", "รหัส", "ด้าน", "จำนวนผู้เล่นที่พบ", "คำอธิบาย"];

// ───────── ตัวช่วย ─────────
const round = (x: number | null | undefined, digits: number): number | null =>
  x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** digits) / 10 ** digits;
const sig = (x: number | null | undefined, digits: number = EXPORT.valueSigFigs): number | null =>
  x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toPrecision(digits));
const acc = (x: number | null | undefined): number | null => round(x, EXPORT.accuracyDecimals);

const DOMAIN_TH: Record<ErrorDomain, string> = { calculation: "Calculation", equipment: "Equipment", procedural: "Procedural" };
const STATUS_TH: Record<AttemptStatus, string> = { completed: "เสร็จ", redo: "ทำใหม่ (เกินขีด)", incomplete: "ไม่เสร็จ" };

function sortPlayers(list: PlayerRef[]): PlayerRef[] {
  return [...list].sort((a, b) => (a.classroom === b.classroom ? a.studentNumber - b.studentNumber : a.classroom < b.classroom ? -1 : 1));
}

function allPlayers(input: ExportInput): PlayerRef[] {
  const map = new Map<string, PlayerRef>();
  for (const p of input.players ?? []) map.set(playerKey(p), p);
  for (const a of input.attempts) if (!map.has(playerKey(a.player))) map.set(playerKey(a.player), a.player);
  for (const e of input.exams ?? []) if (!map.has(playerKey(e.player))) map.set(playerKey(e.player), e.player);
  return sortPlayers([...map.values()]);
}

function examScore(exams: ExamSubmission[], player: PlayerRef, phase: ExamPhase): number | null {
  const key = playerKey(player);
  // ถ้าส่งซ้ำ ใช้ฉบับหลังสุดในรายการ
  const sub = [...exams].reverse().find((e) => e.phase === phase && playerKey(e.player) === key);
  return sub ? gradeExam(sub.answers).score : null;
}

// ───────── แผ่น "รายบุคคล" ─────────
export function buildIndividualRows(input: ExportInput): Row[] {
  const grouped = groupAttempts(input.attempts);
  return allPlayers(input).map((p) => {
    const g = grouped.get(playerKey(p));
    const row: Row = {
      ห้องเรียน: p.classroom,
      เลขที่: p.studentNumber,
      คะแนนสอบก่อน: examScore(input.exams ?? [], p, "pre"),
      คะแนนสอบหลัง: examScore(input.exams ?? [], p, "post"),
    };
    for (const m of MISSION_IDS) {
      const list = g?.byMission.get(m) ?? [];
      const first = firstAttempt(list);
      const best = bestAttempt(list);
      const status = best ? "เสร็จ" : list.length > 0 ? "ไม่เสร็จ" : "ไม่ได้ทำ";
      row[`ด่าน ${m} Cognitive ครั้งแรก`] = first?.result ? first.result.cognitive : null;
      row[`ด่าน ${m} Procedural ครั้งแรก`] = first?.result ? first.result.procedural : null;
      row[`ด่าน ${m} ความแม่นยำครั้งแรก`] = acc(first?.result?.accuracyPct);
      row[`ด่าน ${m} Cognitive ครั้งดีสุด`] = best?.result ? best.result.cognitive : null;
      row[`ด่าน ${m} Procedural ครั้งดีสุด`] = best?.result ? best.result.procedural : null;
      row[`ด่าน ${m} ความแม่นยำครั้งดีสุด`] = acc(best?.result?.accuracyPct);
      row[`ด่าน ${m} จำนวนครั้งที่ทำ`] = list.length;
      row[`ด่าน ${m} เวลาครั้งแรก (วินาที)`] = first?.result && first.durationSec !== null ? first.durationSec : null;
      row[`ด่าน ${m} สถานะ`] = status;
    }
    return row;
  });
}

// ───────── แผ่น "ทุกครั้งที่ทำ" ─────────
export function buildAttemptRows(input: ExportInput): Row[] {
  const sorted = [...input.attempts].sort(
    (a, b) =>
      (a.player.classroom === b.player.classroom ? 0 : a.player.classroom < b.player.classroom ? -1 : 1) ||
      a.player.studentNumber - b.player.studentNumber ||
      a.mission - b.mission ||
      a.attemptNo - b.attemptNo,
  );
  return sorted.map((a) => {
    const r = a.result;
    return {
      เลขที่: a.player.studentNumber,
      ด่าน: a.mission,
      ครั้งที่: a.attemptNo,
      ค่าที่คำนวณ: sig(r?.ownCalcValue),
      "ค่าที่ชั่ง/ตวงจริง": sig(r?.measuredValue),
      ความเข้มข้นที่ได้: sig(r?.concentrationMolL),
      Cognitive: r ? r.cognitive : null,
      Procedural: r ? r.procedural : null,
      ความแม่นยำ: acc(r?.accuracyPct),
      รหัสข้อผิดพลาด: r ? r.errors.map((e) => e.code).join(", ") : "",
      "เวลา (วินาที)": a.durationSec,
      สถานะ: STATUS_TH[a.status],
    };
  });
}

// ───────── แผ่น "ข้อสอบ" ─────────
export function buildExamRows(input: ExportInput): Row[] {
  const exams = input.exams ?? [];
  return allPlayers(input).map((p) => {
    const row: Row = { เลขที่: p.studentNumber };
    for (const [phase, prefix] of [
      ["pre", "ก่อน"],
      ["post", "หลัง"],
    ] as const) {
      const sub = [...exams].reverse().find((e) => e.phase === phase && playerKey(e.player) === playerKey(p));
      const byItem = new Map<number, ExamAnswer["optionId"]>();
      for (const a of sub?.answers ?? []) if (a && typeof a.itemId === "number") byItem.set(a.itemId, a.optionId);
      for (const it of TEST_ITEMS) {
        const chosen = byItem.get(it.id);
        row[`${prefix} ข้อ ${it.id}`] = chosen && OPTION_IDS.includes(chosen) ? OPTION_LABEL_TH[chosen] : null;
      }
    }
    return row;
  });
}

// ───────── แผ่น "สรุปข้อผิดพลาด" ─────────
export function buildErrorSummaryRows(input: ExportInput): Row[] {
  const summary = summarizeErrors(input.attempts);
  return summary.rows.map((r) => ({
    ด่าน: r.mission,
    รหัส: r.code,
    ด้าน: DOMAIN_TH[r.domain],
    จำนวนผู้เล่นที่พบ: r.playerCount,
    คำอธิบาย: ERROR_CODE_INFO[r.code].labelTh,
  }));
}

export interface ExportSheets {
  [SHEET_NAMES.individual]: Row[];
  [SHEET_NAMES.attempts]: Row[];
  [SHEET_NAMES.exam]: Row[];
  [SHEET_NAMES.errors]: Row[];
}

/** แถวข้อมูลครบ 4 แผ่น ชื่อแผ่นตาม SCORING.md ข้อ 7 */
export function buildExportSheets(input: ExportInput): ExportSheets {
  return {
    [SHEET_NAMES.individual]: buildIndividualRows(input),
    [SHEET_NAMES.attempts]: buildAttemptRows(input),
    [SHEET_NAMES.exam]: buildExamRows(input),
    [SHEET_NAMES.errors]: buildErrorSummaryRows(input),
  };
}
