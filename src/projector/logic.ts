/**
 * ตรรกะล้วนของจอโปรเจกเตอร์ (ไม่แตะ React/DOM) — เลือก view จาก ProjectorState, จัดกลุ่มอันดับ/เสมอ,
 * คำนวณวินาทีนับถอยหลังปิดด่าน (ปรับ offset นาฬิกาเครื่องกับเซิร์ฟเวอร์), ลำดับเวลาของแท่นรางวัล, การวางหลอดทดลอง
 *
 * ข้อห้ามของจอนี้ (R-07, R-08): ไม่มีชื่อ ไม่มีคะแนนรายคน ไม่มีอันดับนอกจาก 1-3 — ProjectorState ไม่มีข้อมูลเหล่านั้นอยู่แล้ว
 * และ podiumSlots กรองอันดับ > 3 ซ้ำอีกชั้นเพื่อกันข้อมูลหลุดมาแม้ฝั่งเซิร์ฟเวอร์ส่งเกิน
 */
import { MISSION_IDS } from "@/core";
import type { MissionId, RoomPhase } from "@/core";
import { CLOSING_COUNTDOWN_MS, missionOfPhase } from "@/store/types";
import type { PodiumScope, ProjectorState } from "@/store/types";

// ───────────────────────── เลือก view ─────────────────────────

export type ScreenKind = "lobby" | "progress" | "podium";

/**
 * เลือกหน้าจอจาก ProjectorState
 * - ครูสั่งเปิดแท่นรางวัล (podium ไม่ว่าง) → podium (ชนะทุกอย่าง)
 * - ขั้น "lobby" → lobby
 * - ขั้นอื่น (สอบ/ด่าน/จบเกม) → progress
 */
export function chooseScreen(state: Pick<ProjectorState, "room" | "podium">): ScreenKind {
  if (state.podium) return "podium";
  if (state.room.phase === "lobby") return "lobby";
  return "progress";
}

// ───────────────────────── lobby ─────────────────────────

/** PIN 6 หลักแบ่ง 3+3 (PIN ที่ไม่ใช่ 6 หลักแบ่งครึ่ง — ไม่ควรเกิดแต่ไม่ให้จอพัง) */
export function pinGroups(pin: string): [string[], string[]] {
  const digits = pin.replace(/\s/g, "").split("");
  const cut = Math.ceil(digits.length / 2);
  return [digits.slice(0, cut), digits.slice(cut)];
}

/** "482 917" ใช้ที่ชิป PIN ของหน้าระหว่างด่าน */
export function pinSpaced(pin: string): string {
  const [a, b] = pinGroups(pin);
  return b.length ? `${a.join("")} ${b.join("")}` : a.join("");
}

/** อ่านออกเสียง "PIN 4 8 2 9 1 7" */
export function pinSpoken(pin: string): string {
  return `PIN ${pin.replace(/\s/g, "").split("").join(" ")}`;
}

/** ลิงก์ที่ QR พาไป — หน้านักเรียนรับ ?pin=<6 หลัก> (src/student/join-logic.ts pinFromQuery) */
export function joinUrl(origin: string, pin: string): string {
  return `${origin.replace(/\/+$/, "")}/?pin=${pin.replace(/\s/g, "")}`;
}

/** เลขที่ที่เข้าห้องแล้ว น้อยไปมาก ไม่ซ้ำ (กรองค่าที่ไม่ใช่จำนวนเต็มบวก) */
export function chipNumbers(joined: readonly number[]): number[] {
  return [...new Set(joined.filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
}

// ───────────────────────── นาฬิกา / นับถอยหลัง ─────────────────────────

/**
 * offset = เวลาเซิร์ฟเวอร์ − เวลาเครื่องนี้ ณ ตอนที่เซิร์ฟเวอร์ตอบ
 * ใช้จุดกึ่งกลางของคำขอ (เซิร์ฟเวอร์สร้าง serverNowMs ระหว่างส่ง-รับ) ชดเชยความหน่วงแบบสมมาตร
 */
export function estimateOffsetMs(serverNowMs: number, requestStartMs: number, requestEndMs: number): number {
  return serverNowMs - (requestStartMs + requestEndMs) / 2;
}

/** เวลาเซิร์ฟเวอร์ ณ ตอนนี้ (ประมาณ) */
export const serverNow = (clientNowMs: number, offsetMs: number): number => clientNowMs + offsetMs;

/** มิลลิวินาทีที่เหลือก่อนปิดด่าน (ไม่ติดลบ) — เทียบ endsAtMs กับเวลาเซิร์ฟเวอร์ ไม่ใช่นาฬิกาเครื่องล้วน */
export function closingRemainingMs(endsAtMs: number, clientNowMs: number, offsetMs: number): number {
  return Math.max(0, endsAtMs - serverNow(clientNowMs, offsetMs));
}

/** วินาทีที่แสดงบนวงแหวน (ปัดขึ้น: เศษวินาทีสุดท้ายยังขึ้น 1 จนถึง 0 จริง) ไม่เกิน 30 */
export function closingSeconds(remainingMs: number): number {
  const total = Math.ceil(CLOSING_COUNTDOWN_MS / 1000);
  return Math.min(total, Math.max(0, Math.ceil(remainingMs / 1000)));
}

/** รัศมีวงแหวนตามแบบ (r=150) → เส้นรอบวง */
export const RING_RADIUS = 150;
export const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * ความยาวเส้นโค้งของวงแหวน (stroke-dasharray ช่องแรก)
 * smooth=false (ลดการเคลื่อนไหว): ขยับทีละวินาที ใช้จำนวนวินาทีที่ปัดแล้ว ไม่ใช้มิลลิวินาที
 */
export function ringDash(remainingMs: number, smooth: boolean): number {
  const total = CLOSING_COUNTDOWN_MS;
  const rem = smooth ? Math.min(total, Math.max(0, remainingMs)) : closingSeconds(remainingMs) * 1000;
  return (rem / total) * RING_CIRCUMFERENCE;
}

/** ค้างเกินเวลาที่กำหนดโดยไม่ได้ข้อมูลใหม่ = ถือว่าจอขาดการเชื่อมต่อ */
export function isStale(clientNowMs: number, lastOkAtMs: number | null, thresholdMs: number): boolean {
  return lastOkAtMs !== null && clientNowMs - lastOkAtMs > thresholdMs;
}

// ───────────────────────── ความคืบหน้า ─────────────────────────

export const MISSION_NAME: Record<MissionId, string> = {
  1: "เลือกอุปกรณ์",
  2: "เตรียม NaCl",
  3: "เจือจาง NaCl",
  4: "เตรียม KMnO4",
};

export const missionTitle = (m: MissionId): string => `ด่าน ${m} ${MISSION_NAME[m]}`;

export type StepId = "pre" | MissionId | "post";
export type StepStatus = "past" | "now" | "future";
export interface Step {
  id: StepId;
  label: string;
  status: StepStatus;
}

/** แถบขั้นตอนของคาบ: สอบก่อน → ด่าน 1-4 → สอบหลัง (ขั้น closed = ผ่านครบทุกขั้น ไม่มีขั้นปัจจุบัน) */
export function stepperOf(phase: RoomPhase): Step[] {
  const order: StepId[] = ["pre", ...MISSION_IDS, "post"];
  const cur: number = phase === "pretest" ? 0 : phase === "posttest" ? 5 : phase === "closed" ? 6 : (missionOfPhase(phase) ?? -1);
  return order.map((id, i) => ({
    id,
    label: id === "pre" ? "สอบก่อน" : id === "post" ? "สอบหลัง" : `ด่าน ${id}`,
    status: i < cur ? "past" : i === cur ? "now" : "future",
  }));
}

/** หลอดทดลอง: done = ส่งผลแล้ว, work = ยังทำอยู่, skip = ไม่เสร็จ (ปิดด่านแล้วไม่มีผล) — 1 หลอด = 1 คน ไม่มีเลขที่ */
export type TubeKind = "done" | "work" | "skip";

export type ProgressStatus = "playing" | "closing" | "closed" | "exam" | "ended";

export interface ProgressModel {
  status: ProgressStatus;
  /** หัวแผงซ้าย เช่น "ด่าน 3 เจือจาง NaCl" / "สอบก่อนเรียน 10 ข้อ" */
  title: string;
  mission: MissionId | null;
  examPhase: "pre" | "post" | null;
  done: number;
  working: number;
  incomplete: number;
  total: number;
  pct: number;
  tubes: TubeKind[];
}

const pctOf = (done: number, total: number): number => (total > 0 ? Math.round((done / total) * 100) : 0);

function tubesOf(done: number, working: number, incomplete: number): TubeKind[] {
  return [...Array<TubeKind>(done).fill("done"), ...Array<TubeKind>(working).fill("work"), ...Array<TubeKind>(incomplete).fill("skip")];
}

/**
 * โมเดลหน้าระหว่างด่านจาก ProjectorState
 * - ขั้นด่าน k: ผู้เล่นที่นับ = ส่งผลแล้ว + ยังทำอยู่ + ไม่เสร็จ (ค่าว่าง = เข้าห้องหลังด่านเริ่ม ไม่ได้ทำด่านนี้ ไม่นับเป็นหลอด)
 * - ขั้นสอบ: ส่งแล้ว / ทั้งหมดที่เข้าห้อง
 */
export function buildProgress(state: ProjectorState): ProgressModel {
  const { room } = state;
  const m = missionOfPhase(room.phase);
  if (m) {
    const p = state.missions[m];
    const total = p.submitted + p.working + p.incomplete;
    const closed = room.closedMissions.includes(m);
    const closing = room.closing !== null && room.closing.mission === m && !closed;
    return {
      status: closed ? "closed" : closing ? "closing" : "playing",
      title: missionTitle(m),
      mission: m,
      examPhase: null,
      done: p.submitted,
      working: p.working,
      incomplete: p.incomplete,
      total,
      pct: pctOf(p.submitted, total),
      tubes: tubesOf(p.submitted, p.working, p.incomplete),
    };
  }
  const examPhase: "pre" | "post" = room.phase === "pretest" ? "pre" : "post";
  const e = state.exam[examPhase];
  const left = Math.max(0, e.total - e.submitted);
  // จบเกมแล้ว (ปิดห้อง): ที่ยังไม่ส่งสอบหลังเรียนคือ "ไม่เสร็จ" (ไม่ใช่ "ยังทำอยู่" — ไม่มีใครทำต่อได้แล้ว)
  const ended = room.phase === "closed";
  return {
    status: ended ? "ended" : "exam",
    title: examPhase === "pre" ? "สอบก่อนเรียน 10 ข้อ" : "สอบหลังเรียน 10 ข้อ",
    mission: null,
    examPhase,
    done: e.submitted,
    working: ended ? 0 : left,
    incomplete: ended ? left : 0,
    total: e.total,
    pct: pctOf(e.submitted, e.total),
    tubes: tubesOf(e.submitted, ended ? 0 : left, ended ? left : 0),
  };
}

export interface TubeLayout {
  /** lg = 52×142 (ถึง 42 คน), sm = 42×114 (43-60 คน ตามแบบ "ห้องเต็ม 60 คน") */
  size: "lg" | "sm";
  perRow: number;
  rows: TubeKind[][];
}

/** วางหลอดเป็นแถว: ≤ 42 คน 14 หลอด/แถว ขนาดใหญ่, มากกว่านั้น 15 หลอด/แถว ขนาดเล็ก (60 คน = 4 แถว ไม่ล้น) */
export function tubeLayout(tubes: readonly TubeKind[]): TubeLayout {
  const size = tubes.length <= 42 ? "lg" : "sm";
  const perRow = size === "lg" ? 14 : 15;
  const rows: TubeKind[][] = [];
  for (let i = 0; i < tubes.length; i += perRow) rows.push(tubes.slice(i, i + perRow));
  return { size, perRow, rows };
}

// ───────────────────────── แท่นรางวัล ─────────────────────────

export type PodiumRank = 1 | 2 | 3;

/** เลขที่ต่ออันดับ (เสมอ = หลายเลขบนแท่นเดียวกัน, ว่าง = แท่นเส้นประ) เฉพาะอันดับ 1-3 */
export function podiumSlots(entries: ReadonlyArray<{ rank: number; studentNumber: number }>): Record<PodiumRank, number[]> {
  const out: Record<PodiumRank, number[]> = { 1: [], 2: [], 3: [] };
  for (const e of entries) {
    if (e.rank === 1 || e.rank === 2 || e.rank === 3) {
      if (!out[e.rank].includes(e.studentNumber)) out[e.rank].push(e.studentNumber);
    }
  }
  for (const r of [1, 2, 3] as const) out[r].sort((a, b) => a - b);
  return out;
}

/**
 * ขนาดตัวเลขเลขที่บนป้าย (px): 1 เลข = ตามแบบ (อันดับ 1 = 190, อันดับ 2-3 = 150)
 * เสมอกัน (หลายเลขบนแท่นเดียวกัน) ย่อตามจำนวนให้ไม่ล้นป้าย (กว้าง 330 / 390) — แบบกำหนดแค่ "แสดงเลขที่สองเลขบนแท่นเดียวกัน"
 */
export function tagFontPx(count: number, rank: PodiumRank): number {
  const first = rank === 1;
  if (count <= 1) return first ? 190 : 150;
  if (count === 2) return first ? 124 : 100;
  if (count === 3) return first ? 84 : 64; // 3 เลขเรียงแถวเดียวในป้ายกว้าง 390/330
  if (count <= 6) return first ? 76 : 62; // 2 แถว แถวละ ≤ 3 เลข
  return first ? 60 : 52;
}

export interface PodiumModel {
  scope: PodiumScope;
  title: string;
  headerNote: string;
  slots: Record<PodiumRank, number[]>;
  /** ไม่มีใครติดอันดับเลย */
  empty: boolean;
  startedAtMs: number | null;
}

export function buildPodium(state: ProjectorState): PodiumModel | null {
  const p = state.podium;
  if (!p) return null;
  const slots = podiumSlots(p.entries);
  const view = state.room.projector;
  const scope = p.scope;
  return {
    scope,
    title: scope === "overall" ? "แท่นรางวัล อันดับรวม 4 ด่าน" : `แท่นรางวัล ${missionTitle(scope)}`,
    headerNote: scope === "overall" ? (state.room.phase === "closed" ? "3 อันดับแรกของทั้งห้อง จบเกมแล้ว" : "3 อันดับแรกของทั้งห้อง") : "3 อันดับแรกของด่านนี้",
    slots,
    empty: slots[1].length + slots[2].length + slots[3].length === 0,
    startedAtMs: view && view.mode === "podium" ? view.startedAtMs : null,
  };
}

/** ลำดับเวลาตามแบบ (ms): แท่น 3 ขึ้น 1.2s … แท่น 1 ขึ้น 7.2s ป้ายตก 8.2s ขยาย 9.1s ข้อความท้ายจอ 10.0s (จบ 10.6s) */
export const PODIUM_TIMELINE_MS = {
  rise3: 1200,
  drop3: 2000,
  rise2: 4000,
  drop2: 4900,
  rise1: 7200,
  drop1: 8200,
  lift1: 9100,
  foot: 10000,
  end: 10600,
} as const;

/** เวลาตั้งแต่ครูกดเปิดแท่นรางวัล (ตามนาฬิกาเซิร์ฟเวอร์) ไม่ติดลบ — startedAtMs ไม่มี = ภาพจบ */
export function podiumElapsedMs(startedAtMs: number | null, clientNowMs: number, offsetMs: number): number {
  if (startedAtMs === null) return PODIUM_TIMELINE_MS.end;
  return Math.max(0, serverNow(clientNowMs, offsetMs) - startedAtMs);
}

/**
 * play = เล่นแอนิเมชัน (เริ่มจากจังหวะ elapsed — เปิดจอทีหลังก็เห็นช่วงที่เหลือ)
 * final = ภาพจบทันที: ตั้งลดการเคลื่อนไหว หรือเล่นจบไปแล้ว หรือไม่มีใครติดอันดับ (ไม่มีอะไรให้ประกาศ)
 */
export function podiumMode(elapsedMs: number, reducedMotion: boolean, empty: boolean): "play" | "final" {
  if (reducedMotion || empty || elapsedMs >= PODIUM_TIMELINE_MS.end) return "final";
  return "play";
}

/** อันดับที่ป้ายตกลงมาแล้ว ณ เวลา elapsed (ลำดับต้องเป็น 3 → 2 → 1) */
export function announcedRanks(elapsedMs: number): PodiumRank[] {
  const t = PODIUM_TIMELINE_MS;
  const out: PodiumRank[] = [];
  if (elapsedMs >= t.drop3) out.push(3);
  if (elapsedMs >= t.drop2) out.push(2);
  if (elapsedMs >= t.drop1) out.push(1);
  return out;
}
