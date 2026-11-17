/**
 * ระบบเลือกข้อให้คำใบ้ — ฝั่งเซิร์ฟเวอร์/mock เท่านั้น (ใช้ตัวให้คะแนน scoring.ts ซึ่งผูกกับเฉลย จึงไม่อยู่ใน core/index.ts)
 * ผู้เล่นไม่รู้ว่าระบบเลือกข้อไหน และไม่ส่งสถานะแล็บมาเอง — เซิร์ฟเวอร์อ่านครั้งที่ทำที่ตนบันทึกไว้แล้วเลือกเอง (store/hint-ops.ts)
 */
import { scoreAttempt } from "./scoring";
import type { CalcSubmission, LabAction, MissionId } from "./types";

/** สถานะ ณ ตอนกดปุ่มคำใบ้: ผลคำนวณที่ส่งแล้ว/ที่ต่ออยู่ (ถ้ามี) + การกระทำในแล็บที่ทำไปแล้ว (ยังไม่จบ) */
export interface HintPickInput {
  mission: MissionId;
  /** ด่าน 1 ไม่มีการคำนวณ (null) ด่าน 2-4 ที่ยังต่อไม่เสร็จก็ส่งเท่าที่ต่อไว้ (ขั้นที่ขาด = ข้อที่ขาด) */
  calc: CalcSubmission | null;
  actions: readonly LabAction[];
  seed?: string | number;
}

const EPS = 1e-9;

/**
 * ทุกข้อที่ "ยังขาดหรือผิด" ณ ตอนนี้ ตามลำดับใน SCORING.md ของด่านนั้น
 * วิธีคิด: ให้คะแนนสถานะปัจจุบันเสมือนกดส่งผลตอนนี้ (ต่อ action "finish") แล้วเอาแถวที่ได้ไม่เต็ม
 * (ได้ 0 หรือครึ่งคะแนนก็ยังไม่ครบ) — ใช้ตัวให้คะแนนตัวเดียวกับผลจริง จึงไม่มีกติกาที่สองให้ขัดกัน
 */
export function lackingRowIds(input: HintPickInput): string[] {
  const scored = scoreAttempt({
    mission: input.mission,
    calc: input.calc,
    actions: [...(Array.isArray(input.actions) ? input.actions : []), { type: "finish" }],
    seed: input.seed,
  });
  if (!scored.result) return [];
  return scored.result.breakdown.filter((r) => r.awarded < r.maxPoints - EPS).map((r) => r.id);
}

/**
 * ข้อให้คะแนนข้อแรก (ตามลำดับใน SCORING.md ของด่านนั้น) ที่สถานะปัจจุบันยังขาดหรือผิด
 * null = ไม่มีข้อที่ขาด → "ตอนนี้ยังไม่มีคำใบ้ให้" ไม่หักคะแนน
 * ไม่ข้ามข้อที่เปิดครบ 3 ระดับแล้ว (ผู้เล่นเปิดซ้ำอ่านได้) และไม่เปิดเผยจำนวนข้อที่เหลือ — คืนข้อเดียว
 */
export function pickHintRowId(input: HintPickInput): string | null {
  return lackingRowIds(input)[0] ?? null;
}
