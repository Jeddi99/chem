/**
 * การคำนวณสรุปจากข้อมูลห้อง (pure — ใช้ทั้งฝั่ง mock ในเบราว์เซอร์และฝั่งเซิร์ฟเวอร์ Supabase ให้ตรงกัน)
 * - จอโปรเจกเตอร์ได้เฉพาะจำนวน + เลขที่ + 3 อันดับแรก (R-08) ไม่มีคะแนนรายคน ไม่มีชื่อ
 */
import { MISSION_IDS, playerKey, podium, rankMission, rankOf, rankOverall } from "@/core";
import type { Attempt, MissionId, PlayerRef, RoomPhase } from "@/core";
import { PHASE_ORDER, missionOfPhase } from "./types";
import type { ExamPhaseId, MissionProgress, PodiumScope, ProjectorState, RoomState, Standings, TeacherSnapshot } from "./types";

export const phaseIndex = (p: RoomPhase): number => PHASE_ORDER.indexOf(p);
const missionPhase = (m: MissionId): RoomPhase => `mission-${m}` as RoomPhase;

export interface PlayerLite {
  studentNumber: number;
  joinedPhase: RoomPhase;
}

/** ผู้เล่นที่ "ควรทำด่านนี้" = เข้าห้องก่อนหรือตอนที่ด่านนี้เริ่ม (คนเข้าสายกว่านั้นด่านนี้เป็นค่าว่าง) */
export function isOnTimeFor(p: PlayerLite, m: MissionId): boolean {
  return phaseIndex(p.joinedPhase) <= phaseIndex(missionPhase(m));
}

export function hasResult(attempts: readonly Attempt[], studentNumber: number, m: MissionId): boolean {
  return attempts.some((a) => a.player.studentNumber === studentNumber && a.mission === m && a.status === "completed" && a.result !== null);
}

export function computeMissionProgress(room: Pick<RoomState, "phase" | "closedMissions">, players: readonly PlayerLite[], attempts: readonly Attempt[]): Record<MissionId, MissionProgress> {
  const out = {} as Record<MissionId, MissionProgress>;
  const now = phaseIndex(room.phase);
  for (const m of MISSION_IDS) {
    const prog: MissionProgress = { submitted: 0, working: 0, incomplete: 0, blank: 0 };
    const opened = now >= phaseIndex(missionPhase(m));
    const closed = room.closedMissions.includes(m);
    if (opened) {
      for (const p of players) {
        if (hasResult(attempts, p.studentNumber, m)) prog.submitted += 1;
        else if (!isOnTimeFor(p, m)) prog.blank += 1;
        else if (closed || now > phaseIndex(missionPhase(m))) prog.incomplete += 1;
        else prog.working += 1;
      }
    }
    out[m] = prog;
  }
  return out;
}

export function computeExamProgress(
  players: readonly PlayerLite[],
  exams: ReadonlyArray<{ studentNumber: number; phase: ExamPhaseId; submitted: boolean }>,
): Record<ExamPhaseId, { submitted: number; total: number }> {
  const total = players.length;
  const count = (phase: ExamPhaseId) => new Set(exams.filter((e) => e.phase === phase && e.submitted).map((e) => e.studentNumber)).size;
  return { pre: { submitted: count("pre"), total }, post: { submitted: count("post"), total } };
}

/** เลขที่อันดับ 1-3 ของแท่นรางวัล (เสมอกันได้หลายเลขต่ออันดับ) — ไม่ส่งคะแนนออกไป */
export function podiumEntries(attempts: readonly Attempt[], scope: PodiumScope): Array<{ rank: number; studentNumber: number }> {
  const ranking = scope === "overall" ? rankOverall(attempts) : rankMission(attempts, scope);
  return podium(ranking).map((e) => ({ rank: e.rank, studentNumber: e.player.studentNumber }));
}

export interface ProjectorInput {
  room: RoomState;
  players: readonly PlayerLite[];
  attempts: readonly Attempt[];
  exams: ReadonlyArray<{ studentNumber: number; phase: ExamPhaseId; submitted: boolean }>;
}

export function computeProjectorState(input: ProjectorInput): ProjectorState {
  const { room, players, attempts, exams } = input;
  const view = room.projector;
  return {
    room,
    joinedNumbers: players.map((p) => p.studentNumber).sort((a, b) => a - b),
    exam: computeExamProgress(players, exams),
    missions: computeMissionProgress(room, players, attempts),
    podium: view && view.mode === "podium" ? { scope: view.scope, entries: podiumEntries(attempts, view.scope) } : null,
  };
}

/** ครูกำลังอยู่ขั้นไหน และเหลือใครยังไม่เสร็จ (ใช้กับแผงควบคุม: ตัวเลขก่อนกดปิดด่าน) */
export interface RemainingInfo {
  kind: "exam" | "mission" | "none";
  mission: MissionId | null;
  examPhase: ExamPhaseId | null;
  total: number;
  done: number;
  remaining: number;
  /** เลขที่ของคนที่ยังไม่เสร็จ (น้อยไปมาก) — แสดงในหน้าต่างยืนยันปิดด่าน */
  remainingNumbers: number[];
}

export function remainingForCurrent(s: Pick<TeacherSnapshot, "room" | "players" | "attempts" | "exams">): RemainingInfo {
  const phase = s.room.phase;
  const m = missionOfPhase(phase);
  if (m) {
    const onTime = s.players.filter((p) => isOnTimeFor(p, m));
    const left = onTime.filter((p) => !hasResult(s.attempts, p.studentNumber, m)).map((p) => p.studentNumber).sort((a, b) => a - b);
    return { kind: "mission", mission: m, examPhase: null, total: onTime.length, done: onTime.length - left.length, remaining: left.length, remainingNumbers: left };
  }
  if (phase === "pretest" || phase === "posttest") {
    const ph: ExamPhaseId = phase === "pretest" ? "pre" : "post";
    const submitted = new Set(s.exams.filter((e) => e.phase === ph).map((e) => e.player.studentNumber));
    const left = s.players.filter((p) => !submitted.has(p.studentNumber)).map((p) => p.studentNumber).sort((a, b) => a - b);
    return { kind: "exam", mission: null, examPhase: ph, total: s.players.length, done: s.players.length - left.length, remaining: left.length, remainingNumbers: left };
  }
  return { kind: "none", mission: null, examPhase: null, total: s.players.length, done: 0, remaining: 0, remainingNumbers: [] };
}

/** อันดับของผู้เล่นคนเดียว (ผู้เล่นได้เฉพาะของตนเอง ไม่ได้คะแนนคนอื่น) — ใช้ร่วมกันทั้ง mock และฝั่งเซิร์ฟเวอร์ */
export function computeStandings(attempts: readonly Attempt[], player: PlayerRef): Standings {
  const byMission = {} as Standings["byMission"];
  for (const m of MISSION_IDS) {
    const ranking = rankMission(attempts, m);
    const mine = rankOf(ranking, player);
    const entry = ranking.entries.find((e) => playerKey(e.player) === playerKey(player));
    const best = entry ? attempts.filter((a) => playerKey(a.player) === playerKey(player) && a.mission === m && a.result?.accuracyPct != null) : [];
    byMission[m] =
      mine && entry
        ? {
            rank: mine.rank,
            of: mine.of,
            // ครั้งที่ดีที่สุด = ครั้งที่ความแม่นยำสูงสุด (เสมอ → เวลาน้อยกว่า → ครั้งก่อน) ตรงกับ core bestAttempt
            bestAttemptNo:
              [...best].sort(
                (x, y) =>
                  (y.result!.accuracyPct as number) - (x.result!.accuracyPct as number) ||
                  (x.durationSec ?? Infinity) - (y.durationSec ?? Infinity) ||
                  x.attemptNo - y.attemptNo,
              )[0]?.attemptNo ?? 1,
            accuracyPct: entry.score,
            durationSec: entry.durationSec,
          }
        : null;
  }
  const overallRanking = rankOverall(attempts);
  const oMine = rankOf(overallRanking, player);
  const oEntry = overallRanking.entries.find((e) => playerKey(e.player) === playerKey(player));
  const overall = oMine && oEntry ? { rank: oMine.rank, of: oMine.of, totalAccuracy: oEntry.score, totalDurationSec: oEntry.durationSec, onPodium: oMine.rank <= 3 } : null;
  return { byMission, overall };
}
