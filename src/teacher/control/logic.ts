/**
 * ตรรกะล้วนของแผงควบคุมครู (/teacher/control) — ไม่แตะ React/เบราว์เซอร์ เพื่อเทสต์ได้
 * ข้อความทุกบรรทัดตามแบบ design/r2-full/teacher/02-control.html
 */
import { MISSION_IDS } from "@/core";
import type { MissionId, RoomPhase } from "@/core";
import { computeMissionProgress, hasResult, isOnTimeFor, phaseIndex } from "@/store/derive";
import { CLOSING_COUNTDOWN_MS, missionOfPhase } from "@/store/types";
import type { RoomState, TeacherSnapshot } from "@/store/types";

// ───────── ลำดับของคาบ (แถบ 6 ช่องใต้หัวหน้าจอ) ─────────

export interface StepDef {
  /** ขั้นของห้องที่ช่องนี้แทน */
  phase: RoomPhase;
  label: string;
  kind: "exam" | "mission";
}

export const MISSION_SHORT: Record<MissionId, string> = {
  1: "ร้อยละ & ppm",
  2: "โมลาริตี (M)",
  3: "โมแลล & เศษส่วนโมล",
  4: "เปลี่ยนหน่วยความเข้มข้น",
};

/** คำอธิบายสั้นของด่านที่จะเปิดถัดไป (บรรทัดใต้ปุ่มหลัก) */
export const MISSION_NEXT_HINT: Record<MissionId, string> = {
  1: "ด่าน 1: พื้นฐานสารละลาย ร้อยละ (%w/w) และ ppm ผู้เล่นเริ่มเมื่อครูกดเปิด",
  2: "ด่าน 2: โมลาริตี (M, mol/L) ผู้เล่นเริ่มเมื่อครูกดเปิด",
  3: "ด่าน 3: โมแลลิตี (m, mol/kg) และเศษส่วนโมล (X) ผู้เล่นเริ่มเมื่อครูกดเปิด",
  4: "ด่าน 4: การเปลี่ยนหน่วยความเข้มข้นด้วยความหนาแน่น ผู้เล่นเริ่มเมื่อครูกดเปิด",
};

export const STEPS: readonly StepDef[] = [
  { phase: "pretest", label: "สอบก่อนเรียน", kind: "exam" },
  ...MISSION_IDS.map((m): StepDef => ({ phase: `mission-${m}` as RoomPhase, label: `ด่าน ${m} ${MISSION_SHORT[m]}`, kind: "mission" })),
  { phase: "posttest", label: "สอบหลังเรียน", kind: "exam" },
];

export type StepStatus = "upcoming" | "active" | "closing" | "done";

export interface StepView {
  label: string;
  status: StepStatus;
  /** ข้อความในป้ายสถานะ */
  pill: string;
  pillClass: "no" | "info" | "warn" | "ok";
}

export function stepViews(room: Pick<RoomState, "phase" | "closedMissions" | "closing">): StepView[] {
  const now = phaseIndex(room.phase);
  return STEPS.map((s, i): StepView => {
    const stepIdx = i + 1; // lobby = 0
    const mission = missionOfPhase(s.phase);
    if (now > stepIdx) return { label: s.label, status: "done", pill: "ปิดแล้ว", pillClass: "ok" };
    if (now < stepIdx) return { label: s.label, status: "upcoming", pill: "ยังไม่เปิด", pillClass: "no" };
    // now === stepIdx: ขั้นปัจจุบัน
    if (mission) {
      if (room.closedMissions.includes(mission)) return { label: s.label, status: "done", pill: "ปิดแล้ว", pillClass: "ok" };
      if (room.closing && room.closing.mission === mission) return { label: s.label, status: "closing", pill: "กำลังปิด", pillClass: "warn" };
      return { label: s.label, status: "active", pill: "กำลังเล่น", pillClass: "info" };
    }
    return { label: s.label, status: "active", pill: "กำลังสอบ", pillClass: "info" };
  });
}

// ───────── ปุ่มหลักตามขั้น ─────────

export type PrimaryAction =
  /** กดแล้วเปิดขั้นถัดไปทันที */
  | { kind: "open"; label: string; hint: string }
  /** กดแล้วขึ้นหน้าต่างยืนยัน → เริ่มนับถอยหลัง 30 วินาที */
  | { kind: "close-mission"; mission: MissionId; label: string; hint: string }
  /** กำลังนับถอยหลัง — ปุ่มปิดใช้งาน (ไม่มีปุ่มยกเลิก) */
  | { kind: "counting"; label: string }
  /** จบเกมแล้ว (ใช้ปุ่มแท่นรางวัลอันดับรวมแทน) */
  | { kind: "finished" };

export const EXAM_HINT_OPEN = "นักเรียนเห็นข้อสอบทันที มีเวลา 10 นาที ไม่เฉลยหลังสอบ";
export const EXAM_HINT_CLOSE = "ข้อที่ยังไม่ตอบนับเป็นผิด ไม่แสดงเฉลย";

export function primaryAction(room: Pick<RoomState, "phase" | "closedMissions" | "closing">): PrimaryAction {
  if (room.closing) return { kind: "counting", label: "กำลังนับถอยหลัง" };
  switch (room.phase) {
    case "lobby":
      return { kind: "open", label: "เปิดสอบก่อนเรียน", hint: EXAM_HINT_OPEN };
    case "pretest":
      return { kind: "open", label: "ปิดสอบ และเปิดด่าน 1", hint: EXAM_HINT_CLOSE };
    case "posttest":
      return { kind: "open", label: "ปิดสอบ และจบเกม", hint: EXAM_HINT_CLOSE };
    case "closed":
      return { kind: "finished" };
    default: {
      const m = missionOfPhase(room.phase);
      if (!m) return { kind: "finished" };
      const nextLabel = m === 4 ? "สอบหลังเรียน" : `ด่าน ${m + 1}`;
      if (room.closedMissions.includes(m)) {
        const hint = m === 4 ? EXAM_HINT_OPEN : MISSION_NEXT_HINT[(m + 1) as MissionId];
        return { kind: "open", label: m === 4 ? "เปิดสอบหลังเรียน" : `เปิดด่าน ${m + 1}`, hint };
      }
      return { kind: "close-mission", mission: m, label: `ปิดด่าน ${m} และเปิดเฉลย`, hint: `มีนับถอยหลัง ${CLOSING_COUNTDOWN_MS / 1000} วินาที ครั้งที่ค้างบันทึกเป็น ไม่เสร็จ จากนั้นกดเปิด${nextLabel} เองอีกครั้ง` };
    }
  }
}

/** หัวการ์ด "ตอนนี้" + ป้ายสถานะ */
export interface NowHeading {
  title: string;
  pill: { text: string; className: "info" | "warn" | "ok"; check: boolean } | null;
}

export function nowHeading(room: Pick<RoomState, "phase" | "closedMissions" | "closing">): NowHeading {
  const m = missionOfPhase(room.phase);
  switch (room.phase) {
    case "lobby":
      return { title: "รอผู้เล่นเข้าห้อง", pill: null };
    case "pretest":
      return { title: "สอบก่อนเรียน", pill: { text: "กำลังสอบ (ทั้งห้อง 10 นาที)", className: "info", check: false } };
    case "posttest":
      return { title: "สอบหลังเรียน", pill: { text: "กำลังสอบ (ทั้งห้อง 10 นาที)", className: "info", check: false } };
    case "closed":
      return { title: "จบเกมแล้ว", pill: { text: "ปิดสอบหลังเรียนแล้ว", className: "ok", check: true } };
    default:
      if (!m) return { title: "", pill: null };
      if (room.closedMissions.includes(m)) return { title: `ด่าน ${m} ปิดแล้ว`, pill: { text: "เฉลยเปิดบนมือถือแล้ว", className: "ok", check: true } };
      if (room.closing) return { title: `ด่าน ${m} ${MISSION_SHORT[m]}`, pill: { text: "กำลังปิดด่าน", className: "warn", check: false } };
      return { title: `ด่าน ${m} ${MISSION_SHORT[m]}`, pill: { text: "กำลังเล่น", className: "info", check: false } };
  }
}

// ───────── นับถอยหลัง 30 วินาที ─────────

/** ส่วนต่างนาฬิกา: เวลาเซิร์ฟเวอร์ − เวลาเครื่องนี้ (ตอนรับข้อมูล ใช้กึ่งกลางของช่วงเรียก เพื่อตัดเวลาไป-กลับ) */
export function clockSkewMs(serverNowMs: number, clientBeforeMs: number, clientAfterMs: number): number {
  return serverNowMs - (clientBeforeMs + clientAfterMs) / 2;
}

export interface CountdownInfo {
  remainingMs: number;
  /** วินาทีที่แสดง (ปัดขึ้น ไม่เกิน 30) */
  seconds: number;
  /** ความกว้างแถบเวลา 0-100 */
  pct: number;
  expired: boolean;
}

export function countdownInfo(endsAtMs: number, skewMs: number, nowClientMs: number): CountdownInfo {
  const remainingMs = Math.max(0, endsAtMs - (nowClientMs + skewMs));
  const total = CLOSING_COUNTDOWN_MS;
  return {
    remainingMs,
    seconds: Math.min(total / 1000, Math.ceil(remainingMs / 1000)),
    pct: Math.min(100, Math.max(0, (remainingMs / total) * 100)),
    expired: remainingMs <= 0,
  };
}

// ───────── ตัวเลขบนการ์ดและเลขที่ในห้อง ─────────

export type SnapshotLike = Pick<TeacherSnapshot, "room" | "players" | "attempts" | "exams">;

export type ChipKind = "work" | "done" | "skip" | "blank";

/** สถานะของเลขที่ ณ ขั้นปัจจุบัน (ไม่มีข้อมูลหลุดเน็ต — ระบบไม่มี Presence) */
export function chipKind(s: SnapshotLike, studentNumber: number, joinedPhase: RoomPhase): ChipKind {
  const phase = s.room.phase;
  const m = missionOfPhase(phase);
  if (m) {
    if (hasResult(s.attempts, studentNumber, m)) return "done";
    if (!isOnTimeFor({ studentNumber, joinedPhase }, m)) return "blank";
    return s.room.closedMissions.includes(m) ? "skip" : "work";
  }
  if (phase === "pretest" || phase === "posttest" || phase === "closed") {
    const ph = phase === "pretest" ? "pre" : "post";
    const submitted = s.exams.some((e) => e.phase === ph && e.player.studentNumber === studentNumber);
    if (submitted) return "done";
    return phase === "closed" ? "skip" : "work";
  }
  return "work";
}

export interface FinishedStats {
  postSubmitted: number;
  total: number;
  completedAllMissions: number;
}

export function finishedStats(s: SnapshotLike): FinishedStats {
  const postSet = new Set(s.exams.filter((e) => e.phase === "post").map((e) => e.player.studentNumber));
  const total = s.players.length;
  const completedAllMissions = s.players.filter((p) => MISSION_IDS.every((m) => hasResult(s.attempts, p.studentNumber, m))).length;
  return { postSubmitted: s.players.filter((p) => postSet.has(p.studentNumber)).length, total, completedAllMissions };
}

export function closedMissionStats(s: SnapshotLike, mission: MissionId) {
  const prog = computeMissionProgress(s.room, s.players, s.attempts)[mission];
  return { submitted: prog.submitted, incomplete: prog.incomplete, blank: prog.blank };
}

/** เลขที่ที่ยังไม่เสร็จในหน้าต่างยืนยัน: แสดงไม่เกิน max ตัว ที่เหลือเป็น "+N" */
export function numberPreview(nums: readonly number[], max = 12): { shown: number[]; more: number } {
  return { shown: nums.slice(0, max), more: Math.max(0, nums.length - max) };
}

// ───────── ยืนยันลบห้อง (ชั้นที่ 3: พิมพ์ชื่อห้องเรียนให้ตรง) ─────────

const norm = (t: string) => t.normalize("NFC").replace(/\s+/g, " ").trim();

/** ตรงเมื่อพิมพ์ชื่อห้องเรียนครบเป๊ะ (ตัดช่องว่างหัวท้าย/ซ้อน แต่ตัวอักษรต้องตรงทุกตัว) ชื่อว่าง = ไม่ตรงเสมอ */
export function deleteNameMatches(typed: string, classroom: string): boolean {
  const a = norm(typed);
  const b = norm(classroom);
  return a.length > 0 && a === b;
}

/** ลิงก์ที่ผู้เล่นเข้าห้อง (QR) */
export function joinUrl(origin: string, pin: string): string {
  return `${origin.replace(/\/+$/, "")}/?pin=${encodeURIComponent(pin)}`;
}

export function formatPin(pin: string): string {
  return pin.length === 6 ? `${pin.slice(0, 3)} ${pin.slice(3)}` : pin;
}
