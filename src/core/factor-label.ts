/**
 * Factor-Label: โครงสร้างบล็อกแฟกเตอร์ การตัดหน่วย หน่วยที่ยังเหลือ ผลคูณปัจจุบัน
 * และการตรวจโครงสร้าง chain ที่ผู้เล่นต่อ (ใช้ให้คะแนน Cognitive)
 *
 * วิธีตามคู่มือ สสวท. เคมี เล่ม 2 หน้า 78-80: เขียนปริมาณที่โจทย์ให้ คูณด้วยแฟกเตอร์เปลี่ยนหน่วย
 * (เศษส่วนที่เศษ=ส่วนเป็นปริมาณเทียบเท่ากัน) จนหน่วยตัดกันเหลือหน่วยที่ต้องการ
 * เช่น 0.40 mol NaCl/1 L sol × 100 mL sol × 58.44 g NaCl/1 mol NaCl × 1 L sol/1000 mL sol = 2.3 g NaCl
 *
 * Factor-Label Builder ไม่มีเครื่องหมายถูกผิดระหว่างต่อ (SCORING.md ข้อ 9): ฟังก์ชัน describeChain
 * คืนเฉพาะ "หน่วยที่ยังเหลือ" และ "ผลคูณตอนนี้" เป็นข้อเท็จจริง ไม่บอกว่าถูก/ผิด
 */
import { ASSUMPTION, TOLERANCE } from "./scoring-config";
import type { FactorBlock, Quantity, UnitDimension, UnitSymbol } from "./types";

// ───────── หน่วย ─────────
export const UNIT_INFO: Record<UnitSymbol, { dimension: UnitDimension; toBase: number }> = {
  g: { dimension: "mass", toBase: 1 },
  kg: { dimension: "mass", toBase: 1000 },
  mol: { dimension: "amount", toBase: 1 },
  L: { dimension: "volume", toBase: 1 },
  mL: { dimension: "volume", toBase: 0.001 },
};

export function dimensionOf(q: Pick<Quantity, "unit">): UnitDimension {
  return UNIT_INFO[q.unit].dimension;
}

/** กุญแจหน่วย "mL sol", "g NaCl" — หน่วยตัดกันได้ก็ต่อเมื่อกุญแจเหมือนกันทุกตัวอักษร (mL ≠ L) */
export function unitKey(q: Pick<Quantity, "unit" | "substance">): string {
  return `${q.unit} ${q.substance}`;
}

/** ค่าของปริมาณในหน่วยฐาน (g, mol, L) */
export function baseValue(q: Quantity): number {
  return q.value * UNIT_INFO[q.unit].toBase;
}

// ───────── ตัวช่วยสร้างบล็อก ─────────
export function qty(value: number, unit: UnitSymbol, substance: string): Quantity {
  return { value, unit, substance };
}

/** ปริมาณที่ตั้งต้น (ไม่มีส่วน) เช่น 100 mL sol */
export function givenBlock(q: Quantity): FactorBlock {
  return { numerator: q };
}

/** แฟกเตอร์เศษส่วน เช่น ratio(qty(58.44,"g","NaCl"), qty(1,"mol","NaCl")) */
export function ratioBlock(numerator: Quantity, denominator: Quantity): FactorBlock {
  return { numerator, denominator };
}

// ───────── แสดงผล ─────────
function fmt(n: number): string {
  return Number.isFinite(n) ? String(n) : "?";
}
export function formatQuantity(q: Quantity): string {
  return `${fmt(q.value)} ${q.unit} ${q.substance}`;
}
export function formatBlock(b: FactorBlock): string {
  return b.denominator ? `${formatQuantity(b.numerator)} / ${formatQuantity(b.denominator)}` : formatQuantity(b.numerator);
}

// ───────── การตัดหน่วย ─────────
export interface UnitTerm {
  key: string;
  unit: UnitSymbol;
  substance: string;
  /** เลขชี้กำลังสุทธิ: บวก = อยู่ด้านเศษ, ลบ = อยู่ด้านส่วน */
  exponent: number;
}

function unitExponents(chain: readonly FactorBlock[]): Map<string, UnitTerm> {
  const map = new Map<string, UnitTerm>();
  const bump = (q: Quantity, delta: number) => {
    const key = unitKey(q);
    const cur = map.get(key) ?? { key, unit: q.unit, substance: q.substance, exponent: 0 };
    cur.exponent += delta;
    map.set(key, cur);
  };
  for (const b of chain) {
    bump(b.numerator, +1);
    if (b.denominator) bump(b.denominator, -1);
  }
  return map;
}

/** หน่วยที่ยังเหลือหลังตัดกัน (เลขชี้กำลัง ≠ 0) เรียงด้านเศษก่อนแล้วด้านส่วน */
export function remainingUnits(chain: readonly FactorBlock[]): UnitTerm[] {
  const terms = [...unitExponents(chain).values()].filter((t) => t.exponent !== 0);
  return terms.sort((a, b) => {
    const sa = a.exponent > 0 ? 0 : 1;
    const sb = b.exponent > 0 ? 0 : 1;
    return sa - sb || a.key.localeCompare(b.key);
  });
}

/** หน่วยที่ตัดกันไปแล้ว (ปรากฏทั้งเศษและส่วน) พร้อมจำนวนคู่ที่ตัด */
export function cancelledUnits(chain: readonly FactorBlock[]): Array<{ key: string; pairs: number }> {
  const num = new Map<string, number>();
  const den = new Map<string, number>();
  for (const b of chain) {
    num.set(unitKey(b.numerator), (num.get(unitKey(b.numerator)) ?? 0) + 1);
    if (b.denominator) den.set(unitKey(b.denominator), (den.get(unitKey(b.denominator)) ?? 0) + 1);
  }
  const out: Array<{ key: string; pairs: number }> = [];
  for (const [key, n] of num) {
    const pairs = Math.min(n, den.get(key) ?? 0);
    if (pairs > 0) out.push({ key, pairs });
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
}

/** ข้อความหน่วยเหลือ เช่น "g NaCl" หรือ "mol NaCl / L sol" หรือ "(ไม่มีหน่วยเหลือ)" */
export function formatUnits(terms: readonly UnitTerm[]): string {
  if (terms.length === 0) return "(ไม่มีหน่วยเหลือ)";
  const part = (t: UnitTerm) => {
    const e = Math.abs(t.exponent);
    return e === 1 ? t.key : `(${t.key})^${e}`;
  };
  const top = terms.filter((t) => t.exponent > 0).map(part);
  const bottom = terms.filter((t) => t.exponent < 0).map(part);
  const topStr = top.length ? top.join(" ") : "1";
  return bottom.length ? `${topStr} / ${bottom.join(" ")}` : topStr;
}

// ───────── ผลคูณ ─────────
/**
 * ผลคูณปัจจุบันของ chain = Π (ค่าเศษ ÷ ค่าส่วน) คืน null เมื่อ chain ว่าง หรือค่าไม่ใช่จำนวนจำกัด
 * (เช่น ส่วนเป็น 0) — ไม่โยน exception
 */
export function chainProduct(chain: readonly FactorBlock[]): number | null {
  if (chain.length === 0) return null;
  let p = 1;
  for (const b of chain) {
    p *= b.numerator.value;
    if (b.denominator) p /= b.denominator.value;
  }
  return Number.isFinite(p) ? p : null;
}

export interface ChainDescription {
  /** ผลคูณตอนนี้ (null เมื่อ chain ว่างหรือคำนวณไม่ได้) */
  product: number | null;
  remaining: UnitTerm[];
  remainingLabel: string;
  cancelled: Array<{ key: string; pairs: number }>;
  /** ข้อความสรุป เช่น "= 2.3376 g NaCl" — ไม่มีเครื่องหมายถูกผิด */
  summary: string;
}

/** สิ่งที่ Factor-Label Builder แสดงระหว่างต่อบล็อก: หน่วยที่ยังเหลือและผลตอนนี้ (SCORING.md ข้อ 9) */
export function describeChain(chain: readonly FactorBlock[]): ChainDescription {
  const product = chainProduct(chain);
  const remaining = remainingUnits(chain);
  const remainingLabel = formatUnits(remaining);
  const summary = product === null ? "ยังไม่มีผล" : `= ${fmt(Number(product.toPrecision(10)))} ${remainingLabel}`;
  return { product, remaining, remainingLabel, cancelled: cancelledUnits(chain), summary };
}

/** หน่วยเหลือเท่ากับ {targetKey: +1} พอดี (ตัดกันหมดเหลือหน่วยเป้าหมายตัวเดียว) */
export function unitsCancelTo(chain: readonly FactorBlock[], targetKey: string): boolean {
  const rem = remainingUnits(chain);
  return rem.length === 1 && rem[0].key === targetKey && rem[0].exponent === 1;
}

// ───────── ตรวจคำตอบ ─────────
function approxEqual(a: number, b: number): boolean {
  if (a === b) return true;
  return Math.abs(a - b) <= TOLERANCE.floatEpsilon * Math.max(Math.abs(a), Math.abs(b));
}

/** ปัดเป็นเลขนัยสำคัญ n ตัว (ปัดครึ่งขึ้น) โดยกันเลขทศนิยมลอยตัว */
export function roundToSigFigs(x: number, n: number): number {
  if (x === 0 || !Number.isFinite(x)) return x;
  const e = Math.floor(Math.log10(Math.abs(x)));
  const factor = Math.pow(10, n - 1 - e);
  const scaled = Number((x * factor).toPrecision(12));
  return Math.round(scaled) / factor;
}

/**
 * คำตอบที่รับ: ค่าในตาราง SCORING.md (accepted) เท่านั้น หรือ — เมื่อ ASSUMPTION.acceptRoundingsOfExact —
 * ค่าจริงไม่ปัด (exact) ปัดเป็นเลขนัยสำคัญ minSigFigs..maxSigFigs ตัว (OPEN-QUESTIONS Q4)
 */
export function isAcceptedAnswer(value: number | null | undefined, accepted: readonly number[], exact?: number): boolean {
  if (value === null || value === undefined || !Number.isFinite(value)) return false;
  if (accepted.some((a) => approxEqual(a, value))) return true;
  if (ASSUMPTION.acceptRoundingsOfExact && exact !== undefined && Number.isFinite(exact)) {
    for (let n = ASSUMPTION.acceptMinSigFigs; n <= ASSUMPTION.acceptMaxSigFigs; n++) {
      if (approxEqual(roundToSigFigs(exact, n), value)) return true;
    }
  }
  return false;
}

// ───────── ตรวจโครงสร้าง chain ─────────
const VALID_UNITS = new Set<string>(Object.keys(UNIT_INFO));

function isValidQuantity(q: unknown): q is Quantity {
  if (!q || typeof q !== "object") return false;
  const o = q as Record<string, unknown>;
  return (
    typeof o.value === "number" &&
    Number.isFinite(o.value) &&
    typeof o.unit === "string" &&
    VALID_UNITS.has(o.unit) &&
    typeof o.substance === "string" &&
    o.substance.length > 0
  );
}

/**
 * กรองบล็อกที่ข้อมูลเสีย (หน่วยไม่รู้จัก ค่าไม่ใช่จำนวนจำกัด ฯลฯ) ออก — ข้อมูลจากไคลเอนต์ไม่น่าเชื่อถือ
 * และการให้คะแนนต้องไม่ล้ม; บล็อกที่ถูกกรองถือว่าผู้เล่นไม่ได้ใส่
 */
export function sanitizeChain(chain: unknown): FactorBlock[] {
  if (!Array.isArray(chain)) return [];
  const out: FactorBlock[] = [];
  for (const b of chain) {
    if (!b || typeof b !== "object") continue;
    const blk = b as { numerator?: unknown; denominator?: unknown };
    if (!isValidQuantity(blk.numerator)) continue;
    if (blk.denominator === undefined || blk.denominator === null) {
      out.push({ numerator: blk.numerator });
    } else if (isValidQuantity(blk.denominator)) {
      out.push({ numerator: blk.numerator, denominator: blk.denominator });
    }
  }
  return out;
}

export type BlockRole = "given" | "molar-mass" | "concentration" | "unit-conversion" | "unknown";

/** บทบาทของบล็อกจากมิติหน่วย: มวล/โมล = มวลต่อโมล, โมล/ปริมาตร = ความเข้มข้น, มิติเดียวกัน = เปลี่ยนหน่วย */
export function blockRole(b: FactorBlock): BlockRole {
  if (!b.denominator) return "given";
  const n = dimensionOf(b.numerator);
  const d = dimensionOf(b.denominator);
  if ((n === "mass" && d === "amount") || (n === "amount" && d === "mass")) return "molar-mass";
  if ((n === "amount" && d === "volume") || (n === "volume" && d === "amount")) return "concentration";
  if (n === d) return "unit-conversion";
  return "unknown";
}

export type BlockIssueKind = "molar-mass-value" | "concentration-value" | "conversion-value" | "unknown-block";

export interface BlockIssue {
  index: number;
  kind: BlockIssueKind;
}

/** ข้อกำหนดของ chain 1 ขั้น (กำหนดต่อด่านใน missions.ts) */
export interface ChainSpec {
  /** หน่วยเป้าหมายหลังตัดหน่วย เช่น "g NaCl" */
  targetUnitKey: string;
  /** ค่าจริงไม่ปัดของขั้นนี้ เช่น 2.3376 */
  exactProduct: number;
  /** ชื่อตัวละลาย เช่น "NaCl" */
  substance: string;
  /** มวลต่อโมลที่ถูก (g/mol) ถ้าขั้นนี้ใช้ */
  molarMassGPerMol?: number;
  /** ความเข้มข้นอ้างอิง (mol/L) ของแฟกเตอร์ความเข้มข้นในขั้นนี้ */
  concentrationMolPerL?: number;
}

export interface ChainAnalysis {
  product: number | null;
  remaining: UnitTerm[];
  /** หน่วยตัดกันเหลือหน่วยเป้าหมายตัวเดียว */
  unitsCancelToTarget: boolean;
  /**
   * หน่วยไม่ตรงเป้าหมายเพียงเพราะหน่วยปริมาตร L กับ mL ปนกันไม่ตัดกัน (ลืมเปลี่ยน mL↔L)
   * และนอกนั้นตรงเป้าหมาย
   */
  volumeUnitMismatchOnly: boolean;
  productMatchesExact: boolean;
  /** ปัญหาระดับบล็อก (ค่าไม่ตรงความจริง) — การกลับด้านแฟกเตอร์ไม่ใช่ปัญหาระดับบล็อก แต่ทำให้หน่วยไม่ตัดกัน */
  issues: BlockIssue[];
  hasConversionBlock: boolean;
  empty: boolean;
}

function molarMassOf(b: FactorBlock): number {
  const n = b.numerator;
  const d = b.denominator as Quantity;
  // ไม่ว่าวางด้านไหน คิดเป็น g ต่อ mol
  return dimensionOf(n) === "mass" ? baseValue(n) / baseValue(d) : baseValue(d) / baseValue(n);
}

function concentrationOf(b: FactorBlock): number {
  const n = b.numerator;
  const d = b.denominator as Quantity;
  // ไม่ว่าวางด้านไหน คิดเป็น mol ต่อ L
  return dimensionOf(n) === "amount" ? baseValue(n) / baseValue(d) : baseValue(d) / baseValue(n);
}

function relClose(a: number, b: number, relTol: number): boolean {
  return Math.abs(a - b) <= relTol * Math.max(Math.abs(a), Math.abs(b));
}

export function analyzeChain(chain: readonly FactorBlock[], spec: ChainSpec): ChainAnalysis {
  const tol = ASSUMPTION.factor;
  const issues: BlockIssue[] = [];
  let hasConversionBlock = false;

  chain.forEach((b, index) => {
    const role = blockRole(b);
    const both = b.denominator ? [b.numerator, b.denominator] : [b.numerator];
    if (role === "molar-mass") {
      const mm = molarMassOf(b);
      const sameSubstance = both.every((q) => q.substance === spec.substance);
      const expected = spec.molarMassGPerMol;
      if (!sameSubstance || (expected !== undefined && Math.abs(mm - expected) > tol.molarMassAbsTol)) {
        issues.push({ index, kind: "molar-mass-value" });
      }
    } else if (role === "concentration") {
      const c = concentrationOf(b);
      const amountQ = dimensionOf(b.numerator) === "amount" ? b.numerator : (b.denominator as Quantity);
      const expected = spec.concentrationMolPerL;
      if (amountQ.substance !== spec.substance || (expected !== undefined && !relClose(c, expected, tol.valueRelTol))) {
        issues.push({ index, kind: "concentration-value" });
      }
    } else if (role === "unit-conversion") {
      hasConversionBlock = true;
      const ratio = baseValue(b.numerator) / baseValue(b.denominator as Quantity);
      const sameSubstance = b.numerator.substance === (b.denominator as Quantity).substance;
      if (!sameSubstance) issues.push({ index, kind: "unknown-block" });
      else if (!relClose(ratio, 1, tol.valueRelTol)) issues.push({ index, kind: "conversion-value" });
    } else if (role === "unknown") {
      issues.push({ index, kind: "unknown-block" });
    }
  });

  const product = chainProduct(chain);
  const remaining = remainingUnits(chain);
  const unitsCancelToTarget = unitsCancelTo(chain, spec.targetUnitKey);

  // ตรวจว่าที่ไม่ตรงเป้าหมายเป็นเพราะ L/mL ปนกันเท่านั้นหรือไม่
  let volumeUnitMismatchOnly = false;
  if (!unitsCancelToTarget && chain.length > 0) {
    const map = new Map(remaining.map((t) => [t.key, t.exponent] as const));
    map.set(spec.targetUnitKey, (map.get(spec.targetUnitKey) ?? 0) - 1);
    const rest = [...map.entries()].filter(([, e]) => e !== 0);
    if (rest.length === 2) {
      const [[k1, e1], [k2, e2]] = rest;
      const t1 = remaining.find((t) => t.key === k1) ?? { unit: parseUnit(k1), substance: parseSub(k1) };
      const t2 = remaining.find((t) => t.key === k2) ?? { unit: parseUnit(k2), substance: parseSub(k2) };
      volumeUnitMismatchOnly =
        UNIT_INFO[t1.unit].dimension === "volume" &&
        UNIT_INFO[t2.unit].dimension === "volume" &&
        t1.substance === t2.substance &&
        Math.abs(e1) === 1 &&
        e1 === -e2;
    }
  }

  const productMatchesExact =
    product !== null && relClose(product, spec.exactProduct, ASSUMPTION.factor.productRelTol);

  return {
    product,
    remaining,
    unitsCancelToTarget,
    volumeUnitMismatchOnly,
    productMatchesExact,
    issues,
    hasConversionBlock,
    empty: chain.length === 0,
  };
}

function parseUnit(key: string): UnitSymbol {
  return key.split(" ")[0] as UnitSymbol;
}
function parseSub(key: string): string {
  return key.split(" ").slice(1).join(" ");
}
