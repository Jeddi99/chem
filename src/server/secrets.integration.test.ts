/**
 * เนื้อหาลับต้องไม่หลุดจากเซิร์ฟเวอร์ถึงนักเรียน (การ์ด Dev 8a ส่วน A ข้อ 2-4, 6) — ทดสอบกับ PostgreSQL จริง รันเมื่อมี TEST_DATABASE_URL เท่านั้น
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run src/server/secrets.integration.test.ts
 * สร้างฐานข้อมูลชื่อสุ่ม แล้วรัน supabase/tests/00-emulate-supabase-roles.sql + migration ทั้งหมดเอง (เหมือน pg-store-hints.integration.test.ts)
 *
 * สิ่งที่พิสูจน์
 *  A. anon/authenticated (SET ROLE) อ่าน/เขียน/แก้/ลบทุกตารางใน public ไม่ได้ (รวมคอลัมน์ใหม่ exams.score / rooms.phase_opened_at) และเรียกฟังก์ชันใน public ไม่ได้
 *     ฐานข้อมูลไม่มีเนื้อหาลับเลย (ข้อความเฉลยข้อสอบ/คำใบ้/เฉลยวิธีคิดไม่อยู่ในแถวข้อมูล ฟังก์ชัน หรือคอมเมนต์ใด ๆ) — เนื้อหาลับอยู่ในโค้ดฝั่งเซิร์ฟเวอร์เท่านั้น
 *  B. เฉลยวิธีคิดของด่านก่อนครูปิดด่าน = locked (ไม่มีเนื้อหาในคำตอบ) แม้ผู้เล่นทำด่านเสร็จแล้ว ปลดทีละด่านตามที่ครูปิด
 *  C. เฉลยข้อสอบ: ก่อนเรียนได้เฉพาะคะแนน (ไม่มีเฉลย/เหตุผล) จนกว่าห้องจบเกม; หลังเรียน locked จนห้องจบเกม; เฉลยรายข้อมาพร้อมกันตอนห้องจบเกมเท่านั้น
 *  D. คำใบ้: ขอได้เฉพาะระดับถัดไป (ข้ามระดับ = refused และคำตอบไม่มีข้อความคำใบ้) คำตอบมีข้อความเฉพาะระดับที่เปิดแล้วของข้อที่เซิร์ฟเวอร์เลือก ไม่มีข้อความระดับอื่น/ข้ออื่น
 *  E. คำตอบทุกเมธอดที่นักเรียนเรียกได้ (ตลอดเกม) ไม่มีสตริงลับที่ยังไม่ควรเปิด
 */
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CalcSubmission, ExamAnswer, LabAction, MissionId } from "@/core";
import { HINT_TEXTS } from "@/core/hints.data";
import { TEST_ITEMS, answerDocOf, correctOptionId } from "@/core/server";
import { calc2, s1Actions, s2Actions } from "@/core/test-helpers";
import type { PlayerSession, RoomState, StoredAttempt } from "@/store/types";
import { extractSecrets } from "../../scripts/check-secret-content.mjs";
import { dispatchPlayer } from "./dispatch";
import { ForbiddenError, PgStore } from "./pg-store";
import type { PoolLike } from "./pg-store";
import { BadRequestError } from "./validate";

const BASE_URL = process.env.TEST_DATABASE_URL;
const SUPABASE_DIR = fileURLToPath(new URL("../../supabase/", import.meta.url));

describe.skipIf(!BASE_URL)("เนื้อหาลับไม่หลุดถึงนักเรียน + PostgreSQL จริง", () => {
  let dbName = "";
  let pool: Pool;
  let store: PgStore;
  let seq = 0;

  const q = async <T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> => (await pool.query(text, params)).rows as T[];
  const secrets = extractSecrets();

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
    pool = new Pool({ connectionString: url.toString(), max: 8 });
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
  async function newRoomAt(phase: RoomState["phase"], classroom = "ม.4/S"): Promise<RoomState> {
    const room = await store.teacher.createRoom(classroom);
    return advanceTo(room, phase);
  }
  async function advanceTo(room: RoomState, phase: RoomState["phase"]): Promise<RoomState> {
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
  function attemptOf(s: PlayerSession, mission: MissionId, attemptNo: number, actions: LabAction[], calc: CalcSubmission | null, inProgress: boolean): StoredAttempt {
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
    } as StoredAttempt;
  }
  const missingRinse = (): LabAction[] => s2Actions({ rinseBeaker: false, finish: false });
  const ref = (mission: MissionId, attemptNo: number) => ({ mission, attemptNo });
  const json = (v: unknown) => JSON.stringify(v);

  /** ตอบข้อสอบ: ถูกทุกข้อ (ใช้เฉลยในโค้ดฝั่งเซิร์ฟเวอร์ของเทสต์) หรือถูกครึ่งเดียว แล้วกดส่ง */
  async function takeExam(s: PlayerSession, phase: "pre" | "post", correct: number): Promise<void> {
    const answers: ExamAnswer[] = TEST_ITEMS.map((it, i) => ({ itemId: it.id, optionId: i < correct ? correctOptionId(it) : (["a", "b", "c", "d"] as const)[(it.correctIndex + 1) % 4] }));
    await store.saveExamDraft(s, phase, { startedAtMs: Date.now(), answers, cursor: 9 });
    await store.submitExam(s, phase, "player");
  }

  /** ข้อความลับทุกชนิด (ใช้ตรวจว่าไม่อยู่ในคำตอบ/ฐานข้อมูล) */
  const rationales = TEST_ITEMS.map((it) => it.rationale);
  const allHintTexts = Object.values(HINT_TEXTS).flatMap((row) => [...row]);
  const answerDocTexts = secrets.answers.map((a) => a.text);
  const containsAnySecret = (s: string, pool_: readonly string[]) => pool_.filter((t) => s.includes(t) || s.includes(JSON.stringify(t).slice(1, -1)));

  // ───────── A. RLS / ฟังก์ชัน / ฐานข้อมูลไม่มีเนื้อหาลับ ─────────
  describe("A. anon อ่านเนื้อหาลับไม่ได้", () => {
    async function asRole<T>(role: string, fn: (c: { query: (text: string) => Promise<{ rowCount: number | null; rows: Record<string, unknown>[] }> }) => Promise<T>): Promise<T> {
      const c = await pool.connect();
      try {
        await c.query("begin");
        await c.query(`set local role ${role}`);
        return await fn(c as never);
      } finally {
        await c.query("rollback").catch(() => undefined);
        c.release();
      }
    }

    it("ตารางใน public มีเฉพาะที่รู้จัก (ไม่มีตารางเฉลย/คำใบ้/ข้อสอบ) และทุกตารางเปิด RLS", async () => {
      const t = await q<{ relname: string; relrowsecurity: boolean }>("select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p','v','m','f') order by relname");
      expect(t.map((x) => x.relname)).toEqual(["attempts", "exams", "hint_opens", "players", "rooms"]);
      for (const x of t) expect(x.relrowsecurity, x.relname).toBe(true);
    });

    for (const role of ["anon", "authenticated"]) {
      it(`${role}: select ทุกตารางและทุกคอลัมน์ (รวม exams.score, rooms.phase_opened_at) → permission denied`, async () => {
        const cols = await q<{ table_name: string; column_name: string }>("select table_name, column_name from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position");
        expect(cols.some((c) => c.table_name === "exams" && c.column_name === "score")).toBe(true);
        expect(cols.some((c) => c.table_name === "rooms" && c.column_name === "phase_opened_at")).toBe(true);
        for (const c of cols) {
          await expect(asRole(role, (cl) => cl.query(`select "${c.column_name}" from public."${c.table_name}" limit 1`)), `${c.table_name}.${c.column_name}`).rejects.toMatchObject({ code: "42501" });
          const priv = await q<{ ok: boolean }>("select has_column_privilege($1, $2, $3, 'select') as ok", [role, `public.${c.table_name}`, c.column_name]);
          expect(priv[0].ok, `${role} ${c.table_name}.${c.column_name}`).toBe(false);
        }
      });

      it(`${role}: insert/update/delete exams และ rooms → permission denied (ใส่คะแนน/เวลาเองไม่ได้)`, async () => {
        const room = await newRoomAt("pretest");
        const sqls = [
          `update public.exams set score = 10, total = 10`,
          `insert into public.exams (room_id, student_number, phase, score, total) values ('${room.id}', 1, 'pre', 10, 10)`,
          `update public.rooms set phase_opened_at = now()`,
          `delete from public.exams`,
        ];
        for (const sql of sqls) await expect(asRole(role, (c) => c.query(sql)), sql).rejects.toMatchObject({ code: "42501" });
      });

      it(`${role}: เรียกฟังก์ชันใด ๆ ใน public ไม่ได้ (ไม่มีฟังก์ชันที่คืนเนื้อหา) และ execute ถูกเพิกถอน`, async () => {
        const fns = await q<{ oid: number; proname: string }>("select p.oid::int as oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace");
        for (const f of fns) {
          const r = await q<{ ok: boolean }>("select has_function_privilege($1, $2::oid, 'execute') as ok", [role, f.oid]);
          expect(r[0].ok, `${role} execute ${f.proname}`).toBe(false);
        }
        // เรียกผ่าน RPC แบบ PostgREST (select public.fn()) ต้องไม่สำเร็จด้วย — ฟังก์ชันที่ไม่มีให้เรียกก็ล้ม
        for (const f of fns) await expect(asRole(role, (c) => c.query(`select public."${f.proname}"()`)), f.proname).rejects.toBeTruthy();
      });
    }

    it("ฐานข้อมูลไม่มีเนื้อหาลับ: แถวข้อมูล/ซอร์สฟังก์ชัน/คอมเมนต์ ไม่มีข้อความเฉลยข้อสอบ คำใบ้ หรือเฉลยวิธีคิดเลย แม้หลังเล่นครบทุกขั้น", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await takeExam(s, "pre", 10); // สอบก่อนเรียนในขั้นสอบ (เลยขั้นแล้วชุดก่อนเรียนไม่รับคำตอบ — QA Dev 8 H1)
      await advanceTo(room, "mission-2");
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      await store.openHint(s, ref(2, 1), 1);
      await store.openHint(s, ref(2, 1), 2);
      await store.openHint(s, ref(2, 1), 3);
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false));
      const dump = [
        ...(await q<{ t: string }>("select to_jsonb(x)::text as t from public.rooms x")).map((r) => r.t),
        ...(await q<{ t: string }>("select to_jsonb(x)::text as t from public.players x")).map((r) => r.t),
        ...(await q<{ t: string }>("select to_jsonb(x)::text as t from public.attempts x")).map((r) => r.t),
        ...(await q<{ t: string }>("select to_jsonb(x)::text as t from public.exams x")).map((r) => r.t),
        ...(await q<{ t: string }>("select to_jsonb(x)::text as t from public.hint_opens x")).map((r) => r.t),
        ...(await q<{ t: string }>("select prosrc as t from pg_proc where pronamespace = 'public'::regnamespace")).map((r) => r.t),
        ...(await q<{ t: string }>("select description as t from pg_description d join pg_class c on c.oid = d.objoid where c.relnamespace = 'public'::regnamespace")).map((r) => r.t),
        ...(await q<{ t: string }>("select pg_get_constraintdef(oid) as t from pg_constraint where connamespace = 'public'::regnamespace")).map((r) => r.t),
      ].join("\n");
      expect(dump.length).toBeGreaterThan(1000); // ได้อ่านข้อมูลจริง
      expect(containsAnySecret(dump, rationales)).toEqual([]);
      expect(containsAnySecret(dump, allHintTexts)).toEqual([]);
      expect(containsAnySecret(dump, answerDocTexts)).toEqual([]);
      // คะแนนสอบเก็บเป็นตัวเลข (ผลตรวจ) เท่านั้น ไม่มีเฉลยรายข้อในฐานข้อมูล
      const ex = await q<{ score: number; total: number; answers: unknown }>("select score, total, answers from public.exams where room_id = $1", [room.id]);
      expect(ex[0]).toMatchObject({ score: 10, total: 10 });
      expect(json(ex[0].answers)).not.toMatch(/rationale|correct/i);
    });
  });

  // ───────── B. เฉลยวิธีคิดของด่าน ─────────
  describe("B. ขอเฉลยด่านก่อนครูปิดถูกปฏิเสธ", () => {
    it("ก่อนครูปิดด่าน → locked โดยคำตอบไม่มีเนื้อหาเลย (ทุกด่านที่ยังไม่ปิด แม้ผู้เล่นทำด่านเสร็จแล้ว)", async () => {
      const room = await newRoomAt("mission-2"); // เปิดด่าน 2 = ด่าน 1 ถูกปิดไปแล้วตามกติกา; ด่าน 2-4 ยังไม่ปิด
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false)); // ทำด่านเสร็จแล้ว แต่ครูยังไม่ปิด
      expect(await store.getMissionAnswer(s, 1)).toEqual({ kind: "doc", doc: answerDocOf(1) });
      for (const m of [2, 3, 4] as const) {
        const r = await store.getMissionAnswer(s, m);
        expect(r, `ด่าน ${m}`).toEqual({ kind: "locked" });
        expect(json(r)).toBe('{"kind":"locked"}');
        expect(await dispatchPlayer(store, "getMissionAnswer", [s, m])).toEqual({ kind: "locked" }); // ทางเดียวกับ /api/play
      }
    });

    it("ครูปิดด่าน 1 → ด่าน 1 ส่งเนื้อหา ด่าน 2-4 ยัง locked; ครูปิดด่าน 2 → ปลดทีละด่าน", async () => {
      const room = await newRoomAt("mission-1");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 1, 1, s1Actions(), null, false));
      expect(await store.getMissionAnswer(s, 1)).toEqual({ kind: "locked" });
      await store.teacher.closeNow(room.id, 1);
      const r1 = await store.getMissionAnswer(s, 1);
      expect(r1).toEqual({ kind: "doc", doc: answerDocOf(1) });
      for (const m of [2, 3, 4] as const) expect(await store.getMissionAnswer(s, m)).toEqual({ kind: "locked" });
      // เนื้อหาของด่านที่ปลดแล้วไม่ปนเนื้อหาของด่านอื่น
      const d2 = json(answerDocOf(2));
      expect(json(r1)).not.toContain(JSON.stringify(secrets.answers.find((a) => a.text.includes("2.3376"))!.text).slice(1, -1));
      expect(d2).toContain("2.3376");

      await advanceTo(room, "mission-2");
      expect(await store.getMissionAnswer(s, 2)).toEqual({ kind: "locked" });
      await store.teacher.closeNow(room.id, 2);
      expect((await store.getMissionAnswer(s, 2)).kind).toBe("doc");
      expect(await store.getMissionAnswer(s, 3)).toEqual({ kind: "locked" });
    });

    it("ผู้เล่นปลอม/ด่านแปลก: token ผิด → ForbiddenError, ด่านนอก 1-4 → BadRequestError (ไม่มีเนื้อหาในข้อความ error)", async () => {
      const room = await newRoomAt("mission-1");
      const s = await join(room, 1);
      await expect(store.getMissionAnswer({ ...s, deviceToken: tok("wrong") }, 1)).rejects.toBeInstanceOf(ForbiddenError);
      for (const bad of [0, 5, -1, 1.5, "1", null, undefined, {}, [1]]) {
        const e = await store.getMissionAnswer(s, bad as never).catch((x: Error) => x);
        expect(e, JSON.stringify(bad)).toBeInstanceOf(BadRequestError);
        expect(containsAnySecret((e as Error).message, answerDocTexts)).toEqual([]);
      }
    });
  });

  // ───────── C. เฉลยข้อสอบ ─────────
  describe("C. ขอเฉลยสอบก่อนเรียนก่อนสอบหลังเรียนจบถูกปฏิเสธ", () => {
    it("ระหว่างสอบก่อนเรียน: ขอผลทั้งสองชุด → locked (คำตอบไม่มีคะแนน/เฉลย)", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await takeExam(s, "pre", 7);
      for (const ph of ["pre", "post"] as const) {
        const r = await store.getExamResult(s, ph);
        expect(r, ph).toEqual({ kind: "locked" });
        expect(await dispatchPlayer(store, "getExamResult", [s, ph])).toEqual({ kind: "locked" });
      }
    });

    it("เลยขั้นสอบก่อนเรียนแล้ว: ก่อนเรียน = คะแนนอย่างเดียว (ไม่มีเฉลย/เหตุผล/ตัวเลือกที่ถูก) ตลอดทุกด่านและสอบหลังเรียน; สอบหลังเรียน = locked", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await takeExam(s, "pre", 7);
      for (const phase of ["mission-1", "mission-2", "mission-3", "mission-4", "posttest"] as const) {
        await advanceTo(room, phase);
        const pre = await store.getExamResult(s, "pre");
        expect(pre, phase).toEqual({ kind: "score", score: 7, total: 10 });
        expect(json(pre)).not.toMatch(/rationale|correctOptionId|items/);
        expect(await store.getExamResult(s, "post"), phase).toEqual({ kind: "locked" });
      }
      // ระหว่างสอบหลังเรียน: ส่งแล้วก็ยังขอเฉลยสอบก่อนเรียนไม่ได้
      await takeExam(s, "post", 9);
      const pre = await store.getExamResult(s, "pre");
      expect(pre).toEqual({ kind: "score", score: 7, total: 10 });
      expect(await store.getExamResult(s, "post")).toEqual({ kind: "locked" });
      expect(containsAnySecret(json(pre), rationales)).toEqual([]);
    });

    it("ห้องจบเกม (ครูปิดสอบหลังเรียน): ได้เฉลยรายข้อพร้อมเหตุผลทั้งสองชุด และคะแนนตรงกับที่เซิร์ฟเวอร์ตรวจ", async () => {
      const room = await newRoomAt("posttest");
      const s = await join(room, 1);
      // เข้าห้องตอนสอบหลังเรียนแล้ว ไม่มีข้อสอบก่อนเรียน
      await takeExam(s, "post", 8);
      await advanceTo(room, "closed");
      const post = await store.getExamResult(s, "post");
      expect(post.kind).toBe("full");
      if (post.kind === "full") {
        expect(post).toMatchObject({ score: 8, total: 10 });
        expect(post.items).toHaveLength(10);
        for (const it of post.items) {
          const src = TEST_ITEMS.find((x) => x.id === it.itemId)!;
          expect(it.correctOptionId).toBe(correctOptionId(src));
          expect(it.rationaleTh).toBe(src.rationale);
        }
      }
      expect(await store.getExamResult(s, "pre")).toEqual({ kind: "none" }); // ไม่ได้ส่งข้อสอบก่อนเรียน
    });

    it("คะแนนที่เซิร์ฟเวอร์ตรวจเก็บในฐานข้อมูล ผู้เล่นส่งคะแนนเองมาไม่ได้ (คะแนนมาจากคำตอบเท่านั้น); ชุดคำตอบเปลี่ยนหลังส่งไม่เปลี่ยนคะแนน", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await takeExam(s, "pre", 3);
      // พยายามแก้คำตอบ/ยัดคะแนนผ่าน patch หลังส่ง — ถูกเมิน/ปฏิเสธ คะแนนในฐานข้อมูลยังเป็น 3
      await store.saveExamDraft(s, "pre", { answers: TEST_ITEMS.map((it) => ({ itemId: it.id, optionId: correctOptionId(it) })), score: 10, total: 10 } as never).catch(() => undefined);
      const ex = await q<{ score: number }>("select score from public.exams where room_id = $1 and student_number = 1 and phase = 'pre'", [room.id]);
      expect(ex[0].score).toBe(3);
      await advanceTo(room, "mission-1");
      expect(await store.getExamResult(s, "pre")).toEqual({ kind: "score", score: 3, total: 10 });
    });

    it("ผู้เล่นปลอม/ชุดแปลก: token ผิด → ForbiddenError; ชุดนอก pre/post → BadRequestError", async () => {
      const room = await newRoomAt("mission-1");
      const s = await join(room, 1);
      await expect(store.getExamResult({ ...s, deviceToken: tok("wrong") }, "pre")).rejects.toBeInstanceOf(ForbiddenError);
      for (const bad of ["mid", "", null, undefined, 1, {}]) await expect(store.getExamResult(s, bad as never), JSON.stringify(bad)).rejects.toBeInstanceOf(BadRequestError);
    });
  });

  // ───────── D. คำใบ้ ─────────
  describe("D. ขอคำใบ้ได้เฉพาะระดับถัดไป และคำตอบมีข้อความเฉพาะที่เปิดแล้ว", () => {
    const ROW = "s2.rinseBeaker"; // ข้อแรกที่ขาดของ missingRinse()
    const [L1, L2, L3] = HINT_TEXTS[ROW];
    const otherRows = Object.entries(HINT_TEXTS).filter(([k]) => k !== ROW);
    const otherTexts = otherRows.flatMap(([, v]) => [...v]).filter((t) => ![L1, L2, L3].includes(t));

    it("ข้ามระดับ (3 หรือ 2 ก่อน 1) → refused คำตอบไม่มีข้อความคำใบ้ใด ๆ และไม่บันทึก", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      for (const lv of [3, 2] as const) {
        const r = await store.openHint(s, ref(2, 1), lv);
        expect(r).toEqual({ kind: "refused" });
        expect(containsAnySecret(json(r), allHintTexts)).toEqual([]);
        expect(await dispatchPlayer(store, "openHint", [s, ref(2, 1), lv])).toEqual({ kind: "refused" });
      }
      expect((await q("select 1 from public.hint_opens where room_id = $1", [room.id])).length).toBe(0);
    });

    it("เปิดทีละระดับ: คำตอบหลังระดับ n มีข้อความของข้อที่เซิร์ฟเวอร์เลือกระดับ 1..n เท่านั้น ไม่มีระดับถัดไป ไม่มีข้อความข้ออื่น", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));

      const peek0 = await store.peekHint(s, ref(2, 1));
      expect(peek0).toMatchObject({ kind: "row", level: 0, texts: [] });
      expect(containsAnySecret(json(peek0), allHintTexts)).toEqual([]);

      const r1 = await store.openHint(s, ref(2, 1), 1);
      expect(r1).toMatchObject({ kind: "row", level: 1, texts: [L1] });
      expect(json(r1)).not.toContain(L2);
      expect(json(r1)).not.toContain(L3);
      expect(containsAnySecret(json(r1), otherTexts)).toEqual([]);

      // ข้ามจาก 1 ไปขอ 3 → refused; ยังเห็นแค่ระดับ 1 ผ่าน peek
      expect(await store.openHint(s, ref(2, 1), 3)).toEqual({ kind: "refused" });
      const peek1 = await store.peekHint(s, ref(2, 1));
      expect(peek1).toMatchObject({ kind: "row", level: 1, texts: [L1] });
      expect(json(peek1)).not.toContain(L2);

      const r2 = await store.openHint(s, ref(2, 1), 2);
      expect(r2).toMatchObject({ kind: "row", level: 2, texts: [L1, L2] });
      expect(json(r2)).not.toContain(L3);
      expect(containsAnySecret(json(r2), otherTexts)).toEqual([]);

      // ขอระดับ 1 ซ้ำหลังเปิดระดับ 2 → ไม่ถอย ไม่เสียเพิ่ม และยังไม่มีระดับ 3
      const again = await store.openHint(s, ref(2, 1), 1);
      expect(again).toMatchObject({ kind: "row", level: 2 });
      expect(json(again)).not.toContain(L3);

      const r3 = await store.openHint(s, ref(2, 1), 3);
      expect(r3).toMatchObject({ kind: "row", level: 3, texts: [L1, L2, L3] });
      expect(containsAnySecret(json(r3), otherTexts)).toEqual([]);
      expect((await q("select level from public.hint_opens where room_id = $1 order by level", [room.id])).map((r) => (r as { level: number }).level)).toEqual([1, 2, 3]);
    });

    it("สถานะปลอม: ส่ง rowId/ระดับ/ข้ออื่นพ่วงมาใน ref → เซิร์ฟเวอร์เลือกข้อเอง คำตอบไม่มีข้อความของข้อที่ผู้เล่นระบุ", async () => {
      const room = await newRoomAt("mission-2");
      const s = await join(room, 1);
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      const forgedRef = { mission: 2, attemptNo: 1, rowId: "s2.answer", row: "s2.answer", rowIds: ["s2.answer"], levels: { "s2.answer": 3 }, hintLevels: { "s2.answer": 3 } } as never;
      const r = await store.openHint(s, forgedRef, 1);
      expect(r).toMatchObject({ kind: "row", level: 1, texts: [L1] });
      for (const t of HINT_TEXTS["s2.answer"]) expect(json(r)).not.toContain(t);
      const viaDispatch = await dispatchPlayer(store, "openHint", [s, forgedRef, 1]);
      for (const t of HINT_TEXTS["s2.answer"]) expect(json(viaDispatch)).not.toContain(t);
      // ส่งการกระทำปลอมเพื่อให้เซิร์ฟเวอร์เลือกข้ออื่น ("ทำถูกหมดแล้ว") ก็ไม่เปลี่ยนข้อ: เซิร์ฟเวอร์อ่านครั้งที่ทำที่เก็บไว้เอง ไม่ใช่ค่าจาก ref
      const forgedActions = { mission: 2, attemptNo: 1, actions: s2Actions(), calc: calc2(), seed: "x" } as never;
      const r2 = await store.peekHint(s, forgedActions).catch((e: Error) => e);
      expect(r2 instanceof BadRequestError || (r2 as { kind?: string }).kind === "row").toBe(true);
      if (!(r2 instanceof Error)) expect(containsAnySecret(json(r2), otherTexts)).toEqual([]);
    });

    it("ผู้เล่นคนอื่น/ครั้งที่ไม่มี/ด่านที่ปิดแล้ว → ไม่มีข้อความคำใบ้ในคำตอบ", async () => {
      const room = await newRoomAt("mission-2");
      const a = await join(room, 1);
      const b = await join(room, 2);
      await store.saveAttempt(a, attemptOf(a, 2, 1, missingRinse(), calc2(), true));
      // b ไม่มีครั้งที่ 1 → unavailable (ไม่ใช่ข้อความคำใบ้ของ a)
      const rb = await store.openHint(b, ref(2, 1), 1);
      expect(rb).toEqual({ kind: "unavailable" });
      await expect(store.openHint({ ...a, deviceToken: tok("wrong") }, ref(2, 1), 1)).rejects.toBeInstanceOf(ForbiddenError);
      await store.teacher.closeNow(room.id, 2);
      const closed = await store.openHint(a, ref(2, 1), 1);
      expect(closed).toEqual({ kind: "unavailable" });
      expect(containsAnySecret(json(closed), allHintTexts)).toEqual([]);
    });
  });

  // ───────── E. ทุกเมธอดที่นักเรียนเรียกได้ ไม่มีสตริงลับที่ยังไม่ควรเปิด ─────────
  describe("E. คำตอบของทุกเมธอดฝั่งนักเรียนไม่มีสตริงลับที่ยังไม่ควรเปิด", () => {
    it("เล่นจนจบด่าน 2 (ไม่เปิดคำใบ้) แล้วเรียกทุกเมธอดที่ผู้เล่นเรียกได้ → ไม่มีเหตุผลเฉลยข้อสอบ/ข้อความคำใบ้/เฉลยวิธีคิด", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await takeExam(s, "pre", 6);
      await advanceTo(room, "mission-2");
      await store.saveAttempt(s, attemptOf(s, 2, 1, missingRinse(), calc2(), true));
      const finished = await store.saveAttempt(s, attemptOf(s, 2, 1, s2Actions(), calc2(), false));

      const replies = [
        await store.findRoomByPin(room.pin),
        await store.getRoom(room.id),
        await store.validateSession(s),
        await store.listMyAttempts(s),
        finished,
        await store.getStandings(s),
        await store.peekHint(s, ref(2, 1)).catch((e: Error) => e.message),
        await store.listMyHintOpens(s),
        await store.getExamState(s, "pre"),
        await store.getExamState(s, "post").catch((e: Error) => e.message),
        await store.getExamResult(s, "pre"),
        await store.getExamResult(s, "post"),
        await store.getMissionAnswer(s, 2),
      ];
      const all = json(replies);
      expect(all.length).toBeGreaterThan(500);
      expect(containsAnySecret(all, rationales)).toEqual([]);
      expect(containsAnySecret(all, allHintTexts)).toEqual([]);
      expect(containsAnySecret(all, answerDocTexts)).toEqual([]);
      expect(all).not.toMatch(/correctIndex|correctOptionId|rationaleTh|stage2MassG|referenceChain/);
    });
  });
});
