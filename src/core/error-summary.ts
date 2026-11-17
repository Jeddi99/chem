/**
 * สรุปข้อผิดพลาดสำหรับหน้าครู (SCORING.md ข้อ 6)
 *  - นับ "จำนวนผู้เล่น" ต่อรหัส จากครั้งแรกของแต่ละด่าน (ผู้เล่นหนึ่งคนนับรหัสหนึ่งครั้งต่อด่าน)
 *  - แยก 3 ด้าน (Calculation / Equipment / Procedural)
 *  - เลือกคำแนะนำสอนซ่อมเสริมของรหัสที่พบมากที่สุดในแต่ละด้าน (ตาราง REMEDIAL_ADVICE)
 */
import { ERROR_CODE_ORDER, ERROR_DOMAIN_ORDER, domainOf } from "./error-codes";
import { firstAttempt, groupAttempts } from "./ranking";
import { REMEDIAL_ADVICE, SCORE_TABLE } from "./scoring-config";
import { hintLevelOf } from "./hints";
import { MISSION_IDS, type Attempt, type ErrorCode, type ErrorDomain, type HintLevels, type MissionId, type ScoreRow } from "./types";

/** รหัสที่เกิดได้ในแต่ละด่าน (จากตารางคะแนน) เรียงตามลำดับมาตรฐาน */
export function codesOfMission(mission: MissionId): ErrorCode[] {
  const set = new Set<ErrorCode>(SCORE_TABLE[mission].flatMap((r) => r.codes));
  return ERROR_CODE_ORDER.filter((c) => set.has(c));
}

export function adviceFor(code: ErrorCode): string | null {
  return REMEDIAL_ADVICE.find((a) => a.codes.includes(code))?.advice ?? null;
}

export interface ErrorCountRow {
  mission: MissionId;
  code: ErrorCode;
  domain: ErrorDomain;
  /** จำนวนผู้เล่นที่ครั้งแรกของด่านนี้มีรหัสนี้ */
  playerCount: number;
}

export interface ErrorSummary {
  /** จำนวนผู้เล่นที่ครั้งแรกของด่านมีผล (ตัวหารสำหรับแสดงสัดส่วน) */
  playersByMission: Record<MissionId, number>;
  /** ทุกรหัสที่เกิดได้ในด่านนั้น รวมจำนวน 0 */
  rows: ErrorCountRow[];
}

export function summarizeErrors(attempts: readonly Attempt[]): ErrorSummary {
  const counts = new Map<string, number>(); // `${mission}|${code}`
  const players: Record<MissionId, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const [, g] of groupAttempts(attempts)) {
    for (const m of MISSION_IDS) {
      const first = firstAttempt(g.byMission.get(m) ?? []);
      if (!first || !first.result) continue;
      players[m] += 1;
      for (const code of new Set(first.result.errors.map((e) => e.code))) {
        const k = `${m}|${code}`;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
  }
  const rows: ErrorCountRow[] = [];
  for (const m of MISSION_IDS) {
    for (const code of codesOfMission(m)) {
      rows.push({ mission: m, code, domain: domainOf(code), playerCount: counts.get(`${m}|${code}`) ?? 0 });
    }
  }
  return { playersByMission: players, rows };
}

export interface DomainRecommendation {
  domain: ErrorDomain;
  /** รหัสที่มีผู้เล่นมากที่สุดในด้านนี้ (เสมอกัน → รหัสที่มาก่อนในลำดับมาตรฐาน) null ถ้าไม่มีใครผิดในด้านนี้ */
  topCode: ErrorCode | null;
  playerCount: number;
  /** คำแนะนำของ topCode ตามตาราง ข้อ 6 — null ถ้าไม่มีรหัส หรือรหัสนั้นไม่มีแถวในตาราง (Q12) */
  advice: string | null;
  /** รหัสทั้งหมดของด้านนี้ที่มีผู้เล่น เรียงมาก→น้อย */
  ranking: Array<{ code: ErrorCode; playerCount: number }>;
  /** อันดับสูงสุดในด้านนี้ที่ "มีคำแนะนำในตาราง" ให้หน้าครูเลือกแสดงเมื่อ advice = null */
  fallback: { code: ErrorCode; playerCount: number; advice: string } | null;
}

/**
 * คำแนะนำสอนซ่อมเสริมต่อด้าน
 * @param mission ระบุด่านเพื่อดูเฉพาะด่านนั้น; ไม่ระบุ = รวมทุกด่าน (นับ "ผู้เล่น-ด่าน" ที่พบรหัสนั้น)
 */
export function recommendByDomain(summary: ErrorSummary, mission?: MissionId): DomainRecommendation[] {
  const totals = new Map<ErrorCode, number>();
  for (const r of summary.rows) {
    if (mission !== undefined && r.mission !== mission) continue;
    totals.set(r.code, (totals.get(r.code) ?? 0) + r.playerCount);
  }
  return ERROR_DOMAIN_ORDER.map((domain) => {
    const ranking = ERROR_CODE_ORDER.filter((c) => domainOf(c) === domain && (totals.get(c) ?? 0) > 0)
      .map((code) => ({ code, playerCount: totals.get(code) as number }))
      // เรียงมาก→น้อย เสมอกันคงลำดับมาตรฐาน (sort เสถียร)
      .sort((a, b) => b.playerCount - a.playerCount);
    const top = ranking[0] ?? null;
    const fb = ranking.find((r) => adviceFor(r.code) !== null);
    return {
      domain,
      topCode: top ? top.code : null,
      playerCount: top ? top.playerCount : 0,
      advice: top ? adviceFor(top.code) : null,
      ranking,
      fallback: fb ? { code: fb.code, playerCount: fb.playerCount, advice: adviceFor(fb.code) as string } : null,
    };
  });
}

// ───────── 3 กลุ่มต่อข้อให้คะแนน (ADR 0003 ข้อ 8; SPEC R3 ข้อ 5.8, H-10) ─────────
/** กลุ่มของข้อหนึ่งในครั้งที่ทำหนึ่งครั้ง: ทำถูกเอง / ทำถูกหลังใช้คำใบ้ / ทำผิด (ข้อที่เปิดคำใบ้แล้วยังไม่เต็มคะแนน = ทำผิด) */
export type RowGroup = "own" | "hinted" | "wrong";

const FULL_EPS = 1e-9;

/** ข้อ "ถูก" = ได้เต็มคะแนนข้อ (ครึ่งคะแนนยังไม่ถูก) */
export function rowGroupOf(row: Pick<ScoreRow, "id" | "maxPoints" | "awarded">, levels: HintLevels | null | undefined): RowGroup {
  if (row.awarded < row.maxPoints - FULL_EPS) return "wrong";
  return hintLevelOf(levels, row.id) > 0 ? "hinted" : "own";
}

export interface RowGroupCount {
  mission: MissionId;
  rowId: string;
  /** รหัสหลักของข้อ (codes[0]) — ใช้เป็นป้ายและเลือกคำแนะนำสอนซ่อม */
  code: ErrorCode;
  domain: ErrorDomain;
  wrong: number;
  hinted: number;
  own: number;
  /** ผู้เล่นที่ครั้งแรกของด่านมีผล (= wrong + hinted + own) */
  base: number;
}

export interface RowGroupSummary {
  /** ผู้เล่นที่ครั้งแรกของด่านมีผล แยกตามด่าน */
  base: Record<MissionId, number>;
  /** ผู้เล่นที่มีผลครั้งแรกอย่างน้อย 1 ด่าน (นับคนเดียวครั้งเดียว) */
  basePlayers: number;
  /** ทุกข้อให้คะแนน 33 ข้อ ตามลำดับใน SCORING.md รวมข้อที่นับ 0 */
  rows: RowGroupCount[];
}

/**
 * นับผู้เล่นต่อข้อให้คะแนนเป็น 3 กลุ่ม จาก "ครั้งแรกของแต่ละด่าน" (ครั้งแรกที่ไม่มีผลไม่นับ — เหมือน summarizeErrors)
 * ระดับคำใบ้ = hintLevels ของครั้งแรกนั้น (สะสมถึงจบครั้งแรก) ซึ่งเซิร์ฟเวอร์เป็นผู้ประทับ
 */
export function summarizeRowGroups(attempts: readonly Attempt[]): RowGroupSummary {
  const counts = new Map<string, { wrong: number; hinted: number; own: number }>();
  const base: Record<MissionId, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let basePlayers = 0;
  for (const [, g] of groupAttempts(attempts)) {
    let any = false;
    for (const m of MISSION_IDS) {
      const first = firstAttempt(g.byMission.get(m) ?? []);
      if (!first || !first.result) continue;
      any = true;
      base[m] += 1;
      for (const row of first.result.breakdown ?? []) {
        const k = `${m}|${row.id}`;
        const c = counts.get(k) ?? { wrong: 0, hinted: 0, own: 0 };
        c[rowGroupOf(row, first.hintLevels)] += 1;
        counts.set(k, c);
      }
    }
    if (any) basePlayers += 1;
  }
  const rows: RowGroupCount[] = [];
  for (const m of MISSION_IDS) {
    for (const def of SCORE_TABLE[m]) {
      const c = counts.get(`${m}|${def.id}`) ?? { wrong: 0, hinted: 0, own: 0 };
      const code = def.codes[0];
      rows.push({ mission: m, rowId: def.id, code, domain: domainOf(code), wrong: c.wrong, hinted: c.hinted, own: c.own, base: base[m] });
    }
  }
  return { base, basePlayers, rows };
}
