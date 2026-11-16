/**
 * ตัวจำลองแล็บ (state machine ต่อด่าน)
 * - รับการกระทำลำดับใดก็ได้ ไม่บังคับลำดับ (ADR 0002) การกระทำที่ทำอะไรไม่ได้ในสถานะนั้นถูกบันทึกใน `ignored` ไม่โยน exception
 * - คืน: ปริมาณตัวละลายที่ถึงขวด ปริมาตรสุดท้าย ความเข้มข้นที่ได้ สถานะเกินขีดต้องทำใหม่ (P-OVER)
 * - ไม่ให้คะแนนเอง: ส่ง "ข้อเท็จจริง" (facts) ให้ scoring.ts ตัดสินตามตาราง SCORING.md
 * - ค่าตัวละลายที่หายมาจาก scoring-config.ts (SCORING.md ข้อ 3)
 * - ฟังก์ชันทุกตัวเป็น pure: applyAction คืน state ใหม่ ไม่แก้ state เดิม
 */
import { CORRECT_VESSEL, VESSELS, getMission } from "./missions";
import { createRng } from "./rng";
import { ASSUMPTION, BEAKER_NOISE, SOLUTE_LOSS, STAGE4_SPLIT_VOLUME_ML, TOLERANCE } from "./scoring-config";
import type { InstrumentId, LabAction, LabActionType, MissionId, VesselId } from "./types";
import { MISSION_IDS } from "./types";

export type LabStatus = "in-progress" | "finished" | "redo-required";

export type IgnoredReason =
  | "unknown-action"
  | "not-applicable"
  | "invalid-value"
  | "no-vessel"
  | "vessel-locked"
  | "nothing-to-dissolve"
  | "beaker-empty"
  | "nothing-to-swirl"
  | "not-ready-to-split"
  | "attempt-closed"
  | "attempt-void"
  | "already-split";

interface PourEvent {
  soluteG: number;
  dissolved: boolean;
  viaFunnel: boolean;
}
interface TransferEvent {
  with: InstrumentId;
  intendedMl: number;
  actualMl: number;
  into: "flask" | "beaker";
}
interface VolumeAddEvent {
  index: number;
  kind: "add-water" | "dropper";
  ml: number;
  soluteInFlask: boolean;
}

export interface LabState {
  mission: MissionId;
  seed: string;
  status: LabStatus;
  /** จำนวนการกระทำที่ส่งเข้ามาแล้ว (รวมที่ถูก ignore) */
  actionCount: number;
  /** ความคลาดเคลื่อนสัมพัทธ์ของบีกเกอร์ที่สุ่มด้วย seed (±5-10%) — measure = ตวงด้วยบีกเกอร์, vessel = ใช้บีกเกอร์เป็นภาชนะสุดท้าย */
  noise: { measure: number; vessel: number };
  reasonId: string | null;
  measured: { with: InstrumentId; intendedMl: number; actualMl: number } | null;
  vessel: VesselId | null;
  /** ภาชนะสุดท้าย: level = ระดับของเหลวตามที่ผู้เล่นเห็น (nominal) mL, soluteMolGross = ตัวละลายที่ใส่ลงไปก่อนหักส่วนที่หาย */
  flask: { levelMl: number; soluteMolGross: number };
  beaker: { soluteG: number; stockMol: number; liquidMl: number; dissolved: boolean };
  weighedTotalG: number;
  everDissolved: boolean;
  pours: PourEvent[];
  /** จำนวนครั้งที่เทของจากบีกเกอร์ลงขวดที่มีของ (ใช้ตัดสินว่าการชะมีผล) */
  pourCount: number;
  rinsedBeaker: boolean;
  rinsedRod: boolean;
  /** index ของ swirl ที่มีผล (ขณะนั้นมีตัวละลายในขวดแล้ว) */
  swirlIndexes: number[];
  volumeAdds: VolumeAddEvent[];
  transfers: TransferEvent[];
  split: { volumeMl: number } | null;
  overfilled: boolean;
  ignored: Array<{ index: number; type: string; reason: IgnoredReason }>;
}

/** การกระทำที่แต่ละด่านรับ — นอกนั้นถูก ignore ด้วยเหตุผล not-applicable */
const APPLICABLE: Record<MissionId, ReadonlySet<LabActionType>> = {
  1: new Set<LabActionType>(["select-reason", "measure-liquid", "finish"]),
  2: new Set<LabActionType>(["select-vessel", "weigh", "dissolve", "pour", "rinse", "swirl", "add-water", "dropper", "finish"]),
  3: new Set<LabActionType>(["select-vessel", "measure-liquid", "pour", "rinse", "swirl", "add-water", "dropper", "finish"]),
  4: new Set<LabActionType>(["select-vessel", "measure-liquid", "pour", "rinse", "swirl", "add-water", "dropper", "split-off", "finish"]),
};

const KNOWN_ACTIONS: ReadonlySet<string> = new Set<LabActionType>([
  "select-reason",
  "select-vessel",
  "measure-liquid",
  "weigh",
  "dissolve",
  "pour",
  "rinse",
  "swirl",
  "add-water",
  "dropper",
  "split-off",
  "finish",
]);

const r6 = (x: number): number => {
  const f = Math.pow(10, ASSUMPTION.simulation.volumeRoundDigits);
  return Math.round(x * f) / f;
};
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= ASSUMPTION.simulation.maxInputValue;
const EPS = TOLERANCE.floatEpsilon;

// ───────── สร้าง/ทำงาน ─────────
export function createLab(mission: MissionId, seed: string | number = "default"): LabState {
  const rng = createRng(`lab:${mission}:${seed}`);
  const draw = () => (rng() < 0.5 ? -1 : 1) * (BEAKER_NOISE.minFraction + rng() * (BEAKER_NOISE.maxFraction - BEAKER_NOISE.minFraction));
  // ลำดับการสุ่มคงที่ ไม่ขึ้นกับการกระทำ → เล่นซ้ำ attempt ด้วย seed เดิมได้ผลเดิม
  const measure = draw();
  const vessel = draw();
  return {
    mission,
    seed: String(seed),
    status: "in-progress",
    actionCount: 0,
    noise: { measure, vessel },
    reasonId: null,
    measured: null,
    vessel: null,
    flask: { levelMl: 0, soluteMolGross: 0 },
    beaker: { soluteG: 0, stockMol: 0, liquidMl: 0, dissolved: false },
    weighedTotalG: 0,
    everDissolved: false,
    pours: [],
    pourCount: 0,
    rinsedBeaker: false,
    rinsedRod: false,
    swirlIndexes: [],
    volumeAdds: [],
    transfers: [],
    split: null,
    overfilled: false,
    ignored: [],
  };
}

/** ขีดบอกปริมาตรของภาชนะสุดท้ายที่ผู้เล่นเลือก (ยังไม่เลือก → ใช้ปริมาตรเป้าหมายของด่าน) */
export function markOf(state: LabState): number {
  const m = getMission(state.mission);
  if (state.vessel === "beaker") return m.beakerMarkMl;
  if (state.vessel) return VESSELS[state.vessel].capacityMl as number;
  return m.targetVolumeMl;
}

function checkOverfill(s: LabState): void {
  if (s.flask.levelMl - markOf(s) > TOLERANCE.meniscusMl.full + EPS) {
    s.overfilled = true;
    s.status = "redo-required";
  }
}

function addToFlask(s: LabState, ml: number): void {
  s.flask.levelMl = r6(s.flask.levelMl + ml);
  checkOverfill(s);
}

export function applyAction(prev: LabState, action: LabAction): LabState {
  const s = structuredClone(prev);
  const index = s.actionCount;
  s.actionCount += 1;
  const rawType = action && typeof action === "object" ? String((action as { type?: unknown }).type) : "invalid";
  const ignore = (reason: IgnoredReason): LabState => {
    s.ignored.push({ index, type: rawType, reason });
    return s;
  };

  if (s.status === "finished") return ignore("attempt-closed");
  if (s.status === "redo-required") return ignore("attempt-void");
  if (!action || typeof action !== "object" || !KNOWN_ACTIONS.has(rawType)) return ignore("unknown-action");
  const type = rawType as LabActionType;
  if (!APPLICABLE[s.mission].has(type)) return ignore("not-applicable");
  if (s.split && type !== "finish") return ignore("already-split");

  const mission = getMission(s.mission);
  const sim = ASSUMPTION.simulation;
  const a = action as Record<string, unknown>;

  switch (type) {
    case "select-reason": {
      if (typeof a.reasonId !== "string" || a.reasonId === "") return ignore("invalid-value");
      s.reasonId = a.reasonId;
      return s;
    }

    case "select-vessel": {
      const v = a.vessel;
      if (typeof v !== "string" || !Object.prototype.hasOwnProperty.call(VESSELS, v)) return ignore("invalid-value");
      // เลือกภาชนะใหม่ได้เฉพาะเมื่อภาชนะเดิมยังว่าง (ไม่ซ่อนผลของการเทของลงไปแล้ว)
      if (s.flask.levelMl > 0 || s.flask.soluteMolGross > 0) return ignore("vessel-locked");
      s.vessel = v as VesselId;
      return s;
    }

    case "measure-liquid": {
      const instrument = a.with;
      const volume = a.volumeMl;
      if ((instrument !== "pipette" && instrument !== "beaker") || !isNum(volume) || volume <= 0) return ignore("invalid-value");
      const actual = r6(instrument === "beaker" ? volume * (1 + s.noise.measure) : volume);
      if (s.mission === 1) {
        s.measured = { with: instrument, intendedMl: volume, actualMl: actual };
        return s;
      }
      const into = a.into === "beaker" ? "beaker" : "flask";
      const stockMol = (actual * (mission.stockConcentrationMolL as number)) / 1000;
      if (into === "flask") {
        if (!s.vessel) return ignore("no-vessel");
        s.transfers.push({ with: instrument, intendedMl: volume, actualMl: actual, into });
        s.flask.soluteMolGross += stockMol;
        addToFlask(s, actual);
      } else {
        s.transfers.push({ with: instrument, intendedMl: volume, actualMl: actual, into });
        s.beaker.stockMol += stockMol;
        s.beaker.liquidMl = r6(s.beaker.liquidMl + actual);
      }
      return s;
    }

    case "weigh": {
      const mass = a.massG;
      if (!isNum(mass) || mass <= 0) return ignore("invalid-value");
      s.beaker.soluteG += mass;
      s.beaker.dissolved = false; // ผลึกใหม่ในบีกเกอร์ยังไม่ละลาย
      s.weighedTotalG += mass;
      return s;
    }

    case "dissolve": {
      if (s.beaker.soluteG <= 0) return ignore("nothing-to-dissolve");
      const water = a.waterMl === undefined ? sim.dissolveWaterMl : a.waterMl;
      if (!isNum(water) || water <= 0) return ignore("invalid-value");
      s.beaker.liquidMl = r6(s.beaker.liquidMl + water);
      s.beaker.dissolved = true;
      s.everDissolved = true;
      return s;
    }

    case "pour": {
      if (!s.vessel) return ignore("no-vessel");
      const hasContent = s.beaker.soluteG > 0 || s.beaker.stockMol > 0 || s.beaker.liquidMl > 0;
      if (!hasContent) return ignore("beaker-empty");
      const viaFunnel = a.via === "funnel";
      if (s.beaker.soluteG > 0) {
        s.pours.push({ soluteG: s.beaker.soluteG, dissolved: s.beaker.dissolved, viaFunnel });
        s.flask.soluteMolGross += s.beaker.soluteG / (mission.molarMassGPerMol as number);
      }
      s.flask.soluteMolGross += s.beaker.stockMol;
      const liquid = s.beaker.liquidMl;
      s.beaker = { soluteG: 0, stockMol: 0, liquidMl: 0, dissolved: false };
      s.pourCount += 1;
      addToFlask(s, liquid);
      return s;
    }

    case "rinse": {
      if (a.target !== "beaker" && a.target !== "rod") return ignore("invalid-value");
      if (!s.vessel) return ignore("no-vessel");
      const water = a.waterMl === undefined ? sim.rinseWaterMl : a.waterMl;
      if (!isNum(water) || water <= 0) return ignore("invalid-value");
      if (s.pourCount > 0) {
        // ชะหลังเทแล้ว = น้ำชะลงขวด และถือว่าชะแล้ว
        if (a.target === "beaker") s.rinsedBeaker = true;
        else s.rinsedRod = true;
        addToFlask(s, water);
      } else {
        // ชะก่อนเท: น้ำอยู่ในบีกเกอร์ ไม่นับว่าชะ (ยังไม่มีอะไรให้ชะลงขวด)
        s.beaker.liquidMl = r6(s.beaker.liquidMl + water);
      }
      return s;
    }

    case "swirl": {
      if (!s.vessel || s.flask.soluteMolGross <= 0) return ignore("nothing-to-swirl");
      s.swirlIndexes.push(index);
      return s;
    }

    case "add-water": {
      const ml = a.volumeMl;
      if (!isNum(ml) || ml <= 0) return ignore("invalid-value");
      if (!s.vessel) return ignore("no-vessel");
      s.volumeAdds.push({ index, kind: "add-water", ml, soluteInFlask: s.flask.soluteMolGross > 0 });
      addToFlask(s, ml);
      return s;
    }

    case "dropper": {
      const drops = a.drops;
      if (!isNum(drops) || Math.round(drops) < 1) return ignore("invalid-value");
      if (!s.vessel) return ignore("no-vessel");
      const ml = Math.round(drops) * sim.dropVolumeMl;
      s.volumeAdds.push({ index, kind: "dropper", ml, soluteInFlask: s.flask.soluteMolGross > 0 });
      addToFlask(s, ml);
      return s;
    }

    case "split-off": {
      const ml = a.volumeMl;
      if (!isNum(ml)) return ignore("invalid-value");
      if (Math.abs(ml - STAGE4_SPLIT_VOLUME_ML) > sim.splitToleranceMl) return ignore("invalid-value");
      // แบ่งใช้ได้หลังเตรียมเสร็จ: มีตัวละลายในขวด และท้องน้ำอยู่ในช่วงครึ่งคะแนนขึ้นไป (Q18)
      const prepared =
        s.vessel !== null &&
        s.flask.soluteMolGross > 0 &&
        s.flask.levelMl - markOf(s) >= -(TOLERANCE.meniscusMl.half + EPS);
      if (!prepared) return ignore("not-ready-to-split");
      s.split = { volumeMl: ml };
      return s;
    }

    case "finish": {
      s.status = "finished";
      return s;
    }
  }
}

// ───────── ผลลัพธ์ ─────────
export interface LabFacts {
  reasonId: string | null;
  /** ด่าน 1: ปริมาตรที่ตวงได้จริง mL (หลังความคลาดเคลื่อนบีกเกอร์) */
  measuredVolumeMl: number | null;
  /** ใช้ปิเปตต์ตวงทุกครั้ง (ด่าน 1: ครั้งที่ตวงล่าสุด; ด่าน 3-4: ทุกครั้ง และอย่างน้อย 1 ครั้ง) */
  measuringInstrumentOk: boolean;
  vesselChoice: "ok" | "beaker" | "wrong-size" | "none";
  weighedTotalG: number;
  /** ด่าน 3-4: ปริมาตรสารเข้มข้นที่ตวงจริงรวม mL */
  transferredMl: number;
  /** ด่าน 3-4: ปล่อยลงขวดโดยตรงทุกครั้ง และอย่างน้อย 1 ครั้ง */
  transferDirect: boolean;
  pourCount: number;
  /** ด่าน 2: เทหลังละลายแล้วทุกครั้ง (ถ้าไม่เคยเท = ดูจาก everDissolved) */
  dissolvedBeforePour: boolean;
  allPoursViaFunnel: boolean;
  rinsedBeaker: boolean;
  rinsedRod: boolean;
  /** มีการหมุนวนหลังตัวละลายอยู่ในขวดและก่อนการเติมน้ำ/หยดครั้งสุดท้าย */
  swirlBeforeAdjust: boolean;
  /** เติมน้ำเป็นช่วง (≥ 2 ครั้งหลังตัวละลายอยู่ในขวด) และครั้งสุดท้ายใช้หลอดหยด */
  stagedAdditions: boolean;
  /** ระดับของเหลว − ขีด (mL) ลบ = ต่ำกว่าขีด */
  levelDeviationMl: number;
  overfilled: boolean;
  splitDone: boolean;
}

export interface LabOutcome {
  status: LabStatus;
  /** completed = จบมีผล, redo = เกินขีดต้องทำใหม่, incomplete = ยังไม่ได้สั่งจบ */
  attemptStatus: "completed" | "redo" | "incomplete";
  /** ปริมาณตัวละลายที่ถึงขวดจริง (mol) หลังหักส่วนที่หาย — ด่าน 1 = null */
  soluteMol: number | null;
  /** ปริมาตรสุดท้ายจริง (mL) — ด่าน 1 = ปริมาตรที่ตวงได้ */
  finalVolumeMl: number | null;
  /** ความเข้มข้นที่ได้ mol/L — null เมื่อเกินขีด (คำนวณที่ถูกไม่ได้) หรือด่าน 1 หรือไม่มีปริมาตร */
  concentrationMolL: number | null;
  /** สัดส่วนตัวละลายที่หายรวมของด่าน 2 (0-1) */
  soluteLossFraction: number;
  facts: LabFacts;
  ignored: LabState["ignored"];
}

function soluteMolNet(s: LabState): { mol: number; lossFraction: number } {
  const m = getMission(s.mission);
  if (s.mission === 2) {
    const gross = s.pours.reduce((t, p) => t + p.soluteG, 0);
    if (gross <= 0) return { mol: 0, lossFraction: 0 };
    let loss = 0;
    for (const p of s.pours) {
      loss += p.soluteG * ((p.dissolved ? 0 : SOLUTE_LOSS.notDissolved) + (p.viaFunnel ? 0 : SOLUTE_LOSS.noFunnel));
    }
    loss += gross * ((s.rinsedBeaker ? 0 : SOLUTE_LOSS.noRinseBeaker) + (s.rinsedRod ? 0 : SOLUTE_LOSS.noRinseRod));
    const net = Math.max(0, gross - loss);
    return { mol: net / (m.molarMassGPerMol as number), lossFraction: 1 - net / gross };
  }
  return { mol: s.flask.soluteMolGross, lossFraction: 0 };
}

export function labOutcome(s: LabState): LabOutcome {
  const attemptStatus = s.status === "finished" ? "completed" : s.status === "redo-required" ? "redo" : "incomplete";

  // ── ข้อเท็จจริง ──
  const lastAdd = s.volumeAdds.length ? s.volumeAdds[s.volumeAdds.length - 1] : null;
  const addsAfterSolute = s.volumeAdds.filter((v) => v.soluteInFlask);
  const swirlBeforeAdjust = s.swirlIndexes.some((i) => (lastAdd ? i < lastAdd.index : true));
  const stagedAdditions =
    lastAdd !== null && lastAdd.kind === "dropper" && addsAfterSolute.length >= ASSUMPTION.minAdditionsForStaged;

  let measuringInstrumentOk: boolean;
  if (s.mission === 1) measuringInstrumentOk = s.measured?.with === "pipette";
  else measuringInstrumentOk = s.transfers.length > 0 && s.transfers.every((t) => t.with === "pipette");

  const vesselChoice: LabFacts["vesselChoice"] =
    s.vessel === null ? "none" : s.vessel === CORRECT_VESSEL ? "ok" : s.vessel === "beaker" ? "beaker" : "wrong-size";

  const facts: LabFacts = {
    reasonId: s.reasonId,
    measuredVolumeMl: s.measured ? s.measured.actualMl : null,
    measuringInstrumentOk,
    vesselChoice,
    weighedTotalG: r6(s.weighedTotalG),
    transferredMl: r6(s.transfers.reduce((t, x) => t + x.actualMl, 0)),
    transferDirect: s.transfers.length > 0 && s.transfers.every((t) => t.into === "flask"),
    pourCount: s.pourCount,
    dissolvedBeforePour: s.pours.length > 0 ? s.pours.every((p) => p.dissolved) : s.everDissolved,
    allPoursViaFunnel: s.pours.length > 0 && s.pours.every((p) => p.viaFunnel),
    rinsedBeaker: s.rinsedBeaker,
    rinsedRod: s.rinsedRod,
    swirlBeforeAdjust,
    stagedAdditions,
    levelDeviationMl: r6(s.flask.levelMl - markOf(s)),
    overfilled: s.overfilled,
    splitDone: s.split !== null,
  };

  // ── ปริมาณทางกายภาพ ──
  if (s.mission === 1) {
    return {
      status: s.status,
      attemptStatus,
      soluteMol: null,
      finalVolumeMl: facts.measuredVolumeMl,
      concentrationMolL: null,
      soluteLossFraction: 0,
      facts,
      ignored: s.ignored,
    };
  }
  const { mol, lossFraction } = soluteMolNet(s);
  const trueVolume = r6(s.flask.levelMl * (s.vessel === "beaker" ? 1 + s.noise.vessel : 1));
  const conc = !s.overfilled && trueVolume > 0 ? mol / (trueVolume / 1000) : null;
  return {
    status: s.status,
    attemptStatus,
    soluteMol: mol,
    finalVolumeMl: trueVolume,
    concentrationMolL: conc,
    soluteLossFraction: lossFraction,
    facts,
    ignored: s.ignored,
  };
}

/** เล่นลำดับการกระทำทั้งชุดแล้วคืนผล (state สุดท้ายอยู่ใน `state`) — `actions` ที่ไม่ใช่ array ถือเป็นชุดว่าง */
export function runLab(
  mission: MissionId,
  actions: readonly LabAction[],
  seed: string | number = "default",
): LabOutcome & { state: LabState } {
  if (!MISSION_IDS.includes(mission)) throw new RangeError(`ด่านต้องเป็น 1-4 แต่ได้ ${String(mission)}`);
  let state = createLab(mission, seed);
  for (const act of Array.isArray(actions) ? actions : []) state = applyAction(state, act);
  return { ...labOutcome(state), state };
}
