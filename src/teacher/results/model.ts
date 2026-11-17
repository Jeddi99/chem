/**
 * ตรรกะล้วนของแดชบอร์ดวิจัยครู (/teacher/results) — ไม่แตะ React/เบราว์เซอร์ เทสต์ได้ใน Node
 * ตัวเลขทุกตัวมาจาก core: สรุปข้อผิดพลาด `summarizeErrors`/`recommendByDomain`/`adviceFor`, ตารางรายบุคคล `buildIndividualRows`
 * (แหล่งเดียวกับแผ่น "รายบุคคล" ใน Excel จึงตรงกันเสมอ) ไม่มีชื่อนักเรียนที่ใด (เลขที่เท่านั้น)
 */
import {
  ERROR_CODE_ORDER,
  ERROR_DOMAIN_ORDER,
  MISSION_IDS,
  adviceFor,
  bestAttempt,
  buildIndividualRows,
  firstAttempt,
  formatMissionScore,
  groupAttempts,
  hintCount,
  missionScoreOf,
  playerKey,
  rowGroupOf,
  SCORE_TABLE,
  scoreRowName,
  summarizeRowGroups,
} from "@/core";
import type { Attempt, ErrorCode, ErrorDomain, MissionId, RowGroupCount } from "@/core";
import { EXTRA_ADVICE } from "@/content/addendum";
import { snapshotToExportInput } from "@/export/xlsx";
import type { TeacherSnapshot } from "@/store/types";

// ───────── มุมมอง ─────────
export type Scope = "all" | MissionId;
export const SCOPES: readonly Scope[] = ["all", 1, 2, 3, 4];
export type AttemptView = "first" | "best";
export type ViewMode = "errors" | "scores";

/** ด้านของรหัส: ป้ายอังกฤษ + ชื่อไทย (แบบ 03-dashboard: ป้ายสี + ชื่อด้าน) และตัวอักษรสีของ CSS */
export const DOMAIN_META: Record<ErrorDomain, { tag: string; th: string; letter: "C" | "E" | "P" }> = {
  calculation: { tag: "Calculation", th: "การคำนวณ", letter: "C" },
  equipment: { tag: "Equipment", th: "อุปกรณ์", letter: "E" },
  procedural: { tag: "Procedural", th: "ขั้นตอนปฏิบัติ", letter: "P" },
};

// ───────── คำแนะนำสอนซ่อมเสริม ─────────
/** คำแนะนำของรหัส: ตาราง SCORING ข้อ 6 (core `adviceFor`) ถ้าไม่มี → ข้อความเสริมใน CONTENT-ADDENDUM (`EXTRA_ADVICE`) */
export function adviceTextFor(code: ErrorCode): string | null {
  return adviceFor(code) ?? EXTRA_ADVICE[code] ?? null;
}

/** รหัสที่ CONTENT-ADDENDUM ข้อ 1 เพิ่มคำแนะนำให้ (8 รหัส) เรียงตามลำดับมาตรฐานของ core */
export const ADDENDUM_CODES: readonly ErrorCode[] = ERROR_CODE_ORDER.filter((c) => EXTRA_ADVICE[c] !== undefined && adviceFor(c) === null);

/** แท่งเดียวต่อข้อให้คะแนน แบ่ง 3 กลุ่ม (ADR 0003 ข้อ 8): ทำผิด / ทำถูกหลังใช้คำใบ้ / ทำถูกเอง — นับผู้เล่นจากครั้งแรกของด่านนั้น */
export interface ErrorBar {
  mission: MissionId;
  rowId: string;
  /** ชื่อข้อ (SCORING) */
  name: string;
  /** รหัสหลักของข้อ แสดงมุมขวาของแท่ง */
  code: ErrorCode;
  wrong: number;
  hinted: number;
  own: number;
  /** ฐานของข้อนี้ = ผู้เล่นที่ครั้งแรกของด่านนั้นมีผล */
  base: number;
  /** ความกว้างแต่ละส่วนของแท่ง (ร้อยละของฐาน ไม่ปัด) */
  pct: { wrong: number; hinted: number; own: number };
}

export type AdviceBox =
  /** viaFallback = ข้ออันดับ 1 ไม่มีคำแนะนำ จึงใช้ของข้ออันดับถัดไป (ป้ายระบุรหัสที่ใช้จริง) counts = นับรวมผิดกับใช้คำใบ้ของข้อที่ใช้คำแนะนำ */
  | { kind: "advice"; code: ErrorCode; text: string; viaFallback: boolean; counts: { wrong: number; hinted: number; base: number } }
  /** รหัสอันดับ 1 ไม่มีคำแนะนำเลยในตารางและ addendum (ไม่ควรเกิดแล้ว — กันไว้ถ้ามีรหัสใหม่) */
  | { kind: "missing"; code: ErrorCode }
  /** ไม่มีใครผิดหรือใช้คำใบ้ในด้านนี้ */
  | { kind: "none" };

export interface DomainColumn {
  domain: ErrorDomain;
  bars: ErrorBar[];
  advice: AdviceBox;
}

export interface DomainSummary {
  scope: Scope;
  /** ฐานที่แสดงท้ายหน้า: ผู้เล่นที่ครั้งแรกของด่านมีผล (ด่านเดียว) หรือที่มีผลครั้งแรกอย่างน้อย 1 ด่าน (ทุกด่านรวม — แต่ละข้อใช้ฐานของด่านตัวเอง) */
  base: number;
  columns: DomainColumn[];
}

const toBar = (r: RowGroupCount): ErrorBar => {
  const pct = (n: number): number => (r.base > 0 ? (n / r.base) * 100 : 0);
  return {
    mission: r.mission,
    rowId: r.rowId,
    name: scoreRowName(r.rowId),
    code: r.code,
    wrong: r.wrong,
    hinted: r.hinted,
    own: r.own,
    base: r.base,
    pct: { wrong: pct(r.wrong), hinted: pct(r.hinted), own: pct(r.own) },
  };
};

/** ข้อที่ต้องช่วยมากสุดก่อน: ผิด + ใช้คำใบ้ มากไปน้อย เสมอกัน → ด่านน้อยก่อน → ลำดับใน SCORING (sort เสถียร) */
const byHelpNeeded = (a: RowGroupCount, b: RowGroupCount): number => b.wrong + b.hinted - (a.wrong + a.hinted);

/**
 * หน้าครู 3 คอลัมน์ตามด้าน (Calculation / Equipment / Procedural) แต่ละข้อให้คะแนนหนึ่งแท่ง 3 กลุ่ม
 * - เรียงตาม ผิด + ใช้คำใบ้ (SPEC R3 ข้อ 5.8) แสดง 3 ข้อแรกของแต่ละด้านที่มีคนผิดหรือใช้คำใบ้
 * - ทุกด่านรวม: แสดงเป็น "ด่าน N · ชื่อข้อ" ข้อเดียวกันคนละด่านแยกแท่ง (ฐานต่างกัน)
 * - คำแนะนำสอนซ่อม: ของรหัสหลักของข้ออันดับ 1 ในด้าน (SCORING ข้อ 6 + addendum) ไม่มี → ข้ออันดับถัดไปที่มีคำแนะนำ พร้อมนับรวมผิดกับใช้คำใบ้ของข้อนั้น
 */
export function summarizeDomains(attempts: readonly Attempt[], scope: Scope): DomainSummary {
  const groups = summarizeRowGroups(attempts);
  const base = scope === "all" ? groups.basePlayers : groups.base[scope];
  const rows = groups.rows.filter((r) => scope === "all" || r.mission === scope);
  const columns: DomainColumn[] = ERROR_DOMAIN_ORDER.map((domain) => {
    const ranked = rows.filter((r) => r.domain === domain && r.wrong + r.hinted > 0).sort(byHelpNeeded);
    const bars = ranked.slice(0, 3).map(toBar);
    let advice: AdviceBox = { kind: "none" };
    const top = ranked[0];
    if (top) {
      const mk = (r: RowGroupCount, viaFallback: boolean, text: string): AdviceBox => ({
        kind: "advice",
        code: r.code,
        text,
        viaFallback,
        counts: { wrong: r.wrong, hinted: r.hinted, base: r.base },
      });
      const topText = adviceTextFor(top.code);
      if (topText) advice = mk(top, false, topText);
      else {
        const fb = ranked.find((r) => adviceTextFor(r.code) !== null);
        advice = fb ? mk(fb, true, adviceTextFor(fb.code) as string) : { kind: "missing", code: top.code };
      }
    }
    return { domain, bars, advice };
  });
  return { scope, base, columns };
}

// ───────── ตัวเลขสรุป 4 ช่อง ─────────
export interface Kpis {
  players: number;
  /** ผู้เล่นที่มีผลมีคะแนนครบทั้ง 4 ด่าน */
  completedAll: number;
  preAvg: number | null;
  postAvg: number | null;
  preN: number;
  postN: number;
  /** ด่านที่คะแนนด่านเฉลี่ย (หลังหักคำใบ้) ของครั้งแรกต่ำสุด (เสมอ → ด่านเลขน้อยก่อน) */
  lowestMission: { mission: MissionId; avg: number } | null;
  /** คำใบ้ที่เปิดในครั้งแรกของทุกด่าน: จำนวนข้อ (ผู้เล่น-ด่าน-ข้อ) และจำนวนผู้เล่นที่เปิดอย่างน้อย 1 ข้อ */
  hints: { rows: number; players: number };
}

const mean = (xs: readonly number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);

export function buildKpis(s: TeacherSnapshot): Kpis {
  const rows = buildIndividualRows(snapshotToExportInput(s));
  const pre = rows.map((r) => r["คะแนนสอบก่อน"]).filter((v): v is number => typeof v === "number");
  const post = rows.map((r) => r["คะแนนสอบหลัง"]).filter((v): v is number => typeof v === "number");
  const grouped = groupAttempts(s.attempts);
  const perMission: Record<MissionId, number[]> = { 1: [], 2: [], 3: [], 4: [] };
  let completedAll = 0;
  let hintRows = 0;
  let hintPlayers = 0;
  for (const [, g] of grouped) {
    let all = true;
    let hintPlayer = false;
    for (const m of MISSION_IDS) {
      const list = g.byMission.get(m) ?? [];
      if (!bestAttempt(list)) all = false;
      const first = firstAttempt(list);
      // คะแนนด่านหลังหักคำใบ้ของครั้งแรก (ครั้งแรกที่ไม่มีผลไม่นับ)
      const ms = first ? missionScoreOf(first) : null;
      if (ms !== null) perMission[m].push(ms);
      // คำใบ้ที่เปิดในครั้งแรก (นับข้อ ไม่ใช่ระดับ)
      const n = first ? hintCount(first.hintLevels) : 0;
      hintRows += n;
      if (n > 0) hintPlayer = true;
    }
    if (hintPlayer) hintPlayers += 1;
    if (all) completedAll += 1;
  }
  let lowest: Kpis["lowestMission"] = null;
  for (const m of MISSION_IDS) {
    const avg = mean(perMission[m]);
    if (avg !== null && (lowest === null || avg < lowest.avg)) lowest = { mission: m, avg };
  }
  return {
    players: rows.length,
    completedAll,
    preAvg: mean(pre),
    postAvg: mean(post),
    preN: pre.length,
    postN: post.length,
    lowestMission: lowest,
    hints: { rows: hintRows, players: hintPlayers },
  };
}

// ───────── ตารางรายบุคคล ─────────
/**
 * score      = มีผล (แสดง Cognitive/Procedural)
 * working    = ด่านนี้เปิดอยู่และมีครั้งที่ทำค้างอยู่ (ยังไม่ใช่ "ไม่เสร็จ" เพราะยังไม่ปิดด่าน)
 * incomplete = "ไม่เสร็จ": เริ่มแล้วไม่ได้ผลก่อนปิดด่าน (GLOSSARY)
 * blank      = "ค่าว่าง": ไม่ได้ทำด่านนี้เลย (พลาดหรือเข้าห้องหลังด่านเริ่ม — ไม่มีครั้งที่ทำ) ตรงกับสถานะ "ไม่ได้ทำ" ใน Excel
 */
export type CellKind = "score" | "working" | "incomplete" | "blank";

export interface MissionCell {
  kind: CellKind;
  /** ก่อนหักคำใบ้ (ค่าเดียวกับ Excel) */
  cognitive: number | null;
  procedural: number | null;
  /** คะแนนด่านหลังหักคำใบ้ ไม่ปัด (ใช้จัดอันดับ) null เมื่อไม่ใช่ kind "score" */
  score: number | null;
  /** จำนวนข้อที่เปิดคำใบ้ (นับข้อ) ของครั้งที่แสดง */
  hints: number;
}

/** ป้ายรหัสท้ายแถว: ผิด (ทึบ) ตามด้วยทำถูกหลังใช้คำใบ้ (ประ + หลอดไฟ) — จากครั้งแรกของแต่ละด่าน */
export interface CodeChip {
  code: ErrorCode;
  hinted: boolean;
}

export interface IndividualRow {
  studentNumber: number;
  /** คะแนนสอบ (จาก 10) null = ยังไม่ส่ง */
  pre: number | null;
  post: number | null;
  cells: Record<MissionId, MissionCell>;
  /** รหัสข้อผิดพลาดที่พบจากครั้งแรกของทุกด่าน (ไม่ซ้ำ เรียงตามด่านแล้วตามลำดับที่เกิด) */
  codes: ErrorCode[];
  /** codes (ผิด) ตามด้วยรหัสหลักของข้อที่ทำถูกหลังใช้คำใบ้ (เรียงตามด่านแล้วตามลำดับใน SCORING) */
  chips: CodeChip[];
}

export function missionIsOpen(room: TeacherSnapshot["room"], m: MissionId): boolean {
  return room.phase === `mission-${m}` && !room.closedMissions.includes(m);
}

const num = (v: string | number | null | undefined): number | null => (typeof v === "number" ? v : null);

/**
 * รหัสหลักของแต่ละข้อให้คะแนน (codes[0] ของ SCORE_TABLE) — ข้อที่ทำถูกมี `codes: []` ใน breakdown ของผลจริง (codes = รหัสที่เกิดขึ้น)
 * จึงหารหัสของข้อ "ทำถูกหลังใช้คำใบ้" จาก breakdown ไม่ได้ ต้องดูจากตาราง
 */
const PRIMARY_CODE: ReadonlyMap<string, ErrorCode> = new Map(MISSION_IDS.flatMap((m) => SCORE_TABLE[m].map((d) => [d.id, d.codes[0]] as const)));

export function buildIndividualTable(s: TeacherSnapshot, view: AttemptView): IndividualRow[] {
  const rows = buildIndividualRows(snapshotToExportInput(s));
  const grouped = groupAttempts(s.attempts);
  const which = view === "first" ? "ครั้งแรก" : "ครั้งดีสุด";
  return rows.map((row) => {
    const studentNumber = Number(row["เลขที่"]);
    const g = grouped.get(playerKey({ classroom: String(row["ห้องเรียน"]), studentNumber }));
    const cells = {} as Record<MissionId, MissionCell>;
    const codes = new Set<ErrorCode>();
    const hintedCodes = new Set<ErrorCode>();
    for (const m of MISSION_IDS) {
      const cognitive = num(row[`ด่าน ${m} Cognitive ${which}`]);
      const procedural = num(row[`ด่าน ${m} Procedural ${which}`]);
      const tries = num(row[`ด่าน ${m} จำนวนครั้งที่ทำ`]) ?? 0;
      let kind: CellKind;
      if (cognitive !== null && procedural !== null) kind = "score";
      else if (tries === 0) kind = "blank";
      else kind = missionIsOpen(s.room, m) ? "working" : "incomplete";
      const list = g?.byMission.get(m) ?? [];
      const shown = view === "first" ? firstAttempt(list) : bestAttempt(list);
      cells[m] = { kind, cognitive, procedural, score: kind === "score" && shown ? missionScoreOf(shown) : null, hints: kind === "score" && shown ? hintCount(shown.hintLevels) : 0 };
      const first = firstAttempt(list);
      for (const e of first?.result?.errors ?? []) codes.add(e.code);
      for (const r of first?.result?.breakdown ?? []) {
        const main = PRIMARY_CODE.get(r.id);
        if (main && rowGroupOf(r, first?.hintLevels) === "hinted") hintedCodes.add(main);
      }
    }
    const chips: CodeChip[] = [...[...codes].map((code) => ({ code, hinted: false })), ...[...hintedCodes].map((code) => ({ code, hinted: true }))];
    return { studentNumber, pre: num(row["คะแนนสอบก่อน"]), post: num(row["คะแนนสอบหลัง"]), cells, codes: [...codes], chips };
  });
}

/** มีผลของผู้เล่นอย่างน้อยหนึ่งครั้งที่จบมีผลหรือไม่ (ใช้ตัดสินสถานะ "ยังไม่มีผลให้สรุป") */
export function hasAnyResult(attempts: readonly Attempt[]): boolean {
  return attempts.some((a) => a.result !== null);
}

/** "482917" → "482 917" (แบบแสดง PIN) */
export function formatPin(pin: string): string {
  const d = pin.replace(/\s/g, "");
  return d.length === 6 ? `${d.slice(0, 3)} ${d.slice(3)}` : pin;
}

export const fmtAvg = (x: number | null): string => (x === null ? "–" : x.toFixed(1));
/** คะแนนด่านบนจอ: ทศนิยม 1 ตำแหน่งเมื่อมีเศษ (SPEC H-06) */
export const fmtMissionScore = (x: number): string => formatMissionScore(x);
