/**
 * ทดสอบคำใบ้แลกคะแนนฝั่งเซิร์ฟเวอร์ (การ์ด Dev 7d; ADR 0003) กับ PostgreSQL จริง — รันเมื่อมี TEST_DATABASE_URL เท่านั้น
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run src/server/pg-store-hints.integration.test.ts
 * สร้างฐานข้อมูลชื่อสุ่ม chemcraft_it_<เวลา>_<สุ่ม> แล้วรัน supabase/tests/00-emulate-supabase-roles.sql และ migration ทั้งหมดเอง (เหมือน pg-store.integration.test.ts)
 *
 * สิ่งที่พิสูจน์: ข้อที่ถูกเลือกและระดับที่เปิดมาจากเซิร์ฟเวอร์ · เปิดทีละระดับ · อ่านซ้ำไม่เสียเพิ่ม · สะสมข้ามครั้งที่ทำ ·
 * ผู้เล่นปลอมว่าไม่ได้เปิดคำใบ้ไม่ได้ (คะแนนด่าน/อันดับ/ครูคิดจาก hint_opens ของเซิร์ฟเวอร์) · ครั้งที่ปิดแล้ว/ด่านที่ปิดแล้วขอไม่ได้ · RLS ของ hint_opens
 */
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyHints, missionScoreOf, rankMission } from "@/core";
import type { CalcSubmission, HintLevel, LabAction, MissionId } from "@/core";
import { calc2, s1Actions, s2Actions } from "@/core/test-helpers";
import type { PlayerSession, RoomState, StoredAttempt } from "@/store/types";
import { dispatchPlayer } from "./dispatch";
import { ForbiddenError, PgStore } from "./pg-store";
import type { PoolLike } from "./pg-store";
import { BadRequestError } from "./validate";

const BASE_URL = process.env.TEST_DATABASE_URL;
const SUPABASE_DIR = fileURLToPath(new URL("../../supabase/", import.meta.url));

describe.skipIf(!BASE_URL)("คำใบ้ฝั่งเซิร์ฟเวอร์ + PostgreSQL จริง", () => {
  let dbName = "";
  let pool: Pool;
  let store: PgStore;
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
    store = new PgStore(pool as unknown as PoolLike);
  }, 60_000);

  afterAll(async () => {
    await pool?.end();
  });

  // ───────── ตัวช่วย ─────────
  const tok = (tag: string) => `device-${tag}-${++seq}-abcdef12`;
  async function newRoomAt(phase: RoomState["phase"], classroom = "ม.4/H"): Promise<RoomState> {
    const room = await store.teacher.createRoom(classroom);
    let cur = room;
    for (let i = 0; i < 20 && cur.phase !== phase; i++) cur = await store.teacher.openNextPhase(room.id);
    expect(cur.phase).toBe(phase);
    return cur;
  }
  async function join(room: RoomState, n: number): Promise<PlayerSession> {
    const r = await store.joinRoom({ pin: room.pin, studentNumber: n, deviceToken: tok(`p${n}`) });
    if (!r.ok) throw new Error(`join ล้มเหลว: ${r.reason}`);
    return r.session;
  }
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
  /** ครั้งที่ทำค้างของด่าน 2 ที่ "ยังไม่ได้ชะบีกเกอร์" — ข้อแรกที่ขาด = ชะบีกเกอร์ (P-RINSE-B ตัวอย่างในการ์ด) */
  const missingRinse = (): LabAction[] => s2Actions({ rinseBeaker: false, finish: false });
  const hintRows = async (roomId: string, n?: number) =>
    q<{ student_number: number; mission: number; row_id: string; level: number; attempt_no: number; opened_at_ms: string }>(
      `select student_number, mission, row_id, level, attempt_no, opened_at_ms from public.hint_opens where room_id = $1 ${n ? "and student_number = $2" : ""} order by student_number, mission, row_id, level`,
      n ? [roomId, n] : [roomId],
    );
  const ref = (mission: MissionId, attemptNo: number) => ({ mission, attemptNo });

  // ───────── โครงสร้าง + RLS ─────────
  describe("migration 0002 / RLS", () => {
    it("มีตาราง hint_opens เปิด RLS ไม่มี policy และ anon/authenticated ไม่มีสิทธิ์ใด ๆ", async () => {
      const t = await q<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname = 'hint_opens'");
      expect(t).toEqual([{ relrowsecurity: true }]);
      expect(await q("select policyname from pg_policies where schemaname = 'public'")).toEqual([]);
      for (const role of ["anon", "authenticated"]) {
        for (const priv of ["select", "insert", "update", "delete", "truncate", "references", "trigger"]) {
          const r = await q<{ ok: boolean }>("select has_table_privilege($1, 'public.hint_opens', $2) as ok", [role, priv]);
          expect(r[0].ok, `${role} ${priv}`).toBe(false);
        }
        const fn = await q<{ ok: boolean }>("select has_function_privilege($1, 'public.hint_opens_check_sequence()', 'execute') as ok", [role]);
        expect(fn[0].ok, `${role} execute trigger fn`).toBe(false);
      }
      expect(await q("select 1 from information_schema.role_column_grants where grantee in ('anon','authenticated') and table_schema = 'public' and table_name = 'hint_opens'")).toEqual([]);
      expect(await q("select tablename from pg_publication_tables where schemaname = 'public' and tablename = 'hint_opens'")).toEqual([]);
    });

    it("anon/authenticated อ่าน/เขียน/แก้/ลบ hint_opens ไม่ได้ (permission denied) และแม้ถูก GRANT คืนก็เห็น 0 แถว (RLS)", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      expect((await store.openHint(s, ref(2, 1), 1)).kind).toBe("row");
      expect((await hintRows(room.id)).length).toBe(1);
      for (const role of ["anon", "authenticated"]) {
        for (const sql of [
          "select * from public.hint_opens",
          `insert into public.hint_opens (room_id, student_number, mission, row_id, level, attempt_no, opened_at_ms) values ('${room.id}', 1, 2, 's2.swirl', 1, 1, 0)`,
          "update public.hint_opens set level = 1",
          "delete from public.hint_opens",
        ]) {
          const c = await pool.connect();
          try {
            await c.query("begin");
            await c.query(`set local role ${role}`);
            await expect(c.query(sql), `${role}: ${sql}`).rejects.toMatchObject({ code: "42501", message: expect.stringMatching(/permission denied/) });
          } finally {
            await c.query("rollback").catch(() => undefined);
            c.release();
          }
        }
        const c = await pool.connect();
        try {
          await c.query("begin");
          await c.query("grant all on public.hint_opens to anon, authenticated");
          await c.query(`set local role ${role}`);
          expect((await c.query("select * from public.hint_opens")).rows).toEqual([]);
          expect((await c.query("delete from public.hint_opens returning 1")).rowCount).toBe(0);
          await c.query("savepoint s1");
          await expect(c.query(`insert into public.hint_opens (room_id, student_number, mission, row_id, level, attempt_no, opened_at_ms) values ('${room.id}', 1, 2, 's2.swirl', 1, 1, 0)`)).rejects.toMatchObject({ code: "42501", message: expect.stringMatching(/row-level security/) });
        } finally {
          await c.query("rollback").catch(() => undefined);
          c.release();
        }
      }
      expect((await hintRows(room.id)).length).toBe(1);
    });

    it("ฐานข้อมูลเองกันข้ามระดับ (SQL ตรง) กันข้อของด่านอื่น และกันรหัสข้อแปลก", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      const ins = (mission: number, row: string, level: number) =>
        pool.query("insert into public.hint_opens (room_id, student_number, mission, row_id, level, attempt_no, opened_at_ms) values ($1, 1, $2, $3, $4, 1, 0)", [room.id, mission, row, level]);
      void s;
      await expect(ins(2, "s2.swirl", 2)).rejects.toMatchObject({ code: "23514" }); // ข้ามระดับ 1
      await expect(ins(2, "s2.swirl", 3)).rejects.toMatchObject({ code: "23514" });
      await expect(ins(3, "s2.swirl", 1)).rejects.toMatchObject({ code: "23514" }); // ข้อของด่าน 2 ในด่าน 3
      await expect(ins(2, "s2.swirl; drop table x", 1)).rejects.toMatchObject({ code: "23514" });
      await expect(ins(2, "s2.swirl", 4)).rejects.toMatchObject({ code: "23514" });
      await ins(2, "s2.swirl", 1);
      await ins(2, "s2.swirl", 2); // ระดับ 2 ได้เมื่อมีระดับ 1 แล้ว
      await expect(ins(2, "s2.swirl", 2)).rejects.toMatchObject({ code: "23505" }); // แถวซ้ำ
    });

    it("ลบห้อง → hint_opens ของห้องนั้นหายตาม (on delete cascade)", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      await store.openHint(s, ref(2, 1), 1);
      expect((await hintRows(room.id)).length).toBe(1);
      await store.teacher.deleteRoom(room.id);
      expect(await hintRows(room.id)).toEqual([]);
    });
  });

  // ───────── เปิดคำใบ้ ─────────
  describe("เปิดคำใบ้ฝั่งเซิร์ฟเวอร์", () => {
    it("เซิร์ฟเวอร์เลือกข้อเอง (ข้อแรกที่ขาด) เปิดทีละระดับ อ่านซ้ำไม่เสียเพิ่ม และบันทึกครั้งที่ทำ/เวลาของเซิร์ฟเวอร์", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 5);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));

      const peek = await store.peekHint(s, ref(2, 1));
      expect(peek).toMatchObject({ kind: "row", level: 0, texts: [], firstAttemptNo: null });
      expect(await hintRows(room.id)).toEqual([]); // peek ไม่บันทึก

      const before = Date.now();
      // ข้ามระดับ = ปฏิเสธ ไม่บันทึก
      expect(await store.openHint(s, ref(2, 1), 3)).toEqual({ kind: "refused" });
      expect(await store.openHint(s, ref(2, 1), 2)).toEqual({ kind: "refused" });
      expect(await hintRows(room.id)).toEqual([]);

      const r1 = await store.openHint(s, ref(2, 1), 1);
      expect(r1).toMatchObject({ kind: "row", level: 1, firstAttemptNo: 1 });
      expect(r1.kind === "row" && r1.texts).toHaveLength(1);
      const r2 = await store.openHint(s, ref(2, 1), 2);
      expect(r2.kind === "row" && r2.level === 2 && r2.texts.length === 2).toBe(true);
      const again = await store.openHint(s, ref(2, 1), 1); // อ่านซ้ำ ไม่เสียเพิ่ม
      expect(again).toMatchObject({ kind: "row", level: 2 });
      const r3 = await store.openHint(s, ref(2, 1), 3);
      expect(r3.kind === "row" && r3.level === 3 && r3.texts.length === 3).toBe(true);

      const rows = await hintRows(room.id, 5);
      expect(rows.map((r) => [r.row_id, r.level, r.attempt_no, r.mission])).toEqual([
        ["s2.rinseBeaker", 1, 1, 2],
        ["s2.rinseBeaker", 2, 1, 2],
        ["s2.rinseBeaker", 3, 1, 2],
      ]);
      for (const r of rows) expect(Number(r.opened_at_ms)).toBeGreaterThanOrEqual(before - 5000);
      expect(await store.listMyHintOpens(s)).toEqual(rows.map((r) => ({ mission: 2, rowId: "s2.rinseBeaker", level: r.level, attemptNo: 1, atMs: Number(r.opened_at_ms) })));
    });

    it("ค่าที่ผู้เล่นส่งมาไม่ถูกเชื่อ: ระดับแปลก/ด่านแปลก/ครั้งที่แปลก → refused หรือ 400 ไม่บันทึกอะไร", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      for (const bad of [0, 4, -1, 1.5, "1", null, undefined, {}, [1]]) {
        expect(await store.openHint(s, ref(2, 1), bad as never), `level ${JSON.stringify(bad)}`).toEqual({ kind: "refused" });
      }
      for (const badRef of [null, undefined, "x", [], { mission: 5, attemptNo: 1 }, { mission: 2, attemptNo: 0 }, { mission: 2, attemptNo: 1.5 }, { mission: "2", attemptNo: 1 }, { mission: 2 }, { mission: 2, attemptNo: 9999 }]) {
        await expect(store.openHint(s, badRef as never, 1), JSON.stringify(badRef)).rejects.toBeInstanceOf(BadRequestError);
        await expect(store.peekHint(s, badRef as never), JSON.stringify(badRef)).rejects.toBeInstanceOf(BadRequestError);
      }
      // ผู้เล่นใส่ข้อ/ระดับพ่วงมาใน ref — เซิร์ฟเวอร์ไม่อ่าน ยังเลือกข้อเอง
      const sneaky = { mission: 2, attemptNo: 1, rowId: "s2.answer", row: "s2.answer", levels: { "s2.answer": 3 } } as never;
      expect(await store.openHint(s, sneaky, 1)).toMatchObject({ kind: "row", level: 1 });
      expect((await hintRows(room.id)).map((r) => r.row_id)).toEqual(["s2.rinseBeaker"]);
    });

    it("ไม่มีข้อที่ขาดหรือผิด → none ไม่บันทึก ไม่หักคะแนน", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions({ finish: false }), calc2(), true)); // ทำถูกทุกขั้น ยังไม่กดส่ง
      expect(await store.peekHint(s, ref(2, 1))).toEqual({ kind: "none" });
      expect(await store.openHint(s, ref(2, 1), 1)).toEqual({ kind: "none" });
      expect(await hintRows(room.id)).toEqual([]);
    });

    it("ไม่มีครั้งที่ทำนี้ / ครั้งที่ปิดแล้ว / ด่านที่ครูปิดแล้ว → unavailable ไม่บันทึก", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      expect(await store.openHint(s, ref(2, 1), 1)).toEqual({ kind: "unavailable" }); // ยังไม่มีครั้งที่ 1 ในฐานข้อมูล
      expect(await store.openHint(s, ref(2, 3), 1)).toEqual({ kind: "unavailable" });
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false)); // ส่งผลแล้ว
      expect(await store.openHint(s, ref(2, 1), 1)).toEqual({ kind: "unavailable" });
      expect(await store.peekHint(s, ref(2, 1))).toEqual({ kind: "unavailable" });
      await store.saveAttempt(s, attemptOf(s, 2, 2, missingRinse(), calc2(), true));
      expect(await store.openHint(s, ref(2, 2), 1)).toMatchObject({ kind: "row", level: 1 }); // ครั้งที่ 2 ยังเปิดได้
      await store.teacher.closeNow(room.id, 2);
      expect(await store.openHint(s, ref(2, 2), 2)).toEqual({ kind: "unavailable" });
      expect((await hintRows(room.id)).map((r) => [r.attempt_no, r.level])).toEqual([[2, 1]]);
    });

    it("ผู้เล่นอื่นขอคำใบ้แทนไม่ได้: token ผิด → 403; รายการเปิดของแต่ละคนแยกกัน", async () => {
      const room = await newRoomAt("mission-2");
      const a = await join(room, 1);
      const b = await join(room, 2);
      await store.saveAttempt(a, attemptOf(a, 2, 1, missingRinse(), calc2(), true));
      await store.saveAttempt(b, attemptOf(b, 2, 1, missingRinse(), calc2(), true));
      await store.openHint(a, ref(2, 1), 1);
      expect(await store.listMyHintOpens(b)).toEqual([]);
      expect((await store.peekHint(b, ref(2, 1)))).toMatchObject({ kind: "row", level: 0 }); // b ไม่เห็นว่า a เปิดไปแล้ว
      const forged: PlayerSession = { ...a, deviceToken: "device-forged-abcdef12345" };
      await expect(store.openHint(forged, ref(2, 1), 1)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.peekHint(forged, ref(2, 1))).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.listMyHintOpens(forged)).rejects.toBeInstanceOf(ForbiddenError);
      // ใช้ token ของ a แต่ระบุเลขที่ของ b → ไม่ผ่าน
      await expect(store.openHint({ ...a, studentNumber: 2 }, ref(2, 1), 1)).rejects.toBeInstanceOf(ForbiddenError);
      expect((await hintRows(room.id)).map((r) => r.student_number)).toEqual([1]);
    });

    it("กดพร้อมกันหลายครั้ง: ไม่เกิดแถวซ้ำ ไม่ข้ามระดับ ไม่ error และระดับที่ได้ต่อเนื่อง", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      const levels: HintLevel[] = [1, 1, 1, 2, 2, 1, 3, 2, 1, 3];
      const replies = await Promise.all(levels.map((l) => store.openHint(s, ref(2, 1), l)));
      for (const r of replies) expect(["row", "refused"]).toContain(r.kind);
      const rows = await hintRows(room.id, 1);
      const got = rows.map((r) => r.level);
      expect(new Set(got).size).toBe(got.length); // ไม่ซ้ำ
      expect(got).toEqual([...got].sort()); // เรียงต่อเนื่อง 1..k
      expect(got[0]).toBe(1);
      for (let i = 0; i < got.length; i++) expect(got[i]).toBe(i + 1);
      // เปิดให้ครบทีละระดับตามลำดับ: ผลสุดท้ายถึงระดับ 3
      for (const l of [1, 2, 3] as const) await store.openHint(s, ref(2, 1), l);
      expect((await hintRows(room.id, 1)).map((r) => r.level)).toEqual([1, 2, 3]);
    });
  });

  // ───────── คะแนนด่านคิดซ้ำจากระดับที่เซิร์ฟเวอร์บันทึกเอง ─────────
  describe("คะแนนด่านจากระดับคำใบ้ที่เซิร์ฟเวอร์บันทึกเอง", () => {
    it("ตัวอย่างในการ์ด: ด่าน 2 เปิดระดับ 3 ของ P-RINSE-B → 6 จาก 12, Procedural 94, คะแนนด่าน 97 (ผู้เล่นส่ง hintLevels ปลอม {} ก็ไม่มีผล)", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 14);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      for (const l of [1, 2, 3] as const) await store.openHint(s, ref(2, 1), l);
      // ผู้เล่นทำต่อจนถูกทุกขั้นแล้วส่งผล พร้อมส่ง hintLevels ปลอมว่าไม่ได้เปิด + ค่าอื่นที่ไม่ควรเชื่อ
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false, { hintLevels: {}, missionScore: 100, score: 100, result: { cognitive: 100, procedural: 100 } }));

      const mine = await store.listMyAttempts(s);
      expect(mine).toHaveLength(1);
      expect(mine[0].hintLevels).toEqual({ "s2.rinseBeaker": 3 });
      expect(mine[0].result?.cognitive).toBe(100);
      expect(mine[0].result?.procedural).toBe(100); // ค่าที่เก็บ/ส่งออก = ก่อนคูณ
      const hinted = applyHints(mine[0].result!, mine[0].hintLevels);
      expect(hinted.procedural).toBe(94);
      expect(hinted.cognitive).toBe(100);
      expect(hinted.missionScore).toBe(97);
      expect(hinted.rows).toEqual([expect.objectContaining({ rowId: "s2.rinseBeaker", level: 3, pct: 50, maxPoints: 12, earned: 12, remain: 6 })]);
      expect(missionScoreOf(mine[0])).toBe(97);

      const st = await store.getStandings(s);
      expect(st.byMission[2]).toMatchObject({ rank: 1, of: 1, bestAttemptNo: 1, score: 97 });
      expect(st.overall).toMatchObject({ totalScore: 97 });

      // ตาราง attempts ไม่มีคอลัมน์ระดับคำใบ้/คะแนนด่านที่ผู้เล่นเขียนได้เลย
      const cols = await q<{ column_name: string }>("select column_name from information_schema.columns where table_schema = 'public' and table_name = 'attempts'");
      expect(cols.map((c) => c.column_name).filter((c) => /hint|level|score/i.test(c))).toEqual([]);
    });

    it("ผู้เล่นที่ไม่เปิดคำใบ้ได้เต็ม 100 และอยู่เหนือผู้เล่นที่เปิด: อันดับ/แท่นรางวัล/ภาพรวมครูใช้คะแนนด่านหลังหัก", async () => {
      const room = await newRoomAt("mission-2");
      const a = await join(room, 1); // ไม่เปิดคำใบ้
      const b = await join(room, 2); // เปิดระดับ 3 ของข้อชะบีกเกอร์
      await store.saveAttempt(a, attemptOf(a, 2, 1, s2Actions(), calc2(), false));
      await store.saveAttempt(b, attemptOf(b, 2, 1, missingRinse(), calc2(), true));
      for (const l of [1, 2, 3] as const) await store.openHint(b, ref(2, 1), l);
      await store.saveAttempt(b, attemptOf(b, 2, 1, s2Actions(), calc2(), false));

      expect((await store.getStandings(a)).byMission[2]).toMatchObject({ rank: 1, of: 2, score: 100 });
      expect((await store.getStandings(b)).byMission[2]).toMatchObject({ rank: 2, of: 2, score: 97 });
      expect((await store.getStandings(a)).overall).toMatchObject({ rank: 1, totalScore: 100 });
      expect((await store.getStandings(b)).overall).toMatchObject({ rank: 2, totalScore: 97 });

      const snap = (await store.teacher.getSnapshot(room.id))!;
      const byNo = new Map(snap.attempts.map((x) => [x.player.studentNumber, x]));
      expect(byNo.get(1)?.hintLevels).toBeUndefined();
      expect(byNo.get(2)?.hintLevels).toEqual({ "s2.rinseBeaker": 3 });
      expect(rankMission(snap.attempts, 2).entries.map((e) => [e.player.studentNumber, e.score])).toEqual([
        [1, 100],
        [2, 97],
      ]);
      const proj = (await store.teacher.getProjectorState(room.id))!;
      expect(proj.podium).toBeNull();
      await store.teacher.setProjectorView(room.id, { mode: "podium", scope: 2, startedAtMs: 0 });
      expect((await store.teacher.getProjectorState(room.id))!.podium).toEqual({
        scope: 2,
        entries: [
          { rank: 1, studentNumber: 1 },
          { rank: 2, studentNumber: 2 },
        ],
      });
      // จอโปรเจกเตอร์ไม่ได้รับคะแนน ระดับคำใบ้ หรือชื่อข้อ (เลขที่อย่างเดียว)
      expect(JSON.stringify(await store.teacher.getProjectorState(room.id))).not.toMatch(/hint|score|rinse|s2\./i);
    });

    it("สะสมข้ามครั้งที่ทำ: ครั้งที่ 2 ติดระดับจากครั้งที่ 1 ครั้งที่ปิดแล้วไม่เปลี่ยนย้อนหลัง และ firstAttemptNo ชี้ครั้งแรกที่เปิด", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      await store.openHint(s, ref(2, 1), 1);
      await store.openHint(s, ref(2, 1), 2);
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions({ swirl: false }), calc2(), false)); // ปิดครั้งที่ 1 (ชะแล้วแต่ลืมหมุนวน)
      // ครั้งที่ 2: ข้อแรกที่ขาดอีกครั้งคือข้อชะบีกเกอร์ — เห็นระดับ 2 ที่เปิดไว้แล้ว ไม่ต้องจ่ายซ้ำ
      await store.saveAttempt(s, attemptOf(s, 2, 2, missingRinse(), calc2(), true));
      expect(await store.peekHint(s, ref(2, 2))).toMatchObject({ kind: "row", level: 2, firstAttemptNo: 1 });
      expect(await store.openHint(s, ref(2, 2), 2)).toMatchObject({ kind: "row", level: 2 });
      expect((await hintRows(room.id)).length).toBe(2); // อ่านซ้ำ ไม่เพิ่มแถว
      await store.openHint(s, ref(2, 2), 3);
      const rows = await hintRows(room.id);
      expect(rows.map((r) => [r.attempt_no, r.level])).toEqual([
        [1, 1],
        [1, 2],
        [2, 3],
      ]);
      await store.saveAttempt(s, attemptOf(s, 2, 2, s2Actions(), calc2(), false));
      const mine = await store.listMyAttempts(s);
      const byNo = new Map(mine.map((a) => [a.attemptNo, a]));
      expect(byNo.get(1)?.hintLevels).toEqual({ "s2.rinseBeaker": 2 }); // ระดับ ณ จบครั้งที่ 1
      expect(byNo.get(2)?.hintLevels).toEqual({ "s2.rinseBeaker": 3 }); // สะสมถึงครั้งที่ 2
      // ด่านอื่นไม่เกี่ยว
      await store.teacher.openNextPhase(room.id); // → mission-3
      await store.teacher.openNextPhase(room.id); // → mission-4 (ด่าน 2,3 ปิดให้)
      const other = (await store.listMyHintOpens(s)).filter((r) => r.mission !== 2);
      expect(other).toEqual([]);
    });

    it("ด่าน 1: เปิดคำใบ้ข้อ s1.* ได้ ครูเห็นระดับในสแนปช็อต และด่านอื่นของผู้เล่นเดียวกันไม่ปนกัน", async () => {
      const room = await newRoomAt("mission-1");
      const s = await join(room, 3);
      await store.saveAttempt(s, attemptOf(s, 1, 1, s1Actions({ with: "beaker", finish: false }), null, true));
      const r = await store.openHint(s, ref(1, 1), 1);
      expect(r).toMatchObject({ kind: "row", level: 1 });
      const rows = await hintRows(room.id, 3);
      expect(rows).toHaveLength(1);
      expect(rows[0].row_id).toMatch(/^s1\./);
      await store.saveAttempt(s, attemptOf(s, 1, 1, s1Actions(), null, false));
      const snap = (await store.teacher.getSnapshot(room.id))!;
      expect(snap.attempts[0].hintLevels).toEqual({ [rows[0].row_id]: 1 });
      // ข้อสอบไม่มีคำใบ้ (ADR 0003): dispatch ไม่มีคำสั่งคำใบ้ของข้อสอบ และ getExamState ไม่มีฟิลด์คำใบ้
      expect(JSON.stringify(await store.getExamState(s, "pre").catch(() => ({})))).not.toMatch(/hint/i);
    });
  });

  // ───────── ผ่านตัวส่งคำสั่ง (ใช้ตอน HTTP) ─────────
  // ───────── QA 7d H1: เลขครั้งที่ทำที่ผู้เล่นเลือกเองเลี่ยงการหักไม่ได้ ─────────
  describe("ปลอมลำดับครั้งที่ทำเพื่อเลี่ยงการหักคำใบ้ไม่ได้ (H1)", () => {
    const score2 = async (s: PlayerSession) => (await store.getStandings(s)).byMission[2]?.score;

    it("control: เปิดคำใบ้ระดับ 3 ในครั้งที่ 1 แล้วปิดครั้งที่ 1 ด้วยคำตอบถูก → 97", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      for (const l of [1, 2, 3] as const) expect((await store.openHint(s, ref(2, 1), l)).kind).toBe("row");
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false));
      expect(await score2(s)).toBe(97);
    });

    it("A: ครั้งที่ 1 และ 2 ค้าง → เปิดระดับ 1-3 ผ่านครั้งที่ 2 → ปิดครั้งที่ 1 ด้วยคำตอบถูก → ถูกหัก (97 ไม่ใช่ 100) ทั้งอันดับและสแนปช็อตครู", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 2);
      const honest = await join(room, 3);
      await store.saveAttempt(honest, attemptOf(honest, 2, 1, missingRinse(), calc2(), true));
      for (const l of [1, 2, 3] as const) await store.openHint(honest, ref(2, 1), l);
      await store.saveAttempt(honest, attemptOf(honest, 2, 1, s2Actions(), calc2(), false));

      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      await store.saveAttempt(s, attemptOf(s, 2, 2, missingRinse(), calc2(), true));
      for (const l of [1, 2, 3] as const) expect((await store.openHint(s, ref(2, 2), l)).kind).toBe("row");
      // เปิดผ่านครั้งที่ 1 (ที่ค้างอยู่) ก็เห็นระดับเดิม ไม่เปิดซ้ำ ไม่เกิดแถวซ้ำ
      expect(await store.openHint(s, ref(2, 1), 3)).toMatchObject({ kind: "row", level: 3 });
      expect((await hintRows(room.id, 2)).length).toBe(3);
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false));

      const mine = await store.listMyAttempts(s);
      expect(mine.find((a) => a.attemptNo === 1)?.hintLevels).toEqual({ "s2.rinseBeaker": 3 });
      expect(await score2(s)).toBe(97);
      const snap = await store.teacher.getSnapshot(room.id);
      expect(snap?.attempts.find((a) => a.player.studentNumber === 2 && a.attemptNo === 1)?.hintLevels).toEqual({ "s2.rinseBeaker": 3 });
      // ผู้ปลอมไม่แซงคนซื่อตรงที่ได้คะแนนเท่ากัน (เสมอ 97 เท่ากัน ไม่ใช่ 100 เหนือกว่า)
      expect(await score2(honest)).toBe(97);
    });

    it("B: เริ่มที่ครั้งที่ 50 เปิดระดับ 3 แล้วส่งครั้งที่ 1 ใหม่ที่ถูกทั้งหมดทีเดียว → ถูกหัก (97)", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 4);
      await store.saveAttempt(s, attemptOf(s, 2, 50, missingRinse(), calc2(), true));
      for (const l of [1, 2, 3] as const) expect((await store.openHint(s, ref(2, 50), l)).kind).toBe("row");
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false));
      expect(await score2(s)).toBe(97);
      const a1 = (await store.listMyAttempts(s)).find((a) => a.attemptNo === 1);
      expect(a1?.hintLevels).toEqual({ "s2.rinseBeaker": 3 });
    });

    it("ปกติไม่เปลี่ยน: ครั้งที่ปิดก่อนเปิดคำใบ้ไม่ถูกหักย้อนหลัง (ครั้งที่ 1 = 100, ครั้งที่ 2 ติดระดับ) · ครั้งที่ทำใหม่ยังสะสม", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 5);
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false)); // ครั้งที่ 1 ปิดก่อน ไม่ได้เปิดคำใบ้ = 100
      await store.saveAttempt(s, attemptOf(s, 2, 2, missingRinse(), calc2(), true));
      await store.openHint(s, ref(2, 2), 1);
      await store.openHint(s, ref(2, 2), 2);
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false)); // บันทึกซ้ำของครั้งที่ปิดแล้ว (ui) ไม่ทำให้ถูกหัก
      await store.saveAttempt(s, attemptOf(s, 2, 2, s2Actions(), calc2(), false));
      const byNo = new Map((await store.listMyAttempts(s)).map((a) => [a.attemptNo, a]));
      expect(byNo.get(1)?.hintLevels).toBeUndefined();
      expect(byNo.get(2)?.hintLevels).toEqual({ "s2.rinseBeaker": 2 });
      expect(await score2(s)).toBe(100); // ครั้งที่ดีที่สุด = ครั้งที่ 1 ที่ปิดก่อนเปิดคำใบ้
    });
  });

  describe("dispatchPlayer", () => {
    it("peekHint / openHint / listMyHintOpens ส่งผ่าน dispatch ได้ ค่าผิดรูปแบบ → BadRequestError ไม่ใช่ 500", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      expect(await dispatchPlayer(store, "peekHint", [s, ref(2, 1)])).toMatchObject({ kind: "row", level: 0 });
      expect(await dispatchPlayer(store, "openHint", [s, ref(2, 1), 1])).toMatchObject({ kind: "row", level: 1 });
      expect(await dispatchPlayer(store, "listMyHintOpens", [s])).toHaveLength(1);
      await expect(dispatchPlayer(store, "openHint", [s, "nope", 1])).rejects.toBeInstanceOf(BadRequestError);
      await expect(dispatchPlayer(store, "openHint", [])).rejects.toThrow();
      await expect(dispatchPlayer(store, "revealAnswers", [s])).rejects.toBeInstanceOf(BadRequestError);
    });
  });
});
