/**
 * ตรวจและทำความสะอาดข้อมูลที่ผู้เล่น (client) ส่งมาก่อนเก็บลงฐานข้อมูล — ฝั่งเซิร์ฟเวอร์ไม่เชื่อสิ่งที่ client ส่ง
 * - ไม่รับค่าคะแนน/ผล/สถานะ/seed/ระยะเวลาจาก client เลย (เซิร์ฟเวอร์คำนวณซ้ำจากบันทึกการกระทำด้วย core)
 * - จำกัดขนาด/ชนิดของ actions, calc, ui, คำตอบสอบ
 */
import { OPTION_IDS, PUBLIC_TEST_ITEMS } from "@/core";
import type { CalcSubmission, ExamAnswer, LabAction, MissionId } from "@/core";

export class BadRequestError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

export const MAX_ACTIONS = 5000;
const MAX_JSON_BYTES = 200_000;

const ACTION_TYPES = new Set<string>(["select-reason", "select-vessel", "measure-liquid", "weigh", "dissolve", "pour", "rinse", "swirl", "add-water", "dropper", "split-off", "finish"]);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function jsonSize(x: unknown): number {
  try {
    return JSON.stringify(x)?.length ?? 0;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

export interface CleanAttemptInput {
  mission: MissionId;
  attemptNo: number;
  calc: CalcSubmission | null;
  actions: LabAction[];
  startedAtMs: number;
  /** client บอกว่าครั้งนี้ปิดแล้ว (ส่งผล/เกินขีด/เททิ้ง) — เซิร์ฟเวอร์ตรวจซ้ำด้วย core ว่าปิดจริงไหม */
  claimsClosed: boolean;
  ui: Record<string, unknown> | null;
}

export function cleanAttemptInput(raw: unknown): CleanAttemptInput {
  if (!isObj(raw)) throw new BadRequestError("รูปแบบครั้งที่ทำไม่ถูกต้อง");
  const mission = raw.mission;
  if (mission !== 1 && mission !== 2 && mission !== 3 && mission !== 4) throw new BadRequestError("ด่านไม่ถูกต้อง");
  const attemptNo = raw.attemptNo;
  if (typeof attemptNo !== "number" || !Number.isInteger(attemptNo) || attemptNo < 1 || attemptNo > 200) throw new BadRequestError("ครั้งที่ทำไม่ถูกต้อง");
  const actions = raw.actions;
  if (!Array.isArray(actions) || actions.length > MAX_ACTIONS) throw new BadRequestError("บันทึกการกระทำไม่ถูกต้อง");
  for (const a of actions) {
    if (!isObj(a) || typeof a.type !== "string" || !ACTION_TYPES.has(a.type)) throw new BadRequestError("พบการกระทำที่ไม่รู้จัก");
  }
  if (jsonSize(actions) > MAX_JSON_BYTES * 3) throw new BadRequestError("บันทึกการกระทำใหญ่เกินไป");
  let calc: CalcSubmission | null = null;
  if (raw.calc !== null && raw.calc !== undefined) {
    if (!isObj(raw.calc) || !Array.isArray(raw.calc.steps) || raw.calc.steps.length > 4 || jsonSize(raw.calc) > MAX_JSON_BYTES) throw new BadRequestError("ผลคำนวณไม่ถูกต้อง");
    calc = raw.calc as unknown as CalcSubmission;
  }
  // เวลาเริ่มของ client ใช้เป็นข้อมูลอ้างอิง (และขอบบนของเวลาที่อ้าง) เท่านั้น: นอกช่วงปี 2001-2100 ถือว่าไม่ได้ส่ง (0 → เซิร์ฟเวอร์ใช้เวลาของตัวเอง) กันค่าที่ล้นชนิด bigint ของฐานข้อมูล
  const startedAtMs = typeof raw.startedAtMs === "number" && Number.isFinite(raw.startedAtMs) && raw.startedAtMs >= 1e12 && raw.startedAtMs <= 4.1e12 ? Math.round(raw.startedAtMs) : 0;
  let ui: Record<string, unknown> | null = null;
  if (raw.ui !== null && raw.ui !== undefined) {
    if (!isObj(raw.ui) || jsonSize(raw.ui) > MAX_JSON_BYTES / 2) throw new BadRequestError("สถานะหน้าจอใหญ่เกินไป");
    ui = raw.ui;
  }
  return { mission, attemptNo, calc, actions: actions as LabAction[], startedAtMs, claimsClosed: raw.inProgress === false, ui };
}

/** ที่ผู้เล่นอ้างถึงเมื่อขอคำใบ้: ด่าน + ครั้งที่ทำ เท่านั้น (ข้อและระดับสะสมเซิร์ฟเวอร์กำหนดเอง) */
export function cleanHintRef(raw: unknown): { mission: MissionId; attemptNo: number } {
  if (!isObj(raw)) throw new BadRequestError("รูปแบบคำขอคำใบ้ไม่ถูกต้อง");
  const { mission, attemptNo } = raw;
  if (mission !== 1 && mission !== 2 && mission !== 3 && mission !== 4) throw new BadRequestError("ด่านไม่ถูกต้อง");
  if (typeof attemptNo !== "number" || !Number.isInteger(attemptNo) || attemptNo < 1 || attemptNo > 200) throw new BadRequestError("ครั้งที่ทำไม่ถูกต้อง");
  return { mission, attemptNo };
}

const ITEM_IDS = new Set<number>(PUBLIC_TEST_ITEMS.map((i) => i.id));

export function cleanExamAnswers(raw: unknown): ExamAnswer[] {
  if (!Array.isArray(raw) || raw.length > 40) throw new BadRequestError("คำตอบสอบไม่ถูกต้อง");
  const byItem = new Map<number, ExamAnswer>();
  for (const a of raw) {
    if (!isObj(a) || typeof a.itemId !== "number" || !ITEM_IDS.has(a.itemId)) continue;
    if (typeof a.optionId !== "string" || !(OPTION_IDS as readonly string[]).includes(a.optionId)) continue;
    byItem.set(a.itemId, { itemId: a.itemId, optionId: a.optionId as ExamAnswer["optionId"] });
  }
  return [...byItem.values()];
}

export function cleanStudentNumber(n: unknown): number {
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 99) throw new BadRequestError("เลขที่ไม่ถูกต้อง");
  return n;
}

export function cleanClassroom(raw: unknown): string {
  if (typeof raw !== "string") throw new BadRequestError("ชื่อห้องเรียนไม่ถูกต้อง");
  const s = raw.trim().replace(/\s+/g, " ");
  if (s.length < 1 || s.length > 40) throw new BadRequestError("ชื่อห้องเรียนต้องยาว 1-40 ตัวอักษร");
  // ADR 0001: ไม่เก็บชื่อนักเรียน — ช่องนี้เป็นชื่อห้องเรียนเท่านั้น (ไม่ตัดสินเนื้อหา แต่กันตัวควบคุม)
  if (/[\u0000-\u001f\u007f]/.test(s)) throw new BadRequestError("ชื่อห้องเรียนมีอักขระที่ใช้ไม่ได้");
  return s;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function cleanRoomId(x: unknown): string {
  if (typeof x !== "string" || !UUID_RE.test(x)) throw new BadRequestError("รหัสห้องไม่ถูกต้อง");
  return x.toLowerCase();
}

export function cleanDeviceToken(x: unknown): string {
  if (typeof x !== "string" || x.length < 8 || x.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(x)) throw new BadRequestError("token เครื่องไม่ถูกต้อง");
  return x;
}
