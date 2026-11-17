/**
 * GameStore แบบในเครื่อง (mock) — เก็บใน localStorage "หนึ่งระเบียนต่อหนึ่งคีย์" ขึ้นต้น "chemcraft:mock:v2:"
 *   (meta · room:<id> · player:<ห้อง>|<เลขที่> · attempt:<id> · exam:<ห้อง>|<เลขที่>|<pre|post>)
 * - หลายแท็บในเครื่องเดียวเห็นข้อมูลชุดเดียวกัน (storage event + BroadcastChannel)
 * - เขียนข้ามแท็บไม่ทับกัน (QA Dev 3 H1): เดิมเก็บก้อนเดียวคีย์เดียว อ่าน-แก้-เขียนทั้งก้อน → แท็บที่เขียนพร้อมกันทับกัน
 *   ครั้งที่ทำ/คำตอบที่ส่งแล้วหาย ~34% (Chrome ไม่รับประกันว่า localStorage ของแท็บอื่นอัปเดตทันที ล็อกอย่างเดียวก็ไม่พอ —
 *   วัดจริงแล้ว ดู RESULT.md) ตอนนี้ mutate() เขียนเฉพาะระเบียนที่ถูกแก้จริง ระเบียนที่แท็บอื่นเขียนจึงไม่ถูกแตะ
 *   การเขียนแบ่งเป็น 2 ชนิด (การตัดสินใจ CTO Dev 3 fix 1b):
 *     1) ระเบียนเจ้าของเดียว (ครั้งที่ทำ attempt / ร่างและคำตอบสอบ exam ของผู้เล่นคนเดียว): เขียน "แบบ synchronous" ตรงที่คีย์ของตัวเอง
 *        ไม่ผ่านคิวล็อก (ไม่มีแท็บอื่นเขียนคีย์นี้) → อ่านทันทีหลังเขียนเห็นค่าใหม่ และรีเฟรช/ปิดแท็บทันทีหลังกดไม่ทำให้เขียนหาย
 *     2) ระเบียนที่ใช้ร่วม (ห้อง · ผู้เล่น/การจองเลขที่ · เลขลำดับ meta · การกระทำของครู): mutate() ผ่านล็อกข้ามแท็บ
 *        (Web Locks; ไม่มีก็ใช้ทางสำรอง ดู mock-lock.ts) กันการแก้ระเบียนเดียวกันซ้อนกัน
 *   (โหมด mock เป็นโหมดสาธิตในเครื่องเดียว ไม่ใช่โหมดที่ใช้สอนจริง)
 * - ผู้เล่นแต่ละ "เครื่อง" แยกด้วย deviceToken ที่เก็บในเครื่อง (ดู client-session.ts) ไม่เกี่ยวกับข้อมูลชุดนี้
 * - ไม่มี Supabase ไม่มีเครือข่าย
 */
// (การจัดอันดับย้ายไป derive.ts)
import type { Attempt, HintLevel, HintOpenRecord, MissionId, PlayerRef, RoomPhase } from "@/core";
import { hintLevelsForAttempt } from "@/core";
import { gradeExam, scoreAttempt, TEST_ITEMS, correctOptionId, answerDocOf } from "@/core/server";
import {
  CLOSING_COUNTDOWN_MS,
  PHASE_ORDER,
  ROOM_CAPACITY,
  missionOfPhase,
} from "./types";
import { computeProjectorState, computeStandings } from "./derive";
import { examAcceptsAt, examClockOf, finalizeExamAtDeadline } from "./exam-clock";
import { openHint as openHintOp, peekHint as peekHintOp } from "./hint-ops";
import type { HintContext } from "./hint-ops";
import { MOCK_LOCK_NAME, mockLockMode, withMockLock } from "./mock-lock";
import type {
  ExamPhaseId,
  ExamState,
  GameStore,
  HintRef,
  HintReply,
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

/** คีย์ก้อนเดียวของรุ่นเก่า (v1) — ยังอ่านเข้ามาให้ครั้งแรกแล้วย้ายเป็นระเบียน v2 อัตโนมัติ (ดู loadAll) */
export const MOCK_DB_KEY = "chemcraft:mock:v1";
/** ทุกระเบียนของรุ่น v2 ขึ้นต้นด้วยข้อความนี้ */
export const MOCK_KEY_PREFIX = "chemcraft:mock:v2:";
const META_KEY = `${MOCK_KEY_PREFIX}meta`;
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
  /** จุดเริ่มนาฬิกาสอบของห้อง (เวลา = Date.now() ของ mock ตอนครูเปิดขั้นสอบ) เก็บถาวรต่อชุด — ไม่มี = ห้องเก่า ไม่บังคับเวลา */
  examOpenedAtMs?: Partial<Record<ExamPhaseId, number>>;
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
/** การเปิดคำใบ้ 1 ระดับของ 1 ข้อ (การ์ด Dev 7b) — หนึ่งระเบียนต่อ (ห้อง, เลขที่, ด่าน, ข้อ, ระดับ) เขียนครั้งเดียวไม่แก้ทีหลัง */
export interface MockHintOpen extends HintOpenRecord {
  roomId: string;
  studentNumber: number;
}
export interface MockDb {
  v: 1;
  seq: number;
  rooms: Record<string, MockRoom>;
  players: Record<string, MockPlayer>;
  attempts: Record<string, StoredAttempt>;
  exams: Record<string, ExamState>;
  /** บันทึกการเปิดคำใบ้ (ไม่มีในก้อนรุ่นก่อน Dev 7b — ปล่อยว่างได้) */
  hints?: Record<string, MockHintOpen>;
}

const emptyDb = (): MockDb => ({ v: 1, seq: 0, rooms: {}, players: {}, attempts: {}, exams: {}, hints: {} });

const pk = (roomId: string, n: number) => `${roomId}|${n}`;
const ek = (roomId: string, n: number, phase: ExamPhaseId) => `${roomId}|${n}|${phase}`;
const hk = (roomId: string, n: number, mission: MissionId, rowId: string, level: number) => `${roomId}|${n}|${mission}|${rowId}|${level}`;

const hasStorage = () => typeof window !== "undefined" && typeof window.localStorage !== "undefined";

// ───────── ที่เก็บแบบหนึ่งระเบียนต่อหนึ่งคีย์ ─────────
const COLLECTIONS = [
  ["room", "rooms"],
  ["player", "players"],
  ["attempt", "attempts"],
  ["exam", "exams"],
  ["hint", "hints"],
] as const;
type CollectionName = (typeof COLLECTIONS)[number][1];
const COLLECTION_OF_KIND: Record<string, CollectionName> = Object.fromEntries(COLLECTIONS);
const recordKey = (kind: string, key: string) => `${MOCK_KEY_PREFIX}${kind}:${key}`;

interface Loaded {
  db: MockDb;
  /** ข้อความดิบของแต่ละคีย์ ณ ตอนอ่าน — ใช้เทียบหาระเบียนที่ถูกแก้จริงตอนเขียน */
  raws: Map<string, string>;
  seq0: number;
  /** ข้อความของก้อน v1 ที่ยังไม่ได้ย้าย (มีเมื่อยังไม่มีระเบียน v2 เลย) */
  legacyRaw: string | null;
}

/**
 * แคช parse ตามข้อความดิบ (ใช้เฉพาะเส้นทาง "อ่านอย่างเดียว") — คำสั่งอ่านถี่ (validateSession ทุก 3 วินาที/เครื่อง, polling ห้อง)
 * ไม่ต้อง parse ระเบียนที่ไม่เปลี่ยนซ้ำ ผลที่ได้ถูกแชร์ ห้ามแก้ — เส้นทางที่แก้ (mutate, readDb ที่ export) parse สดทุกครั้ง
 */
const parseCache = new Map<string, { raw: string; val: unknown }>();
function parseRecord(fk: string, raw: string, shared: boolean): unknown {
  if (!shared) return JSON.parse(raw) as unknown;
  const hit = parseCache.get(fk);
  if (hit && hit.raw === raw) return hit.val;
  const val = JSON.parse(raw) as unknown;
  parseCache.set(fk, { raw, val });
  return val;
}

/** อ่านระเบียนเดียวตามคีย์ (ไม่สแกนทั้งที่เก็บ) — สำหรับคำสั่งอ่านถี่ ผลแชร์ ห้ามแก้ */
function getRecord<T>(kind: string, key: string): T | undefined {
  if (!hasStorage()) return undefined;
  const fk = recordKey(kind, key);
  const raw = window.localStorage.getItem(fk);
  if (raw === null) return undefined;
  try {
    return parseRecord(fk, raw, true) as T;
  } catch {
    return undefined;
  }
}

/** จำนวนผู้เล่นของห้อง (นับจากชื่อคีย์ ไม่ parse) */
function countPlayers(roomId: string): number {
  if (!hasStorage()) return 0;
  const ls = window.localStorage;
  const prefix = recordKey("player", `${roomId}|`);
  let n = 0;
  for (let i = 0; i < ls.length; i++) if (ls.key(i)?.startsWith(prefix)) n++;
  return n;
}

function loadAll(shared = false): Loaded {
  const out: Loaded = { db: emptyDb(), raws: new Map(), seq0: 0, legacyRaw: null };
  if (!hasStorage()) return out;
  const ls = window.localStorage;
  for (let i = 0; i < ls.length; i++) {
    const k = ls.key(i);
    if (!k || !k.startsWith(MOCK_KEY_PREFIX)) continue;
    const raw = ls.getItem(k);
    if (raw === null) continue;
    out.raws.set(k, raw);
    try {
      const val = parseRecord(k, raw, shared);
      if (k === META_KEY) {
        const seq = (val as { seq?: unknown } | null)?.seq;
        if (typeof seq === "number" && Number.isFinite(seq)) out.db.seq = out.seq0 = seq;
        continue;
      }
      const rest = k.slice(MOCK_KEY_PREFIX.length);
      const cut = rest.indexOf(":");
      const coll = COLLECTION_OF_KIND[rest.slice(0, cut)];
      if (coll && val && typeof val === "object") (out.db[coll] as Record<string, unknown>)[rest.slice(cut + 1)] = val;
    } catch {
      /* ระเบียนเสีย: ข้าม — จะถูกลบเมื่อมีการเขียนครั้งถัดไป */
    }
  }
  if (shared && parseCache.size > out.raws.size * 2 + 64) {
    for (const k of parseCache.keys()) if (!out.raws.has(k)) parseCache.delete(k);
  }
  if (out.raws.size === 0) {
    // ยังไม่มีข้อมูลรุ่น v2 → ถ้ามีก้อน v1 ให้ใช้เป็นต้นทาง (การเขียนครั้งแรกจะแตกเป็นระเบียนแล้วลบก้อนเดิม)
    try {
      const legacy = ls.getItem(MOCK_DB_KEY);
      if (legacy !== null) {
        out.legacyRaw = legacy; // แม้อ่านไม่ได้ก็ให้ลบทิ้งตอนเขียนครั้งถัดไป
        const parsed = JSON.parse(legacy) as MockDb;
        if (parsed && parsed.v === 1) out.db = { ...emptyDb(), ...parsed };
      }
    } catch {
      /* ก้อนเก่าเสีย → เริ่มว่าง */
    }
  }
  return out;
}

/** มีก้อน v1 ที่ยังไม่ได้ย้ายเป็นระเบียน v2 (การย้ายเขียน meta เสมอเมื่อมีห้อง และลบก้อนเดิมทุกกรณี) — ปกติแค่ getItem 2 ครั้ง */
function legacyPending(): boolean {
  if (!hasStorage()) return false;
  const ls = window.localStorage;
  return ls.getItem(MOCK_DB_KEY) !== null && ls.getItem(META_KEY) === null;
}

/** คำสั่งที่อ่าน/เขียนระเบียนตรง ๆ (getRecord/putRecord) ไม่เห็นก้อน v1 → ย้ายก้อนเดิมเป็นระเบียน v2 ก่อน (ครั้งเดียว) */
async function ensureMigrated(): Promise<void> {
  if (legacyPending()) await mutate(() => undefined);
}

/**
 * เขียนระเบียนเจ้าของเดียวแบบ synchronous ตรงที่คีย์ของตัวเอง ไม่ผ่านคิวล็อก (ชนิด 1 ในหัวไฟล์)
 * ห้ามใช้กับระเบียนที่แท็บอื่นเขียนได้ — ใช้ mutate แทน
 */
function putRecord(kind: "attempt" | "exam" | "hint", key: string, val: unknown): void {
  if (!hasStorage()) return;
  const fk = recordKey(kind, key);
  const raw = JSON.stringify(val);
  if (window.localStorage.getItem(fk) === raw) return; // ค่าเดิมซ้ำ → ไม่เขียน ไม่แจ้งใคร
  window.localStorage.setItem(fk, raw);
  announce();
}

/** เขียนเฉพาะระเบียนที่ต่างจากตอนอ่าน + ลบระเบียนที่ถูกลบออกจาก db คืน true ถ้ามีการเขียนจริง */
function commit(l: Loaded, db: MockDb): boolean {
  if (!hasStorage()) return false;
  const ls = window.localStorage;
  let changed = false;
  const keep = new Set<string>();
  for (const [kind, coll] of COLLECTIONS) {
    for (const [key, val] of Object.entries((db[coll] ?? {}) as Record<string, unknown>)) {
      if (val === undefined) continue;
      const fk = recordKey(kind, key);
      keep.add(fk);
      const s = JSON.stringify(val);
      if (l.raws.get(fk) !== s) {
        ls.setItem(fk, s);
        changed = true;
      }
    }
  }
  if (db.seq !== l.seq0) {
    ls.setItem(META_KEY, JSON.stringify({ v: 2, seq: db.seq }));
    changed = true;
  }
  for (const fk of l.raws.keys()) {
    if (fk === META_KEY || keep.has(fk)) continue;
    ls.removeItem(fk);
    changed = true;
  }
  if (l.legacyRaw !== null) {
    ls.removeItem(MOCK_DB_KEY);
    changed = true;
  }
  return changed;
}

/**
 * อ่านฐานข้อมูล mock (ทุกครั้งอ่านสดจาก localStorage เพื่อให้หลายแท็บตรงกัน)
 * ผลที่ได้เป็นสำเนาใหม่ทุกครั้ง — แก้แล้วไม่กระทบที่เก็บจนกว่าจะเรียก writeDb/mutate
 */
export function readDb(): MockDb {
  return loadAll().db;
}

/** อ่านทั้งฐานแบบอ่านอย่างเดียว (ใช้แคช parse — ห้ามแก้ค่าที่ได้) */
function readView(): MockDb {
  return loadAll(true).db;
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
    if (e.key === null || e.key === MOCK_DB_KEY || e.key.startsWith(MOCK_KEY_PREFIX)) notifyLocal(); // key=null → localStorage.clear()
  });
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => notifyLocal();
  }
}

function announce(): void {
  channel?.postMessage("changed");
  notifyLocal();
}

/** แทนที่ทั้งฐานด้วย db (ระเบียนที่ไม่อยู่ใน db ถูกลบ) — เขียนเฉพาะที่ต่าง ใช้ในเครื่องมือทดสอบ; โค้ดแอปใช้ mutate */
export function writeDb(db: MockDb): void {
  if (commit(loadAll(), db)) announce();
}

/**
 * อ่าน แก้ แล้วเขียนกลับเฉพาะระเบียนที่เปลี่ยน — ผูกขาดด้วยล็อกข้ามแท็บ และอ่านค่าล่าสุด "ภายในล็อก" ก่อนแก้เสมอ
 * fn ต้องเป็นฟังก์ชันซิงก์ที่ไม่มีผลข้างเคียงนอก db (ห้าม await ข้างใน) ถ้า throw จะไม่เขียนอะไร
 */
function mutate<T>(fn: (db: MockDb) => T): Promise<T> {
  return withMockLock(() => {
    const loaded = loadAll();
    const out = fn(loaded.db);
    if (commit(loaded, loaded.db)) announce();
    return out;
  });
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
  return roomStateOf(r, joinedCountOf(db, r.id));
}

function roomStateOf(r: MockRoom, joinedCount: number): RoomState {
  const examPhase: ExamPhaseId | null = r.phase === "pretest" ? "pre" : r.phase === "posttest" ? "post" : null;
  const opened = examPhase ? r.examOpenedAtMs?.[examPhase] : undefined;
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
    ...(examPhase && opened !== undefined ? { examClock: examClockOf(examPhase, opened) } : {}),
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

/** จุดสิ้นสุดของชุดนี้ตามจุดเริ่มนาฬิกาของห้อง (null = ห้องเก่า/ยังไม่เปิดขั้น → ไม่บังคับเวลา) */
function examEndsOfRoom(room: Pick<MockRoom, "examOpenedAtMs"> | undefined, phase: ExamPhaseId): number | null {
  const opened = room?.examOpenedAtMs?.[phase];
  return opened === undefined ? null : examClockOf(phase, opened).endsAtMs;
}
function examEndsOf(roomId: string, phase: ExamPhaseId): number | null {
  return examEndsOfRoom(getRecord<MockRoom>("room", roomId), phase);
}

/**
 * ชุดนี้ปิดรับคำตอบหรือยัง (กติกาเดียวกับ PgStore.examClosed — QA Dev 8 H1): ครูเลยขั้นสอบนั้นไปแล้ว หรือเลยเวลาห้อง + เผื่อ 3 วินาที
 * คืนเวลาที่ใช้ปิดร่างที่ค้าง (จุดสิ้นสุดของห้อง ถ้าครูปิดก่อนจุดนั้นใช้เวลาตอนนี้) · null = ยังเปิดรับ
 */
function examClosedAt(room: Pick<MockRoom, "phase" | "examOpenedAtMs"> | undefined, phase: ExamPhaseId, nowMs: number): number | null {
  if (!room) return null;
  const ends = examEndsOfRoom(room, phase);
  if (ends !== null && !examAcceptsAt(ends, nowMs)) return ends;
  const passed = PHASE_ORDER.indexOf(room.phase) > PHASE_ORDER.indexOf(phase === "pre" ? "pretest" : "posttest");
  return passed ? (ends === null ? nowMs : Math.min(ends, nowMs)) : null;
}

/**
 * ชุดนี้ปิดรับแล้ว (เลยเวลา + เผื่อ 3 วินาที หรือครูเลยขั้นสอบไปแล้ว): ไม่รับร่าง/คำตอบใหม่ (โยนข้อผิดพลาด) แต่ปิดร่างที่ค้างให้ตามที่เลือกไว้ก่อน — กติกาเดียวกับ PgStore
 * (mock ไม่มีเซิร์ฟเวอร์จริง เวลา = Date.now() ของเครื่องที่รัน mock จึงใช้ทดสอบ/สาธิตในเครื่องเท่านั้น)
 */
function rejectIfExamExpired(roomId: string, phase: ExamPhaseId, key: string): void {
  const closedAt = examClosedAt(getRecord<MockRoom>("room", roomId), phase, Date.now());
  if (closedAt === null) return;
  const e = getRecord<ExamState>("exam", key);
  if (e && e.submittedAtMs === null) putRecord("exam", key, finalizeExamAtDeadline(e, closedAt));
  throw new Error("หมดเวลาสอบแล้ว");
}

// ───────── คำใบ้แลกคะแนน (การ์ด Dev 7b) ─────────
/** บันทึกการเปิดคำใบ้ทั้งหมดของผู้เล่นคนนี้ในห้องนี้ (สแกนตามชื่อคีย์ — ระเบียนมีไม่กี่สิบรายการ) */
function hintRecordsOf(roomId: string, studentNumber: number): HintOpenRecord[] {
  if (!hasStorage()) return [];
  const ls = window.localStorage;
  const prefix = recordKey("hint", `${roomId}|${studentNumber}|`);
  const out: HintOpenRecord[] = [];
  for (let i = 0; i < ls.length; i++) {
    const k = ls.key(i);
    if (!k || !k.startsWith(prefix)) continue;
    const v = getRecord<MockHintOpen>("hint", k.slice(MOCK_KEY_PREFIX.length + "hint:".length));
    if (v) out.push({ mission: v.mission, rowId: v.rowId, level: v.level, attemptNo: v.attemptNo, atMs: v.atMs });
  }
  return out;
}

/** ผู้เล่นคนนี้ยังถือสิทธิ์เลขที่ในห้องนี้อยู่ (ห้องยังอยู่ เครื่องนี้คือเครื่องที่จองเลขที่) */
function holdsSeat(session: PlayerSession): boolean {
  const room = getRecord<MockRoom>("room", session.roomId);
  const p = getRecord<MockPlayer>("player", pk(session.roomId, session.studentNumber));
  return !!room && !!p && p.token === session.deviceToken;
}

function hintContextOf(session: PlayerSession, ref: HintRef): { ctx: HintContext; stored: StoredAttempt | null } {
  const room = getRecord<MockRoom>("room", session.roomId);
  const stored = Object.values(readView().attempts).find((a) => a.roomId === session.roomId && a.player.studentNumber === session.studentNumber && a.mission === ref.mission && a.attemptNo === ref.attemptNo) ?? null;
  return {
    stored,
    ctx: {
      attempt: stored ? { mission: stored.mission, attemptNo: stored.attemptNo, calc: stored.calc, actions: stored.actions, seed: stored.seed, inProgress: stored.inProgress } : null,
      records: hintRecordsOf(session.roomId, session.studentNumber),
      missionClosed: !room || room.closedMissions.includes(ref.mission),
    },
  };
}

/**
 * ติดระดับคำใบ้ลงครั้งที่ทำ — ที่เก็บเขียนเอง ไม่เชื่อค่าที่ผู้เล่นส่งมา; ไม่มีการเปิดเลย = ไม่มีฟิลด์
 * กติกาเดียวกับเซิร์ฟเวอร์ (hintLevelsForAttempt): ทุกคำใบ้ของด่านที่เปิดก่อนครั้งนี้ปิดนับ ไม่ว่าเลขครั้ง
 * closingAtMs = เวลาของที่เก็บตอนครั้งนี้เพิ่งปิด (ใช้แทน endedAtMs ที่ผู้เล่นส่งมา)
 */
function withHintLevels(a: StoredAttempt, records: readonly HintOpenRecord[], closingAtMs?: number): StoredAttempt {
  const out = structuredClone(a);
  const levels = hintLevelsForAttempt(records, { mission: a.mission, attemptNo: a.attemptNo, inProgress: a.inProgress, endedAtMs: closingAtMs ?? a.endedAtMs });
  if (Object.keys(levels).length > 0) out.hintLevels = levels;
  else delete out.hintLevels;
  return out;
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
    const db = readView();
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
      // จุดเริ่มนาฬิกาสอบ: เวลาตอนครูเปิดขั้นสอบ เก็บถาวรต่อชุด (เหมือน rooms.pretest_opened_at/posttest_opened_at ของ PgStore)
      if (room.phase === "pretest") room.examOpenedAtMs = { ...room.examOpenedAtMs, pre: Date.now() };
      if (room.phase === "posttest") room.examOpenedAtMs = { ...room.examOpenedAtMs, post: Date.now() };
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
    await mutate((db) => {
      const p = db.players[pk(roomId, studentNumber)];
      if (p) p.token = ""; // ปลดล็อก: เครื่องใดก็ได้ที่เข้ามาก่อนจะได้สิทธิ์ใหม่ คะแนนเดิมอยู่ครบ
    });
  },
  async deleteRoom(roomId) {
    await mutate((db) => {
      delete db.rooms[roomId];
      for (const k of Object.keys(db.players)) if (db.players[k].roomId === roomId) delete db.players[k];
      for (const k of Object.keys(db.attempts)) if (db.attempts[k].roomId === roomId) delete db.attempts[k];
      for (const k of Object.keys(db.exams)) if (k.startsWith(`${roomId}|`)) delete db.exams[k];
      for (const k of Object.keys(db.hints ?? {})) if (k.startsWith(`${roomId}|`)) delete db.hints![k];
    });
  },
  async listPlayers(roomId) {
    const db = readView();
    return Object.values(db.players)
      .filter((p) => p.roomId === roomId)
      .sort((a, b) => a.studentNumber - b.studentNumber)
      .map((p) => ({ classroom: p.classroom, studentNumber: p.studentNumber, deviceLocked: p.token !== "" }));
  },
  async getSnapshot(roomId) {
    return snapshotOf(readView(), roomId);
  },
  async getProjectorState(roomId) {
    const snap = snapshotOf(readView(), roomId);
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
    // ร่างที่ค้างของชุดที่ปิดรับแล้ว (ครูปิดสอบ/หมดเวลา) นับเป็นส่งแล้วโดยหมดเวลา (เหมือน PgStore.getSnapshot) — แสดงผลเท่านั้น ไม่เขียนกลับ
    const closed = e.submittedAtMs === null && examClosedAt(room, e.phase, Date.now()) !== null;
    if (e.submittedAtMs !== null || closed) exams.push({ player: { classroom: room.classroom, studentNumber: n }, phase: e.phase, answers: structuredClone(e.answers), score: gradeExam(e.answers).score });
    else if (e.startedAtMs !== null) examDrafts.push({ studentNumber: n, phase: e.phase });
  }
  return { room: toRoomState(db, room), players, attempts, exams, examDrafts };
}

export const mockStore: GameStore = {
  kind: "mock-local",

  async findRoomByPin(pin) {
    const db = readView();
    const room = Object.values(db.rooms).find((r) => r.pin === pin.trim());
    if (!room) return null;
    const preview: RoomPreview = { id: room.id, classroom: room.classroom, phase: room.phase, full: joinedCountOf(db, room.id) >= ROOM_CAPACITY };
    return preview;
  },

  async getRoom(roomId) {
    await ensureMigrated();
    const room = getRecord<MockRoom>("room", roomId);
    return room ? roomStateOf(room, countPlayers(roomId)) : null;
  },

  subscribeRoom(roomId, onChange) {
    wire();
    let last = "";
    const push = () => {
      const room = getRecord<MockRoom>("room", roomId);
      const state = room ? roomStateOf(room, countPlayers(roomId)) : null;
      const sig = JSON.stringify(state ? { ...state, serverNowMs: 0 } : null);
      if (sig !== last) {
        last = sig;
        onChange(state);
      }
    };
    listeners.add(push);
    void ensureMigrated().then(push, push); // ก้อน v1 เดิม (ถ้ามี) ถูกย้ายก่อนอ่านครั้งแรก
    push();
    // รอบเวลา: ให้ทุกเครื่องเห็นการหมดเวลานับถอยหลัง (ปิดด่านจริง) แม้ไม่มีใครแก้ข้อมูล
    const timer = window.setInterval(() => {
      const room = getRecord<MockRoom>("room", roomId);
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
    await ensureMigrated();
    if (!getRecord("room", session.roomId)) return "room-gone";
    const p = getRecord<MockPlayer>("player", pk(session.roomId, session.studentNumber));
    if (!p) return "room-gone";
    if (p.token !== session.deviceToken) return "unlocked";
    return "ok";
  },

  async listMyAttempts(session) {
    const db = readView();
    return Object.values(db.attempts)
      .filter((a) => a.roomId === session.roomId && a.player.studentNumber === session.studentNumber)
      .sort((a, b) => a.mission - b.mission || a.attemptNo - b.attemptNo)
      .map((a) => structuredClone(a));
  },

  async saveAttempt(session, attempt) {
    if (legacyPending()) await ensureMigrated(); // ปกติไม่ await → เขียนทันทีในจังหวะเรียก
    const room = getRecord<MockRoom>("room", session.roomId);
    const p = getRecord<MockPlayer>("player", pk(session.roomId, session.studentNumber));
    if (!room || !p || p.token !== session.deviceToken) return attempt;
    if (attempt.player.studentNumber !== session.studentNumber || attempt.roomId !== session.roomId) return attempt;
    const prev = getRecord<StoredAttempt>("attempt", attempt.id);
    // ด่านที่ครูปิดแล้ว ห้ามเขียนทับสถานะ "ไม่เสร็จ"/ผลเดิม
    if (room.closedMissions.includes(attempt.mission) && (!prev || !prev.inProgress)) return prev ? structuredClone(prev) : attempt;
    // ครั้งที่ปิดแล้วถูกตรึงระดับคำใบ้ไว้ตอนปิด (คำใบ้ที่เปิดทีหลังไม่ย้อนมาหัก); ครั้งที่เพิ่งปิดตอนนี้ = ทุกคำใบ้ของด่านที่เปิดมาจนถึงเวลานี้ นับไม่ว่าเลขครั้ง
    const records = hintRecordsOf(session.roomId, session.studentNumber);
    if (prev && !prev.inProgress) {
      const frozen = structuredClone(attempt);
      if (prev.hintLevels) frozen.hintLevels = structuredClone(prev.hintLevels);
      else delete frozen.hintLevels;
      putRecord("attempt", attempt.id, frozen);
      return structuredClone(frozen);
    }
    // ปิดครั้งนี้ = ที่เก็บให้คะแนนเอง (core scoreAttempt) ไม่เชื่อ status/result ที่ผู้เล่นส่งมา — กติกาเดียวกับ PgStore (Dev 8: client ไม่มีเฉลย)
    let toStore = attempt;
    if (!attempt.inProgress) {
      const scored = scoreAttempt({ mission: attempt.mission, calc: attempt.calc, actions: attempt.actions, seed: attempt.seed });
      toStore = { ...attempt, status: scored.status, result: scored.result };
    }
    const out = withHintLevels(toStore, records, toStore.inProgress ? undefined : Date.now());
    putRecord("attempt", attempt.id, out);
    return structuredClone(out);
  },

  async peekHint(session, ref): Promise<HintReply> {
    if (legacyPending()) await ensureMigrated();
    if (!holdsSeat(session)) return { kind: "unavailable" };
    return peekHintOp(hintContextOf(session, ref).ctx);
  },

  async openHint(session, ref, level: HintLevel): Promise<HintReply> {
    if (legacyPending()) await ensureMigrated();
    if (!holdsSeat(session)) return { kind: "unavailable" };
    const { ctx, stored } = hintContextOf(session, ref);
    const { reply, record } = openHintOp(ctx, level, Date.now());
    if (record && stored) {
      // บันทึกการเปิด (ระเบียนเจ้าของเดียว เขียน synchronous แล้วค่อยติดระดับลงครั้งที่ทำที่กำลังทำอยู่ — รีเฟรชทันทีหลังกดก็ไม่หาย)
      putRecord("hint", hk(session.roomId, session.studentNumber, record.mission, record.rowId, record.level), { ...record, roomId: session.roomId, studentNumber: session.studentNumber } satisfies MockHintOpen);
      putRecord("attempt", stored.id, withHintLevels(stored, [...ctx.records, record]));
    }
    return reply;
  },

  async listMyHintOpens(session) {
    if (legacyPending()) await ensureMigrated();
    return hintRecordsOf(session.roomId, session.studentNumber);
  },

  async getStandings(session) {
    return standingsFor(readView(), session.roomId, { classroom: session.classroom, studentNumber: session.studentNumber });
  },

  async getExamState(session, phase) {
    await ensureMigrated();
    const key = ek(session.roomId, session.studentNumber, phase);
    const e = getRecord<ExamState>("exam", key);
    // เปิดหน้าสอบ/รีเฟรชหลังหมดเวลาหรือหลังครูปิดสอบ: ร่างที่ค้างถูกปิดเป็น "หมดเวลา" ตามคำตอบที่บันทึกไว้ (เหมือน PgStore)
    const closedAt = examClosedAt(getRecord<MockRoom>("room", session.roomId), phase, Date.now());
    if (e && closedAt !== null && e.submittedAtMs === null) {
      const done = finalizeExamAtDeadline(e, closedAt);
      putRecord("exam", key, done);
      return structuredClone(done);
    }
    return structuredClone(e ?? defaultExam(phase));
  },

  async saveExamDraft(session, phase, patch) {
    if (legacyPending()) await ensureMigrated();
    const key = ek(session.roomId, session.studentNumber, phase);
    const cur = getRecord<ExamState>("exam", key) ?? defaultExam(phase);
    rejectIfExamExpired(session.roomId, phase, key);
    if (cur.submittedAtMs !== null) return structuredClone(cur);
    const next: ExamState = { ...cur, ...patch, phase };
    if (patch.startedAtMs !== undefined && cur.startedAtMs !== null) next.startedAtMs = cur.startedAtMs; // เริ่มแล้วห้ามเริ่มใหม่
    putRecord("exam", key, next);
    return structuredClone(next);
  },

  async submitExam(session, phase, by) {
    if (legacyPending()) await ensureMigrated();
    const key = ek(session.roomId, session.studentNumber, phase);
    const cur = getRecord<ExamState>("exam", key) ?? defaultExam(phase);
    rejectIfExamExpired(session.roomId, phase, key);
    if (cur.submittedAtMs !== null) return structuredClone(cur);
    const next: ExamState = { ...cur, submittedAtMs: Date.now(), submittedBy: by };
    putRecord("exam", key, next);
    return structuredClone(next);
  },

  /** กติกาเดียวกับ PgStore.getExamResult: ก่อนเรียน = คะแนนเมื่อห้องเลยขั้น pretest, เฉลยเมื่อจบเกม · หลังเรียน = ทั้งคะแนนและเฉลยเมื่อจบเกมเท่านั้น */
  async getExamResult(session, phase) {
    if (legacyPending()) await ensureMigrated();
    if (!holdsSeat(session)) return { kind: "locked" };
    const room = getRecord<MockRoom>("room", session.roomId);
    if (!room) return { kind: "locked" };
    const over = phase === "pre" ? PHASE_ORDER.indexOf(room.phase) > PHASE_ORDER.indexOf("pretest") : room.phase === "closed";
    if (!over) return { kind: "locked" };
    const ek0 = ek(session.roomId, session.studentNumber, phase);
    let e = getRecord<ExamState>("exam", ek0);
    // เหมือน PgStore: เฉลยออกได้เมื่อชุดนั้นปิดรับแล้วเท่านั้น — ร่างที่ค้างถูกปิดเป็น timeout ก่อนอ่านผล
    const closedAt = examClosedAt(room, phase, Date.now());
    if (e && closedAt !== null && e.submittedAtMs === null) {
      e = finalizeExamAtDeadline(e, closedAt);
      putRecord("exam", ek0, e);
    }
    if (!e || e.submittedAtMs === null) return { kind: "none" };
    const g = gradeExam(e.answers);
    if (room.phase !== "closed") return { kind: "score", score: g.score, total: g.total };
    const byId = new Map(TEST_ITEMS.map((it) => [it.id, it] as const));
    return {
      kind: "full",
      score: g.score,
      total: g.total,
      items: g.items.map((r) => {
        const it = byId.get(r.itemId)!;
        return { itemId: r.itemId, chosen: r.chosen, correct: r.correct, correctOptionId: correctOptionId(it), rationaleTh: it.rationale };
      }),
    };
  },

  async getMissionAnswer(session, mission) {
    if (legacyPending()) await ensureMigrated();
    if (!holdsSeat(session)) return { kind: "locked" };
    const room = getRecord<MockRoom>("room", session.roomId);
    if (!room || (!room.closedMissions.includes(mission) && room.phase !== "closed")) return { kind: "locked" };
    return { kind: "doc", doc: answerDocOf(mission) };
  },

  teacher,
};

/** ใช้โดย bots.ts และเทสต์ (ไม่ใช่ส่วนของ interface) — mutate เป็น async ต้อง await */
export const mockInternals = { readDb, writeDb, mutate, pk, ek, closeMissionInDb, missionOfPhase };

/**
 * ตะขอสำหรับ probe/e2e หลายแท็บ (e2e/probe-mock-multitab.mjs): เปิดเฉพาะเมื่อ localStorage มีธง "chemcraft:expose-mock" = "1"
 * (ธงนี้ตั้งจากสคริปต์ทดสอบเท่านั้น) เผยเฉพาะ store ตัวเดียวกับที่หน้าเว็บใช้อยู่แล้ว ไม่มีสิทธิ์เพิ่ม
 */
if (hasStorage() && window.localStorage.getItem("chemcraft:expose-mock") === "1") {
  (window as unknown as { __chemcraftMock?: unknown }).__chemcraftMock = { mockStore, mockInternals, MOCK_DB_KEY, MOCK_LOCK_NAME, mockLockMode };
}
