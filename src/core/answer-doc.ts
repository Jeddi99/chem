/**
 * ชนิดข้อมูลของ "เฉลยวิธีคิดรายด่าน" — ชนิดเท่านั้น (ไม่มีเนื้อหา) จึงอยู่ใน core สาธารณะได้
 * เนื้อหาเฉลยอยู่ที่ answer-docs.ts (ฝั่งเซิร์ฟเวอร์/mock เท่านั้น) ส่งถึงเครื่องนักเรียนผ่าน GameStore.getMissionAnswer หลังครูปิดด่านแล้วเท่านั้น (Dev 8)
 *
 * ข้อความ "Rich": ข้อความธรรมดา + เครื่องหมาย `_{…}` = ตัวห้อย, `^{…}` = ตัวยก (หน้าจอแปลงเป็น <sub>/<sup>) · "KMnO4" ถูกแปลงเป็น KMnO₄ ตอนแสดงเสมอ
 */
import type { MissionId } from "./types";

export type AnswerRich = string;

/** เศษส่วนแบบเดียวกับตัวต่อบล็อก (nv/nu = ตัวเศษค่า/หน่วย, dv/du = ตัวส่วน) cn/cd = หน่วยถูกตัด (ขีดฆ่า) */
export interface AnswerFraction {
  nv: AnswerRich;
  nu: string;
  dv?: AnswerRich;
  du?: string;
  cn?: boolean;
  cd?: boolean;
}

export type AnswerBlock =
  | { t: "p"; text: AnswerRich }
  | { t: "sub"; text: AnswerRich }
  | { t: "calc"; parts: AnswerFraction[]; res: AnswerRich }
  | { t: "steps"; items: AnswerRich[] }
  | { t: "facts"; rows: Array<[string, string]> }
  /** ช่องแทรกแถว Molecular X-Ray (ผู้เรียกใส่เมื่อธงเปิดเท่านั้น) */
  | { t: "xray" };

export interface AnswerSection {
  title: AnswerRich;
  blocks: AnswerBlock[];
}

export interface AnswerDoc {
  mission: MissionId;
  title: AnswerRich;
  sections: AnswerSection[];
  /** หมายเหตุในกรอบเส้นประ (null = ไม่มี) */
  note: AnswerRich | null;
  /** บรรทัด "อ้างอิง: …" */
  source: string;
}

/** คำตอบของ GameStore.getMissionAnswer: locked = ครูยังไม่ปิดด่าน (ไม่ส่งเนื้อหาใด ๆ) */
export type MissionAnswerReply = { kind: "locked" } | { kind: "doc"; doc: AnswerDoc };
