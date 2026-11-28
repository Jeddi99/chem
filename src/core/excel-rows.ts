/**
 * ตัวสร้างแถวข้อมูลสำหรับ Excel 4 แผ่น ตาม docs/SCORING.md ข้อ 7 (คืนเป็น array ของ object — ยังไม่เขียนไฟล์ .xlsx)
 * คีย์ของ object = หัวคอลัมน์ภาษาไทย เรียงตาม *_COLUMNS (ใช้เป็นลำดับหัวตารางเมื่อเขียนไฟล์ ถึงแม้แผ่นไม่มีแถว)
 * ช่องว่างใน Excel = null (ด่านที่พลาด/ยังไม่มีผล)
 */
import { scoreRowName } from "./score-row-names";
import { ERROR_CODE_INFO } from "./error-codes";
import { summarizeErrors, summarizeRowGroups } from "./error-summary";
import { OPTION_IDS, OPTION_LABEL_TH, PUBLIC_TEST_ITEMS, type ExamAnswer } from "./exam";
import { HINT_ROW_IDS, hintLevelOf, missionScoreOf } from "./hints";
import { bestAttempt, firstAttempt, groupAttempts } from "./ranking";
import { EXPORT, SCORE_TABLE } from "./scoring-config";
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
  /** คะแนนสอบที่ตรวจแล้วโดยเซิร์ฟเวอร์/mock (ข้อละ 1) — ไม่มี = ช่องคะแนนว่าง (ฝั่ง client ไม่มีเฉลยจึงตรวจเองไม่ได้) */
  score?: number | null;
}

export interface ExportInput {
  /** ผู้เล่นทั้งหมดในห้องเกม (รวมคนที่ยังไม่ได้ทำอะไร) — ถ้าเว้นว่าง ใช้เฉพาะคนที่ปรากฏในครั้งที่ทำ/ข้อสอบ */
  players?: PlayerRef[];
  attempts: Attempt[];
  exams?: ExamSubmission[];
}

// ───────── คอลัมน์ ─────────
// Cognitive / Procedural ในไฟล์ = ค่าก่อนหักคำใบ้ (ADR 0003 ข้อ 6) ส่วน "คะแนนด่าน" = หลังหักคำใบ้ (ใช้จัดอันดับ) ไม่ปัด
const STAGE_COLS = (m: MissionId): string[] => [
  `ด่าน ${m} Cognitive ครั้งแรก`,
  `ด่าน ${m} Procedural ครั้งแรก`,
  `ด่าน ${m} ความแม่นยำครั้งแรก`,
  `ด่าน ${m} คะแนนด่านครั้งแรก`,
  `ด่าน ${m} จำนวนข้อที่เปิดคำใบ้ครั้งแรก`,
  `ด่าน ${m} Cognitive ครั้งดีสุด`,
  `ด่าน ${m} Procedural ครั้งดีสุด`,
  `ด่าน ${m} ความแม่นยำครั้งดีสุด`,
  `ด่าน ${m} คะแนนด่านครั้งดีสุด`,
  `ด่าน ${m} จำนวนข้อที่เปิดคำใบ้ครั้งดีสุด`,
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
  "คะแนนด่าน",
  "ความแม่นยำ",
  "รหัสข้อผิดพลาด",
  "เวลา (วินาที)",
  "สถานะ",
  "จำนวนข้อที่เปิดคำใบ้",
  "ระดับคำใบ้รายข้อ",
];

const examCols = (prefix: string): string[] => PUBLIC_TEST_ITEMS.map((it) => `${prefix} ข้อ ${it.id}`);
export const EXAM_COLUMNS: string[] = ["เลขที่", ...examCols("ก่อน"), ...examCols("หลัง")];

/**
 * สรุปข้อผิดพลาด: หนึ่งแถวต่อรหัสต่อด่าน (เหมือนเดิม) + 3 กลุ่มของ "ข้อให้คะแนน" ที่รหัสนั้นสังกัด (ครั้งแรกของแต่ละด่าน)
 * 3 กลุ่มนับตามข้อ ไม่ใช่ตามรหัสย่อย (Q3) รหัสย่อยของข้อเดียวกันจึงมีตัวเลข 3 กลุ่มชุดเดียวกัน ข้อที่เปิดคำใบ้แล้วยังผิดนับ "ทำผิด"
 */
export const ERROR_COLUMNS: string[] = ["ด่าน", "รหัส", "ด้าน", "จำนวนผู้เล่นที่พบ", "คำอธิบาย", "ข้อให้คะแนน", "ทำถูกเอง", "ทำถูกหลังใช้คำใบ้", "ทำผิด"];

// ───────── ตัวช่วย ─────────
const round = (x: number | null | undefined, digits: number): number | null =>
  x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** digits) / 10 ** digits;
const sig = (x: number | null | undefined, digits: number = EXPORT.valueSigFigs): number | null =>
  x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toPrecision(digits));
const acc = (x: number | null | undefined): number | null => round(x, EXPORT.accuracyDecimals);
/** คะแนนด่านหลังหักคำใบ้ (ไม่ปัดเป็นจำนวนเต็ม; ปัดแค่ทศนิยม 6 ตำแหน่งกันเลขลอยตัว) null = ครั้งนั้นไม่มีผล */
const score = (a: Attempt): number | null => round(missionScoreOf(a), 6);
const countOf = (m: MissionId, levels: Attempt["hintLevels"]): number => HINT_ROW_IDS[m].filter((id) => hintLevelOf(levels, id) > 0).length;
/** "ชื่อข้อ: ระดับ N; ..." ตามลำดับข้อใน SCORING.md (เฉพาะข้อที่เปิด) ว่าง = ไม่เปิดคำใบ้ */
const levelsText = (m: MissionId, levels: Attempt["hintLevels"]): string =>
  HINT_ROW_IDS[m]
    .filter((id) => hintLevelOf(levels, id) > 0)
    .map((id) => `${scoreRowName(id)}: ระดับ ${hintLevelOf(levels, id)}`)
    .join("; ");

const DOMAIN_TH: Record<ErrorDomain, string> = {
  calculation: "แนวคิดและความหมายหน่วย",
  equipment: "การตั้งแฟกเตอร์และหน่วย",
  procedural: "คำตอบสุดท้าย",
};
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
  return sub && typeof sub.score === "number" ? sub.score : null; // คะแนนมาจากที่ตรวจฝั่งเซิร์ฟเวอร์/mock (core สาธารณะไม่มีเฉลย)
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
      row[`ด่าน ${m} คะแนนด่านครั้งแรก`] = first ? score(first) : null;
      row[`ด่าน ${m} จำนวนข้อที่เปิดคำใบ้ครั้งแรก`] = first ? countOf(m, first.hintLevels) : null;
      row[`ด่าน ${m} Cognitive ครั้งดีสุด`] = best?.result ? best.result.cognitive : null;
      row[`ด่าน ${m} Procedural ครั้งดีสุด`] = best?.result ? best.result.procedural : null;
      row[`ด่าน ${m} ความแม่นยำครั้งดีสุด`] = acc(best?.result?.accuracyPct);
      row[`ด่าน ${m} คะแนนด่านครั้งดีสุด`] = best ? score(best) : null;
      row[`ด่าน ${m} จำนวนข้อที่เปิดคำใบ้ครั้งดีสุด`] = best ? countOf(m, best.hintLevels) : null;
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
      คะแนนด่าน: score(a),
      ความแม่นยำ: acc(r?.accuracyPct),
      รหัสข้อผิดพลาด: r ? r.errors.map((e) => e.code).join(", ") : "",
      "เวลา (วินาที)": a.durationSec,
      สถานะ: STATUS_TH[a.status],
      จำนวนข้อที่เปิดคำใบ้: countOf(a.mission, a.hintLevels),
      ระดับคำใบ้รายข้อ: levelsText(a.mission, a.hintLevels),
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
      for (const it of PUBLIC_TEST_ITEMS) {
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
  const groups = summarizeRowGroups(input.attempts);
  return summary.rows.map((r) => {
    // ข้อให้คะแนนที่รหัสนี้สังกัดในด่านนั้น (รหัสหนึ่งอยู่ข้อเดียวต่อด่าน)
    const def = SCORE_TABLE[r.mission].find((d) => d.codes.includes(r.code));
    const g = def ? groups.rows.find((x) => x.mission === r.mission && x.rowId === def.id) : undefined;
    return {
      ด่าน: r.mission,
      รหัส: r.code,
      ด้าน: DOMAIN_TH[r.domain],
      จำนวนผู้เล่นที่พบ: r.playerCount,
      คำอธิบาย: ERROR_CODE_INFO[r.code].labelTh,
      ข้อให้คะแนน: def ? scoreRowName(def.id) : null,
      ทำถูกเอง: g ? g.own : null,
      ทำถูกหลังใช้คำใบ้: g ? g.hinted : null,
      ทำผิด: g ? g.wrong : null,
    };
  });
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
