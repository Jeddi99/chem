/* eslint-disable @typescript-eslint/no-explicit-any */
// QA รอบ 2 (มะลิ·QA Dev 7d) — สำเนา probe รอบ 1 + กรณี B: ปลอมให้ไม่ถูกหักคำใบ้ผ่าน HTTP จริง (/api/play) — next start :3610 โหมด supabase (PostgreSQL ในเครื่อง)
import { calc2, s2Actions } from "../../src/core/test-helpers";
const BASE = "http://localhost:3610";
const H = { "content-type": "application/json", origin: BASE };
let cookie = "";
async function teacher(op: string, ...args: unknown[]) {
  const r = await fetch(`${BASE}/api/teacher/op`, { method: "POST", headers: { ...H, cookie }, body: JSON.stringify({ op, args }) });
  const j = await r.json(); if (!j.ok) throw new Error(`${op}: ${JSON.stringify(j)}`); return j.result;
}
async function play(op: string, ...args: unknown[]) {
  const r = await fetch(`${BASE}/api/play`, { method: "POST", headers: H, body: JSON.stringify({ op, args }) });
  const j = await r.json(); if (!j.ok) throw new Error(`${op}: ${r.status} ${JSON.stringify(j)}`); return j.result;
}
async function main() { // eslint-disable-line
  const login = await fetch(`${BASE}/api/teacher/login`, { method: "POST", headers: H, body: JSON.stringify({ code: "qa-code-2026-xyz" }) });
  cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  console.log("teacher login", login.status);
  const room = await teacher("createRoom", "ม.4/QA");
  let cur = room; for (let i = 0; i < 20 && cur.phase !== "mission-2"; i++) cur = await teacher("openNextPhase", room.id);
  console.log("room phase", cur.phase, "pin", room.pin);
  const mk = async (n: number) => { const j = await play("joinRoom", { pin: room.pin, studentNumber: n, deviceToken: `device-qa-http-${n}-abcdef12` }); return j.session; };
  const att = (s: any, no: number, actions: unknown[], inProgress: boolean) => ({ id: `${s.roomId}:${s.studentNumber}:m2:a${no}`, roomId: s.roomId, player: { classroom: s.classroom, studentNumber: s.studentNumber }, mission: 2, attemptNo: no, seed: "x", calc: calc2(), actions, startedAtMs: Date.now(), endedAtMs: null, durationSec: null, status: "incomplete", result: null, inProgress });
  const missing = s2Actions({ rinseBeaker: false, finish: false });
  // ผู้เล่น 1 (ซื่อตรง): เปิดระดับ 1-3 ในครั้งที่ 1 แล้วส่งครั้งที่ 1
  const s1 = await mk(1);
  await play("saveAttempt", s1, att(s1, 1, missing, true));
  for (const l of [1, 2, 3]) await play("openHint", s1, { mission: 2, attemptNo: 1 }, l);
  await play("saveAttempt", s1, att(s1, 1, s2Actions(), false));
  // ผู้เล่น 2 (ปลอม): เปิดครั้งที่ 1 และ 2 ค้างไว้ เปิดคำใบ้ผ่านครั้งที่ 2 แล้วส่งครั้งที่ 1 ด้วยคำตอบถูก
  const s2 = await mk(2);
  await play("saveAttempt", s2, att(s2, 1, missing, true));
  await play("saveAttempt", s2, att(s2, 2, missing, true));
  const replies = [] as unknown[];
  for (const l of [1, 2, 3]) replies.push(await play("openHint", s2, { mission: 2, attemptNo: 2 }, l));
  console.log("forger hint replies", JSON.stringify(replies.map((r: any) => ({ kind: r.kind, level: r.level, texts: r.texts?.length }))));
  await play("saveAttempt", s2, att(s2, 1, s2Actions(), false));
  // ผู้เล่น 3 (ปลอม B): เริ่มครั้งที่ 50 เปิดคำใบ้ 1-3 แล้วส่งครั้งที่ 1 ที่ถูกทั้งหมด
  const s3 = await mk(3);
  await play("saveAttempt", s3, att(s3, 50, missing, true));
  for (const l of [1, 2, 3]) await play("openHint", s3, { mission: 2, attemptNo: 50 }, l);
  await play("saveAttempt", s3, att(s3, 1, s2Actions(), false));
  const st3 = await play("getStandings", s3);
  console.log("forgerB m2", JSON.stringify(st3.byMission[2]));
  const st1 = await play("getStandings", s1); const st2 = await play("getStandings", s2);
  console.log("honest  m2", JSON.stringify(st1.byMission[2]));
  console.log("forger  m2", JSON.stringify(st2.byMission[2]));
  const snap = await teacher("getSnapshot", room.id);
  console.log("teacher attempts", JSON.stringify(snap.attempts.map((a: any) => ({ n: a.player.studentNumber, no: a.attemptNo, status: a.status, hintLevels: a.hintLevels ?? null }))));
  const proj = await teacher("getProjectorState", room.id).catch((e: Error) => e.message);
  console.log(st2.byMission[2].score < 100 && st3.byMission[2].score < 100 ? "FIXED: forgers A/B penalised" : "BYPASS STILL OPEN");
  console.log(st2.byMission[2].score === 100 && st2.byMission[2].rank === 1 ? "BYPASS CONFIRMED: forger ranked 1 with 100 after opening level-3 hint" : "no bypass");
}
main().catch((e) => { console.error(e); process.exit(1); });
