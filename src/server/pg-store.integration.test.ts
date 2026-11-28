/**
 * ทดสอบ PgStore กับ PostgreSQL จริง (ไม่ใช่ mock) — รันเมื่อมี TEST_DATABASE_URL เท่านั้น เช่น
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run src/server/pg-store.integration.test.ts
 * ทุกครั้งที่เริ่ม: สร้างฐานข้อมูลใหม่ชื่อสุ่ม chemcraft_it_<เวลา>_<สุ่ม> แล้วรัน supabase/tests/00-emulate-supabase-roles.sql
 * และ migration ทั้งหมดใน supabase/migrations เอง (ไม่แตะฐานอื่น) — ฐานที่สร้างปล่อยทิ้งไว้ (ล้างภายหลังด้วย dropdb ตามชื่อ chemcraft_it_*)
 * ต้องใช้บทบาทที่สร้างฐาน/บทบาทได้ (postgres ของเครื่องทดสอบ) เหมือนที่ Supabase ให้บทบาท postgres
 */
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { gradeExam, scoreAttempt } from "@/core/server";
import type { CalcSubmission, LabAction, MissionId } from "@/core";
import { calc2, calc34, dilActions, s1Actions, s2Actions } from "@/core/test-helpers";
import { ROOM_CAPACITY } from "@/store/types";
import type { PlayerSession, RoomState, StoredAttempt } from "@/store/types";
import { ForbiddenError, PgStore, hashToken } from "./pg-store";
import type { PoolLike } from "./pg-store";
import { BadRequestError, MAX_ACTIONS } from "./validate";

const BASE_URL = process.env.TEST_DATABASE_URL;
const SUPABASE_DIR = fileURLToPath(new URL("../../supabase/", import.meta.url));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe.skipIf(!BASE_URL)("PgStore + PostgreSQL จริง", () => {
  let dbName = "";
  let pool: Pool;
  let store: PgStore;
  const bells: Array<{ roomId: string; rev: number }> = [];
  let seq = 0;

  const q = async <T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> => (await pool.query(text, params)).rows as T[];

  beforeAll(async () => {
    dbName = `chemcraft_it_${Date.now().toString(36)}_${randomBytes(3).toString("hex")}`;
    const admin = new Pool({ connectionString: BASE_URL, max: 1 });
    try {
      await admin.query(`create database ${dbName}`);
    } finally {
      await admin.end();
    }
    const url = new URL(BASE_URL!);
    url.pathname = `/${dbName}`;
    pool = new Pool({ connectionString: url.toString(), max: 12 });
    await pool.query(readFileSync(`${SUPABASE_DIR}tests/00-emulate-supabase-roles.sql`, "utf8"));
    for (const f of readdirSync(`${SUPABASE_DIR}migrations`).filter((x) => x.endsWith(".sql")).sort()) {
      await pool.query(readFileSync(`${SUPABASE_DIR}migrations/${f}`, "utf8"));
    }
    store = new PgStore(pool as unknown as PoolLike, { onRoomChanged: (roomId, rev) => bells.push({ roomId, rev }) });
  }, 60_000);

  afterAll(async () => {
    await pool?.end();
  });

  // ───────── ตัวช่วย ─────────
  const tok = (tag: string) => `device-${tag}-${++seq}-abcdef12`;
  type Phase = RoomState["phase"];

  async function newRoom(classroom = "ม.4/2"): Promise<RoomState> {
    return store.teacher.createRoom(classroom);
  }
  async function toPhase(room: RoomState, phase: Phase): Promise<RoomState> {
    let cur = room;
    for (let i = 0; i < 20 && cur.phase !== phase; i++) cur = await store.teacher.openNextPhase(room.id);
    expect(cur.phase).toBe(phase);
    return cur;
  }
  async function join(room: RoomState, n: number, token = tok(`p${n}`)): Promise<PlayerSession> {
    const r = await store.joinRoom({ pin: room.pin, studentNumber: n, deviceToken: token });
    if (!r.ok) throw new Error(`join ล้มเหลว: ${r.reason}`);
    return r.session;
  }
  /** ครั้งที่ทำที่ client ส่ง — ฟิลด์ที่เซิร์ฟเวอร์ไม่ควรเชื่อ (status/result/seed/id/player/durationSec) ใส่ค่าปลอมโดยตั้งใจได้ผ่าน forge */
  function attemptOf(s: PlayerSession, mission: MissionId, attemptNo: number, actions: LabAction[], calc: CalcSubmission | null, inProgress: boolean, forge: Record<string, unknown> = {}): StoredAttempt {
    return {
      id: `${s.roomId}:${s.studentNumber}:m${mission}:a${attemptNo}`,
      roomId: s.roomId,
      player: { classroom: s.classroom, studentNumber: s.studentNumber },
      mission,
      attemptNo,
      seed: `${s.roomId}:${s.studentNumber}:${mission}:${attemptNo}`,
      calc,
      actions,
      startedAtMs: Date.now(),
      endedAtMs: null,
      durationSec: null,
      status: "incomplete",
      result: null,
      inProgress,
      ...forge,
    } as StoredAttempt;
  }
  const idOf = (s: PlayerSession, mission: number, no: number) => `${s.roomId}:${s.studentNumber}:m${mission}:a${no}`;
  const seedOf = (s: PlayerSession, mission: number, no: number) => `${s.roomId}:${s.studentNumber}:${mission}:${no}`;
  const dbAttempt = async (id: string) => (await q<Record<string, unknown>>("select * from public.attempts where id = $1", [id]))[0];
  const expectedScore = (s: PlayerSession, mission: MissionId, no: number, calc: CalcSubmission | null, actions: LabAction[]) => {
    const sc = scoreAttempt({ mission, calc, actions, seed: seedOf(s, mission, no) });
    return { status: sc.status, result: sc.result === null ? null : JSON.parse(JSON.stringify(sc.result)) };
  };
  /** ครั้งที่ทำถูกทุกขั้น (ความแม่นยำสูงสุด) ของแต่ละด่าน */
  const perfect = (mission: MissionId): { actions: LabAction[]; calc: CalcSubmission | null } =>
    mission === 1 ? { actions: s1Actions(), calc: null } : mission === 2 ? { actions: s2Actions(), calc: calc2() } : mission === 3 ? { actions: dilActions(3), calc: calc34(3) } : { actions: dilActions(4), calc: calc34(4) };

  // ───────── โครงสร้างฐานข้อมูล ─────────
  describe("migration / โครงสร้าง", () => {
    it("รัน migration ซ้ำได้ ไม่พัง และไม่ลบข้อมูล (idempotent)", async () => {
      const room = await newRoom();
      for (const f of readdirSync(`${SUPABASE_DIR}migrations`).filter((x) => x.endsWith(".sql")).sort()) {
        await pool.query(readFileSync(`${SUPABASE_DIR}migrations/${f}`, "utf8"));
      }
      expect((await store.getRoom(room.id))?.pin).toBe(room.pin);
    });

    it("ไม่มีคอลัมน์ที่เก็บชื่อคน (ADR 0001): ตาราง 4 ตารางมีเฉพาะ classroom เป็นข้อความห้องเรียน", async () => {
      const cols = await q<{ table_name: string; column_name: string }>(
        "select table_name, column_name from information_schema.columns where table_schema = 'public' and table_name in ('rooms','players','attempts','exams')",
      );
      expect(cols.length).toBeGreaterThan(20);
      const suspicious = cols.filter((c) => /name|nick|surname|first_?name|last_?name|student_?id|email|phone|display/i.test(c.column_name) && c.column_name !== "classroom");
      expect(suspicious).toEqual([]);
      expect(cols.some((c) => c.table_name === "players" && c.column_name === "student_number")).toBe(true);
    });

    it("ข้อจำกัดของตารางกันข้อมูลผิดรูปแบบ: id ไม่ตรงรูปแบบ / ผู้เล่นไม่มี / ด่านนอก 1-4 / คู่ closing ไม่ครบ", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      const ins = (id: string, number: number, mission: number) =>
        pool.query("insert into public.attempts (id, room_id, student_number, mission, attempt_no, seed, started_at_ms, status, in_progress) values ($1,$2,$3,$4,1,'s',0,'incomplete',true)", [id, room.id, number, mission]);
      await expect(ins("ปลอม", 1, 1)).rejects.toMatchObject({ code: "23514" }); // attempts_id_shape
      await expect(ins(`${room.id}:2:m1:a1`, 2, 1)).rejects.toMatchObject({ code: "23503" }); // ไม่มีผู้เล่นเลขที่ 2
      await expect(ins(`${room.id}:1:m9:a1`, 1, 9)).rejects.toMatchObject({ code: "23514" });
      await expect(pool.query("update public.rooms set closing_mission = 1 where id = $1", [room.id])).rejects.toMatchObject({ code: "23514" });
      await expect(pool.query("update public.rooms set phase = 'weird' where id = $1", [room.id])).rejects.toMatchObject({ code: "23514" });
      await expect(pool.query("insert into public.rooms (pin, classroom) values ('12345','x')")).rejects.toMatchObject({ code: "23514" });
      await expect(pool.query("insert into public.rooms (pin, classroom) values ($1,'x')", [room.pin])).rejects.toMatchObject({ code: "23505" }); // PIN ซ้ำ
      expect(s.studentNumber).toBe(1);
    });
  });

  // ───────── ห้อง / PIN / เข้าห้อง ─────────
  describe("สร้างห้อง / ค้น PIN / เข้าห้อง", () => {
    it("createRoom: PIN 6 หลัก ขั้น lobby ว่างเปล่า เวลาเซิร์ฟเวอร์ใกล้เวลาเครื่อง; PIN ไม่ซ้ำกันข้ามห้อง", async () => {
      const rooms = await Promise.all(Array.from({ length: 25 }, (_, i) => newRoom(`ห้อง ${i}`)));
      for (const r of rooms) {
        expect(r.pin).toMatch(/^[0-9]{6}$/);
        expect(r).toMatchObject({ phase: "lobby", closedMissions: [], closing: null, joinedCount: 0, full: false, rev: 0, projector: { mode: "auto" } });
        expect(Math.abs((r.serverNowMs ?? 0) - Date.now())).toBeLessThan(5000);
        expect(Math.abs((r.createdAtMs ?? 0) - Date.now())).toBeLessThan(5000);
      }
      expect(new Set(rooms.map((r) => r.pin)).size).toBe(25);
      expect(new Set(rooms.map((r) => r.id)).size).toBe(25);
    });

    it("ชื่อห้องเรียนไม่ถูกต้อง (ว่าง/ยาวเกิน/อักขระควบคุม) → BadRequestError และตัดช่องว่างซ้ำ", async () => {
      await expect(store.teacher.createRoom("")).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.teacher.createRoom("   ")).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.teacher.createRoom("ก".repeat(41))).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.teacher.createRoom("ม.4\u0000/2")).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.teacher.createRoom(42 as unknown as string)).rejects.toBeInstanceOf(BadRequestError);
      expect((await store.teacher.createRoom("  ม.4/2   ห้อง  พิเศษ ")).classroom).toBe("ม.4/2 ห้อง พิเศษ");
    });

    it("findRoomByPin: พบ/ไม่พบ/รูปแบบผิด (ไม่ใช่ 6 หลัก = null โดยไม่ query)", async () => {
      const room = await newRoom("ม.4/7");
      expect(await store.findRoomByPin(room.pin)).toEqual({ id: room.id, classroom: "ม.4/7", phase: "lobby", full: false });
      expect(await store.findRoomByPin(` ${room.pin} `)).toMatchObject({ id: room.id });
      for (const bad of ["", "12345", "1234567", "abcdef", "12 456", "٠١٢٣٤٥", null, undefined, 123456]) {
        expect(await store.findRoomByPin(bad as unknown as string), String(bad)).toBeNull();
      }
      const unused = String(100000 + ((Number(room.pin) - 100000 + 1) % 900000));
      expect(await store.findRoomByPin(unused)).toBeNull();
    });

    it("getRoom: ไม่พบ = null, id ไม่ใช่ uuid = BadRequestError", async () => {
      expect(await store.getRoom("00000000-0000-4000-8000-000000000000")).toBeNull();
      await expect(store.getRoom("not-a-uuid")).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.getRoom("1; drop table rooms")).rejects.toBeInstanceOf(BadRequestError);
    });

    it("joinRoom: ได้ session ครบ, นับจำนวนคน, เก็บ sha256 ของ token (ไม่เก็บ token), เข้าซ้ำด้วยเครื่องเดิม = resumed", async () => {
      const room = await newRoom("ม.4/2");
      const token = tok("a");
      const r = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: token });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.resumed).toBe(false);
      expect(r.session).toMatchObject({ roomId: room.id, pin: room.pin, classroom: "ม.4/2", studentNumber: 14, deviceToken: token, joinedPhase: "lobby" });
      expect(Math.abs(r.session.joinedAtMs - Date.now())).toBeLessThan(5000);
      expect((await store.getRoom(room.id))?.joinedCount).toBe(1);
      const row = (await q<{ device_hash: string }>("select device_hash from public.players where room_id = $1 and student_number = 14", [room.id]))[0];
      expect(row.device_hash).toBe(hashToken(token));
      expect(row.device_hash).not.toContain(token);
      const again = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: token });
      expect(again).toMatchObject({ ok: true, resumed: true });
      expect((await store.getRoom(room.id))?.joinedCount).toBe(1);
    });

    it("joinRoom: เลขที่นอก 1-99/ไม่ใช่จำนวนเต็ม = bad-number; PIN ผิด/รูปแบบผิด = no-room; token ผิดรูปแบบ = BadRequestError", async () => {
      const room = await newRoom();
      for (const n of [0, 100, -1, 1.5, Number.NaN, "5", null]) {
        expect(await store.joinRoom({ pin: room.pin, studentNumber: n as number, deviceToken: tok("x") }), String(n)).toEqual({ ok: false, reason: "bad-number" });
      }
      expect(await store.joinRoom({ pin: "000000", studentNumber: 1, deviceToken: tok("x") })).toEqual({ ok: false, reason: "no-room" });
      expect(await store.joinRoom({ pin: "12", studentNumber: 1, deviceToken: tok("x") })).toEqual({ ok: false, reason: "no-room" });
      for (const bad of ["", "short", "มีช่องว่าง ไม่ได้", "a".repeat(129), "x'; drop table players;--"]) {
        await expect(store.joinRoom({ pin: room.pin, studentNumber: 1, deviceToken: bad }), bad).rejects.toBeInstanceOf(BadRequestError);
      }
      expect((await store.getRoom(room.id))?.joinedCount).toBe(0);
    });

    it("joinedPhase บันทึกขั้นตอนเข้าห้อง (เข้าสายรู้ได้) และไม่เปลี่ยนเมื่อเข้าซ้ำภายหลัง", async () => {
      const room = await newRoom();
      const early = await join(room, 1);
      await toPhase(room, "mission-2");
      const late = await join(room, 2);
      expect(early.joinedPhase).toBe("lobby");
      expect(late.joinedPhase).toBe("mission-2");
      const again = await store.joinRoom({ pin: room.pin, studentNumber: 1, deviceToken: early.deviceToken });
      expect(again.ok && again.session.joinedPhase).toBe("lobby");
      const snap = await store.teacher.getSnapshot(room.id);
      expect(snap?.players.map((p) => [p.studentNumber, p.joinedPhase])).toEqual([
        [1, "lobby"],
        [2, "mission-2"],
      ]);
    });

    it("ห้องปิดแล้วเข้าไม่ได้ (room-closed) แต่ผู้เล่นเดิมยังตรวจเซสชันได้", async () => {
      const room = await newRoom();
      const s = await join(room, 3);
      await toPhase(room, "closed");
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 4, deviceToken: tok("late") })).toEqual({ ok: false, reason: "room-closed" });
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 3, deviceToken: s.deviceToken })).toEqual({ ok: false, reason: "room-closed" });
      expect(await store.validateSession(s)).toBe("ok");
    });

    it("ห้องเต็ม 60 คน: คนที่ 61 = room-full, คนเดิมกลับเข้าได้, ปลดล็อกแล้วเครื่องใหม่ของเลขเดิมเข้าได้, findRoomByPin/getRoom แจ้ง full", async () => {
      const room = await newRoom("ห้องเต็ม");
      const sessions = await Promise.all(Array.from({ length: ROOM_CAPACITY }, (_, i) => join(room, i + 1)));
      expect(sessions).toHaveLength(60);
      const st = await store.getRoom(room.id);
      expect(st).toMatchObject({ joinedCount: 60, full: true });
      expect((await store.findRoomByPin(room.pin))?.full).toBe(true);
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 61, deviceToken: tok("n61") })).toEqual({ ok: false, reason: "room-full" });
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 99, deviceToken: tok("n99") })).toEqual({ ok: false, reason: "room-full" });
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 7, deviceToken: sessions[6].deviceToken })).toMatchObject({ ok: true, resumed: true });
      await store.teacher.unlockNumber(room.id, 7);
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 7, deviceToken: tok("new7") })).toMatchObject({ ok: true, resumed: true });
      expect((await q<{ n: number }>("select count(*)::int as n from public.players where room_id = $1", [room.id]))[0].n).toBe(60);
    }, 60_000);

    it("เข้าห้องพร้อมกันหลายเครื่องที่ชิงเลขที่เดียวกัน: ได้สิทธิ์เพียงเครื่องเดียว ที่เหลือ number-taken", async () => {
      const room = await newRoom();
      const results = await Promise.all(Array.from({ length: 8 }, (_, i) => store.joinRoom({ pin: room.pin, studentNumber: 5, deviceToken: tok(`race${i}`) })));
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok && r.reason === "number-taken")).toHaveLength(7);
      expect((await store.getRoom(room.id))?.joinedCount).toBe(1);
    });

    it("deleteRoom: ลบต่อเนื่อง players/attempts/exams, ส่งกริ่ง rev -1, ลบห้องที่ไม่มีไม่พัง", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      await toPhase(room, "pretest");
      await store.saveExamDraft(s, "pre", { cursor: 2 });
      await toPhase(room, "mission-1");
      await store.saveAttempt(s, attemptOf(s, 1, 1, s1Actions(), null, false));
      const count = async (t: string) => (await q<{ n: number }>(`select count(*)::int as n from public.${t} where room_id = $1`, [room.id]))[0].n;
      expect([await count("players"), await count("attempts"), await count("exams")]).toEqual([1, 1, 1]);
      bells.length = 0;
      await store.teacher.deleteRoom(room.id);
      expect([await count("players"), await count("attempts"), await count("exams")]).toEqual([0, 0, 0]);
      expect(await store.getRoom(room.id)).toBeNull();
      expect(bells).toEqual([{ roomId: room.id, rev: -1 }]);
      expect(await store.validateSession(s)).toBe("room-gone");
      bells.length = 0;
      await expect(store.teacher.deleteRoom("00000000-0000-4000-8000-000000000000")).resolves.toBeUndefined();
      expect(bells).toEqual([]); // ลบห้องที่ไม่มี = ไม่ส่งกริ่ง
    });
  });

  // ───────── เลขที่ซ้ำ ─────────
  describe("เลขที่ซ้ำ: เครื่องแรกได้สิทธิ์ → เครื่องที่สองถูกปฏิเสธ → ครูปลดล็อก → เครื่องใหม่เข้าได้ คะแนนเดิมอยู่ครบ", () => {
    it("เส้นทางเต็ม", async () => {
      const room = await newRoom();
      const tokA = tok("A");
      const tokB = tok("B");
      const a = await join(room, 14, tokA);
      await toPhase(room, "mission-1");
      const p = perfect(1);
      await store.saveAttempt(a, attemptOf(a, 1, 1, p.actions, p.calc, false));
      const scoreBefore = (await store.listMyAttempts(a))[0];
      expect(scoreBefore.result?.accuracyPct).toBe(100);

      // เครื่องที่สองถูกปฏิเสธ
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: tokB })).toEqual({ ok: false, reason: "number-taken" });
      expect(await store.validateSession(a)).toBe("ok");
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: tokA })).toMatchObject({ ok: true, resumed: true });
      expect((await store.teacher.listPlayers(room.id))[0]).toMatchObject({ studentNumber: 14, deviceLocked: true });

      // ครูปลดล็อก: เครื่องเก่าเสียสิทธิ์ทันที
      await store.teacher.unlockNumber(room.id, 14);
      expect((await store.teacher.listPlayers(room.id))[0]).toMatchObject({ studentNumber: 14, deviceLocked: false });
      expect(await store.validateSession(a)).toBe("unlocked");
      await expect(store.listMyAttempts(a)).rejects.toBeInstanceOf(ForbiddenError);

      // เครื่องใหม่เข้าได้ คะแนนเดิมอยู่ครบ และเข้าสายไม่ถูกบันทึก (joinedPhase เดิม)
      const b = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: tokB });
      expect(b).toMatchObject({ ok: true, resumed: true });
      if (!b.ok) return;
      expect(b.session.joinedPhase).toBe("lobby");
      const after = await store.listMyAttempts(b.session);
      expect(after).toHaveLength(1);
      expect(after[0].result).toEqual(scoreBefore.result);
      expect(after[0].actions).toEqual(p.actions);
      expect(await store.validateSession(b.session)).toBe("ok");
      expect(await store.validateSession(a)).toBe("unlocked");

      // เครื่องเก่า: เขียน/อ่าน/เข้าใหม่ไม่ได้
      await expect(store.saveAttempt(a, attemptOf(a, 1, 2, p.actions, p.calc, false))).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.getStandings(a)).rejects.toBeInstanceOf(ForbiddenError);
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: tokA })).toEqual({ ok: false, reason: "number-taken" });
      expect((await q("select 1 from public.attempts where room_id = $1", [room.id])).length).toBe(1);
    });

    it("ปลดล็อกแล้วยังไม่มีใครเข้า: เครื่องเก่าไม่มีสิทธิ์แล้ว (unlocked) และเครื่องไหนก็ได้ที่เข้ามาก่อนได้สิทธิ์", async () => {
      const room = await newRoom();
      const a = await join(room, 2, tok("A"));
      await store.teacher.unlockNumber(room.id, 2);
      await expect(store.saveExamDraft(a, "pre", { cursor: 1 })).rejects.toBeInstanceOf(ForbiddenError);
      const c = await store.joinRoom({ pin: room.pin, studentNumber: 2, deviceToken: tok("C") });
      expect(c).toMatchObject({ ok: true, resumed: true });
      expect(await store.joinRoom({ pin: room.pin, studentNumber: 2, deviceToken: tok("D") })).toEqual({ ok: false, reason: "number-taken" });
    });

    it("ปลดล็อกเลขที่ที่ไม่มี/เลขที่ไม่ถูกต้อง: ไม่พังและไม่กระทบคนอื่น", async () => {
      const room = await newRoom();
      const a = await join(room, 1);
      await store.teacher.unlockNumber(room.id, 50);
      expect(await store.validateSession(a)).toBe("ok");
      await expect(store.teacher.unlockNumber(room.id, 0)).rejects.toBeInstanceOf(BadRequestError);
    });
  });

  // ───────── บันทึกครั้งที่ทำ ─────────
  describe("saveAttempt: เซิร์ฟเวอร์คำนวณคะแนนซ้ำเอง ไม่เชื่อ client", () => {
    it("ปลอม result/status/seed/id/player/duration ที่ client ส่งมา ไม่มีผล — ผลที่เก็บ = scoreAttempt ที่คำนวณเองจาก actions", async () => {
      const room = await newRoom("ม.4/5");
      const s = await join(room, 11);
      const victim = await join(room, 12);
      await toPhase(room, "mission-2");
      // ครั้งของเหยื่อ (ต้องไม่ถูกแตะ)
      const vp = perfect(2);
      await store.saveAttempt(victim, attemptOf(victim, 2, 1, vp.actions, vp.calc, false));
      const victimBefore = await dbAttempt(idOf(victim, 2, 1));

      // ผู้เล่นทำผิดหลายอย่าง (ไม่ใช้กรวย ไม่ล้างแท่งแก้ว) แต่ client อ้างว่า 100% เสร็จ ใช้เวลา 1 วินาที และชี้ id/ผู้เล่นเป็นของเหยื่อ
      const actions = s2Actions({ funnel: false, rinseRod: false });
      const calc = calc2(2.3);
      const forgedResult = { cognitive: 100, procedural: 100, accuracyPct: 100, errors: [], concentrationMolL: 0.4, finalVolumeMl: 100, soluteMol: 0.04, ownCalcValue: 2.3, measuredValue: 2.338, breakdown: [] };
      await store.saveAttempt(
        s,
        attemptOf(s, 2, 1, actions, calc, false, {
          status: "completed",
          result: forgedResult,
          seed: "forged-seed",
          id: idOf(victim, 2, 1),
          roomId: "00000000-0000-4000-8000-000000000000",
          player: { classroom: "ม.4/9", studentNumber: victim.studentNumber },
          durationSec: 1,
          endedAtMs: 1,
          attemptNo: 1,
        }),
      );
      // ของเหยื่อไม่ถูกแตะ
      expect(await dbAttempt(idOf(victim, 2, 1))).toEqual(victimBefore);
      // ของผู้เล่นถูกเก็บใต้ id ที่เซิร์ฟเวอร์กำหนด
      const row = await dbAttempt(idOf(s, 2, 1));
      expect(row).toBeDefined();
      expect(row.student_number).toBe(11);
      expect(row.room_id).toBe(room.id);
      expect(row.seed).toBe(seedOf(s, 2, 1));
      const expected = expectedScore(s, 2, 1, calc, actions);
      expect(row.status).toBe(expected.status);
      expect(row.result).toEqual(expected.result);
      expect(row.in_progress).toBe(false);
      const acc = (row.result as { accuracyPct: number }).accuracyPct;
      expect(acc).toBeLessThan(99.5); // ไม่ใช่ 100 ที่ client อ้าง
      expect((row.result as { errors: Array<{ code: string }> }).errors.map((e) => e.code)).toContain("P-FUNNEL");
      expect(Number(row.duration_sec)).toBeGreaterThanOrEqual(actions.length); // ไม่ใช่ 1 วินาทีที่ client อ้าง
      expect(Number(row.ended_at_ms)).toBeGreaterThan(1_000_000_000_000); // เวลาเซิร์ฟเวอร์ ไม่ใช่ 1
      const mine = await store.listMyAttempts(s);
      expect(mine).toHaveLength(1);
      expect(mine[0]).toMatchObject({ id: idOf(s, 2, 1), roomId: room.id, seed: seedOf(s, 2, 1), mission: 2, attemptNo: 1, inProgress: false });
      expect(mine[0].player).toEqual({ classroom: "ม.4/5", studentNumber: 11 });
    });

    it("ครั้งที่ยังไม่ปิด: client อ้าง status completed + ผลเต็ม → เก็บเป็น incomplete ไม่มีผล (inProgress)", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      await toPhase(room, "mission-1");
      await store.saveAttempt(s, attemptOf(s, 1, 1, [{ type: "select-concept", questionId: "s1.solute", optionId: "sucrose-200" }], null, true, { status: "completed", result: { accuracyPct: 100, cognitive: 100, procedural: 100, errors: [] } }));
      const row = await dbAttempt(idOf(s, 1, 1));
      expect(row).toMatchObject({ status: "incomplete", in_progress: true, result: null, ended_at_ms: null, duration_sec: null });
      const mine = await store.listMyAttempts(s);
      expect(mine[0]).toMatchObject({ inProgress: true, status: "incomplete", result: null });
      // ยังไม่มีผล ไม่ติดอันดับ
      expect((await store.getStandings(s)).byMission[1]).toBeNull();
    });

    it("วงจรเต็ม: บันทึกระหว่างทางหลายครั้ง (actions เพิ่มขึ้น) → ปิดครั้ง → ผลตรง scoreAttempt; ระยะเวลาใช้เวลาเซิร์ฟเวอร์ (ปลอมให้สั้นกว่าจริงไม่ได้)", async () => {
      const room = await newRoom();
      const s = await join(room, 4);
      await toPhase(room, "mission-2");
      const { actions, calc } = perfect(2);
      for (let i = 1; i < actions.length; i += 3) await store.saveAttempt(s, attemptOf(s, 2, 1, actions.slice(0, i), null, true));
      const mid = await dbAttempt(idOf(s, 2, 1));
      expect(mid).toMatchObject({ in_progress: true, status: "incomplete", result: null });
      // ย้อนเวลาที่เซิร์ฟเวอร์เห็นครั้งนี้ครั้งแรกไป 120 วินาที แล้วปิด โดย client อ้างว่าใช้เวลา 3 วินาที
      await pool.query("update public.attempts set first_seen_at = now() - interval '120 seconds' where id = $1", [idOf(s, 2, 1)]);
      await store.saveAttempt(s, attemptOf(s, 2, 1, actions, calc, false, { durationSec: 3, startedAtMs: Date.now() }));
      const row = await dbAttempt(idOf(s, 2, 1));
      const expected = expectedScore(s, 2, 1, calc, actions);
      expect(row.result).toEqual(expected.result);
      expect(row.status).toBe("completed");
      expect(row.in_progress).toBe(false);
      expect(Number(row.duration_sec)).toBeGreaterThanOrEqual(120);
      expect(Number(row.duration_sec)).toBeLessThan(125);
      const mine = await store.listMyAttempts(s);
      expect(mine[0].durationSec).toBeGreaterThanOrEqual(120);
      expect(mine[0].actions).toEqual(actions);
      expect(mine[0].calc).toEqual(JSON.parse(JSON.stringify(calc)));
    });

    it("ครั้งที่เพิ่งเห็นครั้งแรกแล้วปิดเลย: เวลาไม่ต่ำกว่าจำนวนการกระทำ (วินาที) แม้ client อ้าง 0", async () => {
      const room = await newRoom();
      const s = await join(room, 6);
      await toPhase(room, "mission-3");
      const { actions, calc } = perfect(3);
      await store.saveAttempt(s, attemptOf(s, 3, 1, actions, calc, false, { durationSec: 0, startedAtMs: Date.now() }));
      expect(Number((await dbAttempt(idOf(s, 3, 1))).duration_sec)).toBeGreaterThanOrEqual(actions.length);
    });

    it("ครั้งที่ปิดแล้วแก้ไม่ได้ (ผล/การกระทำคงเดิม) ยกเว้นสถานะหน้าจอ ui", async () => {
      const room = await newRoom();
      const s = await join(room, 8);
      await toPhase(room, "mission-1");
      const good = perfect(1);
      await store.saveAttempt(s, attemptOf(s, 1, 1, good.actions, good.calc, false, { ui: { step: "result" } }));
      const first = await dbAttempt(idOf(s, 1, 1));
      expect((first.result as { accuracyPct: number }).accuracyPct).toBe(100);
      // พยายามเขียนทับด้วยการกระทำที่แย่กว่า/อ้างว่ายังทำอยู่/ปลอมผล
      await store.saveAttempt(s, attemptOf(s, 1, 1, s1Actions({ with: "beaker" }), null, false, { status: "completed", result: { accuracyPct: 1 } }));
      await store.saveAttempt(s, attemptOf(s, 1, 1, [], null, true, { ui: { step: "later" } }));
      const after = await dbAttempt(idOf(s, 1, 1));
      expect(after.result).toEqual(first.result);
      expect(after.actions).toEqual(first.actions);
      expect(after.status).toBe("completed");
      expect(after.in_progress).toBe(false);
      expect(after.duration_sec).toEqual(first.duration_sec);
      expect(after.ended_at_ms).toEqual(first.ended_at_ms);
      expect(after.ui).toEqual({ step: "later" }); // ui เท่านั้นที่แก้ได้
      expect((await store.listMyAttempts(s))).toHaveLength(1);
    });

    it("ครั้งที่เกินขีด (redo) ปิดเลย ไม่มี accuracy; ครั้งที่ 2 ทำใหม่ได้ และอันดับใช้ครั้งที่ดีสุด", async () => {
      const room = await newRoom();
      const s = await join(room, 9);
      await toPhase(room, "mission-3");
      const bad = dilActions(3, { finalLevel: 130 }); // เติมน้ำเกินขีด 100 mL = ต้องทำใหม่ (ไม่ขึ้นกับ seed)
      await store.saveAttempt(s, attemptOf(s, 3, 1, bad, calc34(3), false));
      const r1 = await dbAttempt(idOf(s, 3, 1));
      expect(r1).toMatchObject({ status: "redo", in_progress: false });
      expect((r1.result as { accuracyPct: number | null }).accuracyPct).toBeNull();
      expect((await store.getStandings(s)).byMission[3]).toBeNull();
      const good = perfect(3);
      await store.saveAttempt(s, attemptOf(s, 3, 2, good.actions, good.calc, false));
      const st = await store.getStandings(s);
      expect(st.byMission[3]).toMatchObject({ rank: 1, of: 1, bestAttemptNo: 2 });
      expect(st.byMission[3]!.accuracyPct).toBeGreaterThan(99);
    });

    it("อ้างว่าปิดแต่ไม่มี finish → เซิร์ฟเวอร์ปิดเป็น incomplete ไม่มีผล (ไม่ให้ได้คะแนนจากการอ้าง)", async () => {
      const room = await newRoom();
      const s = await join(room, 10);
      await toPhase(room, "mission-1");
      await store.saveAttempt(s, attemptOf(s, 1, 1, s1Actions({ finish: false }), null, false));
      const row = await dbAttempt(idOf(s, 1, 1));
      expect(row).toMatchObject({ status: "incomplete", in_progress: false, result: null });
    });

    it("seed ที่ client ส่งไม่มีผล: ผลสุ่มของการชั่ง/ตวงมือขึ้นกับ seed แต่เซิร์ฟเวอร์ใช้ seed ของตัวเองเสมอ (ผู้เล่น 24 คนอ้าง seed เดียวกัน)", async () => {
      const room = await newRoom();
      await toPhase(room, "mission-3");
      const actions = dilActions(3, { with: "beaker" }); // ใช้บีกเกอร์ตวง: ผลขึ้นกับ seed (redo หรือ completed ต่างกันได้)
      const calc = calc34(3);
      let differsFromForged = 0;
      for (let n = 1; n <= 24; n++) {
        const s = await join(room, n);
        await store.saveAttempt(s, attemptOf(s, 3, 1, actions, calc, false, { seed: "b" }));
        const row = await dbAttempt(idOf(s, 3, 1));
        const server = expectedScore(s, 3, 1, calc, actions);
        expect(row.seed).toBe(seedOf(s, 3, 1));
        expect(row.status).toBe(server.status);
        expect(row.result).toEqual(server.result);
        const forged = scoreAttempt({ mission: 3, calc, actions, seed: "b" }); // ถ้าเชื่อ seed ที่ client ส่ง จะได้ผลนี้
        if (JSON.stringify({ status: forged.status, result: forged.result }) !== JSON.stringify(server)) differsFromForged += 1;
      }
      // อย่างน้อยบางคน ผลที่ได้จาก seed ของเซิร์ฟเวอร์ต่างจากที่จะได้ถ้าเชื่อ seed ที่ client ส่ง = ยืนยันว่าเลือก seed เองไม่ได้
      expect(differsFromForged).toBeGreaterThan(0);
    });

    it("บันทึกครั้งเดียวกันพร้อมกันหลายคำขอ (ส่งทันที + ส่งตอนปิดหน้า + ส่งปิดครั้ง): ไม่มี duplicate key/deadlock เหลือแถวเดียวและปิดครบ", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      await toPhase(room, "mission-2");
      const { actions, calc } = perfect(2);
      for (let round = 0; round < 5; round++) {
        const no = round + 1;
        const jobs = [
          ...Array.from({ length: 6 }, (_, i) => store.saveAttempt(s, attemptOf(s, 2, no, actions.slice(0, 2 + i), null, true))),
          store.saveAttempt(s, attemptOf(s, 2, no, actions, calc, false)),
          store.saveAttempt(s, attemptOf(s, 2, no, actions.slice(0, 4), null, true)),
        ];
        const results = await Promise.allSettled(jobs);
        expect(results.filter((r) => r.status === "rejected").map((r) => (r as PromiseRejectedResult).reason?.message), `รอบ ${no}`).toEqual([]);
        expect((await q("select 1 from public.attempts where room_id = $1 and mission = 2 and attempt_no = $2", [room.id, no])).length).toBe(1);
      }
    });

    it("ครั้งที่ปิดแล้วไม่ถูกเขียนทับแม้มีการบันทึกพร้อมกันหลายคำขอ: ผลสุดท้ายเป็นของ 'ปิดครั้ง' เสมอถ้าส่งมาถึงก่อนหรือหลัง (ไม่ย้อนกลับเป็น in-progress)", async () => {
      const room = await newRoom();
      const s = await join(room, 2);
      await toPhase(room, "mission-1");
      const { actions, calc } = perfect(1);
      await Promise.all([
        store.saveAttempt(s, attemptOf(s, 1, 1, actions, calc, false)),
        ...Array.from({ length: 5 }, () => store.saveAttempt(s, attemptOf(s, 1, 1, actions.slice(0, 1), null, true))),
      ]);
      const row = await dbAttempt(idOf(s, 1, 1));
      // ปิดครั้งอาจชนะหรืออยู่หลังบันทึกระหว่างทางก็ได้ แต่ถ้าปิดแล้วต้องไม่ถูกลดเป็นค่าระหว่างทาง และผลต้องตรง core
      if (row.in_progress === false) expect(row.result).toEqual(expectedScore(s, 1, 1, calc, actions).result);
      else expect(row.result).toBeNull();
    });

    it("token ผิด / เลขที่ผิด / ห้องไม่มี = ForbiddenError และไม่เขียนอะไร", async () => {
      const room = await newRoom();
      const a = await join(room, 1);
      const b = await join(room, 2);
      await toPhase(room, "mission-1");
      const p = perfect(1);
      const att = attemptOf(a, 1, 1, p.actions, p.calc, false);
      await expect(store.saveAttempt({ ...a, deviceToken: tok("wrong") }, att)).rejects.toBeInstanceOf(ForbiddenError);
      // ใช้ token ของ b แต่อ้างเลขที่ของ a
      await expect(store.saveAttempt({ ...a, deviceToken: b.deviceToken }, att)).rejects.toBeInstanceOf(ForbiddenError);
      // เลขที่ที่ไม่มี
      await expect(store.saveAttempt({ ...a, studentNumber: 77 }, att)).rejects.toBeInstanceOf(ForbiddenError);
      // ห้องที่ไม่มี
      await expect(store.saveAttempt({ ...a, roomId: "00000000-0000-4000-8000-000000000000" }, att)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.listMyAttempts({ ...a, deviceToken: tok("wrong") })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.getStandings({ ...a, deviceToken: tok("wrong") })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.getExamState({ ...a, deviceToken: tok("wrong") }, "pre")).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.saveExamDraft({ ...a, deviceToken: tok("wrong") }, "pre", { cursor: 1 })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.submitExam({ ...a, deviceToken: tok("wrong") }, "pre", "player")).rejects.toBeInstanceOf(ForbiddenError);
      expect((await q("select 1 from public.attempts where room_id = $1", [room.id])).length).toBe(0);
      expect((await q("select 1 from public.exams where room_id = $1", [room.id])).length).toBe(0);
    });

    it("ข้อมูลที่ client ส่งผิดรูปแบบ → BadRequestError (ด่าน/ครั้งที่/actions/ชนิดการกระทำ/ขนาด) และ id ห้องที่ไม่ใช่ uuid", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      await toPhase(room, "mission-1");
      const ok = attemptOf(s, 1, 1, s1Actions(), null, false);
      const bad = (over: Record<string, unknown>) => store.saveAttempt(s, { ...ok, ...over } as StoredAttempt);
      await expect(bad({ mission: 5 })).rejects.toBeInstanceOf(BadRequestError);
      await expect(bad({ mission: "1" })).rejects.toBeInstanceOf(BadRequestError);
      await expect(bad({ attemptNo: 0 })).rejects.toBeInstanceOf(BadRequestError);
      await expect(bad({ attemptNo: 201 })).rejects.toBeInstanceOf(BadRequestError);
      await expect(bad({ attemptNo: 1.5 })).rejects.toBeInstanceOf(BadRequestError);
      await expect(bad({ actions: "x" })).rejects.toBeInstanceOf(BadRequestError);
      await expect(bad({ actions: [{ type: "hack" }] })).rejects.toBeInstanceOf(BadRequestError);
      await expect(bad({ actions: Array.from({ length: MAX_ACTIONS + 1 }, () => ({ type: "swirl" })) })).rejects.toBeInstanceOf(BadRequestError);
      await expect(bad({ calc: { steps: [1, 2, 3, 4, 5] } })).rejects.toBeInstanceOf(BadRequestError);
      await expect(bad({ ui: "x".repeat(10) })).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.saveAttempt(s, null as unknown as StoredAttempt)).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.saveAttempt({ ...s, roomId: "x" }, ok)).rejects.toBeInstanceOf(BadRequestError);
      expect((await q("select 1 from public.attempts where room_id = $1", [room.id])).length).toBe(0);
    });
  });

  // ───────── ด่านเปิด/ปิด ─────────
  describe("ด่านยังไม่เปิด/ปิดแล้วเขียนไม่ได้", () => {
    it("ก่อนด่านเปิด (lobby/pretest/ด่านถัดไป) เขียนไม่ได้ (ไม่สร้างแถว)", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      const p1 = perfect(1);
      await store.saveAttempt(s, attemptOf(s, 1, 1, p1.actions, p1.calc, false));
      await toPhase(room, "pretest");
      await store.saveAttempt(s, attemptOf(s, 1, 1, p1.actions, p1.calc, false));
      await toPhase(room, "mission-1");
      const p3 = perfect(3);
      await store.saveAttempt(s, attemptOf(s, 3, 1, p3.actions, p3.calc, false)); // ด่าน 3 ยังไม่เปิด
      await store.saveAttempt(s, attemptOf(s, 4, 1, perfect(4).actions, perfect(4).calc, false));
      expect((await q("select 1 from public.attempts where room_id = $1", [room.id])).length).toBe(0);
      await store.saveAttempt(s, attemptOf(s, 1, 1, p1.actions, p1.calc, false)); // ด่าน 1 เปิดแล้ว เขียนได้
      expect((await q("select 1 from public.attempts where room_id = $1", [room.id])).length).toBe(1);
    });

    it("ครูปิดด่านแล้ว (closeNow): ครั้งที่ค้างเป็น incomplete ไม่มีผล, เขียนครั้งใหม่ไม่ได้, ครั้งที่ปิดไปแล้วยังอยู่, ส่งปิดภายหลังก็ไม่ได้ผล", async () => {
      const room = await newRoom();
      const finisher = await join(room, 1);
      const slow = await join(room, 2);
      await toPhase(room, "mission-1");
      const p = perfect(1);
      await store.saveAttempt(finisher, attemptOf(finisher, 1, 1, p.actions, p.calc, false));
      await store.saveAttempt(slow, attemptOf(slow, 1, 1, p.actions.slice(0, 1), null, true));
      bells.length = 0;
      const closed = await store.teacher.closeNow(room.id, 1);
      expect(closed.closedMissions).toEqual([1]);
      expect(closed.closing).toBeNull();
      expect(bells).toEqual([{ roomId: room.id, rev: closed.rev }]);
      const slowRow = await dbAttempt(idOf(slow, 1, 1));
      expect(slowRow).toMatchObject({ status: "incomplete", in_progress: false, result: null, duration_sec: null });
      expect(Number(slowRow.ended_at_ms)).toBeGreaterThan(0);
      expect((await dbAttempt(idOf(finisher, 1, 1))).status).toBe("completed");
      // ส่งปิดครั้งที่ค้างหลังครูปิด → ไม่ได้ผลคะแนน
      await store.saveAttempt(slow, attemptOf(slow, 1, 1, p.actions, p.calc, false));
      expect(await dbAttempt(idOf(slow, 1, 1))).toMatchObject({ status: "incomplete", in_progress: false, result: null });
      // สร้างครั้งใหม่ไม่ได้
      await store.saveAttempt(slow, attemptOf(slow, 1, 2, p.actions, p.calc, false));
      await store.saveAttempt(finisher, attemptOf(finisher, 1, 2, p.actions, p.calc, true));
      expect((await q("select 1 from public.attempts where room_id = $1", [room.id])).length).toBe(2);
    });

    it("เปิดขั้นถัดไปโดยด่านเดิมยังไม่ปิด → ปิดด่านให้ก่อน (ครั้งที่ค้างเป็น incomplete) ล้างนับถอยหลัง/มุมมองโปรเจกเตอร์ และเพิ่ม rev", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      await toPhase(room, "mission-1");
      await store.saveAttempt(s, attemptOf(s, 1, 1, s1Actions().slice(0, 1), null, true));
      await store.teacher.startClosing(room.id, 1);
      await store.teacher.setProjectorView(room.id, { mode: "podium", scope: 1, startedAtMs: 0 });
      const before = await store.getRoom(room.id);
      expect(before?.closing?.mission).toBe(1);
      const next = await store.teacher.openNextPhase(room.id);
      expect(next).toMatchObject({ phase: "mission-2", closedMissions: [1], closing: null, projector: { mode: "auto" } });
      expect(next.rev).toBeGreaterThan(before!.rev!);
      expect(await dbAttempt(idOf(s, 1, 1))).toMatchObject({ status: "incomplete", in_progress: false, result: null });
    });

    it("นับถอยหลัง 30 วินาที: startClosing ตั้งเวลาปิด ≈ +30 วินาที (เวลาเซิร์ฟเวอร์) ระหว่างนับยังเขียนได้ ครบเวลาแล้ว getRoom ปิดด่านเอง + ส่งกริ่ง", async () => {
      const room = await newRoom();
      const fast = await join(room, 1);
      const slow = await join(room, 2);
      await toPhase(room, "mission-1");
      const p = perfect(1);
      await store.saveAttempt(slow, attemptOf(slow, 1, 1, p.actions.slice(0, 1), null, true));
      bells.length = 0;
      const t0 = Date.now();
      const closing = await store.teacher.startClosing(room.id, 1);
      expect(closing.closing).not.toBeNull();
      expect(closing.closing!.mission).toBe(1);
      expect(closing.closing!.endsAtMs).toBeGreaterThan(t0 + 28_000);
      expect(closing.closing!.endsAtMs).toBeLessThan(t0 + 32_000);
      expect(bells).toHaveLength(1);

      // นับซ้ำ/ด่านผิด: ไม่เลื่อนเวลา ไม่ตั้งใหม่
      const again = await store.teacher.startClosing(room.id, 1);
      expect(again.closing!.endsAtMs).toBe(closing.closing!.endsAtMs);
      const wrong = await store.teacher.startClosing(room.id, 2);
      expect(wrong.closing!.mission).toBe(1);

      // ระหว่างนับ: ยังไม่ปิด; ผู้เล่นยังส่งงานได้
      expect((await store.getRoom(room.id))?.closedMissions).toEqual([]);
      await store.saveAttempt(fast, attemptOf(fast, 1, 1, p.actions, p.calc, false));
      expect((await dbAttempt(idOf(fast, 1, 1))).status).toBe("completed");

      // ครบ 30 วินาที (ย้อนเวลาสิ้นสุดไป 1 วินาทีที่แล้ว = จำลองว่าเวลาผ่านไปแล้ว) → getRoom ปิดด่านเอง
      await pool.query("update public.rooms set closing_ends_at = now() - interval '1 second' where id = $1", [room.id]);
      bells.length = 0;
      const after = await store.getRoom(room.id);
      expect(after).toMatchObject({ closedMissions: [1], closing: null, phase: "mission-1" });
      expect(after!.rev).toBeGreaterThan(closing.rev!);
      expect(bells).toEqual([{ roomId: room.id, rev: after!.rev }]);
      expect(await dbAttempt(idOf(slow, 1, 1))).toMatchObject({ status: "incomplete", in_progress: false, result: null });
      expect((await dbAttempt(idOf(fast, 1, 1))).status).toBe("completed");
      // idempotent: อ่านซ้ำ/finalizeClosing ซ้ำ ไม่เพิ่ม rev ไม่ส่งกริ่งอีก
      const third = await store.teacher.finalizeClosing(room.id);
      expect(third.rev).toBe(after!.rev);
      await store.getRoom(room.id);
      expect(bells).toHaveLength(1);
    });

    it("ยังไม่ครบเวลานับถอยหลัง: finalizeClosing/getRoom ไม่ปิดด่าน", async () => {
      const room = await newRoom();
      await toPhase(room, "mission-2"); // เปิดด่าน 2 = ด่าน 1 ถูกปิดให้ก่อน
      await store.teacher.startClosing(room.id, 2);
      const r = await store.teacher.finalizeClosing(room.id);
      expect(r.closedMissions).toEqual([1]); // ด่าน 2 ยังไม่ปิด
      expect(r.closing?.mission).toBe(2);
    });

    it("getSnapshot ก็ปิดด่านที่ครบเวลาให้เอง (หน้าครู/จอโปรเจกเตอร์ไม่ต้องรอผู้เล่น)", async () => {
      const room = await newRoom();
      await toPhase(room, "mission-1");
      await store.teacher.startClosing(room.id, 1);
      await pool.query("update public.rooms set closing_ends_at = now() - interval '2 seconds' where id = $1", [room.id]);
      const snap = await store.teacher.getSnapshot(room.id);
      expect(snap?.room).toMatchObject({ closedMissions: [1], closing: null });
    });

    it("ครูปิดด่านพร้อมกับผู้เล่น 30 คนที่กำลังบันทึก: จบแล้วไม่มีครั้งที่ค้าง (in_progress) ของด่านนั้นเหลือเลย", async () => {
      const room = await newRoom();
      const sessions = await Promise.all(Array.from({ length: 30 }, (_, i) => join(room, i + 1)));
      await toPhase(room, "mission-2");
      const p = perfect(2);
      const work = sessions.flatMap((s, i) => [
        store.saveAttempt(s, attemptOf(s, 2, 1, p.actions.slice(0, 3), null, true)),
        // ครึ่งหนึ่งพยายามส่งผลจบด้วย
        ...(i % 2 === 0 ? [store.saveAttempt(s, attemptOf(s, 2, 1, p.actions, p.calc, false))] : []),
      ]);
      const closing = (async () => {
        await sleep(15);
        return store.teacher.closeNow(room.id, 2);
      })();
      await Promise.all([...work, closing]);
      const rows = await q<{ in_progress: boolean; status: string; result: unknown }>("select in_progress, status, result from public.attempts where room_id = $1 and mission = 2", [room.id]);
      expect(rows.filter((r) => r.in_progress)).toEqual([]);
      for (const r of rows) {
        if (r.status === "incomplete") expect(r.result).toBeNull();
        else expect(r.result).not.toBeNull();
      }
      // หลังปิด เขียนเพิ่มไม่ได้
      await Promise.all(sessions.map((s) => store.saveAttempt(s, attemptOf(s, 2, 1, p.actions, p.calc, false))));
      expect((await q<{ in_progress: boolean }>("select in_progress from public.attempts where room_id = $1 and mission = 2 and in_progress", [room.id])).length).toBe(0);
      const done = (await q("select 1 from public.attempts where room_id = $1 and mission = 2 and status = 'completed'", [room.id])).length;
      expect(done).toBeLessThanOrEqual(15); // เฉพาะคนที่ส่งทันก่อนปิด
    }, 60_000);

    it("setProjectorView: podium ได้เวลาเริ่มแอนิเมชันจากเซิร์ฟเวอร์ ไม่ใช่ค่าที่ client ส่ง; ค่าไม่ถูกต้อง = BadRequestError", async () => {
      const room = await newRoom();
      const before = Date.now();
      const r = await store.teacher.setProjectorView(room.id, { mode: "podium", scope: "overall", startedAtMs: 5 });
      expect(r.projector).toMatchObject({ mode: "podium", scope: "overall" });
      expect((r.projector as { startedAtMs: number }).startedAtMs).toBeGreaterThanOrEqual(before - 2000);
      const auto = await store.teacher.setProjectorView(room.id, { mode: "auto" });
      expect(auto.projector).toEqual({ mode: "auto" });
      for (const bad of [{ mode: "podium", scope: 9 }, { mode: "podium" }, { mode: "x" }, null, "podium"]) {
        await expect(store.teacher.setProjectorView(room.id, bad as never), JSON.stringify(bad)).rejects.toBeInstanceOf(BadRequestError);
      }
    });

    it("startClosing/closeNow ด่านนอก 1-4 = BadRequestError; ห้องไม่มี = BadRequestError", async () => {
      const room = await newRoom();
      await expect(store.teacher.startClosing(room.id, 5 as MissionId)).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.teacher.closeNow(room.id, 0 as MissionId)).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.teacher.openNextPhase("00000000-0000-4000-8000-000000000000")).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.teacher.finalizeClosing("00000000-0000-4000-8000-000000000000")).rejects.toBeInstanceOf(BadRequestError);
    });

    it("กริ่ง: ทุกคำสั่งครูที่เปลี่ยนสถานะส่งกริ่งพร้อม rev ที่เพิ่มขึ้น; การอ่านและการเขียนของผู้เล่นไม่ส่งกริ่ง", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      bells.length = 0;
      const r1 = await store.teacher.openNextPhase(room.id); // pretest
      const r2 = await store.teacher.openNextPhase(room.id); // mission-1
      const r3 = await store.teacher.setProjectorView(room.id, { mode: "auto" });
      const r4 = await store.teacher.startClosing(room.id, 1);
      const r5 = await store.teacher.setProjectorView(room.id, { mode: "podium", scope: 1, startedAtMs: 0 });
      const r6 = await store.teacher.closeNow(room.id, 1);
      expect(bells.map((b) => b.rev)).toEqual([r1.rev, r2.rev, r3.rev, r4.rev, r5.rev, r6.rev]);
      const revs = bells.map((b) => b.rev);
      expect([...revs].sort((a, b) => a - b)).toEqual(revs);
      expect(new Set(revs).size).toBe(revs.length);
      const n = bells.length;
      const p = perfect(1);
      await store.saveAttempt(s, attemptOf(s, 1, 1, p.actions, p.calc, false));
      await store.getRoom(room.id);
      await store.getStandings(s);
      await store.joinRoom({ pin: room.pin, studentNumber: 2, deviceToken: tok("z") });
      expect(bells).toHaveLength(n);
      // callback ที่โยนข้อผิดพลาดไม่ทำให้งานจริงล้ม
      const noisy = new PgStore(pool as unknown as PoolLike, { onRoomChanged: () => { throw new Error("กริ่งเสีย"); } });
      await expect(noisy.teacher.openNextPhase(room.id)).resolves.toMatchObject({ phase: "mission-2" });
    });
  });

  // ───────── สอบก่อน/หลัง ─────────
  describe("สอบก่อน/หลัง", () => {
    it("ก่อนครูเปิดสอบ: เขียนไม่ได้ (Forbidden) อ่านได้สถานะว่าง; สอบหลังเปิดเมื่อถึง posttest เท่านั้น", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      expect(await store.getExamState(s, "pre")).toEqual({ phase: "pre", startedAtMs: null, answers: [], cursor: 0, submittedAtMs: null, submittedBy: null });
      await expect(store.saveExamDraft(s, "pre", { cursor: 1 })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.submitExam(s, "pre", "player")).rejects.toBeInstanceOf(ForbiddenError);
      await toPhase(room, "pretest");
      await expect(store.saveExamDraft(s, "post", { cursor: 1 })).rejects.toBeInstanceOf(ForbiddenError); // สอบหลังยังไม่เปิด
      await expect(store.saveExamDraft(s, "mid" as never, { cursor: 1 })).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.getExamState(s, "mid" as never)).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.saveExamDraft(s, "pre", { cursor: 1 })).resolves.toMatchObject({ phase: "pre", cursor: 1 });
      await toPhase(room, "posttest");
      await expect(store.saveExamDraft(s, "post", { cursor: 2 })).resolves.toMatchObject({ phase: "post", cursor: 2 });
      // ครูเลยขั้นสอบก่อนเรียนไปแล้ว (QA Dev 8 H1): ชุดก่อนเรียนปิดรับคำตอบทันที ไม่รอครบ 10 นาที — ร่างที่ค้างถูกปิดเป็น timeout ตามคำตอบที่บันทึกไว้
      await expect(store.saveExamDraft(s, "pre", { cursor: 3 })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.getExamState(s, "pre")).resolves.toMatchObject({ cursor: 1, submittedBy: "timeout" });
    });

    it("เริ่มสอบ: เวลาเริ่ม = เวลาเซิร์ฟเวอร์ (ไม่ใช่ที่ client ส่ง) เริ่มใหม่ไม่ได้; เลือกคำตอบ/เลื่อนข้อบันทึกต่อเนื่อง; คำตอบที่ไม่ถูกต้องถูกทิ้ง", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      await toPhase(room, "pretest");
      const t0 = Date.now();
      const st = await store.saveExamDraft(s, "pre", { startedAtMs: 5 });
      expect(st.startedAtMs).toBeGreaterThan(t0 - 3000);
      expect(st.startedAtMs).toBeLessThan(t0 + 3000);
      await sleep(30);
      const st2 = await store.saveExamDraft(s, "pre", { startedAtMs: 1 }); // พยายามเริ่มใหม่/ย้อนเวลา
      expect(st2.startedAtMs).toBe(st.startedAtMs);
      const st3 = await store.saveExamDraft(s, "pre", {
        answers: [
          { itemId: 1, optionId: "a" },
          { itemId: 2, optionId: "d" },
          { itemId: 1, optionId: "c" }, // ซ้ำข้อ ฉบับหลังชนะ
          { itemId: 999, optionId: "a" }, // ไม่มีข้อนี้
          { itemId: 3, optionId: "z" }, // ตัวเลือกไม่มี
          { itemId: "4", optionId: "a" }, // ชนิดผิด
        ] as never,
        cursor: 99,
      });
      expect(st3.cursor).toBe(9);
      expect(st3.answers.slice().sort((a, b) => a.itemId - b.itemId)).toEqual([
        { itemId: 1, optionId: "c" },
        { itemId: 2, optionId: "d" },
      ]);
      expect((await store.saveExamDraft(s, "pre", { cursor: -5 })).cursor).toBe(0);
      // บันทึกเฉพาะเลื่อนข้อ ไม่ทำให้คำตอบหาย
      expect((await store.getExamState(s, "pre")).answers).toHaveLength(2);
      await expect(store.saveExamDraft(s, "pre", { answers: "x" as never })).rejects.toBeInstanceOf(BadRequestError);
      await expect(store.saveExamDraft(s, "pre", { answers: Array.from({ length: 41 }, () => ({ itemId: 1, optionId: "a" })) as never })).rejects.toBeInstanceOf(BadRequestError);
    });

    it("ส่งข้อสอบแล้วแก้ไม่ได้ ส่งซ้ำไม่เปลี่ยนผู้ส่ง/เวลา; สถานะไม่ปะปนระหว่างผู้เล่น/ชุด", async () => {
      const room = await newRoom();
      const a = await join(room, 1);
      const b = await join(room, 2);
      await toPhase(room, "pretest");
      await store.saveExamDraft(a, "pre", { startedAtMs: 1, answers: [{ itemId: 1, optionId: "b" }] });
      await store.saveExamDraft(b, "pre", { startedAtMs: 1, answers: [{ itemId: 1, optionId: "d" }] });
      const sub = await store.submitExam(a, "pre", "timeout");
      expect(sub).toMatchObject({ submittedBy: "timeout" });
      expect(sub.submittedAtMs).toBeGreaterThan(0);
      const again = await store.submitExam(a, "pre", "player");
      expect(again).toEqual(sub);
      const edit = await store.saveExamDraft(a, "pre", { answers: [{ itemId: 1, optionId: "a" }], cursor: 5, startedAtMs: 123 });
      expect(edit).toEqual(sub);
      expect((await store.getExamState(a, "pre")).answers).toEqual([{ itemId: 1, optionId: "b" }]);
      expect((await store.getExamState(b, "pre")).answers).toEqual([{ itemId: 1, optionId: "d" }]);
      expect((await store.getExamState(b, "pre")).submittedAtMs).toBeNull();
      expect((await store.getExamState(a, "post")).startedAtMs).toBeNull();
      await expect(store.submitExam(a, "pre", "robot" as never)).rejects.toBeInstanceOf(BadRequestError);
      // ส่งโดยไม่เคยบันทึกร่าง = สร้างแถวว่างแล้วส่ง (หมดเวลาแล้วไม่ตอบเลย)
      const c = await join(room, 3);
      expect(await store.submitExam(c, "pre", "timeout")).toMatchObject({ answers: [], submittedBy: "timeout" });
    });

    it("snapshot ของครู: ข้อสอบที่ส่งแล้วอยู่ใน exams, ที่เริ่มแล้วยังไม่ส่งอยู่ใน examDrafts (เลขที่เท่านั้น)", async () => {
      const room = await newRoom("ม.4/1");
      const a = await join(room, 1);
      const b = await join(room, 2);
      await join(room, 3);
      await toPhase(room, "pretest");
      await store.saveExamDraft(a, "pre", { startedAtMs: 1, answers: [{ itemId: 1, optionId: "a" }] });
      await store.submitExam(a, "pre", "player");
      await store.saveExamDraft(b, "pre", { startedAtMs: 1 });
      const snap = await store.teacher.getSnapshot(room.id);
      expect(snap!.exams).toEqual([{ player: { classroom: "ม.4/1", studentNumber: 1 }, phase: "pre", answers: [{ itemId: 1, optionId: "a" }], score: gradeExam([{ itemId: 1, optionId: "a" }]).score }]);
      expect(snap!.examDrafts).toEqual([{ studentNumber: 2, phase: "pre" }]);
    });
  });

  // ───────── อันดับ / จอโปรเจกเตอร์ ─────────
  describe("getStandings / getProjectorState: ไม่ปล่อยข้อมูลคนอื่น", () => {
    async function seedClass() {
      const room = await newRoom("ม.4/3");
      const ses: Record<number, PlayerSession> = {};
      for (const n of [3, 5, 8, 13, 21, 34]) ses[n] = await join(room, n);
      await toPhase(room, "mission-1");
      const best = perfect(1);
      const worse = { actions: s1Actions({ with: "beaker" }), calc: null as CalcSubmission | null };
      // 3 และ 5 ได้ 100 เท่ากันและเวลาเท่ากัน (การกระทำเหมือนกัน → เวลาขั้นต่ำเท่ากัน) → เสมออันดับ 1
      for (const n of [3, 5]) await store.saveAttempt(ses[n], attemptOf(ses[n], 1, 1, best.actions, best.calc, false));
      // 8 ใช้บีกเกอร์ ได้ ~91
      await store.saveAttempt(ses[8], attemptOf(ses[8], 1, 1, worse.actions, worse.calc, false));
      // 13 ได้ 100 เหมือนกัน แต่ใช้การกระทำมากกว่า (เวลาขั้นต่ำมากกว่า) → อันดับ 3
      await store.saveAttempt(ses[13], attemptOf(ses[13], 1, 1, [...best.actions.slice(0, -1), { type: "select-reason", reasonId: "fine-graduation" } as LabAction, ...best.actions.slice(-1)], best.calc, false));
      // 21 ยังทำอยู่ ไม่ติดอันดับ; 34 ไม่ได้ทำเลย
      await store.saveAttempt(ses[21], attemptOf(ses[21], 1, 1, best.actions.slice(0, 1), null, true));
      return { room, ses };
    }

    it("getStandings: คืนเฉพาะอันดับของตนเอง (rank/of/ครั้งที่ดีสุด/ความแม่นยำ/เวลา) ไม่มีเลขที่หรือคะแนนของคนอื่น", async () => {
      const { ses } = await seedClass();
      const s3 = await store.getStandings(ses[3]);
      const s8 = await store.getStandings(ses[8]);
      const s21 = await store.getStandings(ses[21]);
      const s34 = await store.getStandings(ses[34]);
      expect(s3.byMission[1]).toMatchObject({ rank: 1, of: 4, bestAttemptNo: 1, accuracyPct: 100 });
      expect(s3.overall).toMatchObject({ rank: 1, of: 4, totalAccuracy: 100, onPodium: true });
      expect((await store.getStandings(ses[5])).byMission[1]).toMatchObject({ rank: 1, of: 4 });
      expect(s8.byMission[1]!.rank).toBeGreaterThan(1);
      expect(s8.byMission[1]!.accuracyPct).toBeCloseTo(expectedScore(ses[8], 1, 1, null, s1Actions({ with: "beaker" })).result.accuracyPct, 6);
      expect(s8.byMission[1]!.accuracyPct).toBeLessThan(100);
      expect(s21.byMission[1]).toBeNull(); // ยังทำอยู่
      expect(s34).toEqual({ byMission: { 1: null, 2: null, 3: null, 4: null }, overall: null });
      for (const s of [s3, s8]) {
        const json = JSON.stringify(s);
        expect(json).not.toMatch(/studentNumber|player|classroom|entries|numbers/i);
        // 7c: เพิ่ม score (คะแนนด่านของตัวเองหลังหักคำใบ้) — ยังไม่มีเลขที่/คะแนนของคนอื่น
        expect(Object.keys(s.byMission[1]!).sort()).toEqual(["accuracyPct", "bestAttemptNo", "durationSec", "of", "rank", "score"]);
        expect(typeof s.byMission[1]!.score).toBe("number");
      }
      expect(Object.keys(s3.overall!).sort()).toEqual(["of", "onPodium", "rank", "totalAccuracy", "totalDurationSec", "totalScore"]);
      // คะแนนของคนอื่น (100) ต้องไม่ปรากฏใน getStandings ของ 8 (ตัวเองได้น้อยกว่า 100)
      expect(JSON.stringify(s8)).not.toContain("100");
    });

    it("getProjectorState: โครงสร้างมีเฉพาะ room/joinedNumbers/exam/missions/podium; ไม่มีชื่อ/คะแนนรายคน; ไม่เปิดแท่นรางวัลจนกว่าครูสั่ง", async () => {
      const { room } = await seedClass();
      const st = (await store.teacher.getProjectorState(room.id))!;
      expect(Object.keys(st).sort()).toEqual(["exam", "joinedNumbers", "missions", "podium", "room"]);
      expect(st.joinedNumbers).toEqual([3, 5, 8, 13, 21, 34]);
      expect(st.podium).toBeNull();
      expect(st.missions[1]).toEqual({ submitted: 4, working: 2, incomplete: 0, blank: 0 });
      expect(st.exam).toEqual({ pre: { submitted: 0, total: 6 }, post: { submitted: 0, total: 6 } });
      const json = JSON.stringify({ ...st, room: undefined });
      expect(json).not.toMatch(/accuracy|score|result|duration|actions|calc|device|token|hash/i);
    });

    it("แท่นรางวัล: เสมอได้หลายเลขต่ออันดับ แต่ไม่เกิน 3 อันดับ มีเฉพาะ rank+เลขที่ (ไม่มีคะแนน)", async () => {
      const { room } = await seedClass();
      await store.teacher.setProjectorView(room.id, { mode: "podium", scope: 1, startedAtMs: 0 });
      const st = (await store.teacher.getProjectorState(room.id))!;
      expect(st.podium?.scope).toBe(1);
      const entries = st.podium!.entries;
      for (const e of entries) expect(Object.keys(e).sort()).toEqual(["rank", "studentNumber"]);
      expect(new Set(entries.map((e) => e.rank)).size).toBeLessThanOrEqual(3);
      expect(entries.every((e) => e.rank <= 3)).toBe(true);
      // 3, 5 เสมออันดับ 1 (ความแม่นยำ 100 เวลาเท่ากัน)
      expect(entries.filter((e) => e.rank === 1).map((e) => e.studentNumber).sort((a, b) => a - b)).toEqual([3, 5]);
      expect(entries.map((e) => e.studentNumber)).not.toContain(21);
      expect(entries.map((e) => e.studentNumber)).not.toContain(34);
      const json = JSON.stringify(st.podium);
      expect(json).not.toMatch(/accuracy|score|result|duration/i);
      // อันดับรวม
      await store.teacher.setProjectorView(room.id, { mode: "podium", scope: "overall", startedAtMs: 0 });
      const overall = (await store.teacher.getProjectorState(room.id))!.podium!;
      expect(overall.scope).toBe("overall");
      expect(new Set(overall.entries.map((e) => e.rank)).size).toBeLessThanOrEqual(3);
      // กลับไป auto
      await store.teacher.setProjectorView(room.id, { mode: "auto" });
      expect((await store.teacher.getProjectorState(room.id))!.podium).toBeNull();
    });

    it("getSnapshot (หน้าครู): attempts ไม่มี actions/calc (เบา) แต่มีผลคะแนนรายคน; ผู้เล่น/ห้องที่ไม่มี = null", async () => {
      const { room } = await seedClass();
      const snap = (await store.teacher.getSnapshot(room.id))!;
      expect(snap.attempts.length).toBe(5);
      for (const a of snap.attempts) {
        expect(a.actions).toEqual([]);
        expect(a.calc).toBeNull();
        expect(a.player.classroom).toBe("ม.4/3");
      }
      expect(snap.attempts.filter((a) => a.result?.accuracyPct === 100)).toHaveLength(3);
      expect(await store.teacher.getSnapshot("00000000-0000-4000-8000-000000000000")).toBeNull();
      expect(await store.teacher.getProjectorState("00000000-0000-4000-8000-000000000000")).toBeNull();
      expect(await store.teacher.listPlayers("00000000-0000-4000-8000-000000000000")).toEqual([]);
    });

    it("listRooms: เรียงใหม่สุดก่อน มีจำนวนคน", async () => {
      const r1 = await newRoom("ห้องเก่า");
      await sleep(5);
      const r2 = await newRoom("ห้องใหม่");
      await join(r2, 1);
      const list = await store.teacher.listRooms();
      const i1 = list.findIndex((r) => r.id === r1.id);
      const i2 = list.findIndex((r) => r.id === r2.id);
      expect(i2).toBeGreaterThanOrEqual(0);
      expect(i2).toBeLessThan(i1);
      expect(list[i2].joinedCount).toBe(1);
    });
  });

  // ───────── คำสั่งที่ไม่เปลี่ยนอะไร ต้องไม่ส่งกริ่ง (กริ่งหนึ่งครั้ง = ข้อความถึงผู้รับ ~62 ข้อความ) ─────────
  describe("คำสั่งครูที่ไม่เปลี่ยนสถานะ: ไม่เพิ่ม rev ไม่ส่งกริ่ง", () => {
    it("startClosing ซ้ำ/ผิดขั้น, closeNow ซ้ำ, openNextPhase ที่ขั้นสุดท้าย → ไม่มีกริ่งและ rev เท่าเดิม", async () => {
      const room = await newRoom();
      await toPhase(room, "mission-1");
      const wrongPhase = await store.teacher.startClosing(room.id, 3); // ด่าน 3 ไม่ใช่ขั้นปัจจุบัน
      expect(wrongPhase.closing).toBeNull();
      const started = await store.teacher.startClosing(room.id, 1);
      bells.length = 0;
      const dup = await store.teacher.startClosing(room.id, 1); // กดซ้ำ
      expect(dup.rev).toBe(started.rev);
      expect(bells).toEqual([]);
      const closed = await store.teacher.closeNow(room.id, 1);
      bells.length = 0;
      const dupClose = await store.teacher.closeNow(room.id, 1); // ปิดซ้ำ ไม่มีครั้งค้าง
      expect(dupClose.rev).toBe(closed.rev);
      expect(bells).toEqual([]);
      const last = await toPhase(room, "closed");
      bells.length = 0;
      const stay = await store.teacher.openNextPhase(room.id);
      expect(stay.phase).toBe("closed");
      expect(stay.rev).toBe(last.rev);
      expect(bells).toEqual([]);
    });

    it("startClosing ด่านที่ปิดไปแล้ว: ไม่ตั้งนับถอยหลังใหม่", async () => {
      const room = await newRoom();
      await toPhase(room, "mission-1");
      await store.teacher.closeNow(room.id, 1);
      bells.length = 0;
      const r = await store.teacher.startClosing(room.id, 1);
      expect(r.closing).toBeNull();
      expect(bells).toEqual([]);
    });
  });

  // ───────── client ส่งข้อมูลเสีย: ต้องไม่ทำให้เซิร์ฟเวอร์ล้ม (500) ─────────
  describe("ข้อมูลเสียจาก client: ตอบด้วย BadRequestError หรือบันทึกอย่างปลอดภัย ไม่โยนข้อผิดพลาดภายใน", () => {
    const weirdActions: unknown[][] = [
      [{ type: "measure-liquid", with: "pipette", volumeMl: "abc" }, { type: "finish" }],
      [{ type: "measure-liquid", with: "pipette", volumeMl: -5 }, { type: "finish" }],
      [{ type: "measure-liquid", with: "pipette", volumeMl: 1e308 }, { type: "finish" }],
      [{ type: "measure-liquid", with: null, volumeMl: null }, { type: "finish" }],
      [{ type: "measure-liquid" }, { type: "select-reason" }, { type: "finish" }],
      [{ type: "weigh", massG: null }, { type: "finish" }],
      [{ type: "weigh", massG: "2.3" }, { type: "finish" }],
      [{ type: "add-water", volumeMl: {} }, { type: "dropper", drops: -1 }, { type: "finish" }],
      [{ type: "select-vessel", vessel: 5 }, { type: "pour" }, { type: "rinse" }, { type: "split-off" }, { type: "finish" }],
      [{ type: "finish" }, { type: "finish" }, { type: "finish" }],
      [{ type: "swirl", extra: { deep: { deeper: [1, 2, 3] } } }, { type: "finish" }],
      [{ type: "dissolve" }, { type: "dissolve" }, { type: "pour", via: "magic" }, { type: "finish" }],
    ];
    const weirdCalcs: unknown[] = [
      { steps: "x" },
      { steps: [null] },
      { steps: [{}] },
      { steps: [{ chain: "x", answer: "y" }] },
      { steps: [{ chain: [null], answer: 1 }] },
      { steps: [{ chain: [{ kind: "junk" }], answer: null }] },
      { steps: [{ chain: [{ numerator: null, denominator: 5 }], answer: 1e308 }] },
      { steps: [{ chain: [], answer: -1 }, { chain: [], answer: 0 }, { chain: [], answer: "NaN" }] },
      { steps: [] },
      "ข้อความ",
      42,
    ];

    for (const mission of [1, 2, 3, 4] as const) {
      it(`ด่าน ${mission}: actions/calc แปลก ๆ ทุกแบบ (ปิดครั้ง) → ไม่มีข้อผิดพลาดภายใน`, async () => {
        const room = await newRoom();
        const s = await join(room, 1);
        await toPhase(room, `mission-${mission}` as Phase);
        let no = 0;
        const attempt = async (actions: unknown[], calc: unknown) => {
          no += 1;
          try {
            await store.saveAttempt(s, { ...attemptOf(s, mission, no, [], null, false), actions, calc } as unknown as StoredAttempt);
          } catch (e) {
            if (!(e instanceof BadRequestError)) throw new Error(`ผู้เล่นส่ง actions=${JSON.stringify(actions).slice(0, 120)} calc=${JSON.stringify(calc)?.slice(0, 120)} แล้วได้ข้อผิดพลาดภายใน: ${(e as Error).message}`);
          }
        };
        for (const a of weirdActions) await attempt(a, null);
        for (const c of weirdCalcs) await attempt(perfect(mission).actions, c);
        // ทุกแถวที่เก็บได้ต้องเป็นสถานะที่ถูกต้องตามตาราง และไม่มีผลคะแนนเกินช่วง 0-100
        const rows = await q<{ status: string; in_progress: boolean; result: { accuracyPct: number | null } | null }>("select status, in_progress, result from public.attempts where room_id = $1", [room.id]);
        for (const r of rows) {
          expect(["completed", "redo", "incomplete"]).toContain(r.status);
          const a = r.result?.accuracyPct;
          if (a !== null && a !== undefined) {
            expect(a).toBeGreaterThanOrEqual(0);
            expect(a).toBeLessThanOrEqual(100);
          }
        }
      });
    }

    it("startedAtMs สุดโต่ง (ใหญ่เกิน bigint / ติดลบ / ไม่ใช่ตัวเลข) ไม่ทำให้ล้ม และระยะเวลาไม่เกิน 6 ชั่วโมง", async () => {
      const room = await newRoom();
      const s = await join(room, 1);
      await toPhase(room, "mission-1");
      let no = 0;
      for (const startedAtMs of [1e300, -1e300, 9.3e18, -9.3e18, -1, 0, Number.MAX_SAFE_INTEGER, "abc", null, Number.NaN, Number.POSITIVE_INFINITY]) {
        no += 1;
        await store.saveAttempt(s, { ...attemptOf(s, 1, no, s1Actions(), null, false), startedAtMs } as unknown as StoredAttempt);
        const row = await dbAttempt(idOf(s, 1, no));
        expect(row, `startedAtMs=${String(startedAtMs)}`).toBeDefined();
        expect(Number(row.duration_sec)).toBeLessThanOrEqual(6 * 3600);
        expect(Number(row.started_at_ms)).toBeGreaterThanOrEqual(0);
      }
    });
  });

  // ───────── RLS ─────────
  describe("RLS: anon และ authenticated แตะตารางไม่ได้เลย", () => {
    const TABLES = ["rooms", "players", "attempts", "exams"] as const;
    const ROLES = ["anon", "authenticated"] as const;
    let ids: { roomId: string };

    beforeAll(async () => {
      const room = await newRoom("ม.4/RLS");
      const s = await join(room, 1);
      await toPhase(room, "pretest");
      await store.saveExamDraft(s, "pre", { startedAtMs: 1, cursor: 1 });
      await toPhase(room, "mission-1");
      await store.saveAttempt(s, attemptOf(s, 1, 1, s1Actions(), null, false));
      ids = { roomId: room.id };
    });

    /** ชุดคำสั่ง select/insert/update/delete ที่ถูกต้องตามไวยากรณ์ของแต่ละตาราง */
    const statements = (t: (typeof TABLES)[number]): Record<string, string> => {
      const R = ids.roomId;
      const insert: Record<string, string> = {
        rooms: "insert into public.rooms (pin, classroom) values ('999999', 'hack')",
        players: `insert into public.players (room_id, student_number, device_hash, joined_phase) values ('${R}', 98, 'x', 'lobby')`,
        attempts: `insert into public.attempts (id, room_id, student_number, mission, attempt_no, seed, started_at_ms, status, in_progress) values ('${R}:1:m1:a77', '${R}', 1, 1, 77, 's', 0, 'incomplete', true)`,
        exams: `insert into public.exams (room_id, student_number, phase) values ('${R}', 1, 'post')`,
      };
      const update: Record<string, string> = {
        rooms: "update public.rooms set classroom = 'hacked'",
        players: "update public.players set device_hash = ''",
        attempts: "update public.attempts set result = null",
        exams: "update public.exams set submitted_at_ms = 1",
      };
      return { select: `select * from public.${t}`, insert: insert[t], update: update[t], delete: `delete from public.${t}` };
    };

    async function asRole<T>(role: string, fn: (c: { query: (text: string) => Promise<{ rowCount: number | null; rows: Record<string, unknown>[] }> }) => Promise<T>, grantFirst = false): Promise<T> {
      const c = await pool.connect();
      try {
        await c.query("begin");
        if (grantFirst) await c.query("grant all on all tables in schema public to anon, authenticated");
        await c.query(`set local role ${role}`);
        return await fn(c as never);
      } finally {
        await c.query("rollback").catch(() => undefined);
        c.release();
      }
    }

    for (const role of ROLES) {
      for (const table of TABLES) {
        for (const op of ["select", "insert", "update", "delete"] as const) {
          it(`${role}: ${op} ${table} → permission denied`, async () => {
            const sql = statements(table)[op];
            await expect(asRole(role, (c) => c.query(sql))).rejects.toMatchObject({ code: "42501", message: expect.stringMatching(/permission denied for table/) });
          });
        }
      }
    }

    it("สิทธิ์ระดับตาราง/คอลัมน์ของ anon และ authenticated ไม่มีเลย (ทุกชนิด) และไม่มี policy ใด ๆ", async () => {
      for (const role of ROLES) {
        for (const table of TABLES) {
          for (const priv of ["select", "insert", "update", "delete", "truncate", "references", "trigger"]) {
            const r = await q<{ ok: boolean }>("select has_table_privilege($1, $2, $3) as ok", [role, `public.${table}`, priv]);
            expect(r[0].ok, `${role} ${priv} ${table}`).toBe(false);
          }
        }
      }
      expect(await q("select 1 from information_schema.role_column_grants where grantee in ('anon','authenticated') and table_schema = 'public' and table_name in ('rooms','players','attempts','exams')")).toEqual([]);
      expect(await q("select policyname from pg_policies where schemaname = 'public'")).toEqual([]);
      const rls = await q<{ relname: string; relrowsecurity: boolean }>("select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname in ('rooms','players','attempts','exams') order by relname");
      expect(rls).toEqual([
        { relname: "attempts", relrowsecurity: true },
        { relname: "exams", relrowsecurity: true },
        { relname: "players", relrowsecurity: true },
        { relname: "rooms", relrowsecurity: true },
      ]);
      // ตารางข้อมูลไม่อยู่ใน publication supabase_realtime (กันรั่วผ่าน postgres_changes)
      expect(await q("select tablename from pg_publication_tables where schemaname = 'public' and tablename in ('rooms','players','attempts','exams')")).toEqual([]);
    });

    for (const role of ROLES) {
      it(`${role}: แม้มีคนเผลอ GRANT คืน (ในทรานแซกชันที่ rollback) RLS ที่เปิดโดยไม่มี policy ก็ยังเห็น 0 แถว/แก้ 0 แถว/ลบ 0 แถว/เขียนเข้าไม่ได้`, async () => {
        for (const table of TABLES) {
          expect((await q<{ n: number }>(`select count(*)::int as n from public.${table}`))[0].n, `${table} ต้องมีข้อมูลจริงให้เห็น`).toBeGreaterThan(0);
        }
        await asRole(
          role,
          async (c) => {
            for (const table of TABLES) {
              const st = statements(table);
              const sel = await c.query(st.select);
              expect(sel.rows, `${role} select ${table}`).toEqual([]);
              expect((await c.query(`select count(*)::int as n from public.${table}`)).rows[0].n, `${role} count ${table}`).toBe(0);
              expect((await c.query(`${st.update} returning 1`)).rowCount, `${role} update ${table}`).toBe(0);
              expect((await c.query(`${st.delete} returning 1`)).rowCount, `${role} delete ${table}`).toBe(0);
              // insert: ถูกปฏิเสธด้วย RLS (ใช้ savepoint เพราะข้อผิดพลาดทำให้ทรานแซกชันพัง)
              await c.query("savepoint s1");
              await expect(c.query(st.insert), `${role} insert ${table}`).rejects.toMatchObject({ code: "42501", message: expect.stringMatching(/row-level security/) });
              await c.query("rollback to savepoint s1");
            }
          },
          true,
        );
        // rollback แล้ว: ข้อมูลอยู่ครบ และสิทธิ์ที่ให้ชั่วคราวหายไป (กลับไป permission denied)
        for (const table of TABLES) expect((await q<{ n: number }>(`select count(*)::int as n from public.${table}`))[0].n).toBeGreaterThan(0);
        await expect(asRole(role, (c) => c.query("select * from public.rooms"))).rejects.toMatchObject({ code: "42501" });
      });
    }
  });
});
