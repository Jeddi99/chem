/**
 * ตัวให้คะแนนต่อครั้งที่ทำ (Attempt)
 * รับ: ด่าน + ผลคำนวณ (Factor-Label) + ลำดับการกระทำในแล็บ + seed
 * คืน: Cognitive, Procedural, ความแม่นยำ %, รหัสข้อผิดพลาดพร้อมด้าน, breakdown รายแถวตามตาราง SCORING.md ข้อ 2-5, 9
 *
 * หลักการ (SCORING.md ข้อ 1):
 *  - ความเข้มข้นที่ได้คิดจากสิ่งที่ผู้เล่นทำจริง (lab-sim)
 *  - ความแม่นของมือ (ชั่ง ตวง) เทียบกับค่าที่ผู้เล่น "คำนวณไว้เอง" ไม่ใช่ค่าที่ถูก → คำนวณผิดแต่ทำมือตรงกับที่คำนวณไม่ติด P-WEIGH/P-PIPETTE
 *  - เกินขีด: ครั้งนั้นไม่มีคะแนนความแม่นยำ มี P-OVER
 */
import { sortUniqueCodes, toErrorRecord } from "./error-codes";
import {
  analyzeChain,
  chainProduct,
  isAcceptedAnswer,
  sanitizeChain,
  type ChainAnalysis,
} from "./factor-label";
import { runLab, type LabFacts, type LabOutcome } from "./lab-sim";
import { getMission } from "./missions";
import { ACCEPTED_ANSWERS, STAGE1_CORRECT_REASON_ID, getMissionKey, type CalcStepSpec } from "./missions-key";
import {
  ACCURACY_MAX_PCT,
  ACCURACY_MIN_PCT,
  HALF_CREDIT_FRACTION,
  SCORE_TABLE,
  TOLERANCE,
} from "./scoring-config";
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
  /** สัดส่วนคะแนนที่ได้ 0, 0.5 หรือ 1 */
  fraction: number;
  codes: ErrorCode[];
}

const pass = (): RowEval => ({ fraction: 1, codes: [] });
const fail = (...codes: ErrorCode[]): RowEval => ({ fraction: 0, codes });
const half = (code: ErrorCode): RowEval => ({ fraction: HALF_CREDIT_FRACTION, codes: [code] });
const check = (ok: boolean, ...codes: ErrorCode[]): RowEval => (ok ? pass() : fail(...codes));

/** แถวความแม่นของมือ: |ค่าจริง − ค่าอ้างอิง| ภายใน full = เต็ม, ภายใน half = ครึ่ง, นอกนั้น 0 (ติดรหัสเมื่อไม่เต็ม — Q2) */
function handRow(deviation: number, tol: { full: number; half: number }, code: ErrorCode): RowEval {
  if (deviation <= tol.full + TOLERANCE.floatEpsilon) return pass();
  if (deviation <= tol.half + TOLERANCE.floatEpsilon) return half(code);
  return fail(code);
}

/** แถวท้องน้ำ: เกินขีด = P-OVER (ทำใหม่), ต่ำกว่าขีดตามช่วง ±0.1 เต็ม / ±0.3 ครึ่ง (Q1) */
function meniscusRow(facts: LabFacts): RowEval {
  if (facts.overfilled) return fail("P-OVER");
  const d = facts.levelDeviationMl;
  if (Math.abs(d) <= TOLERANCE.meniscusMl.full + TOLERANCE.floatEpsilon) return pass();
  if (d < 0 && -d <= TOLERANCE.meniscusMl.half + TOLERANCE.floatEpsilon) return half("P-UNDER");
  return fail(d < 0 ? "P-UNDER" : "P-OVER");
}

// ───────── การคำนวณ (Cognitive) ─────────
interface StepEval {
  spec: CalcStepSpec;
  chain: ReturnType<typeof sanitizeChain>;
  analysis: ChainAnalysis;
  /** คำตอบที่ใช้จริง: ที่ผู้เล่นกรอก หรือผลคูณของ chain ถ้าไม่ได้กรอก (null ถ้าไม่มีทั้งคู่) */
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

/** แถว "แฟกเตอร์" ของด่าน 2: C-FACTOR / C-UNIT / C-MM (บันทึกทุกสาเหตุที่พบ ได้ 0 ทั้งแถวถ้าพบอย่างใดอย่างหนึ่ง — Q5) */
export function classifyMassChain(a: ChainAnalysis): ErrorCode[] {
  const codes: ErrorCode[] = [];
  for (const issue of a.issues) {
    if (issue.kind === "molar-mass-value") codes.push("C-MM");
    else if (issue.kind === "conversion-value") codes.push("C-UNIT");
    else codes.push("C-FACTOR"); // concentration-value, unknown-block
  }
  if (!a.unitsCancelToTarget) {
    codes.push(a.volumeUnitMismatchOnly ? "C-UNIT" : "C-FACTOR");
  } else if (!a.productMatchesExact && codes.length === 0) {
    codes.push("C-FACTOR"); // หน่วยตัดกันแต่ผลไม่ตรง (เช่น ใส่ปริมาตรตั้งต้นผิด) → แฟกเตอร์ผิด
  }
  return sortUniqueCodes(codes);
}

/** ขั้น "จำนวนโมล": หน่วยตัดกันเหลือ mol, ผลคูณตรง และคำตอบที่ยืนยันรับได้ */
function molesStepOk(s: StepEval): boolean {
  return s.analysis.unitsCancelToTarget && s.analysis.productMatchesExact && s.answerAccepted;
}

function evalCalcRows(mission: MissionId, calc: CalcSubmission | null): { rows: Record<string, RowEval>; ownCalc: number | null; referenceOwn: number } {
  const steps = getMissionKey(mission).calcSteps.map((spec, i) => evalStep(spec, calc?.steps?.[i] ?? null));
  const last = steps[steps.length - 1];
  const rows: Record<string, RowEval> = {};

  if (mission === 2) {
    const s = steps[0];
    const codes = classifyMassChain(s.analysis);
    rows["s2.factors"] = codes.length === 0 ? pass() : { fraction: 0, codes };
    rows["s2.answer"] = check(s.answerAccepted, "C-ANSWER");
  } else if (mission === 3) {
    const [moles, vol] = steps;
    rows["s3.moles"] = check(molesStepOk(moles), "C-MOL");
    rows["s3.factor"] = check(vol.analysis.unitsCancelToTarget && vol.analysis.issues.length === 0, "C-FACTOR");
    rows["s3.answer"] = check(vol.answerAccepted, "C-ANSWER");
  } else if (mission === 4) {
    const [moles, vol] = steps;
    rows["s4.moles"] = check(molesStepOk(moles), "C-MOL");
    if (vol.answerAccepted) rows["s4.answer"] = pass();
    else if (isAcceptedAnswer(vol.effectiveAnswer, [ACCEPTED_ANSWERS.stage4V75VolumeMl])) rows["s4.answer"] = fail("C-V75");
    else rows["s4.answer"] = fail("C-ANSWER");
  }
  return { rows, ownCalc: last ? last.effectiveAnswer : null, referenceOwn: last ? last.spec.exact : 0 };
}

// ───────── ความแม่นยำ ─────────
export function accuracyPct(actual: number, target: number): number {
  if (!Number.isFinite(actual) || !(target > 0)) return ACCURACY_MIN_PCT;
  const pct = ACCURACY_MAX_PCT - (Math.abs(actual - target) / target) * 100;
  return Math.min(ACCURACY_MAX_PCT, Math.max(ACCURACY_MIN_PCT, pct));
}

// ───────── ให้คะแนน ─────────
export interface ScoreAttemptInput {
  mission: MissionId;
  /** ด่าน 1 ไม่มีการคำนวณ (ส่ง null ได้) */
  calc: CalcSubmission | null;
  actions: readonly LabAction[];
  seed?: string | number;
}

export interface ScoredAttempt {
  /** completed = จบมีผล, redo = เกินขีด (P-OVER) ต้องทำใหม่, incomplete = ไม่ได้สั่งจบ (ไม่มีผล) */
  status: AttemptStatus;
  /** null เมื่อ incomplete */
  result: AttemptResult | null;
  outcome: LabOutcome;
}

export function scoreAttempt(input: ScoreAttemptInput): ScoredAttempt {
  const { mission } = input;
  const outcome = runLab(mission, input.actions, input.seed ?? "default");
  const status: AttemptStatus = outcome.attemptStatus;
  if (status === "incomplete") return { status, result: null, outcome };

  const m = getMission(mission);
  const f = outcome.facts;
  const calc = evalCalcRows(mission, input.calc);
  const rows: Record<string, RowEval> = { ...calc.rows };
  const ownCalc = calc.ownCalc;
  const handRef = ownCalc ?? calc.referenceOwn; // ไม่มีค่าที่คำนวณ → เทียบกับค่าจริง (Q8)

  const vesselCodes = (): ErrorCode[] => (f.vesselChoice === "wrong-size" ? ["E-SIZE"] : f.vesselChoice === "ok" ? [] : ["E-VESSEL"]);

  if (mission === 1) {
    rows["s1.instrument"] = check(f.measuringInstrumentOk, "E-BEAKER");
    rows["s1.reason"] = check(f.reasonId === STAGE1_CORRECT_REASON_ID, "C-REASON");
    const dev = f.measuredVolumeMl === null ? Number.POSITIVE_INFINITY : Math.abs(f.measuredVolumeMl - m.accuracyTarget.value);
    rows["s1.read"] = handRow(dev, TOLERANCE.readMl, "P-READ");
  } else if (mission === 2) {
    const vc = vesselCodes();
    rows["s2.vessel"] = vc.length === 0 ? pass() : fail(...vc);
    rows["s2.weigh"] = handRow(Math.abs(f.weighedTotalG - handRef), TOLERANCE.weighG, "P-WEIGH");
    rows["s2.dissolve"] = check(f.dissolvedBeforePour, "P-DISSOLVE");
    rows["s2.funnel"] = check(f.allPoursViaFunnel, "P-FUNNEL");
    rows["s2.rinseBeaker"] = check(f.rinsedBeaker, "P-RINSE-B");
    rows["s2.rinseRod"] = check(f.rinsedRod, "P-RINSE-R");
    rows["s2.swirl"] = check(f.swirlBeforeAdjust, "P-SWIRL");
    rows["s2.oneShot"] = check(f.stagedAdditions, "P-ONESHOT");
    rows["s2.meniscus"] = meniscusRow(f);
  } else {
    const p = mission === 3 ? "s3" : "s4";
    if (mission === 3) {
      // แถวเดียว 20 คะแนน: ปิเปตต์ + ขวด 100 mL ผิดอย่างใดอย่างหนึ่งได้ 0 ทั้งแถว บันทึกทุกรหัสที่พบ (Q5)
      const codes: ErrorCode[] = [];
      if (!f.measuringInstrumentOk) codes.push("E-BEAKER");
      codes.push(...vesselCodes());
      rows["s3.equipment"] = codes.length === 0 ? pass() : { fraction: 0, codes: sortUniqueCodes(codes) };
    } else {
      rows["s4.vessel"] = check(f.vesselChoice === "ok", "E-NO75");
      rows["s4.pipetteChoice"] = check(f.measuringInstrumentOk, "E-BEAKER");
      rows["s4.split"] = check(f.splitDone, "P-NOSPLIT");
    }
    rows[`${p}.pipette`] = handRow(Math.abs(f.transferredMl - handRef), TOLERANCE.pipetteMl, "P-PIPETTE");
    rows[`${p}.transfer`] = check(f.transferDirect, "P-TRANSFER");
    rows[`${p}.swirl`] = check(f.swirlBeforeAdjust, "P-SWIRL");
    rows[`${p}.oneShot`] = check(f.stagedAdditions, "P-ONESHOT");
    rows[`${p}.meniscus`] = meniscusRow(f);
  }

  // ── รวมตามตาราง (ทุกแถวในตารางต้องถูกประเมิน) ──
  const breakdown: ScoreRow[] = SCORE_TABLE[mission].map((def) => {
    const ev = rows[def.id];
    if (!ev) throw new Error(`ไม่มีตัวประเมินสำหรับแถวคะแนน ${def.id}`);
    return { id: def.id, part: def.part, maxPoints: def.points, awarded: def.points * ev.fraction, codes: ev.codes };
  });
  const sum = (part: ScoreRow["part"]) => breakdown.filter((r) => r.part === part).reduce((t, r) => t + r.awarded, 0);
  const errors = sortUniqueCodes(breakdown.flatMap((r) => r.codes)).map(toErrorRecord);

  // ── ความแม่นยำ ──
  let accuracy: number | null = null;
  if (status === "completed") {
    if (mission === 1) accuracy = f.measuredVolumeMl === null ? ACCURACY_MIN_PCT : accuracyPct(f.measuredVolumeMl, m.accuracyTarget.value);
    else accuracy = outcome.concentrationMolL === null ? ACCURACY_MIN_PCT : accuracyPct(outcome.concentrationMolL, m.accuracyTarget.value);
  }

  const measuredValue = mission === 1 ? f.measuredVolumeMl : mission === 2 ? f.weighedTotalG : f.transferredMl;

  const result: AttemptResult = {
    cognitive: sum("cognitive"),
    procedural: sum("procedural"),
    accuracyPct: accuracy,
    errors,
    concentrationMolL: outcome.concentrationMolL,
    finalVolumeMl: outcome.finalVolumeMl,
    soluteMol: outcome.soluteMol,
    ownCalcValue: mission === 1 ? null : ownCalc,
    measuredValue,
    breakdown,
  };
  return { status, result, outcome };
}

/** ค่าเฉลยแบบไม่ปัดของค่าที่ต้องชั่ง/ตวงในแต่ละด่าน (ใช้ในเฉลยและทดสอบ) */
export function exactTargetOwnValue(mission: MissionId): number | null {
  const steps = getMissionKey(mission).calcSteps;
  return steps.length ? steps[steps.length - 1].exact : null;
}

/** chain → ผลคูณ ย่อสำหรับ UI ที่ต้องการค่าตั้งต้นของคำตอบ */
export function defaultAnswerFromChain(chain: unknown): number | null {
  return chainProduct(sanitizeChain(chain));
}
