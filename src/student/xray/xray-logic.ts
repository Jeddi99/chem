/**
 * Molecular X-Ray (หัวข้อ 5.1 ความเข้มข้นของสารละลาย) — ตรรกะบริสุทธิ์
 * แสดงอนุภาคตัวละลายในสารละลายสำหรับด่าน 3 (กลูโคส C6H12O6 ในน้ำ, โมแลลิตี) และด่าน 4 (กรดไนตริก HNO3, โมลาริตี)
 * เลื่อนแถบปริมาตร/มวลตัวทำละลายเพื่อเห็นความสัมพันธ์ระหว่างปริมาณตัวทำละลายกับความเข้มข้น
 */
import type { MissionId } from "@/core";
import type { StoredAttempt } from "@/store";
import { attemptsOf } from "../attempts";

export type XrayMission = 3 | 4;
export const XRAY_MISSIONS: readonly XrayMission[] = [3, 4];

export function isXrayMission(m: MissionId): m is XrayMission {
  return m === 3 || m === 4;
}

export const XRAY_CONFIG: Record<
  XrayMission,
  { perDotMol: number; dotPx: number; seed: number; unit: string; concUnit: string; baseUnit: string; tab: string; accent: "" | "perm" }
> = {
  3: { perDotMol: 0.0125, dotPx: 11, seed: 7, unit: "C6H12O6", concUnit: "mol/kg", baseUnit: "g น้ำ", tab: "ด่าน 3 กลูโคส", accent: "" },
  4: { perDotMol: 0.015, dotPx: 10, seed: 11, unit: "HNO3", concUnit: "mol/L", baseUnit: "mL sol", tab: "ด่าน 4 HNO3", accent: "perm" },
};

export const MAX_DOTS = 48;
export const BOX_PX_AT_REF = 250;
export const BOX_REF_ML = 500;

export interface XrayModel {
  mission: XrayMission;
  attemptId: string;
  attemptNo: number;
  soluteMol: number;
  perDotMol: number;
  dots: number;
  vStartMl: number;
  vEndMl: number;
  atMark: boolean;
  sliderMin: number;
  sliderMax: number;
  splitMl: number | null;
  inPart: number;
}

export function volumeAt(m: XrayModel, slider: number): number {
  if (slider >= m.sliderMax) return m.vEndMl;
  if (slider <= m.sliderMin) return m.vStartMl;
  return slider;
}

/** ความเข้มข้น (mol/kg หรือ mol/L) ที่ปริมาณตัวทำละลาย/สารละลาย v (g หรือ mL) */
export function concAt(m: XrayModel, v: number): number {
  return m.soluteMol / (v / 1000);
}

export function boxSidePx(m: XrayModel, v: number): number {
  return BOX_PX_AT_REF * Math.sqrt(v / Math.max(BOX_REF_ML, m.vEndMl));
}

export function splitFraction(_m: XrayModel): number {
  return 0;
}

export function buildXrayModel(a: StoredAttempt): XrayModel | null {
  if (!isXrayMission(a.mission) || a.status !== "completed" || !a.result) return null;
  const conc = a.result.ownCalcValue ?? a.result.concentrationMolL;
  if (conc === null || !Number.isFinite(conc) || conc <= 0) return null;
  const cfg = XRAY_CONFIG[a.mission];
  // ด่าน 3: น้ำ 500 g (0.5 kg) · ด่าน 4: สารละลาย 100 mL (0.1 L)
  const vEnd = a.mission === 3 ? 500 : 100;
  const vStart = a.mission === 3 ? 250 : 50;
  const mol = conc * (vEnd / 1000);
  let k = 1;
  while (Math.round(mol / (cfg.perDotMol * k)) > MAX_DOTS) k++;
  const perDotMol = cfg.perDotMol * k;
  const dots = Math.max(1, Math.round(mol / perDotMol));
  return {
    mission: a.mission,
    attemptId: a.id,
    attemptNo: a.attemptNo,
    soluteMol: mol,
    perDotMol,
    dots,
    vStartMl: vStart,
    vEndMl: vEnd,
    atMark: (a.result.accuracyPct ?? 0) >= 99,
    sliderMin: vStart,
    sliderMax: vEnd,
    splitMl: null,
    inPart: 0,
  };
}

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
  u: number;
  v: number;
}

export function dotLayout(mission: XrayMission, n: number, _inPart: number, _frac: number): DotPos[] {
  const r = mulberry(XRAY_CONFIG[mission].seed);
  const out: DotPos[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ u: 0.07 + r() * 0.86, v: 0.07 + r() * 0.86 });
  }
  return out;
}

const SUP: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
const sup = (n: number): string => String(n).split("").map((c) => SUP[c] ?? c).join("");

export function fmtVol(v: number): string {
  return String(Number(v.toFixed(1)));
}

export function fmtConc(c: number): string {
  const s = c.toPrecision(2);
  return s.includes("e") ? String(Number(s)) : s;
}

export interface MolParts {
  text: string;
  sci: { mant: string; exp: number } | null;
}

export function molParts(mol: number): MolParts {
  if (mol >= 0.001) return { text: mol.toFixed(3), sci: null };
  const [m, e] = mol.toExponential(1).split("e");
  const mant = m.endsWith(".0") ? m.slice(0, -2) : m;
  const exp = Number(e);
  return { text: `${mant} × 10${sup(exp)}`, sci: { mant, exp } };
}

export function perDotParts(per: number): MolParts {
  if (per >= 0.0001) return { text: String(Number(per.toPrecision(2))), sci: null };
  return molParts(per);
}
