/* eslint-disable @typescript-eslint/no-explicit-any -- QA probe script, not app code */
// QA (Dev 8a+8b รวม): พยายามดึงเฉลย/คำใบ้/ส่งสอบหลังหมดเวลาด้วยวิธีของนักเรียนผ่าน HTTP จริง
//   next start :3620 โหมด supabase (ENV หลอกตอน build) + PostgreSQL ในเครื่อง (ฐานชั่วคราว สร้างและลบเอง)
// รัน: npx tsx evidence/dev8b/qa-http-probe.ts   (ต้อง build โหมด Supabase มาก่อน = `npm run check:secrets`)
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { s2Actions, calc2 } from "../../src/core/test-helpers";

const PORT = 3620;
const BASE = `http://localhost:${PORT}`;
const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres@127.0.0.1:54329/postgres";
const CODE = "qa8-code-2026-xyz";
const H = { "content-type": "application/json", origin: BASE };
const dbName = `chemcraft_qa8_${Date.now().toString(36)}`;
let cookie = "";
let pass = 0;
let fail = 0;
const rows: string[] = [];
function check(name: string, ok: boolean, detail = "") {
  if (ok) pass++;
  else fail++;
  const line = `${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  ← " + detail : ""}`;
  rows.push(line);
  console.log(line);
}
async function raw(path: string, op: string, args: unknown[], withCookie = false) {
  const r = await fetch(`${BASE}${path}`, { method: "POST", headers: { ...H, ...(withCookie ? { cookie } : {}) }, body: JSON.stringify({ op, args }) });
  let j: any = null;
  try {
    j = await r.json();
  } catch {
    /* ไม่ใช่ JSON */
  }
  return { status: r.status, body: j };
}
const play = (op: string, ...args: unknown[]) => raw("/api/play", op, args);
const teacher = async (op: string, ...args: unknown[]) => {
  const r = await raw("/api/teacher/op", op, args, true);
  if (!r.body?.ok) throw new Error(`${op}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.result;
};
const ok = async (op: string, ...args: unknown[]) => {
  const r = await play(op, ...args);
  if (!r.body?.ok) throw new Error(`${op}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.result;
};

async function main() {
  // ───────── ฐานข้อมูลชั่วคราว + เซิร์ฟเวอร์ ─────────
  const admin = new Pool({ connectionString: ADMIN_URL, max: 1 });
  await admin.query(`create database ${dbName}`);
  await admin.end();
  const url = new URL(ADMIN_URL);
  url.pathname = `/${dbName}`;
  const pool = new Pool({ connectionString: url.toString(), max: 4 });
  const SB = fileURLToPath(new URL("../../supabase/", import.meta.url));
  await pool.query(readFileSync(`${SB}tests/00-emulate-supabase-roles.sql`, "utf8"));
  for (const f of readdirSync(`${SB}migrations`).filter((x) => x.endsWith(".sql")).sort()) await pool.query(readFileSync(`${SB}migrations/${f}`, "utf8"));
  console.log("db", dbName);

  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    cwd: fileURLToPath(new URL("../..", import.meta.url)),
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "https://secrets-check.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-secrets-check", SUPABASE_DB_URL: url.toString(), SUPABASE_DB_SSL: "disable", TEACHER_CODE: CODE },
    stdio: "ignore",
  });
  try {
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(`${BASE}/api/play`, { method: "POST", headers: H, body: "{}" });
        if (r.status) break;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    // ───────── 0. ครู: ไม่มีคุกกี้ใช้ /api/teacher ไม่ได้ ─────────
    const noCookie = await raw("/api/teacher/op", "listRooms", [], false);
    check("0.1 ไม่มีคุกกี้ครู → /api/teacher/op ถูกปฏิเสธ", noCookie.status === 401 || noCookie.status === 403, `status ${noCookie.status}`);
    const login = await fetch(`${BASE}/api/teacher/login`, { method: "POST", headers: H, body: JSON.stringify({ code: CODE }) });
    cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
    check("0.2 รหัสครูถูก → ล็อกอินได้", login.status === 200, `status ${login.status}`);
    const badOp = await play("getAnswerKey", {});
    check("0.3 /api/play คำสั่งที่ไม่มี (getAnswerKey) → 400", badOp.status === 400, `status ${badOp.status}`);

    // ───────── 1. บันเดิลที่เซิร์ฟเวอร์ส่งให้เบราว์เซอร์ ─────────
    const html = await (await fetch(`${BASE}/`)).text();
    const srcs = [...new Set([...html.matchAll(/\/_next\/static\/[^"')\s]+\.js/g)].map((m) => m[0]))];
    let bundle = "";
    for (const s of srcs) bundle += await (await fetch(`${BASE}${s}`)).text();
    const needles = ["คูณ 0.40", "stage2MassG", "referenceChain", "2.3376", "STAGE1_CORRECT_REASON_ID", "ACCEPTED_ANSWERS", "chemcraft:mock:v2"];
    const found = needles.filter((n) => bundle.includes(n));
    check(`1.1 สคริปต์ที่หน้าแรกโหลดจริง ${srcs.length} ไฟล์ (${Math.round(bundle.length / 1024)} KB) ไม่มีสตริงลับ/โค้ด mock`, srcs.length > 0 && found.length === 0, found.length ? `พบ ${found.join(", ")}` : "");

    // ───────── 2. ห้อง + ผู้เล่น ─────────
    const room = await teacher("createRoom", "ม.4/QA8");
    const mk = async (n: number, r = room) => {
      const j = await ok("joinRoom", { pin: r.pin, studentNumber: n, deviceToken: `device-qa8-${r.pin}-${n}-abcdef12` });
      if (!j.ok) throw new Error("join " + JSON.stringify(j));
      return j.session;
    };
    let cur = room;
    const advance = async (phase: string) => {
      for (let i = 0; i < 20 && cur.phase !== phase; i++) cur = await teacher("openNextPhase", room.id);
      return cur;
    };
    const getRoom = async () => (await ok("getRoom", room.id)) as any;
    const setElapsed = (phaseCol: "pretest_opened_at" | "posttest_opened_at", ms: number, roomId = room.id) =>
      pool.query(`update public.rooms set ${phaseCol} = clock_timestamp() - ($2::float8 * interval '1 millisecond') where id = $1`, [roomId, ms]);

    // ───────── 3. นาฬิกาสอบ (ส่วน B) ─────────
    await advance("pretest");
    const p1 = await mk(1);
    const r0 = await getRoom();
    const c0 = r0.examClock;
    check("3.1 ห้องขั้นสอบก่อนเรียนมี examClock จากเซิร์ฟเวอร์ ยาว 10 นาทีพอดี", !!c0 && c0.phase === "pre" && c0.endsAtMs - c0.startedAtMs === 600000, JSON.stringify(c0));
    const serverNowSkew = Math.abs(Date.now() - c0.startedAtMs);
    check("3.2 จุดเริ่มนาฬิกา = เวลาที่ครูเปิดขั้น (ใกล้เวลาปัจจุบัน ≤ 15 วินาที)", serverNowSkew < 15000, `${serverNowSkew} ms`);
    // นักเรียนส่งเวลาเครื่องปลอม (อีกชั่วโมงข้างหน้า / ปี 2000) — ต้องไม่เปลี่ยนจุดหมดเวลา
    await ok("saveExamDraft", p1, "pre", { startedAtMs: Date.now() + 3600_000, cursor: 0, answers: [] });
    let r1 = await getRoom();
    check("3.3 ส่ง startedAtMs ปลอม (+1 ชม.) แล้ว จุดหมดเวลาของห้องไม่เปลี่ยน", r1.examClock.endsAtMs === c0.endsAtMs);
    await ok("saveExamDraft", p1, "pre", { startedAtMs: 946684800000, cursor: 1, answers: [{ itemId: 1, optionId: "a" }] });
    r1 = await getRoom();
    check("3.4 ส่ง startedAtMs ปี 2000 แล้ว จุดหมดเวลาของห้องไม่เปลี่ยน", r1.examClock.endsAtMs === c0.endsAtMs);
    // เข้าสาย: ย้อนนาฬิกาห้อง → ผ่านไป 6 นาที
    await setElapsed("pretest_opened_at", 6 * 60_000);
    const p2 = await mk(2);
    const st2 = await ok("getExamState", p2, "pre");
    const rr = await getRoom();
    const remainMs = rr.examClock.endsAtMs - Date.now();
    check("3.5 เครื่องที่เข้าตอนผ่านไป 6 นาที เห็นเวลาที่เหลือ ≈ 4 นาที (ไม่ใช่ 10:00)", remainMs > 3.8 * 60_000 && remainMs < 4.05 * 60_000, `เหลือ ${Math.round(remainMs / 1000)} วินาที`);
    check("3.6 เครื่อง 1 (เข้าก่อน) และเครื่อง 2 (เข้าสาย) เห็น endsAtMs เดียวกัน", (await getRoom()).examClock.endsAtMs === rr.examClock.endsAtMs && st2.phase === "pre");
    // รีเฟรช = อ่านซ้ำ ไม่เริ่มใหม่
    const again = await ok("getExamState", p1, "pre");
    check("3.7 รีเฟรช (อ่านสถานะซ้ำ) คำตอบเดิมอยู่ นาฬิกาไม่เริ่มใหม่", again.answers.length === 1 && (await getRoom()).examClock.endsAtMs === rr.examClock.endsAtMs);
    // ในเวลา: ส่งได้
    const p3 = await mk(3);
    await ok("saveExamDraft", p3, "pre", { startedAtMs: Date.now(), cursor: 0, answers: [{ itemId: 1, optionId: "b" }] });
    // หมดเวลา: ผ่านไป 10:01 (ยังอยู่ในเผื่อ 3 วินาทีไม่ได้ เพราะ 61 วินาที > 3) → ย้อนถึง 10:00 + 20 วินาที
    await setElapsed("pretest_opened_at", 10 * 60_000 + 20_000);
    const late = await play("submitExam", p3, "pre", "player");
    check("3.8 ส่งหลังหมดเวลา 20 วินาที → ถูกปฏิเสธ (403)", late.status === 403, `status ${late.status} ${JSON.stringify(late.body)?.slice(0, 120)}`);
    const lateDraft = await play("saveExamDraft", p3, "pre", { startedAtMs: Date.now(), cursor: 2, answers: [{ itemId: 1, optionId: "b" }, { itemId: 2, optionId: "c" }] });
    check("3.9 บันทึกร่างหลังหมดเวลา → ถูกปฏิเสธ (403)", lateDraft.status === 403, `status ${lateDraft.status}`);
    const after = await ok("getExamState", p3, "pre");
    check("3.10 คำตอบที่เลือกไว้ก่อนหมดเวลาถูกส่งให้อัตโนมัติ (timeout) · คำตอบหลังหมดเวลาไม่เข้า · ข้อว่างเป็นค่าว่าง", after.submittedBy === "timeout" && after.answers.length === 1 && after.answers[0].optionId === "b", JSON.stringify(after).slice(0, 200));
    const afterP1 = await ok("getExamState", p1, "pre");
    check("3.11 เครื่องอื่น (เครื่อง 1) ถูกปิดเป็น timeout พร้อมกัน ด้วยคำตอบที่เลือกไว้ 1 ข้อ", afterP1.submittedBy === "timeout" && afterP1.answers.length === 1);
    const p4 = await mk(4);
    const lateJoin = await play("saveExamDraft", p4, "pre", { startedAtMs: Date.now(), cursor: 0, answers: [{ itemId: 1, optionId: "a" }] });
    check("3.12 เข้าห้องหลังหมดเวลา แล้วพยายามส่งคำตอบ → ถูกปฏิเสธ", lateJoin.status === 403, `status ${lateJoin.status}`);
    // เผื่อ ≤ 3 วินาที: ย้อนให้เหลือ 1 วินาทีเลยจุดหมด → ยังรับ (ในเผื่อ)
    const p5 = await mk(5);
    await setElapsed("pretest_opened_at", 10 * 60_000 + 1_000);
    const grace = await play("saveExamDraft", p5, "pre", { startedAtMs: Date.now(), cursor: 0, answers: [{ itemId: 1, optionId: "d" }] });
    check("3.13 เลยจุดหมด 1 วินาที (ในช่วงเผื่อ ≤ 3 วินาที) ยังรับร่าง", grace.status === 200, `status ${grace.status}`);
    await setElapsed("pretest_opened_at", 10 * 60_000 + 4_000);
    const graceOut = await play("saveExamDraft", p5, "pre", { startedAtMs: Date.now(), cursor: 0, answers: [{ itemId: 1, optionId: "a" }] });
    check("3.14 เลยจุดหมด 4 วินาที (เกินเผื่อ) ปฏิเสธ", graceOut.status === 403, `status ${graceOut.status}`);

    // ───────── 4. เฉลยก่อนเวลา ─────────
    const exBefore = await ok("getExamResult", p3, "pre");
    check("4.1 ขอผลสอบก่อนเรียน ขณะห้องยังอยู่ขั้นสอบก่อนเรียน → locked (ไม่มีคะแนน/เฉลย)", exBefore.kind === "locked", JSON.stringify(exBefore));
    const exPostBefore = await ok("getExamResult", p3, "post");
    check("4.2 ขอผลสอบหลังเรียน ก่อนถึงขั้นนั้น → locked", exPostBefore.kind === "locked", JSON.stringify(exPostBefore));
    for (const m of [1, 2, 3, 4]) {
      const a = await ok("getMissionAnswer", p3, m);
      check(`4.3.${m} ขอเฉลยด่าน ${m} ก่อนครูปิดด่าน → locked`, a.kind === "locked", JSON.stringify(a).slice(0, 100));
    }
    const badMission = await play("getMissionAnswer", p3, 9);
    check("4.4 ขอเฉลยด่านที่ไม่มี (9) → ปฏิเสธ/ไม่มีเนื้อหา", badMission.status >= 400 || badMission.body?.result?.kind === "locked", `status ${badMission.status} ${JSON.stringify(badMission.body)?.slice(0, 100)}`);
    const forged = await play("getMissionAnswer", { ...p3, deviceToken: "device-not-mine-0000000000" }, 1);
    check("4.5 ขอเฉลยด้วย session ที่โทเคนเครื่องปลอม → ไม่ได้เนื้อหา", forged.body?.result?.kind !== "doc", `status ${forged.status} ${JSON.stringify(forged.body)?.slice(0, 100)}`);

    // ───────── 5. คำใบ้: สถานะปลอม / ข้ามระดับ ─────────
    await advance("mission-2");
    const missing = s2Actions({ rinseBeaker: false, finish: false });
    const att = (s: any, no: number, actions: unknown[], inProgress: boolean) => ({ id: `${s.roomId}:${s.studentNumber}:m2:a${no}`, roomId: s.roomId, player: { classroom: s.classroom, studentNumber: s.studentNumber }, mission: 2, attemptNo: no, seed: "x", calc: calc2(), actions, startedAtMs: Date.now(), endedAtMs: null, durationSec: null, status: "incomplete", result: null, inProgress });
    const q1 = await mk(11);
    const q2 = await mk(12);
    await ok("saveAttempt", q1, att(q1, 1, missing, true));
    await ok("saveAttempt", q2, att(q2, 1, missing, true));
    const skip = await ok("openHint", q1, { mission: 2, attemptNo: 1 }, 3);
    check("5.1 ขอคำใบ้ระดับ 3 ก่อนเปิดระดับ 1-2 → refused ไม่มีข้อความคำใบ้", skip.kind === "refused" && !("texts" in skip), JSON.stringify(skip).slice(0, 120));
    const skip2 = await ok("openHint", q1, { mission: 2, attemptNo: 1 }, 2);
    check("5.2 ขอระดับ 2 ก่อนระดับ 1 → refused", skip2.kind === "refused", JSON.stringify(skip2).slice(0, 120));
    const h1 = await ok("openHint", q1, { mission: 2, attemptNo: 1 }, 1);
    check("5.3 เปิดระดับ 1 → ได้ข้อความระดับ 1 เพียง 1 ข้อความ (ไม่มีระดับ 2/3 ไม่มีชื่อข้อ)", h1.kind === "row" && h1.level === 1 && h1.texts.length === 1 && !("rowId" in h1), JSON.stringify(h1).slice(0, 200));
    // สถานะปลอม: แนบ rowId/actions/state ของข้ออื่นมาในคำขอ — ระบบต้องเมินและเลือกข้อเองจากที่เก็บ
    const forgedHint = await ok("openHint", q2, { mission: 2, attemptNo: 1, rowId: "s2.weigh", row: "s2.weigh", state: { rinseBeaker: true }, actions: s2Actions() }, 1);
    check("5.4 ส่งสถานะปลอม+ชี้ข้อเอง (rowId/state/actions) → ได้คำใบ้ข้อเดียวกับคนซื่อตรงที่สถานะที่เก็บเหมือนกัน", JSON.stringify(forgedHint) === JSON.stringify({ ...h1, firstAttemptNo: forgedHint.firstAttemptNo }) && forgedHint.texts[0] === h1.texts[0], `${JSON.stringify(forgedHint).slice(0, 160)}`);
    const otherAttempt = await ok("openHint", q2, { mission: 2, attemptNo: 7 }, 1);
    check("5.5 ขอคำใบ้ของครั้งที่ทำที่ไม่มีอยู่ (ครั้งที่ 7) → unavailable ไม่หักคะแนน", otherAttempt.kind === "unavailable", JSON.stringify(otherAttempt));
    const otherMission = await ok("openHint", q2, { mission: 3, attemptNo: 1 }, 1);
    check("5.6 ขอคำใบ้ของด่านที่ยังไม่มีครั้งที่ทำ (ด่าน 3) → unavailable/none", otherMission.kind === "unavailable" || otherMission.kind === "none", JSON.stringify(otherMission));
    const peekForeign = await play("peekHint", { ...q2, deviceToken: "device-not-mine-0000000000" }, { mission: 2, attemptNo: 1 });
    check("5.7 อ่านคำใบ้ด้วย session ปลอมของเลขที่ 12 → ไม่ได้ข้อความคำใบ้", !(peekForeign.body?.result?.texts?.length > 0), `status ${peekForeign.status} ${JSON.stringify(peekForeign.body)?.slice(0, 100)}`);
    const l2 = await ok("openHint", q1, { mission: 2, attemptNo: 1 }, 2);
    const l3 = await ok("openHint", q1, { mission: 2, attemptNo: 1 }, 3);
    check("5.8 เปิดตามลำดับ 2 → 3 ได้ และได้ข้อความสะสม 2 → 3 ข้อความ", l2.kind === "row" && l2.texts.length === 2 && l3.kind === "row" && l3.texts.length === 3);
    // คำใบ้ของผู้เล่นอื่นที่ยังไม่เปิด ต้องไม่รั่วมาให้ q2 (q2 เปิดแค่ระดับ 1)
    const peek2 = await ok("peekHint", q2, { mission: 2, attemptNo: 1 });
    check("5.9 ผู้เล่น 12 เปิดแค่ระดับ 1 → peek เห็นเฉพาะระดับ 1 (ไม่รั่วระดับ 2-3 ที่เลขที่ 11 เปิด)", peek2.kind === "row" && peek2.level === 1 && peek2.texts.length === 1, JSON.stringify(peek2).slice(0, 160));

    // ───────── 6. เฉลยหลังครูปิดด่าน/จบเกม ─────────
    const closeM2 = await teacher("closeNow", room.id, 2).catch((e: Error) => e.message);
    const a2 = await ok("getMissionAnswer", q1, 2);
    const a3 = await ok("getMissionAnswer", q1, 3);
    check("6.1 หลังครูปิดด่าน 2: ได้เฉลยด่าน 2 (doc) ส่วนด่าน 3 ยัง locked", a2.kind === "doc" && a3.kind === "locked", `closeNow=${typeof closeM2 === "string" ? closeM2 : "ok"} a2=${a2.kind} a3=${a3.kind}`);
    await advance("posttest");
    const exPre = await ok("getExamResult", p3, "pre");
    check("6.2 ห้องเลยขั้นสอบก่อนเรียนแล้ว: ได้เฉพาะคะแนน (ไม่มีเฉลยรายข้อ)", exPre.kind === "score" && !("items" in exPre), JSON.stringify(exPre).slice(0, 120));
    const exPostDuring = await ok("getExamResult", p3, "post");
    check("6.3 ระหว่างขั้นสอบหลังเรียน ขอผลสอบหลังเรียน → locked", exPostDuring.kind === "locked" || exPostDuring.kind === "none", JSON.stringify(exPostDuring));
    // สอบหลังเรียน: นาฬิกาแยกจากชุดก่อนเรียน (นับใหม่ตอนเปิดขั้น)
    const rp = await getRoom();
    check("6.4 ขั้นสอบหลังเรียนมี examClock ใหม่ (phase post) ไม่ใช่ของชุดก่อนเรียน", rp.examClock?.phase === "post" && rp.examClock.endsAtMs > Date.now() + 9 * 60_000, JSON.stringify(rp.examClock));
    const postDraft = await play("saveExamDraft", q1, "post", { startedAtMs: Date.now(), cursor: 0, answers: [{ itemId: 1, optionId: "a" }] });
    check("6.5 สอบหลังเรียนในเวลา: บันทึกร่างได้", postDraft.status === 200, `status ${postDraft.status}`);
    const preAfterGone = await play("saveExamDraft", q1, "pre", { startedAtMs: Date.now(), cursor: 0, answers: [{ itemId: 1, optionId: "a" }] });
    check("6.6 ย้อนไปส่งสอบก่อนเรียนหลังห้องเลยขั้นนั้นแล้ว → ปฏิเสธ", preAfterGone.status === 403, `status ${preAfterGone.status}`);
    await teacher("openNextPhase", room.id); // → closed
    const exFull = await ok("getExamResult", p3, "pre");
    check("6.7 ห้องจบเกม (closed) แล้วจึงได้เฉลยรายข้อ", exFull.kind === "full" && Array.isArray(exFull.items) && exFull.items.length === 10, JSON.stringify(exFull).slice(0, 100));

    // ───────── 7. (QA H1) ครูปิดสอบก่อนหมดเวลา: เฉลยออกแล้ว แต่ต้องคัดลอกไปส่งไม่ได้ ─────────
    const roomP = await teacher("createRoom", "ม.4/QA8p");
    const advanceP = async (rm: any, phase: string) => {
      let c = rm;
      for (let i = 0; i < 20 && c.phase !== phase; i++) c = await teacher("openNextPhase", rm.id);
      return c;
    };
    const ans10 = (opt: string) => Array.from({ length: 10 }, (_, i) => ({ itemId: i + 1, optionId: opt }));
    await advanceP(roomP, "posttest");
    const A7 = await mk(21, roomP);
    const B7 = await mk(22, roomP);
    await ok("saveExamDraft", A7, "post", { startedAtMs: Date.now(), cursor: 9, answers: ans10("a") });
    await ok("submitExam", A7, "post", "player");
    await ok("saveExamDraft", B7, "post", { startedAtMs: Date.now(), cursor: 2, answers: ans10("a").slice(0, 3) }); // B ค้างอยู่ (นาทีที่ ~0)
    await advanceP(roomP, "closed"); // ครูปิดสอบก่อนหมดเวลา (10 นาที) → เฉลยออก
    const fullA = await ok("getExamResult", A7, "post");
    check("7.1 ครูปิดสอบหลังเรียนก่อนหมดเวลา: ผู้ที่ส่งแล้ว (A) ได้เฉลยรายข้อ 10 ข้อ", fullA.kind === "full" && fullA.items?.length === 10, JSON.stringify(fullA).slice(0, 100));
    const copied = (fullA.items ?? []).map((i: any) => ({ itemId: i.itemId, optionId: i.correctOptionId }));
    const sv = await play("saveExamDraft", B7, "post", { startedAtMs: Date.now(), cursor: 9, answers: copied });
    check("7.2 B (ยังไม่ส่ง) คัดลอกเฉลยของ A มาบันทึกร่าง → ถูกปฏิเสธ (403)", sv.status === 403, `status ${sv.status} ${JSON.stringify(sv.body)?.slice(0, 100)}`);
    const sb = await play("submitExam", B7, "post", "player");
    check("7.3 B ส่งตามเฉลยที่คัดลอก → ถูกปฏิเสธ (403)", sb.status === 403, `status ${sb.status} ${JSON.stringify(sb.body)?.slice(0, 100)}`);
    const stB = await ok("getExamState", B7, "post");
    const resB = await ok("getExamResult", B7, "post");
    check("7.4 แถวของ B ถูกปิดเป็น timeout ด้วยร่างเดิม 3 ข้อ (ไม่มีคำตอบที่คัดลอก) คะแนน ≤ 3 จาก 10", stB.submittedBy === "timeout" && stB.answers.length === 3 && resB.kind === "full" && resB.score <= 3, `${stB.submittedBy} answers=${stB.answers.length} score=${resB.score}`);
    // ชุดก่อนเรียน: ครูข้ามไปด่าน 1 ตอนนาทีที่ ~0 → ส่งชุดก่อนเรียนระหว่างด่านไม่ได้
    const roomQ = await teacher("createRoom", "ม.4/QA8q");
    await advanceP(roomQ, "pretest");
    const A8 = await mk(31, roomQ);
    const B8 = await mk(32, roomQ);
    await ok("saveExamDraft", A8, "pre", { startedAtMs: Date.now(), cursor: 9, answers: ans10("a") });
    await ok("submitExam", A8, "pre", "player");
    await ok("saveExamDraft", B8, "pre", { startedAtMs: Date.now(), cursor: 1, answers: ans10("a").slice(0, 2) });
    await advanceP(roomQ, "mission-1");
    const sb8 = await play("submitExam", B8, "pre", "player");
    const sv8 = await play("saveExamDraft", B8, "pre", { startedAtMs: Date.now(), cursor: 9, answers: ans10("b") });
    check("7.5 ครูข้ามไปด่าน 1 (ปิดสอบก่อนเรียนก่อนเวลา): B ส่ง/บันทึกชุดก่อนเรียนระหว่างด่านไม่ได้ (403)", sb8.status === 403 && sv8.status === 403, `submit ${sb8.status} save ${sv8.status}`);
    const preScore = await ok("getExamResult", B8, "pre");
    check("7.6 ระหว่างด่าน B ได้เฉพาะคะแนนของร่างเดิม (ไม่มีเฉลยรายข้อ)", preScore.kind === "score" && !("items" in preScore), JSON.stringify(preScore).slice(0, 100));
    await advanceP(roomQ, "closed");
    const fullA8 = await ok("getExamResult", A8, "pre");
    const sv9 = await play("saveExamDraft", B8, "pre", { startedAtMs: Date.now(), cursor: 9, answers: (fullA8.items ?? []).map((i: any) => ({ itemId: i.itemId, optionId: i.correctOptionId })) });
    check("7.7 ห้องจบเกมภายใน 10 นาทีของ pretest: เฉลยออก แต่ B เขียนชุดก่อนเรียนไม่ได้ (403)", fullA8.kind === "full" && sv9.status === 403, `A=${fullA8.kind} save ${sv9.status}`);

    console.log(`\nสรุป: ผ่าน ${pass} · ล้ม ${fail}`);
    await pool.end();
  } finally {
    server.kill("SIGTERM");
    const a2 = new Pool({ connectionString: ADMIN_URL, max: 1 });
    await new Promise((r) => setTimeout(r, 800));
    await a2.query(`drop database if exists ${dbName} with (force)`).catch((e) => console.log("drop db:", e.message));
    await a2.end();
  }
  process.exit(fail ? 1 : 0);
}
main().catch((e) => {
  console.error("probe ล้มเหลว:", e);
  process.exit(2);
});
