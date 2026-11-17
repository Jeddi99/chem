/**
 * ค่าคงที่ทั้งหมดของการให้คะแนน — ไฟล์เดียว
 * ทุกค่าอ้างข้อใน docs/SCORING.md (เจ้าของอนุมัติ 2026-11-16 รวมข้อ 9)
 * ค่าที่ SCORING.md ไม่ได้กำหนด (สมมติฐานของ Dev) ถูกแยกไว้ท้ายไฟล์ในหมวด "ASSUMPTION"
 * และมีรายการใน OPEN-QUESTIONS.md — ห้ามกระจายค่าเหล่านี้ไปไว้ที่อื่น
 */
import type { ErrorCode, MissionId } from "./types";

// ═════════════════════════════════════════════════════════════════════
// ข้อ 1 หลักร่วมทุกด่าน
// ═════════════════════════════════════════════════════════════════════
/** ข้อ 1: "ความแม่นยำ % = 100 − |ค่าที่ได้ − ค่าเป้าหมาย| ÷ ค่าเป้าหมาย × 100 ต่ำสุด 0" */
export const ACCURACY_MAX_PCT = 100;
export const ACCURACY_MIN_PCT = 0;

/** ข้อ 2-5: "ครึ่ง"/"ได้ครึ่ง" = 0.5 ของคะแนนรายการนั้น (ค่าครึ่งคะแนนเป็นค่าที่ CTO ตั้ง — ข้อ 3 แถวชั่ง) */
export const HALF_CREDIT_FRACTION = 0.5;

// ═════════════════════════════════════════════════════════════════════
// ข้อ 2-5 ตารางคะแนน (ทุกแถว) — id ใช้อ้างใน breakdown/ทดสอบ
// ═════════════════════════════════════════════════════════════════════
export interface ScoreRowDef {
  id: string;
  /** Cognitive หรือ Procedural — ตามคอลัมน์ "ส่วน" ในตาราง (P-NOSPLIT อยู่ใน Cognitive ของด่าน 4) */
  part: "cognitive" | "procedural";
  points: number;
  /** รหัสที่แถวนี้บันทึกได้เมื่อผิด */
  codes: ErrorCode[];
}

/** แถวฝั่ง Procedural ของด่าน 3 — ด่าน 4 ใช้ชุดเดียวกัน (ข้อ 5: "เหมือนด่าน 3") */
function dilutionProceduralRows(prefix: "s3" | "s4"): ScoreRowDef[] {
  return [
    { id: `${prefix}.pipette`, part: "procedural", points: 35, codes: ["P-PIPETTE"] }, // ข้อ 4/5: ปิเปตต์ 35
    { id: `${prefix}.transfer`, part: "procedural", points: 10, codes: ["P-TRANSFER"] }, // ลงขวด 10
    { id: `${prefix}.swirl`, part: "procedural", points: 10, codes: ["P-SWIRL"] }, // หมุนวน 10
    { id: `${prefix}.oneShot`, part: "procedural", points: 15, codes: ["P-ONESHOT"] }, // เติมเป็นช่วง 15
    { id: `${prefix}.meniscus`, part: "procedural", points: 30, codes: ["P-UNDER", "P-OVER"] }, // ท้องน้ำ 30
  ];
}

export const SCORE_TABLE: Record<MissionId, ScoreRowDef[]> = {
  // ── ข้อ 2 ด่าน 1 เลือกอุปกรณ์วัดปริมาตร ──
  1: [
    { id: "s1.instrument", part: "cognitive", points: 60, codes: ["E-BEAKER"] }, // เลือกปิเปตต์ 60
    { id: "s1.reason", part: "cognitive", points: 40, codes: ["C-REASON"] }, // เลือกเหตุผลถูก 40
    { id: "s1.read", part: "procedural", points: 100, codes: ["P-READ"] }, // อ่านท้องน้ำ ±0.05 mL = 100 (±0.20 = 50)
  ],
  // ── ข้อ 3 ด่าน 2 เตรียม NaCl 0.40 mol/L 100 mL จากผลึก ──
  2: [
    { id: "s2.factors", part: "cognitive", points: 50, codes: ["C-FACTOR", "C-UNIT", "C-MM"] },
    { id: "s2.answer", part: "cognitive", points: 30, codes: ["C-ANSWER"] },
    { id: "s2.vessel", part: "cognitive", points: 20, codes: ["E-VESSEL", "E-SIZE"] },
    { id: "s2.weigh", part: "procedural", points: 20, codes: ["P-WEIGH"] }, // ±0.05 g เต็ม ±0.10 g ครึ่ง (ข้อ 9)
    { id: "s2.dissolve", part: "procedural", points: 10, codes: ["P-DISSOLVE"] },
    { id: "s2.funnel", part: "procedural", points: 10, codes: ["P-FUNNEL"] },
    { id: "s2.rinseBeaker", part: "procedural", points: 12, codes: ["P-RINSE-B"] },
    { id: "s2.rinseRod", part: "procedural", points: 8, codes: ["P-RINSE-R"] },
    { id: "s2.swirl", part: "procedural", points: 10, codes: ["P-SWIRL"] },
    { id: "s2.oneShot", part: "procedural", points: 10, codes: ["P-ONESHOT"] },
    { id: "s2.meniscus", part: "procedural", points: 20, codes: ["P-UNDER", "P-OVER"] }, // ±0.1 mL เต็ม ±0.3 mL ครึ่ง
  ],
  // ── ข้อ 4 ด่าน 3 เจือจาง NaCl 0.4001 → 0.040 mol/L 100 mL ──
  3: [
    { id: "s3.moles", part: "cognitive", points: 25, codes: ["C-MOL"] },
    { id: "s3.factor", part: "cognitive", points: 25, codes: ["C-FACTOR"] },
    { id: "s3.answer", part: "cognitive", points: 30, codes: ["C-ANSWER"] },
    { id: "s3.equipment", part: "cognitive", points: 20, codes: ["E-BEAKER", "E-VESSEL", "E-SIZE"] },
    ...dilutionProceduralRows("s3"),
  ],
  // ── ข้อ 5 ด่าน 4 เตรียม KMnO4 0.003 mol/L 75 mL จาก 0.050 mol/L ──
  4: [
    { id: "s4.vessel", part: "cognitive", points: 30, codes: ["E-NO75"] },
    { id: "s4.moles", part: "cognitive", points: 15, codes: ["C-MOL"] },
    { id: "s4.answer", part: "cognitive", points: 25, codes: ["C-ANSWER", "C-V75"] },
    { id: "s4.pipetteChoice", part: "cognitive", points: 10, codes: ["E-BEAKER"] },
    { id: "s4.split", part: "cognitive", points: 20, codes: ["P-NOSPLIT"] }, // อยู่ในตาราง Cognitive (Q9)
    ...dilutionProceduralRows("s4"),
  ],
};

// ═════════════════════════════════════════════════════════════════════
// ช่วงคลาดเคลื่อนของ "มือ" (ข้อ 3-5 และข้อ 9) — เทียบกับค่าที่ผู้เล่นคำนวณไว้เอง (ข้อ 1)
// ═════════════════════════════════════════════════════════════════════
export const TOLERANCE = {
  /** ข้อ 2 แถว Procedural: อ่านท้องน้ำ ภายใน ±0.05 mL = เต็ม (100), ±0.20 mL = 50 — เทียบกับ 10.00 mL */
  readMl: { full: 0.05, half: 0.2 },
  /** ข้อ 3 แถวชั่ง + ข้อ 9: ±0.05 g เต็ม (เจ้าของแก้ 2026-11-16 จาก ±0.02), ±0.10 g ได้ครึ่ง — เทียบกับค่าที่ตนคำนวณ (ไม่ปัด) */
  weighG: { full: 0.05, half: 0.1 },
  /** ข้อ 4/5 แถวปิเปตต์: ±0.05 mL เต็ม, ±0.20 mL ได้ครึ่ง — เทียบกับค่าที่ตนคำนวณ */
  pipetteMl: { full: 0.05, half: 0.2 },
  /**
   * ข้อ 3/4/5 แถวท้องน้ำ: ภายใน ±0.1 mL = เต็ม, ±0.3 mL = ครึ่ง (เทียบกับขีดบอกปริมาตร)
   * ด้านต่ำกว่าขีด (P-UNDER) ใช้ทั้งสองช่วง; ด้านเหนือขีดเกิน +0.1 mL = P-OVER ทำใหม่ (Q1)
   */
  meniscusMl: { full: 0.1, half: 0.3 },
  /** ค่าเผื่อทศนิยมลอยตัวเมื่อเทียบช่วง (ไม่ใช่ค่าจากตาราง) */
  floatEpsilon: 1e-9,
} as const;

// ═════════════════════════════════════════════════════════════════════
// ข้อ 3 "ผลต่อความเข้มข้น (ค่าจำลองที่ CTO เสนอ)" — สัดส่วนตัวละลายที่หายของด่าน 2
// ═════════════════════════════════════════════════════════════════════
export const SOLUTE_LOSS = {
  /** ไม่ชะบีกเกอร์: ตัวละลายหาย 2.0% */
  noRinseBeaker: 0.02,
  /** ไม่ชะแท่งแก้วคน: 0.5% */
  noRinseRod: 0.005,
  /** ไม่ละลายให้หมดก่อนเท: 3.0% */
  notDissolved: 0.03,
  /** ไม่ใช้กรวย: 1.0% */
  noFunnel: 0.01,
} as const;

// ═════════════════════════════════════════════════════════════════════
// ข้อ 2 ด่าน 1: บีกเกอร์สุ่มความคลาดเคลื่อน ±5-10% และเหตุผลที่ถูก
// ═════════════════════════════════════════════════════════════════════
export const BEAKER_NOISE = { minFraction: 0.05, maxFraction: 0.1 } as const;

/** ข้อ 2: เหตุผลถูก = "ปิเปตต์มีขีดบอกปริมาตรละเอียด บีกเกอร์บอกปริมาตรโดยประมาณ" */
export const STAGE1_CORRECT_REASON_ID = "fine-graduation";

// ═════════════════════════════════════════════════════════════════════
// ข้อ 3-5 คำตอบที่รับ
// ═════════════════════════════════════════════════════════════════════
export const ACCEPTED_ANSWERS = {
  /** ข้อ 3: "คำตอบ 2.3 g (รับ 2.3, 2.34, 2.338)" */
  stage2MassG: [2.3, 2.34, 2.338],
  /** ข้อ 4: "คำตอบ 10 mL (รับ 10, 10.0, 10.00)" */
  stage3VolumeMl: [10],
  /** ข้อ 4: ขั้นที่ 1 "0.0040 mol" */
  stage3Moles: [0.004],
  /** ข้อ 5: "จำนวนโมล 3 × 10⁻⁴ mol" */
  stage4Moles: [3e-4],
  /** ข้อ 5: "ปริมาตรสารตั้งต้น 6 mL (รับ 6, 6.0)" */
  stage4VolumeMl: [6],
  /** ข้อ 5: C-V75 = "คำนวณจาก 75 mL ได้ 4.5 mL" */
  stage4V75VolumeMl: 4.5,
} as const;

// ═════════════════════════════════════════════════════════════════════
// ข้อ 5 ด่าน 4: แบ่งใช้ 75 mL
// ═════════════════════════════════════════════════════════════════════
export const STAGE4_SPLIT_VOLUME_ML = 75;

// ═════════════════════════════════════════════════════════════════════
// ข้อ 6 คำแนะนำสอนซ่อมเสริมอัตโนมัติ (ร่าง ตามตาราง — ข้อความตรงตัวอักษร)
// ═════════════════════════════════════════════════════════════════════
export interface RemedialAdviceDef {
  codes: ErrorCode[];
  advice: string;
}

export const REMEDIAL_ADVICE: RemedialAdviceDef[] = [
  { codes: ["C-FACTOR", "C-UNIT"], advice: "ทบทวนการตั้งแฟกเตอร์เปลี่ยนหน่วยและการตัดหน่วย ให้นักเรียนเขียนหน่วยกำกับทุกพจน์" },
  { codes: ["C-MM"], advice: "ทบทวนการหามวลต่อโมลจากสูตรเคมี" },
  { codes: ["C-MOL", "C-V75"], advice: "ทบทวนว่าการเจือจางจำนวนโมลตัวละลายคงที่ และต้องคำนวณจากปริมาตรที่เตรียมจริง" },
  { codes: ["E-BEAKER", "E-VESSEL"], advice: "ทบทวนความละเอียดของอุปกรณ์วัดปริมาตร เปรียบเทียบบีกเกอร์ ปิเปตต์ ขวดกำหนดปริมาตร" },
  { codes: ["E-NO75", "E-SIZE"], advice: "อภิปรายว่าขวดกำหนดปริมาตรมีขนาดจำกัด ต้องเตรียมเกินแล้วแบ่งใช้" },
  { codes: ["P-RINSE-B", "P-RINSE-R"], advice: "สาธิตการชะบีกเกอร์และแท่งแก้วคน อธิบายว่าตัวละลายที่ติดค้างทำให้ความเข้มข้นต่ำ" },
  { codes: ["P-OVER", "P-UNDER", "P-ONESHOT"], advice: "สาธิตการปรับปริมาตรด้วยหลอดหยดและการอ่านท้องน้ำระดับสายตา" },
  { codes: ["P-WEIGH", "P-PIPETTE"], advice: "ฝึกการชั่งและการใช้ปิเปตต์ให้ได้ค่าตามที่คำนวณ" },
];

// ═════════════════════════════════════════════════════════════════════
// ข้อ 1 อันดับ + ข้อ 7 การส่งออก (พารามิเตอร์การเทียบ/ปัดเศษ ไม่ใช่ค่าคะแนน)
// ═════════════════════════════════════════════════════════════════════
export const RANKING = {
  /** เทียบความแม่นยำที่ทศนิยมกี่ตำแหน่งเมื่อตัดสิน "เสมอ" (กันเลขทศนิยมลอยตัว) — เสมอแล้วดูเวลา (Q11) */
  accuracyTieDigits: 6,
  /** ข้อ 10 / ADR 0003: เทียบคะแนนด่านที่ทศนิยมกี่ตำแหน่งเมื่อตัดสิน "เสมอ" — ไม่ปัดเป็นจำนวนเต็มหรือ 1 ตำแหน่ง (ปัดเฉพาะตอนแสดง) */
  scoreTieDigits: 6,
} as const;

// ═════════════════════════════════════════════════════════════════════
// ข้อ 10 คำใบ้และคะแนนด่าน (docs/SCORING.md ข้อ 10 + docs/adr/0003)
// ═════════════════════════════════════════════════════════════════════
export const HINT = {
  /** ADR 0003 ข้อ 3: ข้อละ 3 ระดับ (1 ทวนหลักการ, 2 ชี้ส่วนที่ควรดู, 3 บอกเกือบครบ) เปิดทีละระดับตามลำดับ */
  maxLevel: 3,
  /** ข้อ 10: ตัวคูณของข้อที่เปิดคำใบ้ ตามระดับสูงสุดที่เปิดในด่านนั้น (ข้อที่ไม่เปิด × 1.00) ไม่บวกกันระหว่างระดับ */
  multiplier: { 1: 0.85, 2: 0.7, 3: 0.5 },
  /** ADR 0003 ข้อ 4: ร้อยละที่หักของคะแนนที่ได้ในข้อนั้น (ใช้แสดง "หัก 15%") ต้องเท่ากับ (1 − ตัวคูณ) × 100 */
  deductPct: { 1: 15, 2: 30, 3: 50 },
} as const;

export const MISSION_SCORE = {
  /** ข้อ 10: คะแนนด่าน = (Cognitive หลังคูณ + Procedural หลังคูณ) ÷ divisor (สูตรเฉลี่ยเป็นค่าที่ CTO ตั้ง รอเจ้าของยืนยัน) */
  partsDivisor: 2,
  /** คะแนนด่านเต็ม และคะแนนรวม 4 ด่านเต็ม (ใช้แสดง "จาก 100" / "จาก 400") */
  max: 100,
  overallMax: 400,
  /** ค่าที่เก็บ/เทียบปัดทศนิยมกี่ตำแหน่งเพื่อกันเลขลอยตัว (0.85 × 35 ฯลฯ) — ไม่ใช่การปัดคะแนนจริง */
  floatDigits: 6,
  /** แสดงผล: ทศนิยม 1 ตำแหน่งเมื่อมีเศษ (SPEC R3 H-06) */
  displayDecimals: 1,
} as const;

export const EXPORT = {
  /** ความแม่นยำ % ในไฟล์ Excel ปัดทศนิยม 4 ตำแหน่ง */
  accuracyDecimals: 4,
  /** ค่าที่คำนวณ/ชั่ง/ความเข้มข้นในไฟล์ Excel ใช้เลขนัยสำคัญ 6 ตัว */
  valueSigFigs: 6,
} as const;

// ═════════════════════════════════════════════════════════════════════
// ASSUMPTION — ค่าที่ SCORING.md ไม่ได้กำหนด (สมมติฐานของ Dev, ดู OPEN-QUESTIONS.md)
// ═════════════════════════════════════════════════════════════════════
export const ASSUMPTION = {
  /** Q4: รับคำตอบที่เป็นค่าจริงไม่ปัด ปัดเป็นเลขนัยสำคัญ ≥ minSigFigs ตัว (เช่น 2.3376 g, 9.9975 mL) นอกเหนือจากรายการในตาราง
   *  ตั้งเป็น false เพื่อรับเฉพาะค่าที่ระบุในตารางตรงตัว */
  acceptRoundingsOfExact: true,
  acceptMinSigFigs: 2,
  acceptMaxSigFigs: 7,

  /** Q16: ความคลาดเคลื่อนในการตรวจแฟกเตอร์ (ตารางไม่ระบุ) */
  factor: {
    /** มวลต่อโมลต้องตรง 58.44 ±0.005 g/mol (ทศนิยม 2 ตำแหน่ง) */
    molarMassAbsTol: 0.005,
    /** ค่าอื่นของแฟกเตอร์ (ความเข้มข้น, การเปลี่ยนหน่วย) เทียบสัมพัทธ์ */
    valueRelTol: 1e-3,
    /** ตรวจผลคูณของ chain กับค่าจริงแบบสัมพัทธ์ */
    productRelTol: 1e-6,
  },

  /** Q15: พารามิเตอร์จำลองแล็บ (ตารางไม่ระบุ) */
  simulation: {
    /** ปริมาตร 1 หยดจากหลอดหยด (≈ 20 หยด/mL) */
    dropVolumeMl: 0.05,
    /** น้ำกลั่นที่ใช้ละลายในบีกเกอร์ ถ้า action ไม่ระบุ */
    dissolveWaterMl: 30,
    /** น้ำกลั่นที่ใช้ชะ 1 ครั้ง ถ้า action ไม่ระบุ */
    rinseWaterMl: 10,
    /** ปริมาตรที่ปัดเศษเพื่อกันเลขทศนิยมลอยตัว (6 ตำแหน่ง) */
    volumeRoundDigits: 6,
    /** ค่าตัวเลขใน action (กรัม, mL, จำนวนหยด) ที่มากกว่านี้ถือเป็นข้อมูลเสีย ถูก ignore (กันผลรวมล้นเป็น Infinity/NaN) */
    maxInputValue: 1e6,
    /** ปริมาตรที่ต้องแบ่งใช้ในด่าน 4 ต้องตรง 75 mL ±ค่านี้ (Q18) */
    splitToleranceMl: 0.5,
  },

  /** Q6: ความหมายของ "เติมเป็นช่วง" — ต้องเติมน้ำ (add-water/dropper) อย่างน้อยกี่ครั้งหลังสารอยู่ในขวด */
  minAdditionsForStaged: 2,

  /** Q14: ตัวเลือกเหตุผลด่าน 1 (ถ้อยคำเป็นร่าง รอ UX/CTO ยืนยัน) */
  stage1Reasons: [
    { id: "fine-graduation", textTh: "ปิเปตต์มีขีดบอกปริมาตรละเอียด บีกเกอร์บอกปริมาตรโดยประมาณ" },
    { id: "bigger-capacity", textTh: "บีกเกอร์จุได้มากกว่า จึงตวงได้แม่นกว่า" },
    { id: "faster", textTh: "ปิเปตต์ใช้เร็วกว่า" },
    { id: "cheaper", textTh: "บีกเกอร์ราคาถูกกว่า" },
  ],
} as const;

// ═════════════════════════════════════════════════════════════════════
// ผลรวมคะแนนเต็มต่อด่าน (ใช้ตรวจความสอดคล้อง ข้อ 1: Cognitive/Procedural 0-100)
// ═════════════════════════════════════════════════════════════════════
export function maxPointsOf(mission: MissionId, part: "cognitive" | "procedural"): number {
  return SCORE_TABLE[mission].filter((r) => r.part === part).reduce((s, r) => s + r.points, 0);
}
