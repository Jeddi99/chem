/**
 * ตัวช่วยสร้างสถานการณ์ทดสอบ (ไม่ใช่โค้ดผลิตภัณฑ์ และไม่ import vitest)
 * ใช้สร้างลำดับการกระทำ "ทำถูกทุกขั้น" ของแต่ละด่านพร้อมตัวแปรที่ปรับได้ทีละขั้น
 */
import { toErrorRecord } from "./error-codes";
import { gradeExam } from "./exam-key";
import type { ExamAnswer } from "./exam";
import { givenBlock, qty, ratioBlock } from "./factor-label";
import { MISSION_KEYS } from "./missions-key";
import { scoreAttempt } from "./scoring";
import { SCORE_TABLE } from "./scoring-config";
import type {
  Attempt,
  AttemptStatus,
  CalcSubmission,
  ErrorCode,
  FactorBlock,
  HintLevels,
  LabAction,
  MissionId,
  VesselId,
} from "./types";

const KMNO4 = "KMnO4";
const SOL = "sol";

// ───────── ผลคำนวณ ─────────
export function refChain(mission: 2 | 3 | 4, step = 0): FactorBlock[] {
  return MISSION_KEYS[mission].calcSteps[step].referenceChain.map((b) => structuredClone(b));
}

/** ด่าน 2: chain ถูกทุกบล็อก + คำตอบที่กรอก (ค่าเริ่มต้น 2.3) */
export function calc2(answer: number | null = 2.3, chain: FactorBlock[] = refChain(2)): CalcSubmission {
  return { steps: [{ chain, answer }] };
}

/** ด่าน 3/4: [โมล, ปริมาตร] ถูกทุกขั้น (ปรับคำตอบ/ chain ได้) */
export function calc34(
  mission: 3 | 4,
  opts: { moleAnswer?: number | null; volAnswer?: number | null; moleChain?: FactorBlock[]; volChain?: FactorBlock[] } = {},
): CalcSubmission {
  const ref = MISSION_KEYS[mission].calcSteps;
  const defMole = ref[0].exact;
  const defVol = mission === 3 ? 10 : 6;
  return {
    steps: [
      { chain: opts.moleChain ?? refChain(mission, 0), answer: opts.moleAnswer === undefined ? defMole : opts.moleAnswer },
      { chain: opts.volChain ?? refChain(mission, 1), answer: opts.volAnswer === undefined ? defVol : opts.volAnswer },
    ],
  };
}

/** ด่าน 4 คำนวณผิดจาก 75 mL (คู่มือ: ได้ 4.5 mL) */
export function calc4From75(): CalcSubmission {
  return {
    steps: [
      { chain: [ratioBlock(qty(0.003, "mol", KMNO4), qty(1000, "mL", SOL)), givenBlock(qty(75, "mL", SOL))], answer: 2.25e-4 },
      { chain: [givenBlock(qty(2.25e-4, "mol", KMNO4)), ratioBlock(qty(1000, "mL", SOL), qty(0.05, "mol", KMNO4))], answer: 4.5 },
    ],
  };
}

// ───────── ด่าน 1 ─────────
export function s1Actions(o: { with?: "pipette" | "beaker"; volume?: number; reason?: string | null; finish?: boolean } = {}): LabAction[] {
  const acts: LabAction[] = [];
  acts.push({ type: "measure-liquid", with: o.with ?? "pipette", volumeMl: o.volume ?? 10 });
  if (o.reason !== null) acts.push({ type: "select-reason", reasonId: o.reason ?? "fine-graduation" });
  if (o.finish !== false) acts.push({ type: "finish" });
  return acts;
}

// ───────── ด่าน 2 ─────────
export interface S2Opts {
  /** null = ไม่เลือกภาชนะ */
  vessel?: VesselId | null;
  mass?: number;
  dissolve?: boolean;
  funnel?: boolean;
  rinseBeaker?: boolean;
  rinseRod?: boolean;
  swirl?: boolean;
  /** true (ค่าเริ่มต้น) = เติมน้ำเป็นช่วงแล้วหยดช่วงท้าย */
  dropperLast?: boolean;
  /** ระดับสุดท้ายที่ต้องการ mL (ค่าเริ่มต้น 100) */
  finalLevel?: number;
  finish?: boolean;
}

/** ลำดับ "ทำถูกทุกขั้น" ของด่าน 2 โดยคำนวณปริมาณน้ำที่เติมให้ถึงระดับสุดท้ายที่ต้องการ */
export function s2Actions(o: S2Opts = {}): LabAction[] {
  const vessel = o.vessel === undefined ? "volumetric-100" : o.vessel;
  const dissolve = o.dissolve ?? true;
  const dropperLast = o.dropperLast ?? true;
  const finalLevel = o.finalLevel ?? 100;
  const base = (dissolve ? 30 : 0) + (o.rinseBeaker ?? true ? 10 : 0) + (o.rinseRod ?? true ? 10 : 0);
  const dropMl = dropperLast ? 5 : 0;
  const bulk = Math.round((finalLevel - base - dropMl) * 1e6) / 1e6;
  const acts: LabAction[] = [];
  if (vessel) acts.push({ type: "select-vessel", vessel });
  acts.push({ type: "weigh", massG: o.mass ?? 2.338 });
  if (dissolve) acts.push({ type: "dissolve" });
  acts.push({ type: "pour", via: (o.funnel ?? true) ? "funnel" : "direct" });
  if (o.rinseBeaker ?? true) acts.push({ type: "rinse", target: "beaker" });
  if (o.rinseRod ?? true) acts.push({ type: "rinse", target: "rod" });
  if (o.swirl ?? true) acts.push({ type: "swirl" });
  if (bulk > 0) acts.push({ type: "add-water", volumeMl: bulk });
  if (dropperLast) acts.push({ type: "dropper", drops: 100 });
  if (o.finish !== false) acts.push({ type: "finish" });
  return acts;
}

// ───────── ด่าน 3/4 ─────────
export interface DilOpts {
  vessel?: VesselId | null;
  with?: "pipette" | "beaker";
  volume?: number;
  /** ปล่อยลงขวดโดยตรง (ค่าเริ่มต้น true) false = ปล่อยลงบีกเกอร์ก่อนแล้วเท */
  direct?: boolean;
  swirl?: boolean;
  dropperLast?: boolean;
  finalLevel?: number;
  split?: boolean; // ด่าน 4 เท่านั้น (ค่าเริ่มต้น true)
  finish?: boolean;
}

export function dilActions(mission: 3 | 4, o: DilOpts = {}): LabAction[] {
  const vessel = o.vessel === undefined ? "volumetric-100" : o.vessel;
  const volume = o.volume ?? (mission === 3 ? 10 : 6);
  const finalLevel = o.finalLevel ?? 100;
  const dropperLast = o.dropperLast ?? true;
  const dropMl = dropperLast ? 10 : 0;
  const bulk = Math.round((finalLevel - volume - dropMl) * 1e6) / 1e6;
  const acts: LabAction[] = [];
  if (vessel) acts.push({ type: "select-vessel", vessel });
  if (o.direct ?? true) {
    acts.push({ type: "measure-liquid", with: o.with ?? "pipette", volumeMl: volume, into: "flask" });
  } else {
    acts.push({ type: "measure-liquid", with: o.with ?? "pipette", volumeMl: volume, into: "beaker" });
    acts.push({ type: "pour", via: "funnel" });
  }
  if (o.swirl ?? true) acts.push({ type: "swirl" });
  if (bulk > 0) acts.push({ type: "add-water", volumeMl: bulk });
  if (dropperLast) acts.push({ type: "dropper", drops: 200 });
  if (mission === 4 && (o.split ?? true)) acts.push({ type: "split-off", volumeMl: 75 });
  if (o.finish !== false) acts.push({ type: "finish" });
  return acts;
}

// ───────── สร้าง Attempt จำลอง (ไม่ผ่านตัวจำลองแล็บ) สำหรับทดสอบอันดับ/สรุป/Excel ─────────
export interface FakeAttemptOpts {
  classroom?: string;
  no: number; // เลขที่
  mission: MissionId;
  attemptNo?: number;
  accuracy?: number | null;
  durationSec?: number | null;
  status?: AttemptStatus;
  cognitive?: number;
  procedural?: number;
  codes?: ErrorCode[];
  ownCalcValue?: number | null;
  measuredValue?: number | null;
  concentrationMolL?: number | null;
  /** ระดับคำใบ้รายข้อ ณ ครั้งที่ทำนี้ (7d) */
  hintLevels?: HintLevels;
}

let fakeSeq = 0;
export function fakeAttempt(o: FakeAttemptOpts): Attempt {
  const status = o.status ?? "completed";
  const accuracy = o.accuracy === undefined ? (status === "completed" ? 90 : null) : o.accuracy;
  const hasResult = status !== "incomplete";
  fakeSeq += 1;
  return {
    id: `a${fakeSeq}`,
    roomId: "room1",
    player: { classroom: o.classroom ?? "ม.4/2", studentNumber: o.no },
    mission: o.mission,
    attemptNo: o.attemptNo ?? 1,
    seed: `seed${fakeSeq}`,
    calc: null,
    actions: [],
    startedAtMs: 1_000_000,
    endedAtMs: o.durationSec == null ? null : 1_000_000 + o.durationSec * 1000,
    durationSec: o.durationSec === undefined ? 100 : o.durationSec,
    status,
    result: hasResult
      ? {
          cognitive: o.cognitive ?? 80,
          procedural: o.procedural ?? 70,
          accuracyPct: accuracy,
          errors: (o.codes ?? []).map(toErrorRecord),
          concentrationMolL: o.concentrationMolL === undefined ? (accuracy === null ? null : 0.4) : o.concentrationMolL,
          finalVolumeMl: 100,
          soluteMol: 0.04,
          ownCalcValue: o.ownCalcValue === undefined ? 2.3 : o.ownCalcValue,
          measuredValue: o.measuredValue === undefined ? 2.338 : o.measuredValue,
          // ข้อที่มีรหัสใน codes = ได้ 0 ที่เหลือเต็ม (ใช้ทดสอบ 3 กลุ่มของหน้าครู; ค่า cognitive/procedural ข้างบนไม่ผูกกับ breakdown)
          breakdown: SCORE_TABLE[o.mission].map((def) => ({
            id: def.id,
            part: def.part,
            maxPoints: def.points,
            awarded: (o.codes ?? []).some((c) => def.codes.includes(c)) ? 0 : def.points,
            codes: def.codes,
          })),
        }
      : null,
    ...(o.hintLevels ? { hintLevels: o.hintLevels } : {}),
  };
}

// ───────── ผ่านตัวให้คะแนนจริง (ใช้ทดสอบคำใบ้/อันดับที่ต้องมี breakdown รายข้อ) ─────────
/** ลำดับ "ทำถูกทุกขั้น" ของแต่ละด่านที่ได้ Cognitive และ Procedural เต็ม 100 ทั้งคู่ (ยังไม่ต่อ action finish จาก prefix ได้ด้วย finish:false) */
export function perfectRun(mission: MissionId, o: { finish?: boolean } = {}): { calc: CalcSubmission | null; actions: LabAction[] } {
  const finish = o.finish;
  if (mission === 1) return { calc: null, actions: s1Actions({ finish }) };
  if (mission === 2) return { calc: calc2(2.3), actions: s2Actions({ mass: 2.338, finish }) };
  return { calc: calc34(mission), actions: dilActions(mission, { finish }) };
}

export interface RealAttemptOpts {
  classroom?: string;
  no: number;
  mission: MissionId;
  attemptNo?: number;
  calc?: CalcSubmission | null;
  actions?: LabAction[];
  durationSec?: number | null;
  hintLevels?: Attempt["hintLevels"];
  seed?: string;
}

/** สร้าง Attempt จากการกระทำจริงผ่าน scoreAttempt (ค่าเริ่มต้น = ทำถูกทุกขั้น) */
export function realAttempt(o: RealAttemptOpts): Attempt {
  const run = perfectRun(o.mission);
  const calc = o.calc === undefined ? run.calc : o.calc;
  const actions = o.actions ?? run.actions;
  const seed = o.seed ?? "t";
  const scored = scoreAttempt({ mission: o.mission, calc, actions, seed });
  fakeSeq += 1;
  const durationSec = o.durationSec === undefined ? 100 : o.durationSec;
  return {
    id: `r${fakeSeq}`,
    roomId: "room1",
    player: { classroom: o.classroom ?? "ม.4/2", studentNumber: o.no },
    mission: o.mission,
    attemptNo: o.attemptNo ?? 1,
    seed,
    calc,
    actions,
    startedAtMs: 1_000_000,
    endedAtMs: durationSec === null ? null : 1_000_000 + durationSec * 1000,
    durationSec,
    status: scored.status,
    result: scored.result,
    ...(o.hintLevels ? { hintLevels: o.hintLevels } : {}),
  };
}

/** เทสต์เท่านั้น: เติมคะแนนสอบที่ตรวจแล้ว (ผู้ตรวจ = เซิร์ฟเวอร์/mock — core สาธารณะไม่มีเฉลยจึงให้ excel-rows รับคะแนนมาแทนการตรวจเอง) */
export function graded<T extends { answers: ExamAnswer[] }>(exams: readonly T[]): Array<T & { score: number }> {
  return exams.map((e) => ({ ...e, score: gradeExam(e.answers).score }));
}
