/**
 * นาฬิกาสอบรวมทั้งห้อง (การ์ด Dev 8b ส่วน B) — ทดสอบกับ PostgreSQL จริง รันเมื่อมี TEST_DATABASE_URL เท่านั้น
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npx vitest run src/server/exam-clock.integration.test.ts
 * สร้างฐานข้อมูลชื่อสุ่ม แล้วรัน supabase/tests/00-emulate-supabase-roles.sql + migration ทั้งหมดเอง (เหมือน secrets.integration.test.ts)
 *
 * เวลา: เทสต์ย้อนจุดเริ่มนาฬิกาของห้องใน SQL (rooms.pretest_opened_at = เวลาเซิร์ฟเวอร์ − X) แทนการรอจริง 10 นาที
 *
 * สิ่งที่พิสูจน์
 *  A. นาฬิกาเริ่มเมื่อครูเปิดขั้นสอบ (เวลาเซิร์ฟเวอร์) +10 นาที มีเฉพาะขณะห้องอยู่ขั้นสอบนั้น
 *  B. สองเครื่องเข้าต่างเวลา: เห็นจุดหมดเวลาเดียวกัน เวลาที่เหลือของคนเข้าสายน้อยกว่าจริง และหมดพร้อมกัน (ทั้งคู่รับ/ทั้งคู่ปฏิเสธที่ขอบเดียวกัน)
 *  C. รีเฟรช/เข้าซ้ำ/กดเริ่มสอบอีกครั้ง ไม่เริ่มนาฬิกาใหม่
 *  D. นาฬิกาเครื่องนักเรียนผิดไม่มีผล: เวลาที่เครื่องอ้าง (startedAtMs ปลอม) ไม่ถูกใช้ และการคำนวณเวลาที่เหลือฝั่งเครื่องหักล้างความคลาดเคลื่อนด้วย serverNowMs
 *  E. ส่ง/บันทึกร่างหลังหมดเวลา (+3 วินาที) ถูกปฏิเสธ (ForbiddenError → 403) ร่างที่ค้างถูกส่งให้ตามที่เลือกไว้ ข้อที่ไม่ตอบว่าง ไม่มีคำตอบใหม่เข้า
 *  F. ครูปิดขั้นสอบก่อนหมดเวลาได้ตามเดิม (ร่างค้างเป็นร่าง ไม่ถูกปิดก่อนเวลา) · ห้องเก่าไม่มีนาฬิกาไม่ถูกบังคับเวลา
 *  G. คอลัมน์จุดเริ่มนาฬิกา anon อ่าน/แก้ไม่ได้
 */
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ExamAnswer } from "@/core";
import { TEST_ITEMS, correctOptionId, gradeExam } from "@/core/server";
import { EXAM_DURATION_MS, EXAM_GRACE_MS, examRemainingMs } from "@/store";
import type { PlayerSession, RoomState } from "@/store/types";
import { dispatchPlayer } from "./dispatch";
import { ForbiddenError, PgStore } from "./pg-store";
import type { PoolLike } from "./pg-store";

const BASE_URL = process.env.TEST_DATABASE_URL;
const SUPABASE_DIR = fileURLToPath(new URL("../../supabase/", import.meta.url));

describe.skipIf(!BASE_URL)("นาฬิกาสอบรวมทั้งห้อง + PostgreSQL จริง", () => {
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
  async function advanceTo(room: RoomState, phase: RoomState["phase"]): Promise<RoomState> {
    let cur = room;
    for (let i = 0; i < 20 && cur.phase !== phase; i++) cur = await store.teacher.openNextPhase(room.id);
    expect(cur.phase).toBe(phase);
    return cur;
  }
  async function newRoomAt(phase: RoomState["phase"]): Promise<RoomState> {
    return advanceTo(await store.teacher.createRoom("ม.4/C"), phase);
  }
  async function join(room: RoomState, n: number): Promise<PlayerSession> {
    const r = await store.joinRoom({ pin: room.pin, studentNumber: n, deviceToken: tok(`p${n}`) });
    if (!r.ok) throw new Error(`join ล้มเหลว: ${r.reason}`);
    return r.session;
  }
  /** ย้อนจุดเริ่มนาฬิกาของชุดนั้น → ตอนนี้ผ่านไป elapsedMs แล้ว (เวลาเซิร์ฟเวอร์ของ PostgreSQL เอง) */
  async function setElapsed(roomId: string, phase: "pre" | "post", elapsedMs: number): Promise<void> {
    const col = phase === "pre" ? "pretest_opened_at" : "posttest_opened_at";
    await pool.query(`update public.rooms set ${col} = clock_timestamp() - ($2::float8 * interval '1 millisecond') where id = $1`, [roomId, elapsedMs]);
  }
  const A = (itemId: number, optionId: ExamAnswer["optionId"]): ExamAnswer => ({ itemId, optionId });
  const rightAnswers = (n: number): ExamAnswer[] => TEST_ITEMS.slice(0, n).map((it) => A(it.id, correctOptionId(it)));
  const examRow = async (roomId: string, n: number, phase: "pre" | "post") =>
    (await q<{ answers: ExamAnswer[]; submitted_at_ms: string | null; submitted_by: string | null; score: number | null; total: number | null; started_at_ms: string | null }>(
      "select answers, submitted_at_ms, submitted_by, score, total, started_at_ms from public.exams where room_id = $1 and student_number = $2 and phase = $3",
      [roomId, n, phase],
    ))[0];

  // ───────── A. จุดเริ่มนาฬิกา ─────────
  describe("A. นาฬิกาเริ่มเมื่อครูเปิดขั้นสอบ", () => {
    it("pretest: examClock = เวลาเซิร์ฟเวอร์ตอนเปิด + 10 นาที · ก่อนเปิด/หลังปิดขั้นไม่มี · posttest นับใหม่ของตัวเอง", async () => {
      const room = await store.teacher.createRoom("ม.4/C");
      expect(room.examClock).toBeUndefined(); // lobby
      const [{ now0 }] = await q<{ now0: number }>("select (extract(epoch from clock_timestamp()) * 1000)::float8 as now0");
      const open = await store.teacher.openNextPhase(room.id);
      const [{ now1 }] = await q<{ now1: number }>("select (extract(epoch from clock_timestamp()) * 1000)::float8 as now1");
      expect(open.phase).toBe("pretest");
      expect(open.examClock).toEqual({ phase: "pre", startedAtMs: expect.any(Number), endsAtMs: expect.any(Number) });
      expect(open.examClock!.startedAtMs).toBeGreaterThanOrEqual(Math.floor(now0) - 1);
      expect(open.examClock!.startedAtMs).toBeLessThanOrEqual(Math.ceil(now1) + 1);
      expect(open.examClock!.endsAtMs - open.examClock!.startedAtMs).toBe(EXAM_DURATION_MS);

      // ครูปิดขั้นสอบ (เปิดด่าน 1): ไม่มีนาฬิกาในสถานะห้องอีก แต่จุดเริ่มยังอยู่ในฐานข้อมูล (ใช้ตัดสินคำตอบที่ส่งช้า)
      const m1 = await store.teacher.openNextPhase(room.id);
      expect(m1.phase).toBe("mission-1");
      expect(m1.examClock).toBeUndefined();
      expect((await q("select 1 from public.rooms where id = $1 and pretest_opened_at is not null", [room.id])).length).toBe(1);

      // สอบหลังเรียนมีจุดเริ่มของตัวเอง (ไม่ใช่ของ pretest)
      await advanceTo(m1, "posttest");
      const post = (await store.getRoom(room.id))!;
      expect(post.examClock).toMatchObject({ phase: "post" });
      expect(post.examClock!.startedAtMs).toBeGreaterThan(open.examClock!.startedAtMs);
      const row = (await q<{ p: number; q: number }>("select (extract(epoch from pretest_opened_at)*1000)::float8 as p, (extract(epoch from posttest_opened_at)*1000)::float8 as q from public.rooms where id = $1", [room.id]))[0];
      expect(Math.round(row.p)).toBe(open.examClock!.startedAtMs);
      expect(Math.round(row.q)).toBe(post.examClock!.startedAtMs);
    });

    it("getRoom คืน examClock เดียวกับตอนเปิด (อ่านซ้ำกี่ครั้งก็จุดเริ่มเดิม)", async () => {
      const room = await newRoomAt("pretest");
      const a = (await store.getRoom(room.id))!;
      await new Promise((r) => setTimeout(r, 30));
      const b = (await store.getRoom(room.id))!;
      expect(a.examClock).toEqual(room.examClock);
      expect(b.examClock).toEqual(room.examClock);
      expect(b.serverNowMs).toBeGreaterThanOrEqual(a.serverNowMs);
    });
  });

  // ───────── B. สองเครื่องเข้าต่างเวลา ─────────
  describe("B. สองเครื่องเข้าต่างเวลา หมดพร้อมกัน", () => {
    it("เครื่อง 1 เข้าตอนเปิด เครื่อง 2 เข้าตอนผ่านไป 6 นาที: จุดหมดเวลาเดียวกัน เวลาที่เหลือของเครื่อง 2 = ~4 นาที", async () => {
      const room = await newRoomAt("pretest");
      const s1 = await join(room, 1);
      await setElapsed(room.id, "pre", 6 * 60_000);
      const s2 = await join(room, 2); // เข้าสาย
      const r1 = (await store.getRoom(s1.roomId))!;
      const r2 = (await store.getRoom(s2.roomId))!;
      expect(r2.examClock!.endsAtMs).toBe(r1.examClock!.endsAtMs);
      const remain = (r: RoomState) => r.examClock!.endsAtMs - r.serverNowMs;
      expect(remain(r2)).toBeGreaterThan(4 * 60_000 - 2000);
      expect(remain(r2)).toBeLessThanOrEqual(4 * 60_000);
      // คนเข้าสายเริ่มสอบเอง: นาฬิกาไม่เริ่มใหม่ (ยังเหลือ ~4 นาที ไม่ใช่ 10)
      await store.saveExamDraft(s2, "pre", { startedAtMs: Date.now(), cursor: 0 });
      const after = (await store.getRoom(s2.roomId))!;
      expect(after.examClock).toEqual(r2.examClock);
      expect(after.examClock!.endsAtMs - after.serverNowMs).toBeLessThan(4 * 60_000);
    });

    it("ที่ขอบเวลา: เครื่อง 1 และ 2 ถูกรับพร้อมกันที่ +10:01 และถูกปฏิเสธพร้อมกันที่ +10:04 (เผื่อ ≤ 3 วินาที)", async () => {
      const room = await newRoomAt("pretest");
      const s1 = await join(room, 1);
      const s2 = await join(room, 2);
      await store.saveExamDraft(s1, "pre", { startedAtMs: 1, answers: rightAnswers(3) });
      await store.saveExamDraft(s2, "pre", { startedAtMs: 1, answers: rightAnswers(5) });
      // 10:01 — ยังอยู่ในช่วงเผื่อ: ทั้งคู่ส่งได้
      await setElapsed(room.id, "pre", EXAM_DURATION_MS + 1000);
      await expect(store.saveExamDraft(s1, "pre", { cursor: 4 })).resolves.toMatchObject({ cursor: 4 });
      await expect(store.submitExam(s1, "pre", "timeout")).resolves.toMatchObject({ submittedBy: "timeout" });
      // 10:04 — เลยช่วงเผื่อ: เครื่อง 2 (ที่ยังไม่ส่ง) ถูกปฏิเสธเหมือนกัน
      await setElapsed(room.id, "pre", EXAM_DURATION_MS + EXAM_GRACE_MS + 1000);
      await expect(store.submitExam(s2, "pre", "timeout")).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.saveExamDraft(s2, "pre", { cursor: 7 })).rejects.toBeInstanceOf(ForbiddenError);
      // เครื่อง 1 ส่งไปแล้วตอน 10:01 → ส่งซ้ำตอน 10:04 ก็ถูกปฏิเสธเหมือนกัน (หลังหมดเวลาไม่รับการเขียนใด ๆ) แต่สถานะที่อ่านได้ยังเป็นที่ส่งไว้เดิม
      await expect(store.submitExam(s1, "pre", "player")).rejects.toBeInstanceOf(ForbiddenError);
      expect(await store.getExamState(s1, "pre")).toMatchObject({ submittedBy: "timeout", cursor: 4 });
    });
  });

  // ───────── C. รีเฟรช ─────────
  describe("C. รีเฟรชไม่เริ่มนาฬิกาใหม่", () => {
    it("เข้าซ้ำด้วยเครื่องเดิม (resumed) + getExamState + กดเริ่มสอบซ้ำ: จุดเริ่มห้อง/เวลาเริ่มของผู้เล่นไม่เปลี่ยน", async () => {
      const room = await newRoomAt("pretest");
      const dev = tok("refresh");
      const j1 = await store.joinRoom({ pin: room.pin, studentNumber: 5, deviceToken: dev });
      if (!j1.ok) throw new Error("join");
      await setElapsed(room.id, "pre", 3 * 60_000);
      const clock1 = (await store.getRoom(room.id))!.examClock!;
      const st1 = await store.saveExamDraft(j1.session, "pre", { startedAtMs: 111, cursor: 0, answers: rightAnswers(2) });
      // รีเฟรช = เข้าห้องซ้ำด้วย token เดิม + อ่านห้อง + อ่านสถานะสอบ
      const j2 = await store.joinRoom({ pin: room.pin, studentNumber: 5, deviceToken: dev });
      expect(j2).toMatchObject({ ok: true, resumed: true });
      const clock2 = (await store.getRoom(room.id))!.examClock!;
      expect(clock2).toEqual(clock1);
      const st2 = await store.getExamState(j1.session, "pre");
      expect(st2).toMatchObject({ startedAtMs: st1.startedAtMs, answers: st1.answers });
      // กด "เริ่มสอบ" อีกครั้งหลังรีเฟรช: เวลาเริ่มของผู้เล่นและจุดเริ่มห้องไม่ขยับ
      await store.saveExamDraft(j1.session, "pre", { startedAtMs: Date.now() + 99_000 });
      expect((await store.getExamState(j1.session, "pre")).startedAtMs).toBe(st1.startedAtMs);
      expect((await store.getRoom(room.id))!.examClock).toEqual(clock1);
      // เวลาที่เหลือยังนับต่อจาก 3 นาทีที่ผ่านไป (~7 นาที) ไม่ใช่ 10
      const r = (await store.getRoom(room.id))!;
      expect(r.examClock!.endsAtMs - r.serverNowMs).toBeLessThan(7 * 60_000 + 1000);
      expect(r.examClock!.endsAtMs - r.serverNowMs).toBeGreaterThan(6 * 60_000 + 55_000);
    });
  });

  // ───────── D. นาฬิกาเครื่องผิด ─────────
  describe("D. นาฬิกาเครื่องนักเรียนผิดไม่มีผล", () => {
    it("เวลาที่เครื่องส่งมา (startedAtMs ปลอมในอนาคต/อดีต) ไม่ถูกใช้ตัดสิน — เซิร์ฟเวอร์ใช้นาฬิกาห้องเท่านั้น", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      const far = Date.UTC(2100, 0, 1);
      await store.saveExamDraft(s, "pre", { startedAtMs: far, answers: rightAnswers(4) }); // เครื่องอ้างว่าเวลาเป็นปี 2100
      const row = await examRow(room.id, 1, "pre");
      expect(Number(row.started_at_ms)).not.toBe(far);
      expect(Math.abs(Number(row.started_at_ms) - Date.now())).toBeLessThan(60_000); // เป็นเวลาเซิร์ฟเวอร์
      // ห้องเปิดมา 10:04 → ปฏิเสธ แม้เครื่องจะอ้างว่า "เพิ่งเริ่ม"
      await setElapsed(room.id, "pre", EXAM_DURATION_MS + EXAM_GRACE_MS + 1000);
      await expect(store.saveExamDraft(s, "pre", { startedAtMs: Date.now(), answers: rightAnswers(10) })).rejects.toBeInstanceOf(ForbiddenError);
      expect((await examRow(room.id, 1, "pre")).answers).toHaveLength(4); // คำตอบใหม่ไม่เข้า
    });

    it("ส่งผ่านเส้นทางเดียวกับเบราว์เซอร์ (dispatchPlayer): ปฏิเสธหลังหมดเวลา = ForbiddenError (http.ts แปลงเป็น 403)", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await dispatchPlayer(store, "saveExamDraft", [s, "pre", { startedAtMs: 1, answers: rightAnswers(2) }]);
      await setElapsed(room.id, "pre", EXAM_DURATION_MS + 10_000);
      await expect(dispatchPlayer(store, "submitExam", [s, "pre", "player"])).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("ฝั่งเครื่อง: เวลาที่เหลือคำนวณจาก (จุดสิ้นสุด − เวลาเซิร์ฟเวอร์ตอนอ่าน) หักล้างนาฬิกาเครื่อง — เครื่องเร็ว/ช้า ±1 ชั่วโมง ได้ค่าเท่ากัน", async () => {
      const room = await newRoomAt("pretest");
      await setElapsed(room.id, "pre", 4 * 60_000);
      const r = (await store.getRoom(room.id))!;
      const trueRemain = r.examClock!.endsAtMs - r.serverNowMs;
      for (const skew of [0, 3_600_000, -3_600_000, 86_400_000 * 400]) {
        const clientAtRead = Date.now() + skew; // นาฬิกาเครื่องผิดไป skew
        expect(examRemainingMs(r.examClock!.endsAtMs, r.serverNowMs, clientAtRead, clientAtRead)).toBe(trueRemain);
        expect(examRemainingMs(r.examClock!.endsAtMs, r.serverNowMs, clientAtRead, clientAtRead + 60_000)).toBe(trueRemain - 60_000); // ผ่านไป 1 นาทีตามนาฬิกาเครื่อง
      }
    });
  });

  // ───────── E. ส่งหลังหมดเวลา ─────────
  describe("E. ส่งคำตอบหลังหมดเวลาถูกปฏิเสธ", () => {
    it("ร่างที่ค้างถูกส่งให้ตามที่เลือกไว้ (ข้อที่ไม่ตอบว่าง) คะแนนตรวจโดยเซิร์ฟเวอร์ · คำตอบที่ส่งช้าไม่เข้า", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      const chosen = rightAnswers(6); // ตอบถูก 6 ข้อ ที่เหลือว่าง
      await store.saveExamDraft(s, "pre", { startedAtMs: 1, answers: chosen, cursor: 6 });
      await setElapsed(room.id, "pre", EXAM_DURATION_MS + EXAM_GRACE_MS + 1500);

      // ส่งตอนเลยเวลา (ทั้ง "player" และ "timeout") + พยายามเติมคำตอบครบ 10 ข้อ → ปฏิเสธทั้งหมด
      await expect(store.submitExam(s, "pre", "player")).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.submitExam(s, "pre", "timeout")).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.saveExamDraft(s, "pre", { answers: rightAnswers(10) })).rejects.toBeInstanceOf(ForbiddenError);

      const row = await examRow(room.id, 1, "pre");
      expect(row.submitted_by).toBe("timeout");
      expect(row.answers).toEqual(chosen); // ตามที่เลือกไว้ก่อนหมดเวลา ไม่มีข้อที่ 7-10
      expect(row.score).toBe(gradeExam(chosen).score);
      expect(row.total).toBe(10);
      const [{ ends }] = await q<{ ends: string }>("select (extract(epoch from pretest_opened_at) * 1000 + $2)::bigint as ends from public.rooms where id = $1", [room.id, EXAM_DURATION_MS]);
      expect(Number(row.submitted_at_ms)).toBe(Number(ends)); // เวลาที่ส่ง = จุดสิ้นสุดของห้อง ไม่ใช่ตอนที่ใครมาอ่าน
      // รีเฟรช: เห็นสถานะ "ส่งแล้วโดยหมดเวลา"
      expect(await store.getExamState(s, "pre")).toMatchObject({ submittedBy: "timeout", answers: chosen });
    });

    it("ผู้เล่นที่ไม่เคยตอบอะไรเลย ส่งหลังหมดเวลา → ปฏิเสธ และไม่สร้างแถวคำตอบ (ค่าว่าง)", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await setElapsed(room.id, "pre", EXAM_DURATION_MS + 5000);
      await expect(store.submitExam(s, "pre", "timeout")).rejects.toBeInstanceOf(ForbiddenError);
      await expect(store.saveExamDraft(s, "pre", { startedAtMs: 1, answers: rightAnswers(2) })).rejects.toBeInstanceOf(ForbiddenError);
      expect(await examRow(room.id, 1, "pre")).toBeUndefined();
      expect(await store.getExamState(s, "pre")).toMatchObject({ startedAtMs: null, answers: [], submittedAtMs: null });
    });

    it("สอบหลังเรียน: ใช้จุดเริ่มของ posttest เอง (สอบก่อนเรียนหมดเวลานานแล้ว แต่สอบหลังเพิ่งเปิดส่งได้)", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await setElapsed(room.id, "pre", 3 * EXAM_DURATION_MS); // pretest หมดนานแล้ว
      await advanceTo(room, "posttest"); // เปิดสอบหลังใหม่ → จุดเริ่มใหม่
      await expect(store.saveExamDraft(s, "post", { startedAtMs: 1, answers: rightAnswers(3) })).resolves.toMatchObject({ phase: "post" });
      await expect(store.submitExam(s, "post", "player")).resolves.toMatchObject({ submittedBy: "player" });
      await setElapsed(room.id, "post", EXAM_DURATION_MS + EXAM_GRACE_MS + 1000);
      await expect(store.submitExam(await join(room, 2), "post", "player")).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("ครูอ่านภาพรวม (getSnapshot) หลังหมดเวลา: ร่างที่ค้างถูกปิดเป็นส่งแล้วพร้อมคะแนน ไม่ค้างเป็น examDrafts · getExamResult เห็นว่าส่งแล้ว", async () => {
      const room = await newRoomAt("pretest");
      const s1 = await join(room, 1);
      const s2 = await join(room, 2);
      await store.saveExamDraft(s1, "pre", { startedAtMs: 1, answers: rightAnswers(8) });
      await store.saveExamDraft(s2, "pre", { startedAtMs: 1, answers: rightAnswers(2) });
      expect((await store.teacher.getSnapshot(room.id))!.examDrafts).toHaveLength(2); // ยังไม่หมดเวลา = ร่าง
      await setElapsed(room.id, "pre", EXAM_DURATION_MS + EXAM_GRACE_MS + 2000);
      const snap = (await store.teacher.getSnapshot(room.id))!;
      expect(snap.examDrafts).toEqual([]);
      expect(snap.exams.map((e) => [e.player.studentNumber, e.score]).sort()).toEqual([
        [1, gradeExam(rightAnswers(8)).score],
        [2, gradeExam(rightAnswers(2)).score],
      ]);
      // เปิดด่าน 1 (เลยขั้นสอบ): นักเรียนอ่านคะแนนได้ — ส่งแล้วโดยหมดเวลา
      await advanceTo(room, "mission-1");
      expect(await store.getExamResult(s1, "pre")).toMatchObject({ kind: "score", score: gradeExam(rightAnswers(8)).score, total: 10 });
      const proj = (await store.teacher.getProjectorState(room.id))!;
      expect(proj.exam.pre.submitted).toBe(2);
    });

    it("นักเรียนเปิดหน้าสอบเองหลังหมดเวลา (getExamResult/getExamState ก่อนครูอ่านภาพรวม): ร่างถูกปิดให้เช่นกัน", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await store.saveExamDraft(s, "pre", { startedAtMs: 1, answers: rightAnswers(5) });
      await setElapsed(room.id, "pre", EXAM_DURATION_MS + 30_000);
      await advanceTo(room, "mission-1");
      // ไม่มีใครอ่านภาพรวม/ไม่มีหน้าสอบเปิดอยู่ — ผู้เล่นขอคะแนนอย่างเดียวก็เห็นว่าส่งแล้ว (หมดเวลา)
      expect(await store.getExamResult(s, "pre")).toMatchObject({ kind: "score", score: 5, total: 10 });
    });
  });

  // ───────── F. ครูปิดก่อนหมดเวลา / ห้องเก่า ─────────
  describe("F. ครูปิดขั้นสอบก่อนหมดเวลาได้ตามเดิม", () => {
    it("ครูเปิดด่าน 1 ตอน 4 นาที: ร่างที่ค้างยังเป็นร่าง (ไม่ถูกส่งให้ก่อนเวลา) ส่งก่อนหมดเวลายังเข้า (เหมือนเดิม) ส่งหลังหมดเวลาถูกปฏิเสธ", async () => {
      const room = await newRoomAt("pretest");
      const s1 = await join(room, 1);
      const s2 = await join(room, 2);
      await store.saveExamDraft(s1, "pre", { startedAtMs: 1, answers: rightAnswers(3) });
      await store.saveExamDraft(s2, "pre", { startedAtMs: 1, answers: rightAnswers(7) });
      await setElapsed(room.id, "pre", 4 * 60_000);
      const m1 = await advanceTo(room, "mission-1"); // ครูปิดสอบก่อนหมดเวลา
      expect(m1.examClock).toBeUndefined();
      expect((await examRow(room.id, 1, "pre")).submitted_at_ms).toBeNull(); // ยังเป็นร่าง
      const snap = (await store.teacher.getSnapshot(room.id))!;
      expect(snap.examDrafts.map((d) => d.studentNumber).sort()).toEqual([1, 2]);
      // ส่งที่ค้างในช่วงที่ยังไม่หมดเวลาห้อง: ยังรับ (ไม่เปลี่ยนจากเดิม)
      await expect(store.submitExam(s1, "pre", "player")).resolves.toMatchObject({ submittedBy: "player" });
      // แต่หลังหมดเวลาของห้อง (จุดเริ่มเดิม + 10:04) ที่ค้างอยู่ถูกปิดตามคำตอบที่เลือกไว้ และรับอะไรเพิ่มไม่ได้
      await setElapsed(room.id, "pre", EXAM_DURATION_MS + EXAM_GRACE_MS + 1000);
      await expect(store.submitExam(s2, "pre", "timeout")).rejects.toBeInstanceOf(ForbiddenError);
      const row2 = await examRow(room.id, 2, "pre");
      expect(row2.submitted_by).toBe("timeout");
      expect(row2.answers).toEqual(rightAnswers(7));
    });

    it("ห้องเก่า (ไม่มีจุดเริ่มนาฬิกา เช่นสร้างก่อน migration 0004): ไม่มี examClock และไม่บังคับเวลา (พฤติกรรมเดิม)", async () => {
      const room = await newRoomAt("pretest");
      const s = await join(room, 1);
      await pool.query("update public.rooms set pretest_opened_at = null where id = $1", [room.id]);
      expect((await store.getRoom(room.id))!.examClock).toBeUndefined();
      await expect(store.saveExamDraft(s, "pre", { startedAtMs: 1, answers: rightAnswers(2) })).resolves.toMatchObject({ phase: "pre" });
      await expect(store.submitExam(s, "pre", "player")).resolves.toMatchObject({ submittedBy: "player" });
    });
  });

  // ───────── G. สิทธิ์คอลัมน์ ─────────
  describe("G. จุดเริ่มนาฬิกาปลอมไม่ได้", () => {
    it("anon/authenticated อ่านหรือแก้ rooms.pretest_opened_at / posttest_opened_at / phase_opened_at ไม่ได้", async () => {
      const room = await newRoomAt("pretest");
      for (const role of ["anon", "authenticated"]) {
        for (const sql of [
          "select pretest_opened_at from public.rooms",
          "select posttest_opened_at, phase_opened_at from public.rooms",
          `update public.rooms set pretest_opened_at = now() + interval '1 day' where id = '${room.id}'`,
          `update public.rooms set posttest_opened_at = now() where id = '${room.id}'`,
        ]) {
          const c = await pool.connect();
          try {
            await c.query("begin");
            await c.query(`set local role ${role}`);
            await expect(c.query(sql)).rejects.toMatchObject({ code: "42501" });
          } finally {
            await c.query("rollback").catch(() => undefined);
            c.release();
          }
        }
      }
    });
  });
});
