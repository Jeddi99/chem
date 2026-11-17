/**
 * คะแนนด่านและคำใบ้บนหน้าผล / จบเกม / เฉลย (การ์ด Dev 7c; แบบ design/r3-hints/student/03-05) — ตรรกะบริสุทธิ์
 * ไม่คำนวณคะแนนเอง: ทุกตัวเลขมาจาก core (`applyHints`, `bestAttempt`, `formatMissionScore`) ที่นี่แค่แปลงเป็นข้อความบนจอ
 * ข้อความคำใบ้ (HINTS.md) ไม่ผ่านที่นี่ — มีแต่ชื่อข้อ ระดับ และตัวเลข
 * กติกาเรียกชื่อข้อ (SPEC H-08): หน้าผลเรียกชื่อเฉพาะข้อที่ได้คะแนนแล้ว ข้อที่เปิดคำใบ้แต่ยังได้ 0 รวมเป็นประโยคเดียวไม่เรียกชื่อ
 * (เรียกชื่อ = บอกว่าขั้นไหนยังผิดก่อนครูปิดด่าน) · เฉลยหลังครูปิดด่านเรียกชื่อได้ทุกข้อ
 */
import { SCORE_TABLE, applyHints, bestAttempt, domainOf, firstOpenedAttemptNo, formatMissionScore, hintCount, hintDeductPct, hintLevelOf, hintLevelsAt } from "@/core";
import type { ErrorDomain, HintDeduction, HintLevel, HintOpenRecord, MissionId } from "@/core";
import { scoreRowName } from "@/content/score-row-names";
import type { StoredAttempt } from "@/store";
import { attemptsOf } from "./attempts";
import { HINT_LEVEL_NAME } from "./hint/hint-logic";

const EPS = 1e-9;

/** แต้มของส่วนคะแนน (ความคิด/ทักษะปฏิบัติ) และคะแนนข้อ: ทศนิยมไม่เกิน 2 ตำแหน่ง ตัดศูนย์ท้าย (ใช้แสดงเท่านั้น) */
export function fmtPts(x: number): string {
  if (!Number.isFinite(x)) return "0";
  const r = Math.round((x + EPS) * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(Number(r.toFixed(2)));
}

/** ตัวหักแสดงด้วยเครื่องหมายลบจริง (U+2212) ตามแบบ */
export const minus = (x: number): string => `\u2212${fmtPts(x)}`;

export const levelLine = (level: HintLevel): string => `เปิดถึงระดับ ${level} ${HINT_LEVEL_NAME[level]} หัก ${hintDeductPct(level)}%`;

// ───────── การ์ดคะแนนด่าน (หน้าผล) ─────────
export interface ScoreCardModel {
  /** คะแนนด่านหลังหัก (ข้อความ: 97 / 93.5) */
  score: string;
  cognitive: string;
  procedural: string;
  /** "ก่อนหัก 100" — มีเมื่อส่วนนั้นถูกหัก */
  cognitiveBefore: string | null;
  proceduralBefore: string | null;
  formula: string;
  /** "ถ้าไม่เปิดคำใบ้เลย ด่านนี้ได้ N" — มีเมื่อมีการหัก (เปิดคำใบ้) */
  noHint: string | null;
  /** เปิดคำใบ้ในครั้งที่ทำนี้ (รวมข้อที่ยังได้ 0) */
  hinted: boolean;
}

export function buildScoreCard(a: Pick<StoredAttempt, "result" | "hintLevels">): ScoreCardModel {
  const r = a.result;
  if (!r) return { score: "0", cognitive: "0", procedural: "0", cognitiveBefore: null, proceduralBefore: null, formula: "คะแนนด่าน = (0 + 0) ÷ 2 หลังหักคำใบ้", noHint: null, hinted: false };
  const h = applyHints(r, a.hintLevels);
  const cut = h.deductedTotal > EPS;
  return {
    score: formatMissionScore(h.missionScore),
    cognitive: fmtPts(h.cognitive),
    procedural: fmtPts(h.procedural),
    cognitiveBefore: Math.abs(h.cognitiveRaw - h.cognitive) > EPS ? `ก่อนหัก ${fmtPts(h.cognitiveRaw)}` : null,
    proceduralBefore: Math.abs(h.proceduralRaw - h.procedural) > EPS ? `ก่อนหัก ${fmtPts(h.proceduralRaw)}` : null,
    formula: `คะแนนด่าน = (${fmtPts(h.cognitive)} + ${fmtPts(h.procedural)}) ÷ 2 หลังหักคำใบ้`,
    noHint: cut ? `ถ้าไม่เปิดคำใบ้เลย ด่านนี้ได้ ${formatMissionScore(h.missionScoreRaw)}` : null,
    hinted: h.rows.length > 0,
  };
}

// ───────── แผงคำใบ้ที่ใช้ (หน้าผล) ─────────
export interface ResultHintRow {
  rowId: string;
  name: string;
  level: string;
  /** "−6" */
  cut: string;
  /** "เหลือ 6 จาก 12" */
  remain: string;
}

export interface ResultHintPanel {
  /** "คำใบ้ที่ใช้ในด่านนี้ 1 ข้อ" (ไม่มีตัวนับเมื่อไม่เปิด) */
  title: string;
  rows: ResultHintRow[];
  /** ข้อที่เปิดแล้วยังได้ 0 — ประโยคเดียว ไม่เรียกชื่อ */
  hiddenNote: string | null;
  /** "−6" รวมที่ถูกหัก (มีเมื่อมีข้อที่เรียกชื่อ) */
  total: string | null;
  /** คำใบ้ที่ติดมาจากครั้งก่อน */
  carriedNote: string | null;
  /** ไม่ได้เปิดคำใบ้เลย */
  none: string | null;
  /** จำนวนข้อที่เปิดในครั้งที่ทำนี้ */
  count: number;
}

export function buildResultHintPanel(a: Pick<StoredAttempt, "result" | "hintLevels" | "attemptNo" | "mission">, opens: readonly HintOpenRecord[]): ResultHintPanel {
  const h = a.result ? applyHints(a.result, a.hintLevels) : null;
  const rows = h?.rows ?? [];
  if (rows.length === 0) {
    return { title: "คำใบ้ที่ใช้ในด่านนี้", rows: [], hiddenNote: null, total: null, carriedNote: null, none: "ไม่ได้เปิดคำใบ้ ไม่มีคะแนนถูกหัก", count: 0 };
  }
  const named = rows.filter((r) => r.earned > EPS);
  const hidden = rows.length - named.length;
  const carried = rows.filter((r) => {
    const first = firstOpenedAttemptNo(opens, a.mission, r.rowId);
    return first !== null && first < a.attemptNo;
  });
  let carriedNote: string | null = null;
  if (carried.length > 0) {
    const tail = `ทำถูกทุกข้อก็ยังถูกหักเท่าเดิม อันดับใช้ครั้งที่ได้คะแนนด่านสูงสุด`;
    carriedNote =
      rows.length === 1
        ? `คำใบ้นี้เปิดไว้ในครั้งที่ ${firstOpenedAttemptNo(opens, a.mission, carried[0].rowId)} ติดมาในครั้งที่ ${a.attemptNo} ${tail}`
        : `คำใบ้ที่เปิดไว้ในครั้งก่อนติดมาในครั้งที่ ${a.attemptNo} ${tail}`;
  }
  const hiddenNote =
    hidden > 0
      ? `${named.length > 0 ? `คำใบ้อีก ${hidden} ข้อที่เปิดไว้` : `คำใบ้ ${hidden} ข้อที่เปิดไว้`} ${hidden === 1 ? "ข้อนั้น" : "ข้อเหล่านั้น"}ยังไม่ได้คะแนน จึงไม่มีคะแนนให้หัก เฉลยเต็มเปิดเมื่อครูปิดด่าน`
      : null;
  return {
    title: `คำใบ้ที่ใช้ในด่านนี้ ${rows.length} ข้อ`,
    rows: named.map((r) => ({ rowId: r.rowId, name: scoreRowName(r.rowId), level: levelLine(r.level), cut: minus(r.deducted), remain: `เหลือ ${fmtPts(r.remain)} จาก ${fmtPts(r.maxPoints)}` })),
    hiddenNote,
    total: named.length > 0 ? minus(h?.deductedTotal ?? 0) : null,
    carriedNote,
    none: null,
    count: rows.length,
  };
}

// ───────── เฉลย: กล่อง "คำใบ้ที่เธอเปิดในด่านนี้" และการระบุในกล่อง "สิ่งที่พบในครั้งแรก" ─────────
export interface AnswerHintRow {
  rowId: string;
  name: string;
  level: string;
  cut: string;
  remain: string;
}

export interface AnswerHintBox {
  /** จำนวนข้อที่เปิดในด่านนี้ (ทุกครั้งที่ทำ) */
  count: number;
  rows: AnswerHintRow[];
  none: string | null;
  /** "คะแนนข้อที่ถูกหักรวม" / "−3" หรือ "คะแนนด่าน" / "100 จาก 100" */
  sumLabel: string | null;
  sumValue: string | null;
  /** "คะแนนด่านหลังหักคำใบ้ 93.5 จาก 100 (ถ้าไม่เปิดคำใบ้เลย 95) คำใบ้หักเฉพาะคะแนนที่ใช้จัดอันดับ" */
  footer: string | null;
}

const rowDef = (mission: MissionId, rowId: string) => SCORE_TABLE[mission].find((r) => r.id === rowId);

/** ด้านของข้อ (การคำนวณ/อุปกรณ์/ขั้นตอนปฏิบัติ) ตามรหัสแรกของแถว — P-NOSPLIT อยู่ฝั่ง Cognitive แต่ด้านคือ procedural (Q9) */
export function rowDomain(mission: MissionId, rowId: string): ErrorDomain {
  const d = rowDef(mission, rowId);
  return d ? domainOf(d.codes[0]) : "procedural";
}

/** ครั้งที่ดีที่สุดของด่านนี้ (core `bestAttempt` — ตัวเดียวกับที่จัดอันดับ) */
export function bestOf(all: readonly StoredAttempt[], mission: MissionId): StoredAttempt | null {
  return bestAttempt(attemptsOf(all, mission)) as StoredAttempt | null;
}

export function buildAnswerHintBox(mission: MissionId, all: readonly StoredAttempt[], opens: readonly HintOpenRecord[]): AnswerHintBox | null {
  const best = bestOf(all, mission);
  const levelsAll = hintLevelsAt(opens, mission);
  const merged: Record<string, HintLevel> = { ...(levelsAll as Record<string, HintLevel>) };
  // ข้อที่ครั้งที่ดีที่สุดติดคำใบ้ แต่ไม่มีในบันทึก (บันทึกเก่า) ก็นับ
  if (best?.hintLevels) for (const [k, v] of Object.entries(best.hintLevels)) if (!merged[k]) merged[k] = v as HintLevel;
  const ids = SCORE_TABLE[mission].map((r) => r.id).filter((id) => merged[id]);
  if (!best && ids.length === 0) return null;
  const h = best?.result ? applyHints(best.result, best.hintLevels) : null;
  if (ids.length === 0) {
    return {
      count: 0,
      rows: [],
      none: "ไม่ได้เปิดคำใบ้ในด่านนี้ ไม่มีคะแนนถูกหัก",
      sumLabel: "คะแนนด่าน",
      sumValue: h ? `${formatMissionScore(h.missionScore)} จาก 100` : null,
      footer: null,
    };
  }
  const rows: AnswerHintRow[] = ids.map((id) => {
    const lv = hintLevelOf(merged, id) as HintLevel;
    const d: HintDeduction | undefined = h?.rows.find((r) => r.rowId === id);
    const base = levelLine(lv);
    if (!h) return { rowId: id, name: scoreRowName(id), level: base, cut: "0", remain: "ยังไม่มีผล" };
    if (!d) return { rowId: id, name: scoreRowName(id), level: `${base} เปิดหลังครั้งที่ดีที่สุด จึงไม่ถูกหักจากคะแนนด่านนี้`, cut: "0", remain: "ไม่ถูกหัก" };
    const level = levelLine(d.level);
    if (d.earned <= EPS) return { rowId: id, name: scoreRowName(id), level: `${level} ข้อนี้ยังไม่ได้คะแนน จึงไม่มีคะแนนให้หัก`, cut: "0", remain: "ข้อนี้ยังได้ 0" };
    const full = d.earned >= d.maxPoints - EPS;
    return { rowId: id, name: scoreRowName(id), level: `${level} ${full ? "ทำถูก" : "ทำได้บางส่วน"} หลังเปิดคำใบ้`, cut: minus(d.deducted), remain: `เหลือ ${fmtPts(d.remain)} จาก ${fmtPts(d.maxPoints)}` };
  });
  if (!h) {
    return { count: ids.length, rows, none: "ด่านนี้ยังไม่มีผลที่นับคะแนน จึงไม่มีคะแนนให้หัก", sumLabel: null, sumValue: null, footer: null };
  }
  return {
    count: ids.length,
    rows,
    none: null,
    sumLabel: "คะแนนข้อที่ถูกหักรวม",
    sumValue: minus(h.deductedTotal),
    footer: `คะแนนด่านหลังหักคำใบ้ ${formatMissionScore(h.missionScore)} จาก 100 (ถ้าไม่เปิดคำใบ้เลย ${formatMissionScore(h.missionScoreRaw)}) คำใบ้หักเฉพาะคะแนนที่ใช้จัดอันดับ`,
  };
}

/**
 * ข้อความต่อท้ายในกล่อง "สิ่งที่พบในครั้งแรกของเธอ" ต่อด้าน — ตัดสินจากครั้งแรกของด่านเท่านั้น (SPEC ข้อ 8)
 *  - ทำถูกหลังเปิดคำใบ้ระดับ N: "{ชื่อข้อ} ทำถูก หลังเปิดคำใบ้ระดับ N"
 *  - เปิดแล้วแต่ยังไม่ได้ทำ/ไม่เต็ม: ต่อท้ายรหัสข้อผิดพลาดของข้อนั้นด้วย "(เปิดคำใบ้ระดับ N แล้วแต่ยังไม่ได้ทำ)"
 */
export interface FirstAttemptHintNotes {
  /** ข้อที่ทำถูกเต็มหลังเปิดคำใบ้ แยกตามด้าน */
  correct: Record<ErrorDomain, string[]>;
  /** ข้อที่เปิดคำใบ้แล้วยังไม่ได้เต็ม: รหัสข้อผิดพลาดของข้อ → ข้อความต่อท้าย (ต่อท้ายรหัสแรกที่พบเท่านั้น) */
  pending: Array<{ rowId: string; codes: readonly string[]; note: string }>;
}

export function firstAttemptHintNotes(mission: MissionId, first: Pick<StoredAttempt, "result" | "hintLevels">): FirstAttemptHintNotes {
  const out: FirstAttemptHintNotes = { correct: { calculation: [], equipment: [], procedural: [] }, pending: [] };
  if (!first.result || hintCount(first.hintLevels) === 0) return out;
  for (const d of applyHints(first.result, first.hintLevels).rows) {
    if (d.earned >= d.maxPoints - EPS) {
      out.correct[rowDomain(mission, d.rowId)].push(`${scoreRowName(d.rowId)} ทำถูก หลังเปิดคำใบ้ระดับ ${d.level}`);
    } else {
      const note = d.earned <= EPS ? `(เปิดคำใบ้ระดับ ${d.level} แล้วแต่ยังไม่ได้ทำ)` : `(เปิดคำใบ้ระดับ ${d.level} แล้วแต่ยังทำได้ไม่เต็ม)`;
      out.pending.push({ rowId: d.rowId, codes: rowDef(mission, d.rowId)?.codes ?? [], note });
    }
  }
  return out;
}
