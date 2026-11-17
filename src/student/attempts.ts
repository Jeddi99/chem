/**
 * ตัวช่วยสร้าง/อัปเดต "ครั้งที่ทำ" ให้หน้าจอทุกด่านใช้ร่วมกัน
 * การให้คะแนนอยู่ฝั่งที่เก็บข้อมูลเท่านั้น (Dev 8: `scoreAttempt` ไม่อยู่ในบันเดิลฝั่ง client — เฉลยค่าที่รับไม่ถูกส่งถึงเครื่องนักเรียน):
 * ครั้งที่ "ปิดรอให้คะแนน" = status "completed" + result null + inProgress false → GameStore.saveAttempt ให้คะแนนแล้วคืนครั้งที่มีผลกลับมา
 * ทุกฟังก์ชันเป็น pure: คืนอ็อบเจ็กต์ใหม่ ผู้เรียกต้องส่งต่อให้ ctx.saveAttempt() (บันทึกทุกการกระทำ)
 */
import { runLab } from "@/core";
import type { CalcSubmission, LabAction, LabState, MissionId } from "@/core";
import type { PlayerSession, StoredAttempt } from "@/store";

export function attemptId(s: Pick<PlayerSession, "roomId" | "studentNumber">, mission: MissionId, no: number): string {
  return `${s.roomId}:${s.studentNumber}:m${mission}:a${no}`;
}

/** seed ของแล็บต่อครั้งที่ทำ (ใช้สุ่มความคลาดเคลื่อนบีกเกอร์ — เล่นซ้ำได้ผลเดิม) */
export function seedOf(s: Pick<PlayerSession, "roomId" | "studentNumber">, mission: MissionId, no: number): string {
  return `${s.roomId}:${s.studentNumber}:${mission}:${no}`;
}

/** ครั้งที่ทำของด่านนี้ เรียงตามครั้งที่ */
export function attemptsOf(all: readonly StoredAttempt[], mission: MissionId): StoredAttempt[] {
  return all.filter((a) => a.mission === mission).sort((a, b) => a.attemptNo - b.attemptNo);
}

/** ครั้งที่ยังทำอยู่ (ยังไม่ส่งผล/ยังไม่เกินขีด/ครูยังไม่ปิดด่าน) — มีได้ไม่เกิน 1 ครั้งต่อด่าน */
export function openAttempt(all: readonly StoredAttempt[], mission: MissionId): StoredAttempt | null {
  const open = attemptsOf(all, mission).filter((a) => a.inProgress);
  return open.length ? open[open.length - 1] : null;
}

/** ครั้งที่จบมีผล (completed) ล่าสุดของด่าน */
export function lastResult(all: readonly StoredAttempt[], mission: MissionId): StoredAttempt | null {
  const done = attemptsOf(all, mission).filter((a) => a.status === "completed");
  return done.length ? done[done.length - 1] : null;
}

export function nextAttemptNo(all: readonly StoredAttempt[], mission: MissionId): number {
  const list = attemptsOf(all, mission);
  return list.length ? list[list.length - 1].attemptNo + 1 : 1;
}

export function createAttempt(
  session: PlayerSession,
  mission: MissionId,
  attemptNo: number,
  nowMs: number,
  init: { calc?: CalcSubmission | null; ui?: Record<string, unknown> } = {},
): StoredAttempt {
  return {
    id: attemptId(session, mission, attemptNo),
    roomId: session.roomId,
    player: { classroom: session.classroom, studentNumber: session.studentNumber },
    mission,
    attemptNo,
    seed: seedOf(session, mission, attemptNo),
    calc: init.calc ?? null,
    actions: [],
    startedAtMs: nowMs,
    endedAtMs: null,
    durationSec: null,
    // ยังไม่จบ = core ถือเป็น "incomplete" ที่ไม่มีผล (inProgress = true จนกว่าจะส่งผล/เกินขีด/ครูปิดด่าน)
    status: "incomplete",
    result: null,
    inProgress: true,
    ui: init.ui,
  };
}

/** สถานะแล็บ ณ ตอนนี้ (เล่นการกระทำทั้งหมดซ้ำจาก seed เดิม) */
export function labOf(a: StoredAttempt): LabState {
  return runLab(a.mission, a.actions, a.seed).state;
}

export function withCalc(a: StoredAttempt, calc: CalcSubmission | null): StoredAttempt {
  return { ...a, calc };
}

export function withUi(a: StoredAttempt, patch: Record<string, unknown>): StoredAttempt {
  return { ...a, ui: { ...(a.ui ?? {}), ...patch } };
}

/** ปิดครั้งนี้เพื่อรอที่เก็บให้คะแนน: เกินขีด (lab = redo-required) → "redo" ไม่มีผล · อื่น ๆ → "completed" ผลว่างจนกว่าที่เก็บตอบกลับ */
function close(a: StoredAttempt, nowMs: number, redo = false): StoredAttempt {
  return {
    ...a,
    status: redo ? "redo" : "completed",
    result: null,
    inProgress: false,
    endedAtMs: nowMs,
    durationSec: Math.max(0, Math.round((nowMs - a.startedAtMs) / 1000)),
  };
}

/**
 * บันทึกการกระทำหนึ่งอย่าง — ถ้าหลังการกระทำนี้ท้องน้ำเกินขีด (core status "redo-required")
 * ครั้งนี้ปิดเป็น status "redo" (ยังนับเป็นครั้งที่ทำ) และไม่รับการกระทำต่อ ผู้เรียกต้องสร้างครั้งใหม่ (createAttempt + nextAttemptNo)
 */
export function recordAction(a: StoredAttempt, action: LabAction, nowMs: number): StoredAttempt {
  if (!a.inProgress) return a;
  const next: StoredAttempt = { ...a, actions: [...a.actions, action] };
  const lab = runLab(next.mission, next.actions, next.seed).state;
  if (lab.status === "redo-required") return close(next, nowMs, true);
  return next;
}

/** ส่งผล: เติมการกระทำ finish แล้วให้คะแนนด้วย core */
export function finishAttempt(a: StoredAttempt, nowMs: number): StoredAttempt {
  if (!a.inProgress) return a;
  return close({ ...a, actions: [...a.actions, { type: "finish" }] }, nowMs);
}

/** "mm:ss" จากวินาที (ใช้เฉพาะหน้าผล ห้ามแสดงในหน้าแล็บ) */
export function fmtDuration(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return "-";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** แสดงความแม่นยำ 2 ตำแหน่ง เช่น 99.98 */
export function fmtPct(p: number | null): string {
  return p === null || !Number.isFinite(p) ? "-" : p.toFixed(2);
}

/** บันทึกการกระทำหลายอย่างต่อเนื่อง (เช่น เลือกภาชนะ + เท) — ถ้าเกินขีดกลางทางครั้งนี้ปิดเป็น "redo" และการกระทำที่เหลือไม่ถูกบันทึก */
export function recordActions(a: StoredAttempt, actions: readonly LabAction[], nowMs: number): StoredAttempt {
  let cur = a;
  for (const act of actions) cur = recordAction(cur, act, nowMs);
  return cur;
}

/** ครั้งที่เกินขีดแล้วยังไม่ได้เททิ้งทำใหม่ (ครั้งล่าสุดของด่านเป็น status "redo") */
export function pendingRedo(all: readonly StoredAttempt[], mission: MissionId): StoredAttempt | null {
  const list = attemptsOf(all, mission);
  const last = list.length ? list[list.length - 1] : null;
  return last && last.status === "redo" && !last.inProgress ? last : null;
}

/** ปิดครั้งที่ทำที่ผู้เล่นเททิ้งเองเป็น "ไม่เสร็จ" (ไม่มีผล ไม่เข้าอันดับ) แล้วผู้เรียกสร้างครั้งใหม่ */
export function abandonAttempt(a: StoredAttempt, nowMs: number): StoredAttempt {
  if (!a.inProgress) return a;
  return { ...a, inProgress: false, status: "incomplete", result: null, endedAtMs: nowMs, durationSec: Math.max(0, Math.round((nowMs - a.startedAtMs) / 1000)) };
}

/** ครั้งที่ปิดแล้วแต่ที่เก็บยังไม่ให้คะแนน (รอคำตอบจาก saveAttempt) — หน้าจอห้ามแสดงหน้าผลจากครั้งนี้ */
export function isAwaitingScore(a: Pick<StoredAttempt, "inProgress" | "status" | "result">): boolean {
  return !a.inProgress && a.status === "completed" && a.result === null;
}
