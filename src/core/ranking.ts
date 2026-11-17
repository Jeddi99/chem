/**
 * การจัดอันดับ (docs/adr/0003 ข้อ 7 + docs/SCORING.md ข้อ 10 — แทนกติกา "ความแม่นยำมาก่อน" ของข้อ 1)
 *  - คะแนนด่าน = (Cognitive หลังคูณคำใบ้ + Procedural หลังคูณ) ÷ 2 ไม่ปัดตอนจัดอันดับ (ดู hints.ts `missionScoreOf`)
 *  - ครั้งที่ดีที่สุดต่อด่าน = ครั้งที่ "จบมีผล" คะแนนด่านสูงสุด; เสมอกันดูความแม่นยำ แล้วเวลาน้อยกว่า แล้วครั้งที่ทำก่อน (Q11)
 *  - อันดับรายด่าน: เรียงคะแนนด่านของครั้งที่ดีที่สุดจากมากไปน้อย เสมอกันดูความแม่นยำ แล้วเวลาของครั้งนั้น
 *  - อันดับรวม: ผลรวมคะแนนด่านของครั้งที่ดีที่สุด 4 ด่าน (เต็ม 400) ด่านที่ไม่มีผลนับ 0 ฐาน = ผู้เล่นที่มีผลอย่างน้อย 1 ด่าน
 *    เสมอกันดูผลรวมความแม่นยำ แล้วผลรวมเวลา
 *  - ลำดับที่เท่ากันทั้งคะแนน ความแม่นยำ และเวลา ได้อันดับเดียวกัน (1,2,2,4)
 *  - ครั้งที่จบเป็น "ทำใหม่" (เกินขีด) และไม่เสร็จ ไม่มีผลจึงไม่เป็นครั้งที่ดีที่สุด แต่คำใบ้ที่เปิดในครั้งนั้นยังสะสม (hints.ts)
 */
import { missionScoreOf } from "./hints";
import { MISSION_IDS, playerKey, type Attempt, type MissionId, type PlayerRef } from "./types";
import { RANKING } from "./scoring-config";

/** เทียบคะแนนด่านที่ทศนิยม RANKING.scoreTieDigits ตำแหน่ง เพื่อกันเลขลอยตัวทำให้ "เสมอ" กลายเป็นไม่เสมอ (ไม่ใช่การปัดคะแนน) */
const SCORE_K = Math.pow(10, RANKING.scoreTieDigits);
const normScore = (x: number): number => Math.round(x * SCORE_K) / SCORE_K;
/** ความแม่นยำเทียบกันที่ RANKING.accuracyTieDigits ตำแหน่ง */
const ACC_K = Math.pow(10, RANKING.accuracyTieDigits);
const normAcc = (x: number): number => Math.round(x * ACC_K) / ACC_K;

export function isRankable(a: Attempt): boolean {
  return a.status === "completed" && a.result !== null && a.result.accuracyPct !== null;
}

const durationOf = (a: Attempt): number => (a.durationSec === null || !Number.isFinite(a.durationSec) ? Number.POSITIVE_INFINITY : a.durationSec);

/** ครั้งแรก = attemptNo น้อยที่สุดของผู้เล่นในด่านนั้น (ไม่สนว่ามีผลหรือไม่) */
export function firstAttempt(attempts: readonly Attempt[]): Attempt | null {
  let best: Attempt | null = null;
  for (const a of attempts) if (best === null || a.attemptNo < best.attemptNo) best = a;
  return best;
}

/** คะแนนด่านของครั้งที่ rankable (ใช้ภายใน — ผ่าน isRankable แล้วจึงไม่ null) */
const scoreOfRankable = (a: Attempt): number => missionScoreOf(a) as number;

/**
 * ครั้งที่ดีที่สุดจากครั้งที่ทำของผู้เล่นคนเดียวในด่านเดียว (null ถ้าไม่มีครั้งที่มีผล)
 * คะแนนด่านสูงสุด → ความแม่นยำสูงกว่า → เวลาน้อยกว่า → ครั้งที่ทำก่อน
 */
export function bestAttempt(attempts: readonly Attempt[]): Attempt | null {
  let best: Attempt | null = null;
  for (const a of attempts) {
    if (!isRankable(a)) continue;
    if (best === null) {
      best = a;
      continue;
    }
    const sa = normScore(scoreOfRankable(a));
    const sb = normScore(scoreOfRankable(best));
    if (sa !== sb) {
      if (sa > sb) best = a;
      continue;
    }
    const aa = normAcc(a.result!.accuracyPct!);
    const ab = normAcc(best.result!.accuracyPct!);
    if (aa !== ab) {
      if (aa > ab) best = a;
      continue;
    }
    const da = durationOf(a);
    const db = durationOf(best);
    if (da !== db) {
      if (da < db) best = a;
      continue;
    }
    if (a.attemptNo < best.attemptNo) best = a;
  }
  return best;
}

/** จัดกลุ่มครั้งที่ทำเป็น playerKey → ด่าน → รายการครั้งที่ทำ */
export function groupAttempts(attempts: readonly Attempt[]): Map<string, { player: PlayerRef; byMission: Map<MissionId, Attempt[]> }> {
  const out = new Map<string, { player: PlayerRef; byMission: Map<MissionId, Attempt[]> }>();
  for (const a of attempts) {
    const key = playerKey(a.player);
    let g = out.get(key);
    if (!g) {
      g = { player: a.player, byMission: new Map() };
      out.set(key, g);
    }
    const list = g.byMission.get(a.mission) ?? [];
    list.push(a);
    g.byMission.set(a.mission, list);
  }
  return out;
}

export interface RankEntry {
  key: string;
  player: PlayerRef;
  rank: number;
  /** ด่านเดียว = คะแนนด่าน 0-100 ของครั้งที่ดีที่สุด; อันดับรวม = ผลรวมคะแนนด่าน 4 ด่าน (เต็ม 400) — ไม่ปัด */
  score: number;
  /** ด่านเดียว = ความแม่นยำ % ของครั้งที่ดีที่สุด; อันดับรวม = ผลรวมความแม่นยำของครั้งที่ดีที่สุด (ตัวตัดสินเสมอลำดับที่ 2) */
  accuracyPct: number;
  /** ด่านเดียว = เวลาของครั้งที่ดีที่สุด; อันดับรวม = ผลรวมเวลาของครั้งที่ดีที่สุด (วินาที) (ตัวตัดสินเสมอลำดับที่ 3) */
  durationSec: number;
}

export interface MissionRankEntry extends RankEntry {
  /** ครั้งที่ทำ (attemptNo) ที่เป็นครั้งที่ดีที่สุดของด่านนี้ */
  bestAttemptNo: number;
}

export interface OverallRankEntry extends RankEntry {
  perMission: Record<MissionId, { missionScore: number; accuracyPct: number; durationSec: number; attemptNo: number } | null>;
}

export interface Ranking<E extends RankEntry = RankEntry> {
  entries: E[];
  /** จำนวนผู้เล่นที่ติดอันดับ (ใช้แสดง "อันดับ 7 จาก 41 คน") */
  total: number;
}

/** เรียงและให้อันดับแบบแข่งขัน (1,2,2,4): คะแนนมากกว่าก่อน เสมอกันความแม่นยำมากกว่าก่อน เสมออีกเวลาน้อยกว่าก่อน */
function assignRanks<E extends Omit<RankEntry, "rank">>(rows: E[]): Array<E & { rank: number }> {
  const sorted = [...rows].sort((a, b) => {
    const sa = normScore(a.score);
    const sb = normScore(b.score);
    if (sa !== sb) return sb - sa;
    const aa = normAcc(a.accuracyPct);
    const ab = normAcc(b.accuracyPct);
    if (aa !== ab) return ab - aa;
    if (a.durationSec !== b.durationSec) return a.durationSec - b.durationSec;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });
  const out: Array<E & { rank: number }> = [];
  sorted.forEach((row, i) => {
    const prev = out[i - 1];
    const same =
      prev &&
      normScore(prev.score) === normScore(row.score) &&
      normAcc(prev.accuracyPct) === normAcc(row.accuracyPct) &&
      prev.durationSec === row.durationSec;
    out.push({ ...row, rank: same ? prev.rank : i + 1 });
  });
  return out;
}

/** อันดับรายด่าน: เฉพาะผู้เล่นที่มีครั้งที่จบมีผลในด่านนั้น */
export function rankMission(attempts: readonly Attempt[], mission: MissionId): Ranking<MissionRankEntry> {
  const rows: Array<Omit<MissionRankEntry, "rank">> = [];
  for (const [key, g] of groupAttempts(attempts)) {
    const best = bestAttempt(g.byMission.get(mission) ?? []);
    if (!best) continue;
    rows.push({
      key,
      player: g.player,
      score: scoreOfRankable(best),
      accuracyPct: best.result!.accuracyPct!,
      durationSec: durationOf(best),
      bestAttemptNo: best.attemptNo,
    });
  }
  const entries = assignRanks(rows);
  return { entries, total: entries.length };
}

/** อันดับรวม 4 ด่าน: ผู้เล่นที่มีครั้งที่ดีที่สุดอย่างน้อย 1 ด่านติดอันดับ ด่านที่ไม่มีผลนับ 0 (Q11) */
export function rankOverall(attempts: readonly Attempt[]): Ranking<OverallRankEntry> {
  const rows: Array<Omit<OverallRankEntry, "rank">> = [];
  for (const [key, g] of groupAttempts(attempts)) {
    const perMission = {} as OverallRankEntry["perMission"];
    let score = 0;
    let accuracy = 0;
    let duration = 0;
    let counted = 0;
    for (const m of MISSION_IDS) {
      const best = bestAttempt(g.byMission.get(m) ?? []);
      if (best) {
        const ms = scoreOfRankable(best);
        const acc = best.result!.accuracyPct!;
        perMission[m] = { missionScore: ms, accuracyPct: acc, durationSec: durationOf(best), attemptNo: best.attemptNo };
        score += ms;
        accuracy += acc;
        duration += durationOf(best);
        counted += 1;
      } else {
        perMission[m] = null;
      }
    }
    if (counted === 0) continue;
    rows.push({ key, player: g.player, score, accuracyPct: accuracy, durationSec: duration, perMission });
  }
  const entries = assignRanks(rows);
  return { entries, total: entries.length };
}

/** อันดับและจำนวนทั้งหมดของผู้เล่นคนหนึ่งในผลจัดอันดับ (null ถ้าไม่ติดอันดับ) */
export function rankOf(ranking: Ranking, player: PlayerRef): { rank: number; of: number } | null {
  const key = playerKey(player);
  const e = ranking.entries.find((x) => x.key === key);
  return e ? { rank: e.rank, of: ranking.total } : null;
}

/** ผู้เล่นอันดับ 1-3 (แท่นรางวัล — แสดงเฉพาะเลขที่) ถ้าเสมอรวมทุกคนที่อันดับ ≤ 3 */
export function podium(ranking: Ranking): RankEntry[] {
  return ranking.entries.filter((e) => e.rank <= 3);
}
