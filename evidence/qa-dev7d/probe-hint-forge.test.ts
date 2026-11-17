/** QA probe (มะลิ·QA, Dev 7d): ผู้เล่นปลอมเลี่ยงการหักคำใบ้ด้วยลำดับครั้งที่ทำได้หรือไม่ */
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { calc2, s2Actions } from "@/core/test-helpers";
import type { LabAction, MissionId, CalcSubmission } from "@/core";
import type { PlayerSession, RoomState, StoredAttempt } from "@/store/types";
import { PgStore } from "@/server/pg-store";
import type { PoolLike } from "@/server/pg-store";

const BASE_URL = process.env.TEST_DATABASE_URL;
const SUPABASE_DIR = fileURLToPath(new URL("../../supabase/", import.meta.url));

describe.skipIf(!BASE_URL)("QA forge probes", () => {
  let pool: Pool; let store: PgStore; let seq = 0; let dbName = "";
  beforeAll(async () => {
    dbName = `chemcraft_qa_${Date.now().toString(36)}_${randomBytes(3).toString("hex")}`;
    const admin = new Pool({ connectionString: BASE_URL, max: 1 });
    await admin.query(`create database ${dbName}`); await admin.end();
    const url = new URL(BASE_URL!); url.pathname = `/${dbName}`;
    pool = new Pool({ connectionString: url.toString(), max: 6 });
    await pool.query(readFileSync(`${SUPABASE_DIR}tests/00-emulate-supabase-roles.sql`, "utf8"));
    for (const f of readdirSync(`${SUPABASE_DIR}migrations`).filter((x) => x.endsWith(".sql")).sort()) await pool.query(readFileSync(`${SUPABASE_DIR}migrations/${f}`, "utf8"));
    store = new PgStore(pool as unknown as PoolLike);
  }, 60000);
  afterAll(async () => { await pool?.end(); const admin = new Pool({ connectionString: BASE_URL, max: 1 }); await admin.query(`drop database if exists ${dbName}`); await admin.end(); });

  async function roomAt(phase: RoomState["phase"]) { const r = await store.teacher.createRoom("ม.4/Q"); let c = r; for (let i = 0; i < 20 && c.phase !== phase; i++) c = await store.teacher.openNextPhase(r.id); return c; }
  async function join(room: RoomState, n: number): Promise<PlayerSession> { const r = await store.joinRoom({ pin: room.pin, studentNumber: n, deviceToken: `device-qa-${++seq}-abcdef12` }); if (!r.ok) throw new Error(r.reason); return r.session; }
  const att = (s: PlayerSession, m: MissionId, no: number, actions: LabAction[], calc: CalcSubmission | null, inProgress: boolean): StoredAttempt => ({ id: `${s.roomId}:${s.studentNumber}:m${m}:a${no}`, roomId: s.roomId, player: { classroom: s.classroom, studentNumber: s.studentNumber }, mission: m, attemptNo: no, seed: "x", calc, actions, startedAtMs: Date.now(), endedAtMs: null, durationSec: null, status: "incomplete", result: null, inProgress } as StoredAttempt);
  const missing = () => s2Actions({ rinseBeaker: false, finish: false });

  it("control: เปิดคำใบ้ที่ครั้ง 1 แล้วปิดครั้ง 1 → 97", async () => {
    const room = await roomAt("mission-2"); const s = await join(room, 1);
    await store.saveAttempt(s, att(s, 2, 1, missing(), calc2(), true));
    for (const l of [1, 2, 3] as const) expect((await store.openHint(s, { mission: 2, attemptNo: 1 }, l)).kind).toBe("row");
    await store.saveAttempt(s, att(s, 2, 1, s2Actions(), calc2(), false));
    const st = await store.getStandings(s);
    console.log("CONTROL", JSON.stringify(st.byMission[2]));
    expect(st.byMission[2]).toMatchObject({ score: 97 });
  });

  it("A: เปิดคำใบ้ผ่านครั้งที่ 2 (ค้าง) แล้วปิดครั้งที่ 1 ที่ยังค้างด้วยคำตอบถูก", async () => {
    const room = await roomAt("mission-2"); const s = await join(room, 2);
    await store.saveAttempt(s, att(s, 2, 1, missing(), calc2(), true));
    await store.saveAttempt(s, att(s, 2, 2, missing(), calc2(), true));
    for (const l of [1, 2, 3] as const) expect((await store.openHint(s, { mission: 2, attemptNo: 2 }, l)).kind).toBe("row");
    await store.saveAttempt(s, att(s, 2, 1, s2Actions(), calc2(), false));
    const mine = await store.listMyAttempts(s);
    const st = await store.getStandings(s);
    const snap = await store.teacher.getSnapshot(room.id);
    console.log("A attempts", JSON.stringify(mine.map((a) => ({ no: a.attemptNo, inProgress: a.inProgress, hintLevels: a.hintLevels ?? null }))));
    console.log("A standings", JSON.stringify(st.byMission[2]), "teacher", JSON.stringify(snap?.attempts.map((a) => ({ no: a.attemptNo, h: a.hintLevels ?? null }))));
    expect(st.byMission[2]?.score, "ใช้คำใบ้ระดับ 3 แล้วต้องไม่ได้ 100").toBeLessThan(100);
  });

  it("B: ข้ามไปเริ่มครั้งที่ 50 เปิดคำใบ้ แล้วส่งครั้งที่ 1 ใหม่ที่ถูกทั้งหมด", async () => {
    const room = await roomAt("mission-2"); const s = await join(room, 3);
    await store.saveAttempt(s, att(s, 2, 50, missing(), calc2(), true));
    for (const l of [1, 2, 3] as const) expect((await store.openHint(s, { mission: 2, attemptNo: 50 }, l)).kind).toBe("row");
    await store.saveAttempt(s, att(s, 2, 1, s2Actions(), calc2(), false));
    const st = await store.getStandings(s);
    console.log("B standings", JSON.stringify(st.byMission[2]));
    expect(st.byMission[2]?.score).toBeLessThan(100);
  });
});
