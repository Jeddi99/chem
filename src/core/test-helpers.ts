/**
 * ตัวช่วยสร้างข้อมูลทดสอบสำหรับหัวข้อ 5.1 ความเข้มข้นของสารละลาย (ใช้ร่วมในเทสต์และ dev/bots)
 */
import { toErrorRecord } from "./error-codes";
import { givenBlock, qty, ratioBlock } from "./factor-label";
import { CONCEPT_KEYS, getMissionKey } from "./missions-key";
import { scoreAttempt } from "./scoring";
import { SCORE_TABLE } from "./scoring-config";
import type { Attempt, AttemptStatus, CalcSubmission, ErrorCode, HintLevels, LabAction, MissionId } from "./types";

const SUCROSE = "sucrose";
const NAOH = "NaOH";
const GLUCOSE = "C6H12O6";
const HNO3 = "HNO3";
const H2O = "H2O";
const SOL = "sol";

export function calcFor(mission: MissionId, overrideAnswer?: number | null): CalcSubmission {
  const step = getMissionKey(mission).calcSteps[0];
  return {
    steps: [
      {
        chain: structuredClone(step.referenceChain),
        answer: overrideAnswer === undefined ? step.exact : overrideAnswer,
      },
    ],
  };
}

export function wrongCalcFor(mission: MissionId, answer = 99): CalcSubmission {
  switch (mission) {
    case 1:
      return { steps: [{ chain: [ratioBlock(qty(20, "g", SUCROSE), qty(100, "g", H2O)), givenBlock(qty(250, "g", SOL))], answer }] };
    case 2:
      return { steps: [{ chain: [ratioBlock(qty(8.0, "g", NAOH), qty(400, "mL", SOL)), ratioBlock(qty(40, "g", NAOH), qty(1, "mol", NAOH))], answer }] };
    case 3:
      return { steps: [{ chain: [ratioBlock(qty(36, "g", GLUCOSE), qty(500, "g", H2O)), ratioBlock(qty(1, "mol", GLUCOSE), qty(180, "g", GLUCOSE))], answer }] };
    case 4:
      return { steps: [{ chain: [ratioBlock(qty(12.6, "g", HNO3), qty(100, "g", SOL)), ratioBlock(qty(1, "mol", HNO3), qty(63, "g", HNO3))], answer }] };
  }
}

export function conceptActions(mission: MissionId, overrides: Partial<Record<string, string>> = {}): LabAction[] {
  const prefix = `s${mission}.`;
  const actions: LabAction[] = [];
  for (const [qid, correctOpt] of Object.entries(CONCEPT_KEYS)) {
    if (!qid.startsWith(prefix)) continue;
    const chosen = qid in overrides ? overrides[qid] : correctOpt;
    if (chosen) actions.push({ type: "select-concept", questionId: qid, optionId: chosen });
  }
  actions.push({ type: "finish" });
  return actions;
}

export function makeAttempt(input: {
  roomId?: string;
  classroom?: string;
  no: number;
  mission: MissionId;
  attemptNo?: number;
  calc?: CalcSubmission | null;
  actions?: LabAction[];
  durationSec?: number;
  seed?: string;
  hintLevels?: HintLevels;
}): Attempt {
  const roomId = input.roomId ?? "R1";
  const classroom = input.classroom ?? "ม.4/2";
  const attemptNo = input.attemptNo ?? 1;
  const seed = input.seed ?? `${roomId}:${input.no}:${input.mission}:${attemptNo}`;
  const calc = input.calc === undefined ? calcFor(input.mission) : input.calc;
  const actions = input.actions ?? conceptActions(input.mission);
  const scored = scoreAttempt({ mission: input.mission, calc, actions, seed });
  const startedAtMs = 1_700_000_000_000;
  const durationSec = input.durationSec ?? 60;
  return {
    id: `${roomId}:${input.no}:m${input.mission}:a${attemptNo}`,
    roomId,
    player: { classroom, studentNumber: input.no },
    mission: input.mission,
    attemptNo,
    seed,
    calc,
    actions,
    startedAtMs,
    endedAtMs: startedAtMs + durationSec * 1000,
    durationSec,
    status: scored.status,
    result: scored.result,
    ...(input.hintLevels ? { hintLevels: input.hintLevels } : {}),
  };
}

export const realAttempt = makeAttempt;

/** สร้าง Attempt แบบกำหนดค่าผลลัพธ์โดยตรงสำหรับเทสต์ ranking/excel/error-summary */
export function fakeAttempt(input: {
  roomId?: string;
  classroom?: string;
  no: number;
  mission: MissionId;
  attemptNo?: number;
  status?: AttemptStatus;
  cognitive?: number;
  procedural?: number;
  accuracy?: number | null;
  codes?: ErrorCode[];
  durationSec?: number | null;
  hintLevels?: HintLevels;
  ownCalcValue?: number | null;
  measuredValue?: number | null;
  concentrationMolL?: number | null;
}): Attempt {
  const roomId = input.roomId ?? "R1";
  const classroom = input.classroom ?? "ม.4/2";
  const attemptNo = input.attemptNo ?? 1;
  const status = input.status ?? "completed";
  const codes = input.codes ?? [];
  const startedAtMs = 1_700_000_000_000;
  const durationSec = input.durationSec === undefined ? 60 : input.durationSec;
  const breakdown = SCORE_TABLE[input.mission].map((def) => {
    const hit = def.codes.filter((c) => codes.includes(c));
    return {
      id: def.id,
      part: def.part,
      maxPoints: def.points,
      awarded: hit.length > 0 ? 0 : def.points,
      codes: hit,
    };
  });
  const cog = input.cognitive ?? breakdown.filter((r) => r.part === "cognitive").reduce((s, r) => s + r.awarded, 0);
  const proc = input.procedural ?? breakdown.filter((r) => r.part === "procedural").reduce((s, r) => s + r.awarded, 0);
  return {
    id: `${roomId}:${input.no}:m${input.mission}:a${attemptNo}`,
    roomId,
    player: { classroom, studentNumber: input.no },
    mission: input.mission,
    attemptNo,
    seed: `${roomId}:${input.no}:${input.mission}:${attemptNo}`,
    calc: null,
    actions: status === "completed" ? [{ type: "finish" }] : [],
    startedAtMs,
    endedAtMs: durationSec === null ? null : startedAtMs + durationSec * 1000,
    durationSec,
    status,
    result:
      status === "incomplete"
        ? null
        : {
            cognitive: cog,
            procedural: proc,
            accuracyPct: input.accuracy === undefined ? (codes.length === 0 ? 100 : 80) : input.accuracy,
            errors: codes.map(toErrorRecord),
            concentrationMolL: input.concentrationMolL ?? 0.5,
            finalVolumeMl: 100,
            soluteMol: 0.5,
            ownCalcValue: input.ownCalcValue ?? 0.5,
            measuredValue: input.measuredValue ?? 0.5,
            breakdown,
          },
    ...(input.hintLevels ? { hintLevels: input.hintLevels } : {}),
  };
}

/** ตัวช่วยความเข้ากันได้สำหรับ PG integration tests (แมปเข้าสู่หัวข้อ 5.1) */
export const calc2 = (_ans?: number): CalcSubmission => calcFor(2);
export const calc34 = (mission: 3 | 4): CalcSubmission => calcFor(mission);
export const s1Actions = (opts?: { finish?: boolean; with?: string }): LabAction[] => {
  const base = conceptActions(1, opts?.with === "beaker" ? { "s1.ppm": "8-ppm" } : {});
  return opts?.finish === false ? base.filter((a) => a.type !== "finish") : base;
};
export const s2Actions = (opts?: { finish?: boolean; rinseBeaker?: boolean; rinseRod?: boolean; funnel?: boolean; swirl?: boolean }): LabAction[] => {
  const overrides: Partial<Record<string, string>> = {};
  if (opts?.rinseBeaker === false || opts?.rinseRod === false || opts?.funnel === false || opts?.swirl === false) {
    overrides["s2.mm"] = "39";
  }
  const base = conceptActions(2, overrides);
  return opts?.finish === false ? base.filter((a) => a.type !== "finish") : base;
};
export const dilActions = (mission: 3 | 4, opts?: { finish?: boolean; with?: string; finalLevel?: number }): LabAction[] => {
  const overrides: Partial<Record<string, string>> = {};
  if (opts?.with === "beaker") overrides[mission === 3 ? "s3.solvent" : "s4.density"] = "wrong";
  const base = conceptActions(mission, overrides);
  return opts?.finish === false ? base.filter((a) => a.type !== "finish") : base;
};
