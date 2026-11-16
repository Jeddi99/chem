/**
 * Molecular X-Ray (ส่วนเสริมที่ตัดออกได้ — design/r2-full/student/10-xray.html, SPEC ข้อ 5) — ตรรกะบริสุทธิ์
 *
 * หลักการ: จำนวนโมลตัวละลาย "คงที่" ปริมาตรเพิ่ม → ความเข้มข้นลด (M₁V₁ = M₂V₂) ภาพ 1 จุด = จำนวนโมลคงที่ต่อจุด (ภาพแทน ไม่ใช่โมเลกุลจริง)
 * ค่าทุกตัวมาจากสถานะแล็บจริงของผู้เล่น (เล่นการกระทำของครั้งที่ทำซ้ำจาก seed เดิมด้วย core `runLab`):
 *   - จำนวนโมลตัวละลาย = `soluteMol` ที่ถึงขวดจริง (ปริมาตรปิเปตต์จริง × ความเข้มข้นสารตั้งต้น)
 *   - ปริมาตรเริ่ม = สารเข้มข้นที่ตวงจริงรวม (`facts.transferredMl`) · ปริมาตรสุดท้าย = `finalVolumeMl` ของครั้งนั้น
 *   - จำนวนจุด = round(โมล ÷ โมลต่อจุด) ไม่ใช่ค่าตายตัว (ปิเปตต์ 10.02 mL → 16 จุด, 11.4 mL → 18 จุด)
 * ไม่ยุ่งกับคะแนน/ครั้งที่ทำ: ไฟล์นี้อ่านอย่างเดียว ไม่เรียก saveAttempt/recordAction
 */
import { STAGE4_SPLIT_VOLUME_ML, TOLERANCE, runLab } from "@/core";
import type { MissionId } from "@/core";
import type { StoredAttempt } from "@/store";
import { attemptsOf } from "../attempts";

export type XrayMission = 3 | 4;
export const XRAY_MISSIONS: readonly XrayMission[] = [3, 4];

export function isXrayMission(m: MissionId): m is XrayMission {
  return m === 3 || m === 4;
}

/** ค่าคงที่ของภาพต่อด่าน — มาจากแบบ (ด่าน 3: 1 จุด = 0.00025 mol, ด่าน 4: 1 จุด = 2.5 × 10⁻⁵ mol; seed วางจุดตรงภาพที่อนุมัติ) */
export const XRAY_CONFIG: Record<XrayMission, { perDotMol: number; dotPx: number; seed: number; unit: string; tab: string; accent: "" | "perm" }> = {
  3: { perDotMol: 0.00025, dotPx: 11, seed: 7, unit: "NaCl", tab: "ด่าน 3 NaCl", accent: "" },
  4: { perDotMol: 2.5e-5, dotPx: 10, seed: 11, unit: "KMnO4", tab: "ด่าน 4 KMnO4", accent: "perm" },
};

/** จำนวนจุดสูงสุดที่วาด — ถ้าโมลมากจนเกิน จะเพิ่มโมลต่อจุดเป็นจำนวนเท่า (ข้อความใต้ภาพบอกค่าที่ใช้จริง) */
export const MAX_DOTS = 48;
/** กล่องกว้าง 250 px ที่ 100 mL (พื้นที่โตตามปริมาตร) */
export const BOX_PX_AT_REF = 250;
export const BOX_REF_ML = 100;

export interface XrayModel {
  mission: XrayMission;
  attemptId: string;
  attemptNo: number;
  /** จำนวนโมลตัวละลายในขวดจริง (mol) */
  soluteMol: number;
  /** โมลต่อจุดที่ใช้จริง */
  perDotMol: number;
  dots: number;
  /** ปริมาตรสารละลายตอนมีเฉพาะสารเข้มข้น (mL) */
  vStartMl: number;
  /** ปริมาตรสุดท้ายของครั้งนั้น (mL) */
  vEndMl: number;
  /** ปริมาตรสุดท้ายอยู่ที่ขีด (ในช่วงผ่านเต็มคะแนน) */
  atMark: boolean;
  sliderMin: number;
  sliderMax: number;
  /** ด่าน 4: ปริมาตรส่วนที่แบ่งใช้ (mL) ด่าน 3 หรือปริมาตรสุดท้ายน้อยกว่านี้ = null */
  splitMl: number | null;
  /** ด่าน 4: จำนวนจุดในส่วนที่แบ่งใช้ (สัดส่วนเฉลี่ย) */
  inPart: number;
}

/** ปริมาตรบนแถบเลื่อน (จำนวนเต็ม mL) → ปริมาตรจริง: ปลายแถบ = ค่าจริงของแล็บ (10.02 → "10", 98.4 → "98.4") */
export function volumeAt(m: XrayModel, slider: number): number {
  if (slider >= m.sliderMax) return m.vEndMl;
  if (slider <= m.sliderMin) return m.vStartMl;
  return slider;
}

/** ความเข้มข้น mol/L ที่ปริมาตร v mL (จำนวนโมลคงที่) */
export function concAt(m: XrayModel, vMl: number): number {
  return m.soluteMol / (vMl / 1000);
}

export function boxSidePx(m: XrayModel, vMl: number): number {
  return BOX_PX_AT_REF * Math.sqrt(vMl / Math.max(BOX_REF_ML, m.vEndMl));
}

/** สัดส่วนปริมาตรของส่วนที่แบ่งใช้ต่อปริมาตรทั้งขวด (0-1) */
export function splitFraction(m: XrayModel): number {
  return m.splitMl === null ? 0 : Math.min(1, Math.max(0, m.splitMl / m.vEndMl));
}

/** สร้างโมเดลจากครั้งที่ทำ — null = ยังแสดงไม่ได้ (ไม่ใช่ด่าน 3-4, ไม่ใช่ครั้งที่จบมีผล, ไม่มีตัวละลาย/ปริมาตร) */
export function buildXrayModel(a: StoredAttempt): XrayModel | null {
  if (!isXrayMission(a.mission) || a.status !== "completed") return null;
  const out = runLab(a.mission, a.actions, a.seed);
  if (out.attemptStatus !== "completed") return null;
  const mol = out.soluteMol;
  const vEnd = out.finalVolumeMl;
  const stock = out.facts.transferredMl;
  if (mol === null || vEnd === null || ![mol, vEnd, stock].every(Number.isFinite) || mol <= 0 || vEnd <= 0 || stock <= 0) return null;
  const cfg = XRAY_CONFIG[a.mission];
  const vStart = Math.min(stock, vEnd);
  let k = 1;
  while (Math.round(mol / (cfg.perDotMol * k)) > MAX_DOTS) k++;
  const perDotMol = cfg.perDotMol * k;
  const dots = Math.max(1, Math.round(mol / perDotMol));
  const sliderMin = Math.max(1, Math.round(vStart));
  const sliderMax = Math.max(sliderMin, Math.round(vEnd));
  const splitMl = a.mission === 4 ? (out.state.split?.volumeMl ?? STAGE4_SPLIT_VOLUME_ML) : null;
  const canSplit = splitMl !== null && splitMl > 0 && splitMl < vEnd;
  const frac = canSplit ? splitMl / vEnd : 0;
  return {
    mission: a.mission,
    attemptId: a.id,
    attemptNo: a.attemptNo,
    soluteMol: mol,
    perDotMol,
    dots,
    vStartMl: vStart,
    vEndMl: vEnd,
    atMark: Math.abs(out.facts.levelDeviationMl) <= TOLERANCE.meniscusMl.full + TOLERANCE.floatEpsilon,
    sliderMin,
    sliderMax,
    splitMl: canSplit ? splitMl : null,
    inPart: canSplit ? Math.round(dots * frac) : 0,
  };
}

/** โมเดลของด่านนี้จากครั้งที่จบมีผลล่าสุด (ครั้งเดียวกับที่หน้าผลของด่านแสดง) — ยังไม่เคยจบ/ไม่มีตัวละลาย = null (ไม่แสดงปุ่ม) */
export function pickXrayModel(all: readonly StoredAttempt[], mission: XrayMission): XrayModel | null {
  const list = attemptsOf(all, mission).filter((a) => a.status === "completed");
  return list.length ? buildXrayModel(list[list.length - 1]) : null;
}

export function pickXrayModels(all: readonly StoredAttempt[]): Partial<Record<XrayMission, XrayModel>> {
  const out: Partial<Record<XrayMission, XrayModel>> = {};
  for (const m of XRAY_MISSIONS) {
    const x = pickXrayModel(all, m);
    if (x) out[m] = x;
  }
  return out;
}

// ───────── ตำแหน่งจุด (ตรงภาพที่อนุมัติ: ตัวสุ่มและช่วงเดียวกับ 10-xray.html) ─────────
function mulberry(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DotPos {
  /** 0-1 จากซ้าย */
  u: number;
  /** 0-1 จากล่าง */
  v: number;
}

/**
 * ตำแหน่งจุด n จุด ในกล่อง (ด่าน 4: inPart จุดแรกอยู่ในส่วนล่างที่แบ่งใช้ ที่เหลืออยู่ส่วนบน — ตำแหน่งไม่ขึ้นกับว่ากดแบ่งหรือยัง)
 * ที่ n = 16 (ด่าน 3) และ n = 12, inPart = 9, frac = 0.75 (ด่าน 4) ได้ตำแหน่งเดียวกับแบบทุกจุด
 */
export function dotLayout(mission: XrayMission, n: number, inPart: number, frac: number): DotPos[] {
  const r = mulberry(XRAY_CONFIG[mission].seed);
  const out: DotPos[] = [];
  for (let i = 0; i < n; i++) {
    const u = 0.07 + r() * 0.86;
    let v: number;
    if (mission === 4 && frac > 0) {
      v = i < inPart ? 0.05 + r() * Math.max(0, frac - 0.11) : frac + 0.05 + r() * Math.max(0, 0.94 - frac - 0.05);
    } else {
      v = 0.07 + r() * 0.86;
    }
    out.push({ u, v });
  }
  return out;
}

// ───────── รูปแบบตัวเลข ─────────
const SUP: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const sup = (n: number): string => String(n).split("").map((c) => SUP[c] ?? c).join("");

/** ปริมาตร: ทศนิยมไม่เกิน 1 ตำแหน่ง ตัดศูนย์ท้าย (10.02 → "10", 98.4 → "98.4") */
export function fmtVol(v: number): string {
  return String(Number(v.toFixed(1)));
}

/** ความเข้มข้น mol/L 2 นัยสำคัญตามแบบ (0.40, 0.10, 0.040, 0.050, 0.0030) */
export function fmtConc(c: number): string {
  const s = c.toPrecision(2);
  return s.includes("e") ? String(Number(s)) : s;
}

export interface MolParts {
  /** ข้อความล้วน (ใช้ใน aria-label/ทดสอบ) เช่น "0.0040" หรือ "3 × 10⁻⁴" */
  text: string;
  /** รูปวิทยาศาสตร์: mant × 10^exp (null = ทศนิยมปกติ) */
  sci: { mant: string; exp: number } | null;
}

/** โมล: ≥ 0.001 ทศนิยม 4 ตำแหน่ง (0.0040) ที่เล็กกว่าใช้ รูป a × 10ⁿ 2 นัยสำคัญตัดศูนย์ท้าย (3 × 10⁻⁴) */
export function molParts(mol: number): MolParts {
  if (mol >= 0.001) return { text: mol.toFixed(4), sci: null };
  const [m, e] = mol.toExponential(1).split("e");
  const mant = m.endsWith(".0") ? m.slice(0, -2) : m;
  const exp = Number(e);
  return { text: `${mant} × 10${sup(exp)}`, sci: { mant, exp } };
}

/** โมลต่อจุด: 0.00025 / 0.001 หรือ 2.5 × 10⁻⁵ */
export function perDotParts(per: number): MolParts {
  if (per >= 0.0001) return { text: String(Number(per.toPrecision(2))), sci: null };
  return molParts(per);
}
