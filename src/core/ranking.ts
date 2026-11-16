/**
 * การจัดอันดับ (SCORING.md ข้อ 1 บรรทัดอันดับ และข้อ 9)
 *  - ครั้งที่ดีที่สุดต่อด่าน = ครั้งที่ "จบมีผล" ความแม่นยำสูงสุด; เสมอกันเลือกครั้งที่ใช้เวลาน้อยกว่า แล้วครั้งที่ทำก่อน (Q11)
 *  - อันดับรายด่าน: เรียงความแม่นยำของครั้งที่ดีที่สุดจากมากไปน้อย เสมอกันดูเวลาของครั้งนั้น
 *  - อันดับรวม: ผลรวมความแม่นยำของครั้งที่ดีที่สุด 4 ด่าน (ด่านที่ไม่มีผล = 0) เสมอกันดูเวลารวมของครั้งที่ดีที่สุด
 *  - ลำดับที่เท่ากันทั้งความแม่นยำและเวลา ได้อันดับเดียวกัน (1,2,2,4)
 */
import { MISSION_IDS, playerKey, type Attempt, type MissionId, type PlayerRef } from "./types";
import { RANKING } from "./scoring-config";

/** ความแม่นยำเทียบกันที่ RANKING.accuracyTieDigits ตำแหน่ง เพื่อกันเลขลอยตัวทำให้ "เสมอ" กลายเป็นไม่เสมอ */
const ACC_DIGITS = Math.pow(10, RANKING.accuracyTieDigits);
const normAcc = (x: number): number => Math.round(x * ACC_DIGITS) / ACC_DIGITS;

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

/** ครั้งที่ดีที่สุดจากครั้งที่ทำของผู้เล่นคนเดียวในด่านเดียว (null ถ้าไม่มีครั้งที่มีความแม่นยำ) */
export function bestAttempt(attempts: readonly Attempt[]): Attempt | null {
  let best: Attempt | null = null;
  for (const a of attempts) {
    if (!isRankable(a)) continue;
    if (best === null) {
      best = a;
      continue;
    }
    const da = normAcc(a.result!.accuracyPct!);
    const db = normAcc(best.result!.accuracyPct!);
    if (da > db || (da === db && (durationOf(a) < durationOf(best) || (durationOf(a) === durationOf(best) && a.attemptNo < best.attemptNo)))) {
      best = a;
    }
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
  /** ด่านเดียว = ความแม่นยำ %; อันดับรวม = ผลรวมความแม่นยำของ 4 ด่าน */
  score: number;
  /** ด่านเดียว = เวลาของครั้งที่ดีที่สุด; อันดับรวม = ผลรวมเวลาของครั้งที่ดีที่สุด (วินาที) */
  durationSec: number;
}

export interface OverallRankEntry extends RankEntry {
  perMission: Record<MissionId, { accuracyPct: number; durationSec: number; attemptNo: number } | null>;
}

export interface Ranking<E extends RankEntry = RankEntry> {
  entries: E[];
  /** จำนวนผู้เล่นที่ติดอันดับ (ใช้แสดง "อันดับ 7 จาก 41 คน") */
  total: number;
}

/** เรียงและให้อันดับแบบแข่งขัน (1,2,2,4): คะแนนมากกว่าก่อน เสมอกันเวลาน้อยกว่าก่อน */
function assignRanks<E extends Omit<RankEntry, "rank">>(rows: E[]): Array<E & { rank: number }> {
  const sorted = [...rows].sort((a, b) => {
    const sa = normAcc(a.score);
    const sb = normAcc(b.score);
    if (sa !== sb) return sb - sa;
    if (a.durationSec !== b.durationSec) return a.durationSec - b.durationSec;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });
  const out: Array<E & { rank: number }> = [];
  sorted.forEach((row, i) => {
    const prev = out[i - 1];
    const same = prev && normAcc(prev.score) === normAcc(row.score) && prev.durationSec === row.durationSec;
    out.push({ ...row, rank: same ? prev.rank : i + 1 });
  });
  return out;
}

/** อันดับรายด่าน: เฉพาะผู้เล่นที่มีครั้งที่จบมีผลในด่านนั้น */
export function rankMission(attempts: readonly Attempt[], mission: MissionId): Ranking {
  const rows: Array<Omit<RankEntry, "rank">> = [];
  for (const [key, g] of groupAttempts(attempts)) {
    const best = bestAttempt(g.byMission.get(mission) ?? []);
    if (!best) continue;
    rows.push({ key, player: g.player, score: best.result!.accuracyPct!, durationSec: durationOf(best) });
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
    let duration = 0;
    let counted = 0;
    for (const m of MISSION_IDS) {
      const best = bestAttempt(g.byMission.get(m) ?? []);
      if (best) {
        const acc = best.result!.accuracyPct!;
        perMission[m] = { accuracyPct: acc, durationSec: durationOf(best), attemptNo: best.attemptNo };
        score += acc;
        duration += durationOf(best);
        counted += 1;
      } else {
        perMission[m] = null;
      }
    }
    if (counted === 0) continue;
    rows.push({ key, player: g.player, score, durationSec: duration, perMission });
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
