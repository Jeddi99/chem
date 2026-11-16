/**
 * QA probe (Dev 3): adversarial calls through the real HTTP handlers (src/server/http.ts) + PgStore on local PostgreSQL.
 * Run from app/:  TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres TEACHER_CODE=qa-probe-code npx tsx evidence/qa-dev3/probe-http-pg.ts
 * Creates a throwaway DB chemcraft_qa_<ts>; does not touch other DBs. Prints PASS/FAIL per check; exit 1 on any FAIL.
 */
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { Pool } from "pg";
import { handlePlayerOp, handleTeacherLogin, handleTeacherOp } from "../../src/server/http";
import { PgStore } from "../../src/server/pg-store";
import type { PoolLike } from "../../src/server/pg-store";
import { scoreAttempt } from "../../src/core/scoring";
import { s1Actions } from "../../src/core/test-helpers";

async function main() {
const BASE = process.env.TEST_DATABASE_URL!;
const CODE = process.env.TEACHER_CODE!;
const fails: string[] = [];
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
  if (!ok) fails.push(name);
};

const dbName = `chemcraft_qa_${Date.now().toString(36)}_${randomBytes(2).toString("hex")}`;
const admin = new Pool({ connectionString: BASE, max: 1 });
await admin.query(`create database ${dbName}`);
await admin.end();
const url = new URL(BASE);
url.pathname = `/${dbName}`;
const pool = new Pool({ connectionString: url.toString(), max: 8 });
await pool.query(readFileSync("supabase/tests/00-emulate-supabase-roles.sql", "utf8"));
for (const f of readdirSync("supabase/migrations").filter((x) => x.endsWith(".sql")).sort()) await pool.query(readFileSync(`supabase/migrations/${f}`, "utf8"));
const bells: unknown[] = [];
const store = new PgStore(pool as unknown as PoolLike, { onRoomChanged: (r, rev) => bells.push({ r, rev }) });
const getStore = async () => store;

const H = "http://chemcraft.test";
const req = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(H + path, { method: "POST", headers: { "content-type": "application/json", host: "chemcraft.test", ...headers }, body: JSON.stringify(body) });
const play = async (op: string, args: unknown[]) => {
  const r = await handlePlayerOp(req("/api/play", { op, args }), getStore);
  return { status: r.status, body: (await r.json()) as { ok: boolean; result?: unknown; error?: string } };
};

// ── teacher login → cookie
let cookie = "";
{
  const r0 = await handleTeacherOp(req("/api/teacher/op", { op: "createRoom", args: ["ม.4/2"] }), getStore);
  check("teacher op without cookie → 401", r0.status === 401);
  const bad = await handleTeacherLogin(req("/api/teacher/login", { code: "nope" }));
  check("teacher login wrong code → 401", bad.status === 401);
  const good = await handleTeacherLogin(req("/api/teacher/login", { code: CODE }));
  check("teacher login right code → 200 + httpOnly cookie", good.status === 200 && /HttpOnly/.test(good.headers.get("set-cookie") ?? ""));
  cookie = (good.headers.get("set-cookie") ?? "").split(";")[0];
  const forged = await handleTeacherOp(req("/api/teacher/op", { op: "listRooms", args: [] }, { cookie: "cc_teacher=v1.9999999999999." + "a".repeat(64) }), getStore);
  check("forged cookie → 401", forged.status === 401);
  const xo = await handleTeacherOp(req("/api/teacher/op", { op: "listRooms", args: [] }, { cookie, origin: "https://evil.example" }), getStore);
  check("cross-origin with valid cookie → 403", xo.status === 403);
}
const teach = async (op: string, args: unknown[]) => {
  const r = await handleTeacherOp(req("/api/teacher/op", { op, args }, { cookie }), getStore);
  return { status: r.status, body: (await r.json()) as { ok: boolean; result?: unknown } };
};

// ── room + players
const room = (await teach("createRoom", ["ม.4/2"])).body.result as { id: string; pin: string; phase: string };
check("createRoom via teacher op", !!room?.id && /^\d{6}$/.test(room.pin));
const tokA = "qa-device-A-" + randomBytes(8).toString("hex");
const tokB = "qa-device-B-" + randomBytes(8).toString("hex");
const tokC = "qa-device-C-" + randomBytes(8).toString("hex");
const jA = (await play("joinRoom", [{ pin: room.pin, studentNumber: 7, deviceToken: tokA }])).body.result as { ok: boolean; session: Record<string, unknown> };
const jB = (await play("joinRoom", [{ pin: room.pin, studentNumber: 9, deviceToken: tokB }])).body.result as { ok: boolean; session: Record<string, unknown> };
check("A joins #7, B joins #9", jA.ok && jB.ok);
// takeover attempt: second device, same number
const take = (await play("joinRoom", [{ pin: room.pin, studentNumber: 7, deviceToken: tokC }])).body.result as { ok: boolean; reason?: string };
check("second device on #7 → number-taken", !take.ok && take.reason === "number-taken", JSON.stringify(take));

// open to mission-1: lobby → pretest → mission-1
await teach("openNextPhase", [room.id]);
await teach("openNextPhase", [room.id]);
const rs = (await play("getRoom", [room.id])).body.result as { phase: string };
check("phase is mission-1", rs.phase === "mission-1", rs.phase);

// A saves a real finished attempt (mission 1), with FORGED result 100%
const actions = s1Actions({ with: "beaker" }); // wrong instrument on purpose → must NOT score 100
const sessA = jA.session;
const forgedAttempt = {
  id: `${room.id}:7:m1:a1`, roomId: room.id, player: { classroom: "ม.4/2", studentNumber: 7 }, mission: 1, attemptNo: 1, seed: "hacker",
  calc: null, actions, startedAtMs: Date.now() - 60_000, endedAtMs: Date.now(), durationSec: 1, status: "completed", inProgress: false,
  result: { accuracyPct: 100, score: 999, errorCodes: [] },
};
const sv = await play("saveAttempt", [sessA, forgedAttempt]);
check("A saveAttempt accepted (200)", sv.status === 200, JSON.stringify(sv.body).slice(0, 120));
const mine = (await play("listMyAttempts", [sessA])).body.result as Array<{ result: { accuracyPct?: number }; seed: string; status: string; durationSec: number }>;
const expected = scoreAttempt({ mission: 1, calc: null, actions, seed: `${room.id}:7:1:1` });
const canon = (x: unknown): string => JSON.stringify(x, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]])) : v));
check("stored result == server scoreAttempt (not forged 100)", canon(mine[0]?.result) === canon(expected.result) && (expected.result?.accuracyPct ?? 100) < 100, `stored=${JSON.stringify(mine[0]?.result)} expected=${JSON.stringify(expected.result)}`);
check("stored seed is server seed, not 'hacker'", mine[0]?.seed === `${room.id}:7:1:1`, mine[0]?.seed);
check("durationSec not the forged 1s (>= actions.length)", (mine[0]?.durationSec ?? 0) >= actions.length, String(mine[0]?.durationSec));

// B tries to write/read A's data using B's token but A's number
const sessB_asA = { ...jB.session, studentNumber: 7 };
const w = await play("saveAttempt", [sessB_asA, { ...forgedAttempt, attemptNo: 2 }]);
check("B writes attempt for #7 with B's token → 403", w.status === 403, String(w.status));
const r = await play("listMyAttempts", [sessB_asA]);
check("B reads #7 attempts with B's token → 403", r.status === 403, String(r.status));
const st = (await play("getStandings", [jB.session])).body.result as Record<string, unknown>;
const stStr = JSON.stringify(st);
check("B getStandings exposes no other player's number/score", !/"studentNumber":7|"entries"|accuracyPct":\d+.*studentNumber/.test(stStr), stStr.slice(0, 200));
// exam write for other number
const ex = await play("saveExamDraft", [sessB_asA, "pre", { answers: [] }]);
check("B saves exam draft for #7 → 403", ex.status === 403, String(ex.status));
// A cannot write mission 3 (not open)
const m3 = await play("saveAttempt", [sessA, { ...forgedAttempt, mission: 3, id: `${room.id}:7:m3:a1`, actions: [] }]);
const m3rows = await pool.query("select count(*)::int as n from public.attempts where mission = 3");
check("write to unopened mission 3 → no row", m3.status === 200 && m3rows.rows[0].n === 0, `status ${m3.status} rows ${m3rows.rows[0].n}`);

// unlock #7 → device C gets in, A loses rights, attempts preserved
await teach("unlockNumber", [room.id, 7]);
const vA = (await play("validateSession", [sessA])).body.result;
check("after unlock: old device validateSession = unlocked", vA === "unlocked", String(vA));
const jC = (await play("joinRoom", [{ pin: room.pin, studentNumber: 7, deviceToken: tokC }])).body.result as { ok: boolean; resumed?: boolean; session: Record<string, unknown> };
check("after unlock: new device joins #7 (resumed)", jC.ok && jC.resumed === true, JSON.stringify(jC).slice(0, 100));
const mineC = (await play("listMyAttempts", [jC.session])).body.result as unknown[];
check("new device sees previous attempt (score preserved)", mineC.length === 1);
const wA = await play("saveAttempt", [sessA, { ...forgedAttempt, attemptNo: 3 }]);
check("old device write after unlock → 403", wA.status === 403, String(wA.status));
const j2 = (await play("joinRoom", [{ pin: room.pin, studentNumber: 7, deviceToken: tokA }])).body.result as { ok: boolean; reason?: string };
check("old device re-join after takeover → number-taken", !j2.ok && j2.reason === "number-taken", JSON.stringify(j2));

// RLS: anon role cannot read anything
for (const t of ["rooms", "players", "attempts", "exams"]) {
  const c = await pool.connect();
  try {
    await c.query("begin; set local role anon;");
    let denied = false;
    try { await c.query(`select * from public.${t} limit 1`); } catch (e) { denied = /permission denied/.test((e as Error).message); }
    check(`anon select ${t} → permission denied`, denied);
  } finally { await c.query("rollback").catch(() => {}); c.release(); }
}
const pub = await pool.query("select count(*)::int as n from pg_publication_tables where pubname = 'supabase_realtime'");
check("no tables in supabase_realtime publication (local emu: publication absent or empty)", pub.rows[0].n === 0);

// teacher ops: deleteRoom w/o cookie
const d = await handleTeacherOp(req("/api/teacher/op", { op: "deleteRoom", args: [room.id] }), getStore);
check("deleteRoom without cookie → 401 and room still exists", d.status === 401 && (await pool.query("select 1 from public.rooms where id=$1", [room.id])).rowCount === 1);

await pool.end();
console.log(`\n${fails.length === 0 ? "ALL PASS" : "FAILED: " + fails.join(" | ")}  (db ${dbName})`);
process.exit(fails.length ? 1 : 0);

}
main().catch((e) => { console.error(e); process.exit(2); });
