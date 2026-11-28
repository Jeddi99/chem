import type { ErrorCode, ErrorDomain, ErrorRecord } from "./types";

/**
 * รหัสข้อผิดพลาดหัวข้อ 5.1 ความเข้มข้นของสารละลาย → ด้าน + คำอธิบายไทย
 * ด้านมาจากอักษรนำหน้า:
 *  - C = แนวคิดและความหมายหน่วย (calculation)
 *  - E = การตั้งแฟกเตอร์และตัดหน่วย (equipment)
 *  - P = คำตอบสุดท้าย (procedural)
 */
export const ERROR_CODE_INFO: Record<ErrorCode, { domain: ErrorDomain; labelTh: string }> = {
  "C-SOLUTE": { domain: "calculation", labelTh: "ระบุตัวละลายหรือมวลสารละลาย (ตัวละลาย + ตัวทำละลาย) ผิด" },
  "C-MEANING": { domain: "calculation", labelTh: "ตีความหมายของหน่วยความเข้มข้นไม่ถูกต้อง" },
  "C-PPM": { domain: "calculation", labelTh: "คำนวณหรือเข้าใจหน่วยส่วนในล้านส่วน (ppm) ผิด" },
  "C-MM": { domain: "calculation", labelTh: "คำนวณมวลต่อโมลจากสูตรเคมีไม่ถูกต้อง" },
  "C-SOLVENT": { domain: "calculation", labelTh: "สับสนระหว่างตัวทำละลาย (kg) ในโมแลลิตีกับสารละลาย (L) ในโมลาริตี" },
  "C-MOLEFRAC": { domain: "calculation", labelTh: "หาเศษส่วนโมล (X) หรือผลรวมเศษส่วนโมลไม่ถูกต้อง" },
  "C-MOL": { domain: "calculation", labelTh: "เปลี่ยนมวลเป็นจำนวนโมลไม่ถูกต้อง" },
  "C-DENSITY": { domain: "calculation", labelTh: "ไม่เข้าใจบทบาทของความหนาแน่นในการเชื่อมมวลกับปริมาตรของสารละลาย" },
  "E-FACTOR": { domain: "equipment", labelTh: "ตั้งแฟกเตอร์เปลี่ยนหน่วยผิดหรือวางกลับด้านจนหน่วยไม่ตัดกัน" },
  "E-UNIT": { domain: "equipment", labelTh: "ลืมหรือใส่แฟกเตอร์เปลี่ยนหน่วย (mL↔L หรือ g↔kg) ผิด" },
  "E-MM": { domain: "equipment", labelTh: "เลือกแฟกเตอร์มวลต่อโมลผิดค่า หรือผิดสาร" },
  "E-DENSITY": { domain: "equipment", labelTh: "เลือกหรือวางแฟกเตอร์ความหนาแน่นผิด" },
  "P-ANSWER": { domain: "procedural", labelTh: "คำตอบสุดท้ายไม่ตรงตามค่าที่ถูกต้อง" },
};

/** ลำดับรหัสมาตรฐาน (ใช้เรียงผลและตัดสินเมื่อจำนวนเท่ากัน) */
export const ERROR_CODE_ORDER: readonly ErrorCode[] = Object.keys(ERROR_CODE_INFO) as ErrorCode[];

export const ERROR_DOMAIN_ORDER: readonly ErrorDomain[] = ["calculation", "equipment", "procedural"];

export const ERROR_DOMAIN_LABEL_TH: Record<ErrorDomain, string> = {
  calculation: "แนวคิดและความหมายหน่วย",
  equipment: "การตั้งแฟกเตอร์และตัดหน่วย",
  procedural: "คำตอบและความแม่นยำ",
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
