/**
 * GameStore แบบในเครื่อง (mock) — เก็บทั้งหมดใน localStorage คีย์เดียว "chemcraft:mock:v1"
 * - หลายแท็บในเครื่องเดียวเห็นข้อมูลชุดเดียวกัน (storage event + BroadcastChannel)
 * - ผู้เล่นแต่ละ "เครื่อง" แยกด้วย deviceToken ที่เก็บในเครื่อง (ดู client-session.ts) ไม่เกี่ยวกับข้อมูลชุดนี้
 * - ไม่มี Supabase ไม่มีเครือข่าย
 */
// (การจัดอันดับย้ายไป derive.ts)
import type { Attempt, MissionId, PlayerRef, RoomPhase } from "@/core";
import {
  CLOSING_COUNTDOWN_MS,
  PHASE_ORDER,
  ROOM_CAPACITY,
  missionOfPhase,
} from "./types";
import { computeProjectorState, computeStandings } from "./derive";
import type {
  ExamPhaseId,
  ExamState,
  GameStore,
  JoinResult,
  PlayerSession,
  ProjectorView,
  RoomPreview,
  RoomState,
  Standings,
  StoredAttempt,
  TeacherOps,
  TeacherSnapshot,
  Unsubscribe,
} from "./types";

export const MOCK_DB_KEY = "chemcraft:mock:v1";
const CHANNEL = "chemcraft-mock";

interface MockRoom {
  id: string;
  pin: string;
  classroom: string;
  phase: RoomPhase;
  closedMissions: MissionId[];
  closing: { mission: MissionId; endsAtMs: number } | null;
  createdAtMs: number;
  projector?: ProjectorView;
}
interface MockPlayer {
  roomId: string;
  classroom: string;
  studentNumber: number;
  token: string;
  joinedPhase: RoomPhase;
  joinedAtMs: number;
  bot: boolean;
}
export interface MockDb {
  v: 1;
  seq: number;
  rooms: Record<string, MockRoom>;
  players: Record<string, MockPlayer>;
  attempts: Record<string, StoredAttempt>;
  exams: Record<string, ExamState>;
}

const emptyDb = (): MockDb => ({ v: 1, seq: 0, rooms: {}, players: {}, attempts: {}, exams: {} });

const pk = (roomId: string, n: number) => `${roomId}|${n}`;
const ek = (roomId: string, n: number, phase: ExamPhaseId) => `${roomId}|${n}|${phase}`;

const hasStorage = () => typeof window !== "undefined" && typeof window.localStorage !== "undefined";

/** อ่านฐานข้อมูล mock (ทุกครั้งอ่านสดจาก localStorage เพื่อให้หลายแท็บตรงกัน) */
export function readDb(): MockDb {
  if (!hasStorage()) return emptyDb();
  try {
    const raw = window.localStorage.getItem(MOCK_DB_KEY);
    if (!raw) return emptyDb();
    const parsed = JSON.parse(raw) as MockDb;
    return parsed && parsed.v === 1 ? parsed : emptyDb();
  } catch {
    return emptyDb();
  }
}

type Listener = () => void;
const listeners = new Set<Listener>();
let channel: BroadcastChannel | null = null;
let wired = false;

function notifyLocal() {
  for (const l of [...listeners]) l();
}

function wire() {
  if (wired || !hasStorage()) return;
  wired = true;
  window.addEventListener("storage", (e) => {
    if (e.key === MOCK_DB_KEY) notifyLocal();
  });
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => notifyLocal();
  }
}

export function writeDb(db: MockDb): void {
  if (!hasStorage()) return;
  window.localStorage.setItem(MOCK_DB_KEY, JSON.stringify(db));
  channel?.postMessage("changed");
  notifyLocal();
}

/** อ่าน แก้ แล้วเขียนกลับในก้อนเดียว */
function mutate<T>(fn: (db: MockDb) => T): T {
  const db = readDb();
  const out = fn(db);
  writeDb(db);
  return out;
}

function makePin(db: MockDb): string {
  const used = new Set(Object.values(db.rooms).map((r) => r.pin));
  for (let i = 0; i < 1000; i++) {
    const pin = String(100000 + Math.floor(Math.random() * 900000));
    if (!used.has(pin)) return pin;
  }
  return "123456";
}

function joinedCountOf(db: MockDb, roomId: string): number {
  return Object.values(db.players).filter((p) => p.roomId === roomId).length;
}

function toRoomState(db: MockDb, r: MockRoom): RoomState {
  const joinedCount = joinedCountOf(db, r.id);
  return {
    id: r.id,
    pin: r.pin,
    classroom: r.classroom,
    phase: r.phase,
    closedMissions: [...r.closedMissions],
    closing: r.closing ? { ...r.closing } : null,
    joinedCount,
    full: joinedCount >= ROOM_CAPACITY,
    serverNowMs: Date.now(),
    projector: r.projector ? { ...r.projector } : { mode: "auto" },
    createdAtMs: r.createdAtMs,
  };
}

/** แปลงครั้งที่ทำที่เก็บไว้เป็น Attempt ของ core (ครั้งที่ยังไม่จบ = incomplete ไม่มีผล) */
function asCoreAttempt(a: StoredAttempt): Attempt {
  const { inProgress, ui, ...rest } = a;
  void inProgress;
  void ui;
  return rest;
}

export function attemptsOfRoom(db: MockDb, roomId: string): Attempt[] {
  return Object.values(db.attempts)
    .filter((a) => a.roomId === roomId)
    .map(asCoreAttempt);
}

function standingsFor(db: MockDb, roomId: string, player: PlayerRef): Standings {
  return computeStandings(attemptsOfRoom(db, roomId), player);
}

function defaultExam(phase: ExamPhaseId): ExamState {
  return { phase, startedAtMs: null, answers: [], cursor: 0, submittedAtMs: null, submittedBy: null };
}

// ───────── ฝั่งครู (ใช้ร่วมกับ finalizeClosing ที่ผู้เล่นเรียกเมื่อนับถอยหลังหมด) ─────────
function closeMissionInDb(db: MockDb, room: MockRoom, mission: MissionId, nowMs: number): void {
  if (!room.closedMissions.includes(mission)) room.closedMissions.push(mission);
  room.closing = null;
  for (const a of Object.values(db.attempts)) {
    if (a.roomId === room.id && a.mission === mission && a.inProgress) {
      a.inProgress = false;
      a.status = "incomplete";
      a.result = null;
      a.endedAtMs = nowMs;
      a.durationSec = null;
    }
  }
}

const teacher: TeacherOps = {
  async createRoom(classroom) {
    return mutate((db) => {
      db.seq += 1;
      const id = `room-${db.seq}-${Date.now().toString(36)}`;
      const room: MockRoom = { id, pin: makePin(db), classroom: classroom.trim(), phase: "lobby", closedMissions: [], closing: null, createdAtMs: Date.now() };
      db.rooms[id] = room;
      return toRoomState(db, room);
    });
  },
  async listRooms() {
    const db = readDb();
    return Object.values(db.rooms)
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((r) => toRoomState(db, r));
  },
  async openNextPhase(roomId) {
    return mutate((db) => {
      const room = db.rooms[roomId];
      if (!room) throw new Error("ไม่พบห้องเกม");
      // ข้ามไปขั้นถัดไปโดยด่านเดิมยังไม่ปิด → ปิดด่านให้ก่อน (ครั้งที่ค้างเป็น "ไม่เสร็จ") ไม่ให้ข้อมูลค้างกึ่งกลาง
      const cur = missionOfPhase(room.phase);
      if (cur && !room.closedMissions.includes(cur)) closeMissionInDb(db, room, cur, Date.now());
      const i = PHASE_ORDER.indexOf(room.phase);
      if (i >= 0 && i < PHASE_ORDER.length - 1) room.phase = PHASE_ORDER[i + 1];
      room.closing = null;
      room.projector = { mode: "auto" };
      return toRoomState(db, room);
    });
  },
  async startClosing(roomId, mission) {
    return mutate((db) => {
      const room = db.rooms[roomId];
      if (!room) throw new Error("ไม่พบห้องเกม");
      if (!room.closing && !room.closedMissions.includes(mission)) room.closing = { mission, endsAtMs: Date.now() + CLOSING_COUNTDOWN_MS };
      return toRoomState(db, room);
    });
  },
  async finalizeClosing(roomId) {
    return mutate((db) => {
      const room = db.rooms[roomId];
      if (!room) throw new Error("ไม่พบห้องเกม");
      if (room.closing && Date.now() >= room.closing.endsAtMs) closeMissionInDb(db, room, room.closing.mission, Date.now());
      return toRoomState(db, room);
    });
  },
  async closeNow(roomId, mission) {
    return mutate((db) => {
      const room = db.rooms[roomId];
      if (!room) throw new Error("ไม่พบห้องเกม");
      closeMissionInDb(db, room, mission, Date.now());
      return toRoomState(db, room);
    });
  },
  async unlockNumber(roomId, studentNumber) {
    mutate((db) => {
      const p = db.players[pk(roomId, studentNumber)];
      if (p) p.token = ""; // ปลดล็อก: เครื่องใดก็ได้ที่เข้ามาก่อนจะได้สิทธิ์ใหม่ คะแนนเดิมอยู่ครบ
    });
  },
  async deleteRoom(roomId) {
    mutate((db) => {
      delete db.rooms[roomId];
      for (const k of Object.keys(db.players)) if (db.players[k].roomId === roomId) delete db.players[k];
      for (const k of Object.keys(db.attempts)) if (db.attempts[k].roomId === roomId) delete db.attempts[k];
      for (const k of Object.keys(db.exams)) if (k.startsWith(`${roomId}|`)) delete db.exams[k];
    });
  },
  async listPlayers(roomId) {
    const db = readDb();
    return Object.values(db.players)
      .filter((p) => p.roomId === roomId)
      .sort((a, b) => a.studentNumber - b.studentNumber)
      .map((p) => ({ classroom: p.classroom, studentNumber: p.studentNumber, deviceLocked: p.token !== "" }));
  },
  async getSnapshot(roomId) {
    return snapshotOf(readDb(), roomId);
  },
  async getProjectorState(roomId) {
    const snap = snapshotOf(readDb(), roomId);
    if (!snap) return null;
    return computeProjectorState({
      room: snap.room,
      players: snap.players,
      attempts: snap.attempts,
      exams: [...snap.exams.map((e) => ({ studentNumber: e.player.studentNumber, phase: e.phase, submitted: true })), ...snap.examDrafts.map((e) => ({ ...e, submitted: false }))],
    });
  },
  async setProjectorView(roomId, view) {
    return mutate((db) => {
      const room = db.rooms[roomId];
      if (!room) throw new Error("ไม่พบห้องเกม");
      room.projector = view;
      return toRoomState(db, room);
    });
  },
};

/** ข้อมูลทั้งห้องสำหรับหน้าครู (ครั้งที่ทำตัดเหลือผลคะแนน ไม่มี actions/calc) */
function snapshotOf(db: MockDb, roomId: string): TeacherSnapshot | null {
  const room = db.rooms[roomId];
  if (!room) return null;
  const players = Object.values(db.players)
    .filter((p) => p.roomId === roomId)
    .sort((a, b) => a.studentNumber - b.studentNumber)
    .map((p) => ({ classroom: p.classroom, studentNumber: p.studentNumber, deviceLocked: p.token !== "", joinedPhase: p.joinedPhase }));
  const attempts = attemptsOfRoom(db, roomId).map((a) => ({ ...structuredClone(a), actions: [], calc: null }));
  const exams: TeacherSnapshot["exams"] = [];
  const examDrafts: TeacherSnapshot["examDrafts"] = [];
  for (const [k, e] of Object.entries(db.exams)) {
    if (!k.startsWith(`${roomId}|`)) continue;
    const n = Number(k.split("|")[1]);
    if (e.submittedAtMs !== null) exams.push({ player: { classroom: room.classroom, studentNumber: n }, phase: e.phase, answers: structuredClone(e.answers) });
    else if (e.startedAtMs !== null) examDrafts.push({ studentNumber: n, phase: e.phase });
  }
  return { room: toRoomState(db, room), players, attempts, exams, examDrafts };
}

export const mockStore: GameStore = {
  kind: "mock-local",

  async findRoomByPin(pin) {
    const db = readDb();
    const room = Object.values(db.rooms).find((r) => r.pin === pin.trim());
    if (!room) return null;
    const preview: RoomPreview = { id: room.id, classroom: room.classroom, phase: room.phase, full: joinedCountOf(db, room.id) >= ROOM_CAPACITY };
    return preview;
  },

  async getRoom(roomId) {
    const db = readDb();
    const room = db.rooms[roomId];
    return room ? toRoomState(db, room) : null;
  },

  subscribeRoom(roomId, onChange) {
    wire();
    let last = "";
    const push = () => {
      const db = readDb();
      const room = db.rooms[roomId];
      const state = room ? toRoomState(db, room) : null;
      const sig = JSON.stringify(state ? { ...state, serverNowMs: 0 } : null);
      if (sig !== last) {
        last = sig;
        onChange(state);
      }
    };
    listeners.add(push);
    push();
    // รอบเวลา: ให้ทุกเครื่องเห็นการหมดเวลานับถอยหลัง (ปิดด่านจริง) แม้ไม่มีใครแก้ข้อมูล
    const timer = window.setInterval(() => {
      const db = readDb();
      const room = db.rooms[roomId];
      if (room?.closing && Date.now() >= room.closing.endsAtMs) void teacher.finalizeClosing(roomId);
      else push();
    }, 500);
    return (() => {
      listeners.delete(push);
      window.clearInterval(timer);
    }) as Unsubscribe;
  },

  async joinRoom({ pin, studentNumber, deviceToken }): Promise<JoinResult> {
    if (!Number.isInteger(studentNumber) || studentNumber < 1 || studentNumber > 99) return { ok: false, reason: "bad-number" };
    return mutate((db): JoinResult => {
      const room = Object.values(db.rooms).find((r) => r.pin === pin.trim());
      if (!room) return { ok: false, reason: "no-room" };
      if (room.phase === "closed") return { ok: false, reason: "room-closed" };
      const key = pk(room.id, studentNumber);
      const existing = db.players[key];
      const mk = (p: MockPlayer): PlayerSession => ({
        roomId: room.id,
        pin: room.pin,
        classroom: room.classroom,
        studentNumber,
        deviceToken: p.token,
        joinedPhase: p.joinedPhase,
        joinedAtMs: p.joinedAtMs,
      });
      if (existing) {
        if (existing.token === "") {
          existing.token = deviceToken; // ครูปลดล็อกแล้ว เครื่องนี้ได้สิทธิ์ คะแนนเดิมอยู่ครบ
          return { ok: true, session: mk(existing), resumed: true };
        }
        if (existing.token === deviceToken) return { ok: true, session: mk(existing), resumed: true };
        return { ok: false, reason: "number-taken" };
      }
      if (joinedCountOf(db, room.id) >= ROOM_CAPACITY) return { ok: false, reason: "room-full" };
      const p: MockPlayer = { roomId: room.id, classroom: room.classroom, studentNumber, token: deviceToken, joinedPhase: room.phase, joinedAtMs: Date.now(), bot: false };
      db.players[key] = p;
      return { ok: true, session: mk(p), resumed: false };
    });
  },

  async validateSession(session) {
    const db = readDb();
    if (!db.rooms[session.roomId]) return "room-gone";
    const p = db.players[pk(session.roomId, session.studentNumber)];
    if (!p) return "room-gone";
    if (p.token !== session.deviceToken) return "unlocked";
    return "ok";
  },

  async listMyAttempts(session) {
    const db = readDb();
    return Object.values(db.attempts)
      .filter((a) => a.roomId === session.roomId && a.player.studentNumber === session.studentNumber)
      .sort((a, b) => a.mission - b.mission || a.attemptNo - b.attemptNo)
      .map((a) => structuredClone(a));
  },

  async saveAttempt(session, attempt) {
    mutate((db) => {
      const room = db.rooms[session.roomId];
      const p = db.players[pk(session.roomId, session.studentNumber)];
      if (!room || !p || p.token !== session.deviceToken) return;
      if (attempt.player.studentNumber !== session.studentNumber || attempt.roomId !== session.roomId) return;
      const prev = db.attempts[attempt.id];
      // ด่านที่ครูปิดแล้ว ห้ามเขียนทับสถานะ "ไม่เสร็จ"/ผลเดิม
      if (room.closedMissions.includes(attempt.mission) && (!prev || !prev.inProgress)) return;
      db.attempts[attempt.id] = structuredClone(attempt);
    });
  },

  async getStandings(session) {
    return standingsFor(readDb(), session.roomId, { classroom: session.classroom, studentNumber: session.studentNumber });
  },

  async getExamState(session, phase) {
    const db = readDb();
    return structuredClone(db.exams[ek(session.roomId, session.studentNumber, phase)] ?? defaultExam(phase));
  },

  async saveExamDraft(session, phase, patch) {
    return mutate((db) => {
      const key = ek(session.roomId, session.studentNumber, phase);
      const cur = db.exams[key] ?? defaultExam(phase);
      if (cur.submittedAtMs !== null) return structuredClone(cur);
      const next: ExamState = { ...cur, ...patch, phase };
      if (patch.startedAtMs !== undefined && cur.startedAtMs !== null) next.startedAtMs = cur.startedAtMs; // เริ่มแล้วห้ามเริ่มใหม่
      db.exams[key] = next;
      return structuredClone(next);
    });
  },

  async submitExam(session, phase, by) {
    return mutate((db) => {
      const key = ek(session.roomId, session.studentNumber, phase);
      const cur = db.exams[key] ?? defaultExam(phase);
      if (cur.submittedAtMs !== null) return structuredClone(cur);
      const next: ExamState = { ...cur, submittedAtMs: Date.now(), submittedBy: by };
      db.exams[key] = next;
      return structuredClone(next);
    });
  },

  teacher,
};

/** ใช้โดย mock-bots.ts และเทสต์ (ไม่ใช่ส่วนของ interface) */
export const mockInternals = { readDb, writeDb, mutate, pk, ek, closeMissionInDb, missionOfPhase };
