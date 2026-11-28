/**
 * โมเดลหน้าผล (ใช้ร่วมทุกด่าน 1-4 หัวข้อ 5.1 ความเข้มข้นของสารละลาย)
 * แปลง `AttemptResult` ของ core เป็นข้อความบนใบรายงานผล
 */
import { getMission } from "@/core";
import type { ErrorDomain, MissionId } from "@/core";
import type { MissionStanding, StoredAttempt } from "@/store";
import { fmtDuration, fmtPct } from "./attempts";

export const MISSION_TITLE: Record<MissionId, string> = {
  1: "ด่าน 1 ร้อยละ & ppm",
  2: "ด่าน 2 โมลาริตี (M)",
  3: "ด่าน 3 โมแลล & เศษส่วนโมล",
  4: "ด่าน 4 เปลี่ยนหน่วยความเข้มข้น",
};

export type HintKind = "ok" | "look" | "na";
export interface HintRow {
  label: string;
  kind: HintKind;
}
export interface ResultModel {
  title: string;
  sub: string;
  big: string;
  unit: string;
  targetLabel: string;
  /** ตำแหน่งจุดบนแถบเทียบเป้าหมาย 4-96 (%) — 50 = ตรงเป้า */
  pos: number;
  facts: Array<[string, string]>;
  hints: HintRow[];
}

const DOMAIN_LABEL: Array<[ErrorDomain, string]> = [
  ["calculation", "แนวคิดและความหมายหน่วย"],
  ["equipment", "การตั้งแฟกเตอร์และหน่วย"],
  ["procedural", "คำตอบสุดท้าย"],
];

export function fmtConc(v: number): string {
  return String(Number(v.toPrecision(4)));
}

export function rankText(s: MissionStanding | null | undefined): string {
  return s ? `${s.rank} จาก ${s.of} คน` : "-";
}

export function hintsOf(a: StoredAttempt): HintRow[] {
  const errs = a.result?.errors ?? [];
  return DOMAIN_LABEL.map(([d, label]) => ({
    label,
    kind: errs.some((e) => e.domain === d) ? ("look" as const) : ("ok" as const),
  }));
}

export function buildResultModel(a: StoredAttempt, standing: MissionStanding | null | undefined): ResultModel {
  const r = a.result;
  const m = a.mission;
  const def = getMission(m);
  const target = def.accuracyTarget.value;
  const value = r?.ownCalcValue ?? r?.concentrationMolL ?? null;
  const errPct = value === null ? 0 : ((value - target) / target) * 100;
  const pos = Math.max(4, Math.min(96, 50 + errPct * 2));

  const subs: Record<MissionId, string> = {
    1: "หามวลซูโครสในสารละลาย 20 %w/w จำนวน 250 g",
    2: "หาความเข้มข้น NaOH 8.0 g ในสารละลาย 400 mL",
    3: "หาความเข้มข้นกลูโคส 36 g ในน้ำ 500 g",
    4: "แปลง HNO3 12.6 %w/w (d = 1.20 g/mL) เป็น mol/L",
  };

  const targetLabel = m === 1 ? "มวลตัวละลายที่คำนวณได้" : "ความเข้มข้นที่คำนวณได้";
  const big = value === null ? "-" : fmtConc(value);

  const facts: Array<[string, string]> = [
    ["ความแม่นยำ", `${fmtPct(r?.accuracyPct ?? null)} %`],
    ["อันดับของด่านนี้", rankText(standing)],
    ["เวลาที่ใช้", fmtDuration(a.durationSec)],
  ];

  return {
    title: `ผลครั้งที่ ${a.attemptNo}`,
    sub: subs[m],
    big,
    unit: def.answerUnit,
    targetLabel,
    pos,
    facts,
    hints: hintsOf(a),
  };
}
