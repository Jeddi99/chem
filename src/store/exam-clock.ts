/**
 * นาฬิกาสอบรวมทั้งห้อง (การ์ด Dev 8b) — ฟังก์ชันบริสุทธิ์ที่ PgStore, mock-store และหน้าสอบใช้ร่วมกัน (ไม่มีเฉลย ไม่อ่านเวลาเครื่องเอง)
 *
 * กติกา
 *  - จุดเริ่ม = เวลาของเซิร์ฟเวอร์ที่ครูเปิดขั้นสอบ · จุดสิ้นสุด = +10 นาที (EXAM_DURATION_MS) ทุกเครื่องเหมือนกัน
 *  - เซิร์ฟเวอร์รับร่าง/คำตอบจนถึงจุดสิ้นสุด + 3 วินาที (EXAM_GRACE_MS) เลยจากนั้นปฏิเสธ และปิดแถวที่ค้างให้เองด้วยคำตอบที่บันทึกไว้ (ข้อที่ไม่ตอบว่าง)
 *  - เครื่องนักเรียนคำนวณเวลาที่เหลือจาก (จุดสิ้นสุด − เวลาของเซิร์ฟเวอร์ ณ ตอนอ่านห้อง) ชดเชยด้วย offset จึงไม่ขึ้นกับนาฬิกาเครื่อง
 */
import { EXAM_DURATION_MS, EXAM_GRACE_MS } from "./types";
import type { ExamClock, ExamPhaseId, ExamState, RoomState } from "./types";

/** ขั้นของห้องที่เป็นขั้นสอบ → รหัสชุดข้อสอบ */
export const EXAM_PHASE_OF_ROOM = { pretest: "pre", posttest: "post" } as const;

/** สร้างนาฬิกาจากเวลาที่ครูเปิดขั้นสอบ */
export function examClockOf(phase: ExamPhaseId, openedAtMs: number): ExamClock {
  return { phase, startedAtMs: openedAtMs, endsAtMs: openedAtMs + EXAM_DURATION_MS };
}

/** นาฬิกาของขั้นที่ห้องอยู่ตอนนี้ (null = ไม่ใช่ขั้นสอบ หรือยังไม่มีจุดเริ่ม) */
export function examClockForRoom(room: Pick<RoomState, "phase" | "examClock">, phase: ExamPhaseId): ExamClock | null {
  return room.examClock && room.examClock.phase === phase ? room.examClock : null;
}

/** เซิร์ฟเวอร์ยังรับคำตอบ/ร่างอยู่ไหม ณ เวลา nowMs (ของเซิร์ฟเวอร์) */
export const examAcceptsAt = (endsAtMs: number, nowMs: number): boolean => nowMs <= endsAtMs + EXAM_GRACE_MS;

/**
 * เวลาที่เหลือ (มิลลิวินาที ไม่ติดลบ) ของเครื่องที่รู้เวลาเซิร์ฟเวอร์จากการอ่านห้องครั้งล่าสุด
 *   serverNowAtReadMs = room.serverNowMs · clientNowAtReadMs = Date.now() ตอนอ่าน · clientNowMs = Date.now() ตอนนี้
 * ผลไม่ขึ้นกับว่านาฬิกาเครื่องตรงหรือผิด (ผิดเท่าไรก็หักล้างกับ offset) — มีผลเฉพาะ "เวลาที่ผ่านไปตั้งแต่อ่านห้อง" ซึ่งเป็นช่วงสั้น
 */
export function examRemainingMs(endsAtMs: number, serverNowAtReadMs: number, clientNowAtReadMs: number, clientNowMs: number): number {
  const offset = serverNowAtReadMs - clientNowAtReadMs;
  return Math.max(0, endsAtMs - (clientNowMs + offset));
}

/**
 * ปิดร่างที่ค้างเมื่อหมดเวลา: ส่งคำตอบที่เลือกไว้ให้ ณ จุดสิ้นสุด (submittedBy = timeout) ข้อที่ไม่ตอบคงว่าง — ไม่แตะคำตอบใด ๆ
 * (ส่งแล้ว = คืนเดิม)
 */
export function finalizeExamAtDeadline(state: ExamState, endsAtMs: number): ExamState {
  if (state.submittedAtMs !== null) return state;
  return { ...state, submittedAtMs: endsAtMs, submittedBy: "timeout" };
}
