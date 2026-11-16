/**
 * โมเดลหน้าผล (ใช้ร่วมทุกด่าน) — แปลง `AttemptResult` ของ core เป็นข้อความบนใบรายงานผล
 * ไม่คำนวณคะแนนเอง: ค่าทุกตัวมาจาก core (result) และอันดับมาจาก GameStore (standings)
 * หน้าผลแสดงเวลาที่ใช้เป็นที่เดียวของด่าน (หน้าแล็บห้ามมีนาฬิกา) และ "คำใบ้ 3 ด้าน" เป็นคำ+ไอคอน ยังไม่เฉลยว่าผิดตรงไหน
 */
import type { ErrorDomain, MissionId } from "@/core";
import type { MissionStanding, StoredAttempt } from "@/store";
import { fmtDuration, fmtPct } from "./attempts";

export const MISSION_TITLE: Record<MissionId, string> = {
  1: "ด่าน 1 เลือกอุปกรณ์",
  2: "ด่าน 2 เตรียม NaCl",
  3: "ด่าน 3 เจือจาง NaCl",
  4: "ด่าน 4 เตรียม KMnO4",
};

const TARGET: Record<MissionId, number> = { 1: 10, 2: 0.4, 3: 0.04, 4: 0.003 };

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
  ["calculation", "การคำนวณ"],
  ["equipment", "อุปกรณ์"],
  ["procedural", "ขั้นตอนปฏิบัติ"],
];

/** ความเข้มข้น: 4 นัยสำคัญ ตัดศูนย์ท้าย (0.40007 → 0.4001) */
export function fmtConc(v: number): string {
  return String(Number(v.toPrecision(4)));
}

export function fmtMl(v: number | null, digits = 2): string {
  return v === null || !Number.isFinite(v) ? "-" : `${Number(v.toFixed(digits))} mL`;
}

/** อุปกรณ์ที่ใช้ตวงในด่าน 1 จากการกระทำที่บันทึก (ครั้งตวงล่าสุด) */
export function instrumentOf(a: Pick<StoredAttempt, "actions">): "pipette" | "beaker" | null {
  for (let i = a.actions.length - 1; i >= 0; i--) {
    const x = a.actions[i];
    if (x.type === "measure-liquid") return x.with;
  }
  return null;
}

export function rankText(s: MissionStanding | null | undefined): string {
  return s ? `${s.rank} จาก ${s.of} คน` : "-";
}

export function hintsOf(a: StoredAttempt): HintRow[] {
  const errs = a.result?.errors ?? [];
  const mission = a.mission;
  const domains = mission === 1 ? DOMAIN_LABEL.filter(([d]) => d !== "calculation") : DOMAIN_LABEL;
  // ด่าน 1 เลือกบีกเกอร์: ไม่ได้อ่านปิเปตต์ ด้านขั้นตอนปฏิบัติ "ยังไม่มีผลด้านนี้" (ตามแบบ student/03 สถานะ 4b)
  const beaker = mission === 1 && errs.some((e) => e.code === "E-BEAKER");
  return domains.map(([d, label]) => {
    if (beaker && d === "procedural") return { label, kind: "na" as const };
    return { label, kind: errs.some((e) => e.domain === d) ? ("look" as const) : ("ok" as const) };
  });
}

export function buildResultModel(a: StoredAttempt, standing: MissionStanding | null | undefined): ResultModel {
  const r = a.result;
  const m = a.mission;
  const target = TARGET[m];
  const value = m === 1 ? (r?.finalVolumeMl ?? null) : (r?.concentrationMolL ?? null);
  const errPct = value === null ? 0 : ((value - target) / target) * 100;
  const pos = Math.max(4, Math.min(96, 50 + errPct * 10));
  const common: Array<[string, string]> = [
    ["ความแม่นยำ", `${fmtPct(r?.accuracyPct ?? null)} %`],
    ["อันดับของด่านนี้", rankText(standing)],
  ];
  const time: [string, string] = ["เวลาที่ใช้", fmtDuration(a.durationSec)];
  if (m === 1) {
    const inst = instrumentOf(a);
    return {
      title: `ผลครั้งที่ ${a.attemptNo}`,
      sub: `ตวง NaCl 10.00 mL ด้วย${inst === "beaker" ? "บีกเกอร์" : "ปิเปตต์"}`,
      big: value === null ? "-" : value.toFixed(2),
      unit: "mL",
      targetLabel: "ปริมาตรที่ตวงได้",
      pos,
      facts: [...common, ["อุปกรณ์ที่เลือก", inst === "beaker" ? "บีกเกอร์" : "ปิเปตต์"], time],
      hints: hintsOf(a),
    };
  }
  const big = value === null ? "-" : fmtConc(value);
  const finalVol = fmtMl(r?.finalVolumeMl ?? null, 1);
  const subs: Record<2 | 3 | 4, string> = {
    2: "เตรียม NaCl 0.40 mol/L ปริมาตร 100 mL",
    3: "เจือจางเป็น NaCl 0.040 mol/L ปริมาตร 100 mL",
    4: "เตรียม KMnO4 0.003 mol/L ปริมาตร 75 mL",
  };
  let facts: Array<[string, string]>;
  if (m === 2) facts = [...common, ["ชั่งได้", r?.measuredValue == null ? "-" : `${Number(r.measuredValue.toFixed(3))} g`], ["ปริมาตรสุดท้าย", finalVol], time];
  else if (m === 3) facts = [...common, ["ปิเปตต์ได้", fmtMl(r?.measuredValue ?? null)], ["ปริมาตรสุดท้าย", finalVol], time];
  else {
    const split = a.actions.some((x) => x.type === "split-off");
    facts = [...common, ["ปิเปตต์ได้", fmtMl(r?.measuredValue ?? null)], ["เตรียม 100 mL แบ่งใช้", split ? "75 mL" : "ยังไม่ได้แบ่ง"], time];
  }
  return { title: `ผลครั้งที่ ${a.attemptNo}`, sub: subs[m], big, unit: "mol/L", targetLabel: "ความเข้มข้นที่เตรียมได้", pos, facts, hints: hintsOf(a) };
}
