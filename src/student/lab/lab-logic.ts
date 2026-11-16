/**
 * ตรรกะบริสุทธิ์ของโต๊ะแล็บ (ใช้ร่วมด่าน 2-4): สถานะหน้าจอที่ต้องกู้คืนหลังรีเฟรช, รายการการกระทำของแต่ละอุปกรณ์,
 * การแปลง "ความตั้งใจของผู้เล่น" เป็น LabAction ของ core, ค่าท้องน้ำ/เครื่องชั่ง — ไม่มีสูตรคะแนน (ให้ core `scoreAttempt` ตัดสิน)
 */
import { CORRECT_VESSEL, STAGE4_SPLIT_VOLUME_ML, markOf } from "@/core";
import type { LabAction, LabState, MissionId } from "@/core";
import { NECK_PX_PER_ML } from "./svg-kit";

export type ObjKey = "jar" | "funnel" | "flask" | "wash" | "scale" | "rod" | "beaker" | "pipette" | "dropper" | "reagent";
export type BenchView = "bench" | "weigh" | "drip" | "pipette";

/** สถานะหน้าจอแล็บที่เก็บใน attempt.ui.bench (ไม่ใช่ข้อมูลวิจัย) */
export interface BenchUi {
  view: BenchView;
  selected: ObjKey | null;
  /** กรวยค้างอยู่บนขวด (ด่าน 2) */
  funnelOn: boolean;
  /** ค่าบนจอเครื่องชั่ง (มิลลิกรัม เก็บเป็นจำนวนเต็มกันเลขลอยตัว) ยังไม่ถูกบันทึกเป็นการกระทำ */
  massMg: number;
  /** ปริมาตรที่ตั้งบนปิเปตต์ (mL) ยังไม่ยืนยัน */
  pipMl: number | null;
  /** แผ่นเลือกปริมาตรน้ำกลั่นเปิดอยู่ */
  waterOpen: boolean;
  /** ข้อความแจ้งสั้น ๆ หลังการกระทำล่าสุด */
  note: string | null;
}

export const DEFAULT_BENCH_UI: BenchUi = { view: "bench", selected: null, funnelOn: false, massMg: 0, pipMl: null, waterOpen: false, note: null };

const OBJ_KEYS: readonly string[] = ["jar", "funnel", "flask", "wash", "scale", "rod", "beaker", "pipette", "dropper", "reagent"];
const VIEWS: readonly string[] = ["bench", "weigh", "drip", "pipette"];

export function readBenchUi(raw: unknown): BenchUi {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_BENCH_UI };
  const o = raw as Record<string, unknown>;
  const mg = typeof o.massMg === "number" && Number.isFinite(o.massMg) ? Math.max(0, Math.min(MAX_MASS_MG, Math.round(o.massMg))) : 0;
  return {
    view: typeof o.view === "string" && VIEWS.includes(o.view) ? (o.view as BenchView) : "bench",
    selected: typeof o.selected === "string" && OBJ_KEYS.includes(o.selected) ? (o.selected as ObjKey) : null,
    funnelOn: o.funnelOn === true,
    massMg: mg,
    pipMl: typeof o.pipMl === "number" && Number.isFinite(o.pipMl) ? o.pipMl : null,
    waterOpen: o.waterOpen === true,
    note: typeof o.note === "string" ? o.note : null,
  };
}

// ───────── เครื่องชั่ง ─────────
export const MAX_MASS_MG = 999_999;

/** ปรับค่าบนจอเครื่องชั่ง (ไม่ติดลบ ไม่เกินพิกัด) */
export function stepMass(massMg: number, deltaMg: number): number {
  return Math.max(0, Math.min(MAX_MASS_MG, Math.round(massMg + deltaMg)));
}

/** ข้อความบนจอเครื่องชั่ง ทศนิยม 3 ตำแหน่ง */
export function fmtMass(massMg: number): string {
  return (massMg / 1000).toFixed(3);
}

/** กดค้าง: 12 ติ๊กแรกเพิ่มทีละ 0.01 g หลังจากนั้นทีละ 0.05 g (ตามแบบ; ติ๊กละ 70 ms) */
export function holdStepMg(tick: number): number {
  return tick > 12 ? 50 : 10;
}

// ───────── ปิเปตต์ (ภาพขยาย) ─────────
export const PIP_MIN_DELTA = -1.3;
export const PIP_MAX_DELTA = 1.4;
export const PIP_START_DELTA = -0.38;

/** ปรับปริมาตรที่ตั้งบนปิเปตต์ (mL) ปัดละเอียด 0.001 ภายในช่วงที่เห็นบนภาพ (base + [-1.3, +1.4]) */
export function stepPip(pipMl: number, delta: number, base: number): number {
  const d = Math.max(PIP_MIN_DELTA, Math.min(PIP_MAX_DELTA, Math.round((pipMl + delta - base) * 1000) / 1000));
  return Math.round((base + d) * 1000) / 1000;
}

export const startPip = (base: number): number => Math.round((base + PIP_START_DELTA) * 1000) / 1000;

// ───────── หยดปรับท้องน้ำ ─────────
export interface DripView {
  /** ระดับของเหลว − ขีด (mL) ลบ = ต่ำกว่าขีด */
  deltaMl: number;
  over: boolean;
  /** ค่า translateY (px) ของท้องน้ำเทียบขีด: ลบ = ต่ำกว่าขีด → ค่าบวก (ลงล่าง) จำกัดไม่ให้หลุดฉากมาก */
  lvlPx: number;
}

export function dripView(lab: LabState): DripView {
  const deltaMl = Math.round((lab.flask.levelMl - markOf(lab)) * 1e6) / 1e6;
  const over = lab.status === "redo-required" || lab.overfilled;
  const lvlPx = Math.max(-200, Math.min(340, -deltaMl * NECK_PX_PER_ML));
  return { deltaMl, over, lvlPx };
}

// ───────── ความตั้งใจ → LabAction ─────────
const ensureVessel = (lab: LabState): LabAction[] => (lab.vessel === null ? [{ type: "select-vessel", vessel: CORRECT_VESSEL }] : []);

export type Intent =
  | { kind: "commit-weigh"; massMg: number }
  | { kind: "dissolve" }
  | { kind: "pour"; funnelOn: boolean }
  | { kind: "rinse"; target: "beaker" | "rod" }
  | { kind: "swirl" }
  | { kind: "add-water"; ml: number }
  | { kind: "drops"; n: number }
  | { kind: "pipette-transfer"; ml: number }
  | { kind: "pipette-idle" }
  /** ด่าน 4: แบ่งใช้ 75 mL (ปุ่มเดียว ไม่ให้เลือกอุปกรณ์ที่แบ่ง ตาม SCORING ข้อ 5) */
  | { kind: "split" };

/**
 * การกระทำที่ต้องบันทึก: ขวดกำหนดปริมาตร 100 mL มีใบเดียวบนโต๊ะ — ถ้ายังไม่ได้เลือกภาชนะ การใช้ขวดครั้งแรกบันทึก select-vessel ก่อน
 * (OPEN-QUESTIONS Q25) ทุกการกระทำถูกส่งให้ core แม้ทำแล้วไม่มีผล (core บันทึกเป็น ignored ไม่ห้าม)
 */
export function actionsFor(lab: LabState, intent: Intent): LabAction[] {
  switch (intent.kind) {
    case "commit-weigh":
      return intent.massMg > 0 ? [{ type: "weigh", massG: intent.massMg / 1000 }] : [];
    case "dissolve":
      return [{ type: "dissolve" }];
    case "pour":
      return [...ensureVessel(lab), { type: "pour", via: intent.funnelOn ? "funnel" : "direct" }];
    case "rinse":
      return [...ensureVessel(lab), { type: "rinse", target: intent.target }];
    case "swirl":
      return [...ensureVessel(lab), { type: "swirl" }];
    case "add-water":
      return [...ensureVessel(lab), { type: "add-water", volumeMl: intent.ml }];
    case "drops":
      return [...ensureVessel(lab), { type: "dropper", drops: intent.n }];
    case "pipette-transfer":
      return [...ensureVessel(lab), { type: "measure-liquid", with: "pipette", volumeMl: intent.ml, into: "flask" }];
    case "pipette-idle":
      // "ดูดออกด้วยปิเปตต์" ไม่มีการกระทำตรงกันใน core: ด่าน 2 ส่ง measure-liquid ที่ core ปัดทิ้งเป็น not-applicable,
      // ด่าน 3-4 ต้องไม่เติมสารลงขวด (measure-liquid ปริมาตรจริงจะเติมสารเข้มข้นเข้าขวด) → ส่งปริมาตร 0 ที่ core ปัดทิ้งเป็น invalid-value
      return [{ type: "measure-liquid", with: "pipette", volumeMl: lab.mission === 2 ? 1 : 0 }];
    case "split":
      return [{ type: "split-off", volumeMl: STAGE4_SPLIT_VOLUME_ML }];
  }
}

/** ชื่อภาชนะสุดท้ายบนแผ่นการกระทำ: แผนด่าน 4 ที่เลือกบีกเกอร์ทำให้ภาชนะนี้เป็นบีกเกอร์ขีด 75 mL (ดู mission4.ts) */
export function vesselTitle(lab: LabState): string {
  return lab.vessel === "beaker" ? `บีกเกอร์ ขีด ${markOf(lab)} mL` : "ขวดกำหนดปริมาตร 100 mL";
}

/** ข้อความหน้าปิเปตต์ของด่าน 3-4 (ตามแบบ student/05 สถานะ 4 และ student/06 สถานะ 5) */
export function pipetteCopy(mission: 3 | 4, base: number, vessel: LabState["vessel"]) {
  return {
    heading: mission === 3 ? "ปิเปตต์ ดูดสารละลาย NaCl" : "ปิเปตต์ ดูดสารละลาย KMnO4",
    markLabel: `ขีด ${Number(base.toFixed(2))} mL<br>ที่เธอคำนวณ`,
    small: "ปิเปตต์แบบใช้ตวง 10 mL",
    confirmLabel: vessel === "beaker" ? "ปล่อยสารลงบีกเกอร์" : "ปล่อยสารลงขวดกำหนดปริมาตร",
  };
}

/** ปริมาตรน้ำกลั่นที่เติมได้ต่อการแตะ (mL) */
export const WATER_STEPS_ML: readonly number[] = [1, 5, 10, 25];

// ───────── รายการการกระทำของแต่ละอุปกรณ์ ─────────
export type SheetAct =
  | { id: string; label: string; intent: Intent; note?: string; after?: Partial<BenchUi> }
  | { id: string; label: string; ui: Partial<BenchUi> }
  | { id: string; label: string; discard: true };

const th = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, "th");

export const OBJECT_NAMES: Record<ObjKey, string> = {
  jar: "NaCl ผลึก",
  funnel: "กรวยกรอง",
  flask: "ขวดกำหนดปริมาตร",
  wash: "ขวดน้ำกลั่น",
  scale: "เครื่องชั่ง",
  rod: "แท่งแก้วคน",
  beaker: "บีกเกอร์",
  pipette: "ปิเปตต์",
  dropper: "หลอดหยด",
  reagent: "ขวดสารละลาย",
};

/** รายชื่อบนโต๊ะเรียงตามตัวอักษร (ตามแบบ: ด่าน 3-4 ใช้ชื่อสารละลายแทนผลึก) */
export function alphaItems(mission: 2 | 3 | 4): Array<{ key: ObjKey; label: string }> {
  const jarLabel = mission === 2 ? "NaCl ผลึก" : mission === 3 ? "สารละลาย NaCl" : "สารละลาย KMnO4";
  const items: Array<{ key: ObjKey; label: string }> = [
    { key: mission === 2 ? "jar" : "reagent", label: jarLabel },
    { key: "funnel", label: "กรวยกรอง" },
    { key: "flask", label: "ขวดกำหนดปริมาตร" },
    { key: "wash", label: "ขวดน้ำกลั่น" },
    { key: "scale", label: "เครื่องชั่ง" },
    { key: "rod", label: "แท่งแก้วคน" },
    { key: "beaker", label: "บีกเกอร์" },
    { key: "pipette", label: "ปิเปตต์" },
    { key: "dropper", label: "หลอดหยด" },
  ];
  return mission === 2 ? items : items.sort(th);
}

/** แผ่นการกระทำของอุปกรณ์ที่แตะ — เรียงตามตัวอักษร ไม่ใช่ลำดับที่ต้องทำ มีทั้งตัวที่ไม่เหมาะ (ระบบไม่ห้าม) */
export function sheetActs(mission: 2 | 3 | 4, obj: ObjKey): SheetAct[] {
  const acts: SheetAct[] = [];
  switch (obj) {
    case "flask":
      acts.push(
        { id: "flask-pip", label: "ดูดออกด้วยปิเปตต์", intent: { kind: "pipette-idle" }, note: "ไม่มีผลกับสารละลายในด่านนี้" },
        { id: "flask-water", label: "เติมน้ำกลั่น", ui: { waterOpen: true } },
        { id: "flask-dump", label: "เทสารละลายทิ้ง", discard: true },
        { id: "flask-swirl", label: "หมุนวนขวด", intent: { kind: "swirl" } },
        { id: "flask-drip", label: "หยดด้วยหลอดหยด", ui: { view: "drip", selected: null } },
      );
      if (mission === 2) acts.push({ id: "flask-unfunnel", label: "ถอดกรวยออก", ui: { funnelOn: false } });
      if (mission === 4) acts.push({ id: "flask-split", label: `แบ่งใช้ ${STAGE4_SPLIT_VOLUME_ML} mL`, intent: { kind: "split" }, after: { selected: null } });
      break;
    case "funnel":
      acts.push({ id: "funnel-on", label: "วางกรวยบนขวดกำหนดปริมาตร", ui: { funnelOn: true, selected: null } });
      break;
    case "beaker":
      if (mission === 2) {
        acts.push(
          { id: "bk-rinse", label: "ชะบีกเกอร์ด้วยน้ำกลั่น", intent: { kind: "rinse", target: "beaker" } },
          { id: "bk-dissolve", label: "เติมน้ำกลั่นแล้วคนให้ละลาย", intent: { kind: "dissolve" } },
          { id: "bk-pour", label: "เทลงขวดกำหนดปริมาตร", intent: { kind: "pour", funnelOn: false } },
          { id: "bk-weigh", label: "ไปที่เครื่องชั่ง", ui: { view: "weigh", selected: null } },
        );
      } else {
        acts.push({ id: "bk-pour", label: "เทลงขวดกำหนดปริมาตร", intent: { kind: "pour", funnelOn: false } }, { id: "bk-rinse", label: "ชะบีกเกอร์ด้วยน้ำกลั่น", intent: { kind: "rinse", target: "beaker" } });
      }
      break;
    case "rod":
      acts.push({ id: "rod-rinse", label: "ชะแท่งแก้วลงขวด", intent: { kind: "rinse", target: "rod" } });
      if (mission === 2) acts.push({ id: "rod-stir", label: "คนสารในบีกเกอร์ให้ละลาย", intent: { kind: "dissolve" } });
      break;
    case "wash":
      acts.push({ id: "wash-add", label: "เติมน้ำกลั่นลงขวดกำหนดปริมาตร", ui: { waterOpen: true, selected: "flask" } });
      break;
    case "pipette":
    case "reagent":
      if (mission === 2) acts.push({ id: "pip-idle", label: "ดูดสารด้วยปิเปตต์", intent: { kind: "pipette-idle" }, note: "ไม่มีผลกับสารละลายในด่านนี้" });
      else acts.push({ id: "pip-take", label: "ดูดสารละลายด้วยปิเปตต์", ui: { view: "pipette", selected: null } });
      break;
    case "dropper":
      acts.push({ id: "drop-go", label: "หยดน้ำกลั่นลงขวดกำหนดปริมาตร", ui: { view: "drip", selected: null } });
      break;
    case "jar":
    case "scale":
      break;
  }
  return acts.sort(th);
}

/** แตะอุปกรณ์แล้วไปหน้านั้นเลย (ไม่มีแผ่นการกระทำ) */
export function objectTarget(mission: MissionId, obj: ObjKey): Partial<BenchUi> | null {
  if (mission === 2 && (obj === "scale" || obj === "jar")) return { view: "weigh", selected: null };
  if (mission !== 2 && obj === "scale") return { selected: obj };
  return null;
}
