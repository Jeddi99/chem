/** QA probe รอบ 2 (มะลิ·QA, Dev 7d): ทางปลอมที่เทสต์ของ Dev ไม่ครอบ + race + กรณีปกติ — รันกับ PostgreSQL จริง (ฐานชั่วคราว ลบทิ้งท้าย) */
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { calc2, perfectRun, s2Actions } from "@/core/test-helpers";
import type { LabAction, MissionId, CalcSubmission } from "@/core";
import type { PlayerSession, RoomState, StoredAttempt } from "@/store/types";
import { PgStore } from "@/server/pg-store";
import type { PoolLike } from "@/server/pg-store";

const BASE_URL = process.env.TEST_DATABASE_URL;
const SUPABASE_DIR = fileURLToPath(new URL("../../supabase/", import.meta.url));

describe.skipIf(!BASE_URL)("QA r2 forge probes", () => {
  let pool: Pool; let store: PgStore; let seq = 0; let dbName = "";
  beforeAll(async () => {
    dbName = `chemcraft_qa_r2_${Date.now().toString(36)}_${randomBytes(3).toString("hex")}`;
    const admin = new Pool({ connectionString: BASE_URL, max: 1 });
    await admin.query(`create database ${dbName}`); await admin.end();
    const url = new URL(BASE_URL!); url.pathname = `/${dbName}`;
    pool = new Pool({ connectionString: url.toString(), max: 8 });
    await pool.query(readFileSync(`${SUPABASE_DIR}tests/00-emulate-supabase-roles.sql`, "utf8"));
    for (const f of readdirSync(`${SUPABASE_DIR}migrations`).filter((x) => x.endsWith(".sql")).sort()) await pool.query(readFileSync(`${SUPABASE_DIR}migrations/${f}`, "utf8"));
    store = new PgStore(pool as unknown as PoolLike);
  }, 60000);
  afterAll(async () => { await pool?.end(); const admin = new Pool({ connectionString: BASE_URL, max: 1 }); await admin.query(`drop database if exists ${dbName}`); await admin.end(); });

  async function roomAt(phase: RoomState["phase"]) { const r = await store.teacher.createRoom("ม.4/Q"); let c = r; for (let i = 0; i < 20 && c.phase !== phase; i++) c = await store.teacher.openNextPhase(r.id); return c; }
  async function join(room: RoomState, n: number): Promise<PlayerSession> { const r = await store.joinRoom({ pin: room.pin, studentNumber: n, deviceToken: `device-qa-r2-${++seq}-abcdef12` }); if (!r.ok) throw new Error(r.reason); return r.session; }
  const att = (s: PlayerSession, m: MissionId, no: number, actions: LabAction[], calc: CalcSubmission | null, inProgress: boolean): StoredAttempt => ({ id: `${s.roomId}:${s.studentNumber}:m${m}:a${no}`, roomId: s.roomId, player: { classroom: s.classroom, studentNumber: s.studentNumber }, mission: m, attemptNo: no, seed: "x", calc, actions, startedAtMs: Date.now(), endedAtMs: null, durationSec: null, status: "incomplete", result: null, inProgress } as StoredAttempt);
  const missing = () => s2Actions({ rinseBeaker: false, finish: false });
  const score2 = async (s: PlayerSession) => (await store.getStandings(s)).byMission[2]?.score;

  it("C: ปิดครั้งที่ 1 แบบผิดก่อน → เปิดคำใบ้ผ่านครั้งที่ 2 → ส่งครั้งที่ 1 ใหม่ด้วยคำตอบถูก (แก้ครั้งที่ปิดแล้ว) → ต้องไม่ได้ 100", async () => {
    const room = await roomAt("mission-2"); const s = await join(room, 11);
    await store.saveAttempt(s, att(s, 2, 1, s2Actions({ rinseBeaker: false }), calc2(), false));
    const before = await score2(s);
    await store.saveAttempt(s, att(s, 2, 2, missing(), calc2(), true));
    for (const l of [1, 2, 3] as const) expect((await store.openHint(s, { mission: 2, attemptNo: 2 }, l)).kind).toBe("row");
    await store.saveAttempt(s, att(s, 2, 1, s2Actions(), calc2(), false));
    const after = await score2(s);
    const mine = await store.listMyAttempts(s);
    console.log("C before", before, "after", after, JSON.stringify(mine.map((a) => ({ no: a.attemptNo, st: a.status, h: a.hintLevels ?? null }))));
    expect(after).toBe(before);
    expect(after).toBeLessThan(100);
  });

  it("C2: ครั้งที่ 3 ปิดผิด → เปิดคำใบ้ผ่านครั้งที่ 1 ที่ค้าง (เลขน้อยกว่า) → ปิดครั้งที่ 1 ถูก → 97 (ไม่ใช่ 100)", async () => {
    const room = await roomAt("mission-2"); const s = await join(room, 12);
    await store.saveAttempt(s, att(s, 2, 1, missing(), calc2(), true));
    await store.saveAttempt(s, att(s, 2, 3, s2Actions({ rinseBeaker: false }), calc2(), false));
    for (const l of [1, 2, 3] as const) expect((await store.openHint(s, { mission: 2, attemptNo: 1 }, l)).kind).toBe("row");
    await store.saveAttempt(s, att(s, 2, 1, s2Actions(), calc2(), false));
    expect(await score2(s)).toBe(97);
  });

  it("D race ×12: openHint ระดับ 1 ผ่านครั้งที่ 2 พร้อมกับปิดครั้งที่ 1 ถูก → ถ้าได้ 100 ต้องเป็นเพราะคำใบ้เปิดหลังปิดจริง (opened_at > ended_at)", async () => {
    const out: string[] = [];
    for (let i = 0; i < 12; i++) {
      const room = await roomAt("mission-2"); const s = await join(room, 20 + i);
      await store.saveAttempt(s, att(s, 2, 1, missing(), calc2(), true));
      await store.saveAttempt(s, att(s, 2, 2, missing(), calc2(), true));
      const [h] = await Promise.all([store.openHint(s, { mission: 2, attemptNo: 2 }, 1), store.saveAttempt(s, att(s, 2, 1, s2Actions(), calc2(), false))]);
      const sc = await score2(s);
      const { rows: [t] } = await pool.query<{ o: string; e: string }>(
        "select (select opened_at_ms from public.hint_opens where room_id=$1 and student_number=$2) o, (select ended_at_ms from public.attempts where room_id=$1 and student_number=$2 and attempt_no=1) e", [room.id, s.studentNumber]);
      out.push(`${h.kind}:${sc}:${Number(t.o) - Number(t.e)}`);
      if (sc === 100) expect(Number(t.o)).toBeGreaterThan(Number(t.e));
      else expect(Number(t.o)).toBeLessThanOrEqual(Number(t.e));
    }
    console.log("D race (kind:score:opened-ended ms)", out.join(" "));
  });

  it("E: คำใบ้ด่าน 2 ไม่หักด่าน 3 (แยกด่าน)", async () => {
    const room = await roomAt("mission-3"); const s = await join(room, 40);
    await store.saveAttempt(s, att(s, 2, 1, missing(), calc2(), true));
    for (const l of [1, 2, 3] as const) await store.openHint(s, { mission: 2, attemptNo: 1 }, l);
    const p3 = perfectRun(3);
    await store.saveAttempt(s, att(s, 3, 1, p3.actions, p3.calc, false));
    const st = await store.getStandings(s);
    console.log("E m3", JSON.stringify(st.byMission[3]));
    expect(st.byMission[3]?.score).toBe(100);
    expect((await store.listMyAttempts(s)).find((a) => a.mission === 3)?.hintLevels).toBeUndefined();
  });

  it("F ปกติ: เปิดระดับ 1 ในครั้งที่ 1 → ปิดผิด → ครั้งที่ 2 เปิดระดับ 2 → ปิดถูก → ครั้งที่ 2 ติดระดับ 2 (สะสม) ครั้งที่ 1 ติดแค่ระดับ 1", async () => {
    const room = await roomAt("mission-2"); const s = await join(room, 41);
    await store.saveAttempt(s, att(s, 2, 1, missing(), calc2(), true));
    await store.openHint(s, { mission: 2, attemptNo: 1 }, 1);
    await store.saveAttempt(s, att(s, 2, 1, s2Actions({ rinseBeaker: false }), calc2(), false));
    await store.saveAttempt(s, att(s, 2, 2, missing(), calc2(), true));
    const r = await store.openHint(s, { mission: 2, attemptNo: 2 }, 2);
    expect(r).toMatchObject({ kind: "row", level: 2 });
    await store.saveAttempt(s, att(s, 2, 2, s2Actions(), calc2(), false));
    const byNo = new Map((await store.listMyAttempts(s)).map((a) => [a.attemptNo, a]));
    console.log("F", JSON.stringify([...byNo.values()].map((a) => ({ no: a.attemptNo, h: a.hintLevels ?? null }))), await score2(s));
    expect(byNo.get(1)?.hintLevels).toEqual({ "s2.rinseBeaker": 1 });
    expect(byNo.get(2)?.hintLevels).toEqual({ "s2.rinseBeaker": 2 });
  });
});
