import type { ErrorCode, ErrorDomain, ErrorRecord } from "./types";

/**
 * รหัสข้อผิดพลาด → ด้าน + คำอธิบายไทย
 * ด้านมาจากอักษรนำหน้า: C = Calculation, E = Equipment, P = Procedural
 * (docs/SCORING.md ข้อ 1 บรรทัด "ทุกข้อผิดพลาดมีรหัสและด้าน")
 * หมายเหตุ: P-NOSPLIT อยู่ในตาราง Cognitive ของด่าน 4 แต่ด้านของรหัส = procedural ตามอักษรนำหน้า (OPEN-QUESTIONS Q9)
 */
export const ERROR_CODE_INFO: Record<ErrorCode, { domain: ErrorDomain; labelTh: string }> = {
  "E-BEAKER": { domain: "equipment", labelTh: "ใช้บีกเกอร์แทนปิเปตต์ในการตวง" },
  "C-REASON": { domain: "calculation", labelTh: "เลือกเหตุผลการเลือกอุปกรณ์ไม่ถูกต้อง" },
  "P-READ": { domain: "procedural", labelTh: "อ่านระดับท้องน้ำได้ปริมาตรคลาดเกินช่วง" },
  "C-FACTOR": { domain: "calculation", labelTh: "แฟกเตอร์ผิดหรือกลับด้าน" },
  "C-UNIT": { domain: "calculation", labelTh: "ลืมหรือใส่แฟกเตอร์เปลี่ยนหน่วย mL→L ผิด" },
  "C-MM": { domain: "calculation", labelTh: "มวลต่อโมลผิด" },
  "C-ANSWER": { domain: "calculation", labelTh: "คำตอบผิด" },
  "E-VESSEL": { domain: "equipment", labelTh: "ใช้บีกเกอร์ (หรือไม่เลือกภาชนะ) ปรับปริมาตรแทนขวดกำหนดปริมาตร" },
  "E-SIZE": { domain: "equipment", labelTh: "เลือกขวดกำหนดปริมาตรผิดขนาด" },
  "P-WEIGH": { domain: "procedural", labelTh: "ชั่งคลาดจากค่าที่ตนคำนวณ" },
  "P-DISSOLVE": { domain: "procedural", labelTh: "เทลงขวดก่อนละลายในบีกเกอร์จนหมด" },
  "P-FUNNEL": { domain: "procedural", labelTh: "ไม่เทลงขวดผ่านกรวย" },
  "P-RINSE-B": { domain: "procedural", labelTh: "ไม่ชะบีกเกอร์ด้วยน้ำกลั่นแล้วเทลงขวด" },
  "P-RINSE-R": { domain: "procedural", labelTh: "ไม่ชะแท่งแก้วคนด้วยน้ำกลั่นแล้วเทลงขวด" },
  "P-SWIRL": { domain: "procedural", labelTh: "ไม่หมุนวนขวดก่อนปรับปริมาตร" },
  "P-ONESHOT": { domain: "procedural", labelTh: "ไม่เติมน้ำกลั่นเป็นช่วง/ไม่ใช้หลอดหยดช่วงสุดท้าย" },
  "P-UNDER": { domain: "procedural", labelTh: "ท้องน้ำต่ำกว่าขีด" },
  "P-OVER": { domain: "procedural", labelTh: "ปรับปริมาตรเกินขีด (ต้องทำใหม่)" },
  "C-MOL": { domain: "calculation", labelTh: "จำนวนโมลผิด" },
  "P-PIPETTE": { domain: "procedural", labelTh: "ปิเปตต์คลาดจากค่าที่ตนคำนวณ" },
  "P-TRANSFER": { domain: "procedural", labelTh: "ไม่ปล่อยสารลงขวดกำหนดปริมาตรโดยตรง" },
  "E-NO75": { domain: "equipment", labelTh: "พยายามเตรียม 75 mL ในบีกเกอร์/ภาชนะอื่น แทนขวด 100 mL" },
  "C-V75": { domain: "calculation", labelTh: "คำนวณจาก 75 mL (ได้ 4.5 mL) แทน 100 mL" },
  "P-NOSPLIT": { domain: "procedural", labelTh: "ไม่แบ่งสารละลาย 75 mL ออกมาใช้หลังเตรียมเสร็จ" },
};

/** ลำดับรหัสมาตรฐาน (ใช้เรียงผลและตัดสินเมื่อจำนวนเท่ากัน) — ตามลำดับที่ปรากฏใน SCORING.md */
export const ERROR_CODE_ORDER: readonly ErrorCode[] = Object.keys(ERROR_CODE_INFO) as ErrorCode[];

export const ERROR_DOMAIN_ORDER: readonly ErrorDomain[] = ["calculation", "equipment", "procedural"];

export const ERROR_DOMAIN_LABEL_TH: Record<ErrorDomain, string> = {
  calculation: "Calculation (การคำนวณ)",
  equipment: "Equipment (การเลือกอุปกรณ์)",
  procedural: "Procedural (ขั้นตอนปฏิบัติ)",
};

export function domainOf(code: ErrorCode): ErrorDomain {
  return ERROR_CODE_INFO[code].domain;
}

export function toErrorRecord(code: ErrorCode): ErrorRecord {
  return { code, domain: domainOf(code) };
}

export function isErrorCode(value: string): value is ErrorCode {
  return Object.prototype.hasOwnProperty.call(ERROR_CODE_INFO, value);
}

/** เรียงรหัสตามลำดับมาตรฐานและตัดตัวซ้ำ */
export function sortUniqueCodes(codes: Iterable<ErrorCode>): ErrorCode[] {
  const set = new Set(codes);
  return ERROR_CODE_ORDER.filter((c) => set.has(c));
}
