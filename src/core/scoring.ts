/**
 * ตัวให้คะแนนต่อครั้งที่ทำ (Attempt) — หัวข้อ 5.1 ความเข้มข้นของสารละลาย
 * - ส่วนที่ 1 Cognitive (100 คะแนน): คำถามแนวคิดและความหมายหน่วย (เก็บใน actions แบบ select-concept)
 * - ส่วนที่ 2 Procedural (100 คะแนน): ต่อบล็อกแฟกเตอร์เปลี่ยนหน่วย (60) + คำตอบสุดท้าย (40)
 * - ความแม่นยำ % = 100 − |ค่าที่ได้ − ค่าเป้าหมาย| ÷ ค่าเป้าหมาย × 100 (ต่ำสุด 0)
 */
import { sortUniqueCodes, toErrorRecord } from "./error-codes";
import {
  analyzeChain,
  chainProduct,
  isAcceptedAnswer,
  sanitizeChain,
  type ChainAnalysis,
} from "./factor-label";
import { runLab, type LabOutcome } from "./lab-sim";
import { getMission } from "./missions";
import { CONCEPT_KEYS, getMissionKey, type CalcStepSpec } from "./missions-key";
import { ACCURACY_MAX_PCT, ACCURACY_MIN_PCT, SCORE_TABLE } from "./scoring-config";
import type {
  AttemptResult,
  AttemptStatus,
  CalcStepSubmission,
  CalcSubmission,
  ErrorCode,
  LabAction,
  MissionId,
  ScoreRow,
} from "./types";

interface RowEval {
  fraction: number;
  codes: ErrorCode[];
}

const pass = (): RowEval => ({ fraction: 1, codes: [] });
const fail = (...codes: ErrorCode[]): RowEval => ({ fraction: 0, codes });
const check = (ok: boolean, ...codes: ErrorCode[]): RowEval => (ok ? pass() : fail(...codes));

interface StepEval {
  spec: CalcStepSpec;
  chain: ReturnType<typeof sanitizeChain>;
  analysis: ChainAnalysis;
  effectiveAnswer: number | null;
  answerAccepted: boolean;
}

function evalStep(spec: CalcStepSpec, sub: CalcStepSubmission | null): StepEval {
  const chain = sanitizeChain(sub?.chain);
  const analysis = analyzeChain(chain, spec.spec);
  const typed = sub && typeof sub.answer === "number" && Number.isFinite(sub.answer) ? sub.answer : null;
  const effectiveAnswer = typed ?? analysis.product;
  return {
    spec,
    chain,
    analysis,
    effectiveAnswer,
    answerAccepted: isAcceptedAnswer(effectiveAnswer, spec.acceptedAnswers, spec.exact),
  };
}

/** จำแนกรหัสข้อผิดพลาดของ chain แฟกเตอร์ (E-FACTOR / E-UNIT / E-MM / E-DENSITY) */
export function classifyFactorChain(a: ChainAnalysis, allowedCodes: readonly ErrorCode[]): ErrorCode[] {
  const allowed = new Set(allowedCodes);
  const codes: ErrorCode[] = [];
  for (const issue of a.issues) {
    if (issue.kind === "molar-mass-value" && allowed.has("E-MM")) codes.push("E-MM");
    else if (issue.kind === "density-value" && allowed.has("E-DENSITY")) codes.push("E-DENSITY");
    else if (issue.kind === "conversion-value" && allowed.has("E-UNIT")) codes.push("E-UNIT");
    else codes.push("E-FACTOR");
  }
  if (!a.unitsCancelToTarget) {
    codes.push(a.volumeUnitMismatchOnly && allowed.has("E-UNIT") ? "E-UNIT" : "E-FACTOR");
  } else if (!a.productMatchesExact && codes.length === 0) {
    codes.push("E-FACTOR");
  }
  return sortUniqueCodes(codes);
}

export function accuracyPct(actual: number, target: number): number {
  if (!Number.isFinite(actual) || !(target > 0)) return ACCURACY_MIN_PCT;
  const pct = ACCURACY_MAX_PCT - (Math.abs(actual - target) / target) * 100;
  return Math.min(ACCURACY_MAX_PCT, Math.max(ACCURACY_MIN_PCT, pct));
}

export interface ScoreAttemptInput {
  mission: MissionId;
  calc: CalcSubmission | null;
  actions: readonly LabAction[];
  seed?: string | number;
}

export interface ScoredAttempt {
  status: AttemptStatus;
  result: AttemptResult | null;
  outcome: LabOutcome;
}

export function scoreAttempt(input: ScoreAttemptInput): ScoredAttempt {
  const { mission } = input;
  const outcome = runLab(mission, input.actions, input.seed ?? "default");
  const status: AttemptStatus = outcome.attemptStatus;
  if (status === "incomplete") return { status, result: null, outcome };

  const m = getMission(mission);
  const key = getMissionKey(mission);
  const step = evalStep(key.calcSteps[0], input.calc?.steps?.[0] ?? null);
  const concepts = outcome.facts.concepts;

  const rows: Record<string, RowEval> = {};
  for (const def of SCORE_TABLE[mission]) {
    if (def.part === "cognitive") {
      const expectedOption = CONCEPT_KEYS[def.id];
      rows[def.id] = check(concepts[def.id] === expectedOption, ...def.codes);
    } else if (def.id.endsWith(".factors")) {
      const codes = classifyFactorChain(step.analysis, def.codes);
      rows[def.id] = codes.length === 0 ? pass() : { fraction: 0, codes };
    } else if (def.id.endsWith(".answer")) {
      rows[def.id] = check(step.answerAccepted, "P-ANSWER");
    }
  }

  const breakdown: ScoreRow[] = SCORE_TABLE[mission].map((def) => {
    const ev = rows[def.id];
    if (!ev) throw new Error(`ไม่มีตัวประเมินสำหรับแถวคะแนน ${def.id}`);
    return { id: def.id, part: def.part, maxPoints: def.points, awarded: def.points * ev.fraction, codes: ev.codes };
  });
  const sum = (part: ScoreRow["part"]) => breakdown.filter((r) => r.part === part).reduce((t, r) => t + r.awarded, 0);
  const errors = sortUniqueCodes(breakdown.flatMap((r) => r.codes)).map(toErrorRecord);

  const actual = step.effectiveAnswer;
  const accuracy = actual === null ? ACCURACY_MIN_PCT : accuracyPct(actual, m.accuracyTarget.value);

  const result: AttemptResult = {
    cognitive: sum("cognitive"),
    procedural: sum("procedural"),
    accuracyPct: accuracy,
    errors,
    concentrationMolL: actual,
    finalVolumeMl: m.targetVolumeMl,
    soluteMol: actual,
    ownCalcValue: actual,
    measuredValue: actual,
    breakdown,
  };
  return { status, result, outcome };
}

export function exactTargetOwnValue(mission: MissionId): number | null {
  const steps = getMissionKey(mission).calcSteps;
  return steps.length ? steps[steps.length - 1].exact : null;
}

export function defaultAnswerFromChain(chain: unknown): number | null {
  return chainProduct(sanitizeChain(chain));
}
