/**
 * ตรรกะล้วนของแดชบอร์ดวิจัยครู (/teacher/results) — ไม่แตะ React/เบราว์เซอร์ เทสต์ได้ใน Node
 * ตัวเลขทุกตัวมาจาก core: สรุปข้อผิดพลาด `summarizeErrors`/`recommendByDomain`/`adviceFor`, ตารางรายบุคคล `buildIndividualRows`
 * (แหล่งเดียวกับแผ่น "รายบุคคล" ใน Excel จึงตรงกันเสมอ) ไม่มีชื่อนักเรียนที่ใด (เลขที่เท่านั้น)
 */
import {
  ERROR_CODE_INFO,
  ERROR_CODE_ORDER,
  MISSION_IDS,
  adviceFor,
  bestAttempt,
  buildIndividualRows,
  codesOfMission,
  firstAttempt,
  groupAttempts,
  playerKey,
  recommendByDomain,
  summarizeErrors,
} from "@/core";
import type { Attempt, ErrorCode, ErrorCountRow, ErrorDomain, ErrorSummary, MissionId } from "@/core";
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

export interface ErrorBar {
  code: ErrorCode;
  labelTh: string;
  playerCount: number;
  /** ร้อยละของฐาน (ปัดจำนวนเต็ม) */
  pct: number;
}

export type AdviceBox =
  /** viaFallback = รหัสอันดับ 1 ไม่มีคำแนะนำ จึงใช้ของอันดับถัดไป (ป้ายระบุรหัสที่ใช้จริง) */
  | { kind: "advice"; code: ErrorCode; text: string; viaFallback: boolean }
  /** รหัสอันดับ 1 ไม่มีคำแนะนำเลยในตารางและ addendum (ไม่ควรเกิดแล้ว — กันไว้ถ้ามีรหัสใหม่) */
  | { kind: "missing"; code: ErrorCode }
  /** ไม่มีใครพลาดในด้านนี้ */
  | { kind: "none" };

export interface DomainColumn {
  domain: ErrorDomain;
  bars: ErrorBar[];
  advice: AdviceBox;
}

export interface DomainSummary {
  scope: Scope;
  /** ฐานของร้อยละ: ผู้เล่นที่ครั้งแรกของด่านมีผล (ด่านเดียว) หรือผู้เล่นที่มีผลครั้งแรกอย่างน้อย 1 ด่าน (ทุกด่านรวม) */
  base: number;
  columns: DomainColumn[];
}

/**
 * ทุกด่านรวม = นับ "ผู้เล่น" ต่อรหัสครั้งเดียว (ผู้เล่นพลาดรหัสเดียวกันในหลายด่านนับ 1) ตามแบบ 03-dashboard
 * (core `recommendByDomain` แบบไม่ระบุด่านนับ "ผู้เล่น-ด่าน" ซึ่งทำให้ร้อยละเกิน 100% ได้ จึงใช้ไม่ได้กับฐานจำนวนคน)
 * สร้าง ErrorSummary สังเคราะห์ที่ถือจำนวนผู้เล่นไม่ซ้ำ (ช่อง mission เป็นแค่ที่ถือค่า — recommendByDomain ไม่ดูเมื่อไม่ระบุด่าน)
 * แล้วส่งให้ core จัดอันดับต่อ เพื่อให้กติกาเสมอกัน/คำแนะนำสำรองเป็นของ core ทั้งหมด
 */
function uniquePlayerSummary(attempts: readonly Attempt[]): { summary: ErrorSummary; base: number } {
  const perCode = new Map<ErrorCode, number>();
  let base = 0;
  for (const [, g] of groupAttempts(attempts)) {
    const codes = new Set<ErrorCode>();
    let any = false;
    for (const m of MISSION_IDS) {
      const first = firstAttempt(g.byMission.get(m) ?? []);
      if (!first?.result) continue;
      any = true;
      // เฉพาะรหัสที่เกิดได้ในด่านนั้นตามตารางคะแนน (เหมือน summarizeErrors ของ core)
      const valid = codesOfMission(m);
      for (const e of first.result.errors) if (valid.includes(e.code)) codes.add(e.code);
    }
    if (any) base += 1;
    for (const c of codes) perCode.set(c, (perCode.get(c) ?? 0) + 1);
  }
  const rows: ErrorCountRow[] = ERROR_CODE_ORDER.map((code) => ({ mission: 1, code, domain: ERROR_CODE_INFO[code].domain, playerCount: perCode.get(code) ?? 0 }));
  return { summary: { playersByMission: { 1: base, 2: 0, 3: 0, 4: 0 }, rows }, base };
}

export function summarizeDomains(attempts: readonly Attempt[], scope: Scope): DomainSummary {
  let summary: ErrorSummary;
  let base: number;
  let recs: ReturnType<typeof recommendByDomain>;
  if (scope === "all") {
    ({ summary, base } = uniquePlayerSummary(attempts));
    recs = recommendByDomain(summary);
  } else {
    summary = summarizeErrors(attempts);
    base = summary.playersByMission[scope];
    recs = recommendByDomain(summary, scope);
  }
  const columns: DomainColumn[] = recs.map((rec) => {
    const bars: ErrorBar[] = rec.ranking.slice(0, 3).map((r) => ({
      code: r.code,
      labelTh: ERROR_CODE_INFO[r.code].labelTh,
      playerCount: r.playerCount,
      pct: base > 0 ? Math.round((r.playerCount / base) * 100) : 0,
    }));
    let advice: AdviceBox = { kind: "none" };
    if (rec.topCode) {
      const text = adviceTextFor(rec.topCode);
      if (text) advice = { kind: "advice", code: rec.topCode, text, viaFallback: false };
      else if (rec.fallback) advice = { kind: "advice", code: rec.fallback.code, text: rec.fallback.advice, viaFallback: true };
      else advice = { kind: "missing", code: rec.topCode };
    }
    return { domain: rec.domain, bars, advice };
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
  /** ด่านที่ค่าเฉลี่ย (Cognitive+Procedural)/2 ของครั้งแรกต่ำสุด (เสมอ → ด่านเลขน้อยก่อน) */
  lowestMission: { mission: MissionId; avg: number } | null;
  attemptsTotal: number;
}

const mean = (xs: readonly number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);

export function buildKpis(s: TeacherSnapshot): Kpis {
  const rows = buildIndividualRows(snapshotToExportInput(s));
  const pre = rows.map((r) => r["คะแนนสอบก่อน"]).filter((v): v is number => typeof v === "number");
  const post = rows.map((r) => r["คะแนนสอบหลัง"]).filter((v): v is number => typeof v === "number");
  const grouped = groupAttempts(s.attempts);
  const perMission: Record<MissionId, number[]> = { 1: [], 2: [], 3: [], 4: [] };
  let completedAll = 0;
  for (const [, g] of grouped) {
    let all = true;
    for (const m of MISSION_IDS) {
      const list = g.byMission.get(m) ?? [];
      if (!bestAttempt(list)) all = false;
      const r = firstAttempt(list)?.result;
      if (r) perMission[m].push((r.cognitive + r.procedural) / 2);
    }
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
    attemptsTotal: s.attempts.length,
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
  cognitive: number | null;
  procedural: number | null;
}

export interface IndividualRow {
  studentNumber: number;
  /** คะแนนสอบ (จาก 10) null = ยังไม่ส่ง */
  pre: number | null;
  post: number | null;
  cells: Record<MissionId, MissionCell>;
  /** รหัสข้อผิดพลาดที่พบจากครั้งแรกของทุกด่าน (ไม่ซ้ำ เรียงตามด่านแล้วตามลำดับที่เกิด) */
  codes: ErrorCode[];
}

export function missionIsOpen(room: TeacherSnapshot["room"], m: MissionId): boolean {
  return room.phase === `mission-${m}` && !room.closedMissions.includes(m);
}

const num = (v: string | number | null | undefined): number | null => (typeof v === "number" ? v : null);

export function buildIndividualTable(s: TeacherSnapshot, view: AttemptView): IndividualRow[] {
  const rows = buildIndividualRows(snapshotToExportInput(s));
  const grouped = groupAttempts(s.attempts);
  const which = view === "first" ? "ครั้งแรก" : "ครั้งดีสุด";
  return rows.map((row) => {
    const studentNumber = Number(row["เลขที่"]);
    const g = grouped.get(playerKey({ classroom: String(row["ห้องเรียน"]), studentNumber }));
    const cells = {} as Record<MissionId, MissionCell>;
    const codes = new Set<ErrorCode>();
    for (const m of MISSION_IDS) {
      const cognitive = num(row[`ด่าน ${m} Cognitive ${which}`]);
      const procedural = num(row[`ด่าน ${m} Procedural ${which}`]);
      const tries = num(row[`ด่าน ${m} จำนวนครั้งที่ทำ`]) ?? 0;
      let kind: CellKind;
      if (cognitive !== null && procedural !== null) kind = "score";
      else if (tries === 0) kind = "blank";
      else kind = missionIsOpen(s.room, m) ? "working" : "incomplete";
      cells[m] = { kind, cognitive, procedural };
      for (const e of firstAttempt(g?.byMission.get(m) ?? [])?.result?.errors ?? []) codes.add(e.code);
    }
    return { studentNumber, pre: num(row["คะแนนสอบก่อน"]), post: num(row["คะแนนสอบหลัง"]), cells, codes: [...codes] };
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
