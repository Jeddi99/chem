/**
 * Factor-Label Builder — ตรรกะบริสุทธิ์ (ไม่แตะ React) ใช้ร่วมด่าน 2-4 ด้วยข้อมูลด่าน (builder-data.ts)
 * - ไม่มีถูก/ผิดระหว่างต่อ: คืนเฉพาะหน่วยที่ตัดกัน/ที่ยังเหลือ และผลคูณตอนนี้ (SCORING.md ข้อ 9)
 * - การให้คะแนนอยู่ที่ core (`scoreAttempt`) — ที่นี่แค่แปลงสิ่งที่ผู้เล่นต่อเป็น CalcSubmission ของ core
 */
import { remainingUnits, unitKey } from "@/core";
import type { CalcSubmission, FactorBlock, Quantity, UnitSymbol } from "@/core";

export interface QDef {
  value: number;
  unit: UnitSymbol;
  substance: string;
  /** ข้อความหน่วยที่ผู้เล่นเห็น เช่น "mol NaCl", "mL sol", "L" (ไม่ใส่สารถ้าแบบไม่แสดง) */
  unitText: string;
  /** ตัวเลขที่เขียนบนบล็อก เช่น "0.40", "58.44", "1000" */
  label: string;
}

export interface BlockDef {
  id: string;
  n: QDef;
  d?: QDef;
}

export interface BuilderStepDef {
  /** ใช้ติดป้ายขั้น (ด่าน 3-4 มี 2 ขั้น) */
  pill?: string;
  title: string;
  problemLabel: string;
  problem: string;
  hint: string;
  /** บล็อกในถาด เรียงตามนี้ (ลำดับสลับไว้แล้วในข้อมูลด่าน) */
  tray: string[];
  ctaLabel: string;
  ctaNote: string;
}

export interface BuilderData {
  blocks: Record<string, BlockDef>;
  steps: BuilderStepDef[];
}

/** สิ่งที่ผู้เล่นวางในสมุด: id บล็อก (หรือ "carry" = ผลของขั้นก่อน) และกลับด้านหรือไม่ */
export interface ChainItem {
  id: string;
  flip?: boolean;
}

export interface BuilderState {
  step: number;
  chains: ChainItem[][];
}

export const CARRY_ID = "carry";

export function emptyBuilderState(data: BuilderData): BuilderState {
  return { step: 0, chains: data.steps.map(() => []) };
}

/** อ่านสถานะที่เก็บไว้ (ข้อมูลเสีย/โครงสร้างไม่ตรง → เริ่มใหม่) */
export function restoreBuilderState(data: BuilderData, raw: unknown): BuilderState {
  const base = emptyBuilderState(data);
  if (!raw || typeof raw !== "object") return base;
  const o = raw as { step?: unknown; chains?: unknown };
  const chains = Array.isArray(o.chains) ? o.chains : [];
  const out = base.chains.map((_, i) => {
    const c = chains[i];
    if (!Array.isArray(c)) return [];
    return c
      .filter((x): x is { id: string; flip?: boolean } => !!x && typeof (x as { id?: unknown }).id === "string")
      .filter((x) => x.id === CARRY_ID || x.id in data.blocks)
      .map((x) => (x.flip ? { id: x.id, flip: true } : { id: x.id }));
  });
  const step = typeof o.step === "number" && o.step >= 0 && o.step < data.steps.length ? Math.floor(o.step) : 0;
  return { step, chains: out };
}

const toQuantity = (q: QDef): Quantity => ({ value: q.value, unit: q.unit, substance: q.substance });

function sup(n: number): string {
  const m: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
  return String(n)
    .split("")
    .map((c) => m[c] ?? c)
    .join("");
}

/** เลขที่แสดงใน \"ผลตอนนี้\" (2 นัยสำคัญ; เล็กกว่า 0.001 ใช้ × 10⁻ⁿ) */
export function fmtValue(v: number): string {
  if (!Number.isFinite(v) || v === 0) return "0";
  const a = Math.abs(v);
  if (a < 0.001) {
    const [m, e] = v.toExponential(1).split("e");
    return `${Number(m)} × 10⁻${sup(Math.abs(Number(e)))}`;
  }
  if (a < 1) return v.toPrecision(2);
  return String(Number(v.toPrecision(2)));
}

/** ค่าที่ผู้เล่นเห็นและยืนยันเป็นคำตอบ = ค่าที่แสดงใน "ผลตอนนี้" (2 นัยสำคัญ) ตรงกับ fmtValue */
export function roundDisplayed(v: number): number {
  if (!Number.isFinite(v) || v === 0) return 0;
  return Math.abs(v) < 0.001 ? Number(v.toExponential(1)) : Number(v.toPrecision(2));
}

/** บล็อกของผลขั้นก่อนที่ยกมา (ผลของผู้เล่นเอง — ข้อผิดพลาดส่งต่อ ตาม ADR 0002) */
export function carryBlockFrom(chain: readonly FactorBlock[], product: number): BlockDef {
  const rem = remainingUnits(chain).find((t) => t.exponent > 0);
  const unit: UnitSymbol = rem?.unit ?? "mol";
  const substance = rem?.substance ?? "?";
  return {
    id: CARRY_ID,
    n: { value: product, unit, substance, unitText: rem ? `${unit} ${substance}`.trim() : "", label: fmtValue(product) },
  };
}

export type ResolvedBlock = { id: string; n: QDef; d?: QDef };

/** แปลงรายการที่วางเป็นบล็อก (ใส่การกลับด้านแล้ว) — id ที่ไม่รู้จักถูกข้าม */
export function resolveChain(data: BuilderData, items: readonly ChainItem[], carry: BlockDef | null): ResolvedBlock[] {
  const out: ResolvedBlock[] = [];
  for (const it of items) {
    const def = it.id === CARRY_ID ? carry : data.blocks[it.id];
    if (!def) continue;
    out.push(it.flip && def.d ? { id: it.id, n: def.d, d: def.n } : { id: it.id, n: def.n, d: def.d });
  }
  return out;
}

export const toFactorBlocks = (res: readonly ResolvedBlock[]): FactorBlock[] =>
  res.map((b) => (b.d ? { numerator: toQuantity(b.n), denominator: toQuantity(b.d) } : { numerator: toQuantity(b.n) }));

export interface Token {
  block: number;
  side: "n" | "d";
  text: string;
  cancelled: boolean;
}

export interface ChainView {
  tokens: Token[];
  value: number | null;
  /** หน่วยที่เหลือด้านเศษ/ส่วน (ข้อความหน่วย) */
  resN: string[];
  resD: string[];
}

/** หน่วยที่ตัดกันแล้ว (ขีดฆ่า) หน่วยที่เหลือ และผลคูณตอนนี้ — ตรรกะเดียวกับแบบที่อนุมัติ */
export function viewChain(res: readonly ResolvedBlock[]): ChainView {
  const tokens: Array<Token & { key: string }> = [];
  let value = res.length ? 1 : 0;
  res.forEach((b, i) => {
    value *= b.n.value;
    if (b.d) value /= b.d.value;
    tokens.push({ block: i, side: "n", text: b.n.unitText, cancelled: false, key: unitKey(b.n) });
    if (b.d) tokens.push({ block: i, side: "d", text: b.d.unitText, cancelled: false, key: unitKey(b.d) });
  });
  for (const a of tokens) {
    if (a.cancelled) continue;
    const m = tokens.find((t) => !t.cancelled && t !== a && t.side !== a.side && t.key === a.key && t.block !== a.block);
    if (m) {
      a.cancelled = true;
      m.cancelled = true;
    }
  }
  return {
    tokens: tokens.map(({ block, side, text, cancelled }) => ({ block, side, text, cancelled })),
    value: res.length && Number.isFinite(value) ? value : null,
    resN: tokens.filter((t) => t.side === "n" && !t.cancelled).map((t) => t.text),
    resD: tokens.filter((t) => t.side === "d" && !t.cancelled).map((t) => t.text),
  };
}

/** รายการบล็อกของขั้น i ที่ใช้คิด: ขั้นหลังเริ่มด้วยบล็อก "ยกมา" เสมอ (ล็อก) แล้วตามด้วยที่ผู้เล่นต่อ */
export function itemsFor(state: BuilderState, i: number): ChainItem[] {
  const own = (state.chains[i] ?? []).filter((x) => x.id !== CARRY_ID);
  return i > 0 ? [{ id: CARRY_ID }, ...own] : own;
}

/** ขั้นที่ i ยกผลของขั้นก่อนมาหรือไม่ (ขั้นแรกไม่มี) — คืนบล็อกที่ยกมา */
export function carryFor(data: BuilderData, state: BuilderState, step: number): BlockDef | null {
  if (step <= 0) return null;
  const prevRes = resolveChain(data, itemsFor(state, step - 1), carryFor(data, state, step - 1));
  const v = viewChain(prevRes);
  if (v.value === null) return null;
  return carryBlockFrom(toFactorBlocks(prevRes), v.value);
}

/**
 * ผลคำนวณที่ส่งให้ core: ด่าน 2 = [มวล] ด่าน 3-4 = [โมล, ปริมาตร] — คำตอบยืนยัน null = ให้ core ใช้ผลคูณของ chain
 * ขั้นหลังที่ใช้บล็อก "ยกมา" ส่งเป็นบล็อกตั้งต้น (given) ค่าตามผลของผู้เล่น
 */
export function buildCalcSubmission(data: BuilderData, state: BuilderState): CalcSubmission {
  return {
    steps: data.steps.map((_, i) => {
      const carry = carryFor(data, state, i);
      const res = resolveChain(data, itemsFor(state, i), carry);
      const v = viewChain(res).value;
      return { chain: toFactorBlocks(res), answer: v === null ? null : roundDisplayed(v) };
    }),
  };
}

/** ค่าที่ผู้เล่นคำนวณเอง (ผลคูณของขั้นสุดท้าย) — ใช้แสดงในการ์ด \"ที่เธอคำนวณ\" และเป็นค่าตั้งต้นให้แล็บ */
export function ownValueOf(data: BuilderData, state: BuilderState): number | null {
  const last = data.steps.length - 1;
  const res = resolveChain(data, itemsFor(state, last), carryFor(data, state, last));
  const v = viewChain(res).value;
  return v === null ? null : roundDisplayed(v);
}

/** ข้อความค่าที่ผู้เล่นคำนวณในการ์ดเป้าหมาย เช่น "2.3 g" */
export function fmtOwn(value: number | null, unit: string): string {
  return value === null ? "-" : `${fmtValue(value)} ${unit}`;
}
