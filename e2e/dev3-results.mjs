/**
 * e2e แดชบอร์ดวิจัยครู /teacher/results (Dev 3) — Chrome จริง 1366×768
 * (R3/Dev 7d: แท่ง 3 กลุ่มต่อข้อให้คะแนน, KPI คำใบ้, ตารางคะแนนด่าน+คำใบ้, Excel คอลัมน์ใหม่)
 * ต้องรัน dev server ค้างไว้: TEACHER_CODE=chem-demo-2026 npm run dev -- -p 3100 (โหมด mock)
 *   node e2e/dev3-results.mjs            ตัวแปร: BASE_URL, TEACHER_CODE (ค่าเริ่มต้น chem-demo-2026), SHOTS_DIR (บันทึกภาพ teacher-03-dashboard-*.png)
 * ขั้นตอน: สร้างห้อง + บอท 38 คน เล่นครบสอบก่อน → ด่าน 1-4 → สอบหลัง → แทรกผู้เล่นพิเศษ 3 คน (เข้าสาย/ไม่เสร็จ/ทำซ้ำ)
 *   → เปิดหน้า → ตรวจสรุป 3 ด้าน, คำแนะนำครบ 24 รหัส (8 รหัสจาก CONTENT-ADDENDUM + 16 จาก SCORING ข้อ 6 เทียบกับเอกสารจริง),
 *   ตารางรายบุคคล (เทียบกับข้อมูลดิบใน localStorage), ส่งออก .xlsx จริง (อ่านกลับด้วยแพ็กเกจ xlsx เทียบกับตารางบนหน้า), ไม่มีสกรอลล์แนวนอน
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, Dev, failures, launch, newContext, shot, step } from "./helpers.mjs";

const XLSX = createRequire(import.meta.url)("xlsx");
const CODE = process.env.TEACHER_CODE || "chem-demo-2026";
const DB_KEY = "chemcraft:mock:v1";
const W = 1366;
const H = 768;
const MISSIONS = [1, 2, 3, 4];
const SHOT_NAME = { all: "1", 1: "2", 2: "2b", 3: "2c", 4: "3" };

// ───────── เอกสารจริง: คำแนะนำที่ควรแสดงของแต่ละรหัส ─────────
const docs = (rel) => readFileSync(new URL(`../../docs/${rel}`, import.meta.url), "utf8");
function parseAdvice() {
  const addendum = new Map();
  for (const line of docs("CONTENT-ADDENDUM.md").split("\n")) {
    const m = /^\|\s*([CEP]-[A-Z0-9-]+)\s*\|\s*[A-Za-z]+\s*\|\s*(.+?)\s*\|\s*$/.exec(line);
    if (m) addendum.set(m[1], m[2]);
  }
  const scoring = new Map();
  const sec6 = docs("SCORING.md").split("## 6.")[1].split("## 7.")[0];
  for (const line of sec6.split("\n")) {
    const m = /^\|\s*([CEP]-[A-Z0-9, -]+?)\s*\|\s*(Calculation|Equipment|Procedural)\s*\|\s*(.+?)\s*\|\s*$/.exec(line);
    if (m) for (const c of m[1].split(",").map((x) => x.trim())) scoring.set(c, m[3]);
  }
  return { addendum, scoring };
}
/** ตารางข้อให้คะแนน 33 ข้อ (SCORE_TABLE จากไฟล์ตั้งค่าจริง ผ่าน tsx): [{id, codes}] — ใช้เลือกข้อที่ต้องทำให้ได้ 0 */
function readScoreDefs() {
  const code = "import {SCORE_TABLE} from './src/core/scoring-config'; console.log(JSON.stringify(Object.values(SCORE_TABLE).flat().map((d) => ({ id: d.id, codes: d.codes }))))";
  const out = execFileSync("npx", ["tsx", "-e", code], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" });
  return JSON.parse(out.trim().split("\n").pop());
}
const domainOfCode = (c) => ({ C: "calculation", E: "equipment", P: "procedural" })[c[0]];

// ───────── ตัวช่วยฐานข้อมูล mock ในเบราว์เซอร์ ─────────
const readDb = (page) => page.evaluate(() => window.__chemcraftMock.mockInternals.readDb(), DB_KEY);
async function roomIdByPin(page, pin) {
  const db = await readDb(page);
  const room = Object.values(db.rooms).find((r) => r.pin === pin);
  assert.ok(room, `ไม่พบห้อง PIN ${pin}`);
  return room.id;
}

/** แทรกผู้เล่นพิเศษ 3 คนจากครั้งที่ทำของบอทเลขที่ 21 (ตัดแต่งเฉพาะผล) — ให้ครอบคลุม ค่าว่าง/ไม่เสร็จ/ทำซ้ำ/สอบไม่ครบ */
async function injectSpecials(page, rid) {
  await page.evaluate(
    ({ rid }) => {
      const db = window.__chemcraftMock.mockInternals.readDb();
      const room = db.rooms[rid];
      const tpl = (m) => Object.values(db.attempts).find((a) => a.roomId === rid && a.player.studentNumber === 21 && a.mission === m);
      const add = (n, m, no, patch = {}) => {
        const t = structuredClone(tpl(m));
        t.id = `${rid}|inj|${n}|${m}|${no}`;
        t.player = { ...t.player, studentNumber: n };
        t.attemptNo = no;
        Object.assign(t, patch);
        db.attempts[t.id] = t;
      };
      const join = (n, joinedPhase) => {
        db.players[`${rid}|${n}`] = { roomId: rid, classroom: room.classroom, studentNumber: n, token: `inj-${n}`, joinedPhase, joinedAtMs: Date.now(), bot: true };
      };
      const err = (code) => ({ code, domain: { C: "calculation", E: "equipment", P: "procedural" }[code[0]] });
      // เลขที่ 5: เข้าห้องสาย (หลังด่าน 2) → ด่าน 1-2 ไม่มีครั้งที่ทำเลย = ค่าว่าง
      join(5, "mission-3");
      add(5, 3, 1);
      add(5, 4, 1);
      // เลขที่ 6: ด่าน 2 เริ่มแล้วไม่ได้ผลก่อนปิดด่าน = ไม่เสร็จ
      join(6, "lobby");
      add(6, 1, 1);
      add(6, 2, 1, { status: "incomplete", result: null, durationSec: null, endedAtMs: null, inProgress: false });
      add(6, 3, 1);
      add(6, 4, 1);
      // เลขที่ 7: ด่าน 2 ทำสองครั้ง ครั้งแรกต่ำ ครั้งที่สองดี (ครั้งแรก ≠ ครั้งดีสุด); สอบก่อนอย่างเดียว
      join(7, "lobby");
      add(7, 1, 1);
      add(7, 2, 1, { result: { ...tpl(2).result, cognitive: 40, procedural: 50, accuracyPct: 50, errors: [err("P-RINSE-R"), err("C-FACTOR")] }, durationSec: 300 });
      add(7, 2, 2, { result: { ...tpl(2).result, cognitive: 100, procedural: 100, accuracyPct: 100, errors: [] }, durationSec: 150 });
      add(7, 3, 1);
      add(7, 4, 1);
      db.exams[`${rid}|7|pre`] = structuredClone(db.exams[`${rid}|21|pre`]);
      window.__chemcraftMock.mockInternals.writeDb(db);
    },
    { k: DB_KEY, rid },
  );
}

/** ห้องสังเคราะห์: 3 คน ทุกด่านพลาดรหัสเดียว (สำหรับตรวจคำแนะนำของแต่ละรหัสโดยตรง) */
async function injectCodeRooms(page, srcRid, codes, defs) {
  await page.evaluate(
    ({ srcRid, codes, defs }) => {
      const db = window.__chemcraftMock.mockInternals.readDb();
      const tpl = (m) => Object.values(db.attempts).find((a) => a.roomId === srcRid && a.player.studentNumber === 21 && a.mission === m);
      codes.forEach((code, idx) => {
        const rid = `adv-${code}`;
        db.rooms[rid] = { id: rid, pin: String(900100 + idx), classroom: "ม.4/9", phase: "closed", closedMissions: [1, 2, 3, 4], closing: null, createdAtMs: Date.now() };
        for (const n of [1, 2, 3]) {
          db.players[`${rid}|${n}`] = { roomId: rid, classroom: "ม.4/9", studentNumber: n, token: `t${n}`, joinedPhase: "lobby", joinedAtMs: Date.now(), bot: true };
          for (const m of [1, 2, 3, 4]) {
            const t = structuredClone(tpl(m));
            t.id = `${rid}|${n}|${m}|1`;
            t.roomId = rid;
            t.player = { classroom: "ม.4/9", studentNumber: n };
            t.attemptNo = 1;
            const breakdown = (t.result.breakdown ?? []).map((r) => {
              const d = defs.find((x) => x.id === r.id);
              const hit = !!d && d.codes[0] === code;
              return { ...r, awarded: hit ? 0 : r.maxPoints, codes: hit ? d.codes : [] };
            });
            t.result = { ...t.result, breakdown, errors: [{ code, domain: { C: "calculation", E: "equipment", P: "procedural" }[code[0]] }] };
            db.attempts[t.id] = t;
          }
        }
      });
      window.__chemcraftMock.mockInternals.writeDb(db);
    },
    { k: DB_KEY, srcRid, codes, defs },
  );
}

// ───────── ค่าที่คาดจากข้อมูลดิบ (ไม่ผ่าน core) ─────────
const fmtScore = (n) => String(Number.isInteger(n) ? n : Number(n.toFixed(1)));
const stageScore = (a) => (a.result.cognitive + a.result.procedural) / 2; // ผู้เล่นจำลองไม่เปิดคำใบ้
const fmtStage = (x) => (Number.isInteger(Math.round(x * 10) / 10) ? String(Math.round(x * 10) / 10) : (Math.round(x * 10) / 10).toFixed(1));
function expectedCells(db, rid, view) {
  const players = Object.values(db.players)
    .filter((p) => p.roomId === rid)
    .map((p) => p.studentNumber)
    .sort((a, b) => a - b);
  const mine = Object.values(db.attempts).filter((a) => a.roomId === rid);
  return players.map((n) => {
    const cells = {};
    for (const m of MISSIONS) {
      const list = mine.filter((a) => a.player.studentNumber === n && a.mission === m).sort((a, b) => a.attemptNo - b.attemptNo);
      let pick;
      if (view === "first") pick = list[0] ?? null;
      else {
        const rankable = list.filter((a) => a.status === "completed" && a.result && a.result.accuracyPct != null);
        pick = rankable.sort((a, b) => stageScore(b) - stageScore(a) || b.result.accuracyPct - a.result.accuracyPct || (a.durationSec ?? 1e9) - (b.durationSec ?? 1e9) || a.attemptNo - b.attemptNo)[0] ?? null;
      }
      if (pick && pick.result) cells[m] = { cog: fmtScore(pick.result.cognitive), proc: fmtScore(pick.result.procedural), score: fmtStage(stageScore(pick)), hints: "0" };
      else cells[m] = { state: list.length ? "incomplete" : "blank" };
    }
    return { n, cells };
  });
}

/** อ่านตารางบนหน้า → [{n, pre, post, cells:{m:{cog,proc}|{state}}, codes:[...]}] */
const readTable = (page) =>
  page.evaluate(() => {
    const out = [];
    for (const tr of document.querySelectorAll('[data-testid="score-row"]')) {
      const n = Number(tr.getAttribute("data-no"));
      const q = (id) => tr.querySelector(`[data-testid="${id}"]`);
      const cells = {};
      for (let m = 1; m <= 4; m++) {
        const st = q(`r${n}-m${m}-state`);
        cells[m] = st ? { state: st.getAttribute("data-state") } : { cog: q(`r${n}-m${m}-cog`)?.textContent, proc: q(`r${n}-m${m}-proc`)?.textContent, score: q(`r${n}-m${m}-score`)?.textContent.trim(), hints: q(`r${n}-m${m}-hints`)?.textContent.trim() };
      }
      const chips = [...tr.querySelectorAll('[data-testid="codes"] .tag3')].map((c) => c.textContent);
      out.push({ n, pre: q(`r${n}-pre`)?.textContent, post: q(`r${n}-post`)?.textContent, cells, codes: chips, text: tr.textContent });
    }
    return out;
  });

const readBars = (page) =>
  page.evaluate(() =>
    ["calculation", "equipment", "procedural"].map((d) => {
      const col = document.querySelector(`[data-testid="domain-${d}"]`);
      return {
        domain: d,
bars: [...col.querySelectorAll('[data-testid="err-bar"]')].map((b) => ({ code: b.getAttribute("data-code"), row: b.getAttribute("data-row"), mission: Number(b.getAttribute("data-mission")), wrong: Number(b.getAttribute("data-wrong")), hinted: Number(b.getAttribute("data-hinted")), own: Number(b.getAttribute("data-own")), label: b.textContent })),
        adviceCode: col.querySelector(`[data-testid="advice-${d}"]`)?.getAttribute("data-code"),
        adviceText: col.querySelector(`[data-testid="advice-${d}"] p`)?.textContent,
        adviceCount: col.querySelector(`[data-testid="advice-count-${d}"]`)?.textContent,
      };
    }),
  );

const noHScroll = (page) => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight }));

// ═════════════════════════════════════════════════════════════
console.log(`dev3-results: ${BASE}  viewport ${W}×${H}`);
const browser = await launch();
const tmp = mkdtempSync(path.join(tmpdir(), "dev3-results-"));
let ctx;
try {
  ctx = await newContext(browser, W, H);
  const login = await ctx.request.post(`${BASE}/api/teacher/login`, { data: { code: CODE } });
  assert.ok(login.ok(), `ล็อกอินครูไม่สำเร็จ (${login.status()}) — ตั้ง TEACHER_CODE ให้ตรงกับเซิร์ฟเวอร์`);

  // ── ห้องว่าง + สถานะที่ยังไม่มีข้อมูล ──
  const dev = await Dev.open(ctx);
  await dev.reset();
  const emptyPin = await dev.createRoom("ม.4/2");
  const emptyRid = await roomIdByPin(dev.page, emptyPin);
  const res = await ctx.newPage();
  await res.setViewportSize({ width: W, height: H });

  await step("ห้องใหม่ที่ยังไม่มีผล: ขึ้น 'ยังไม่มีผลให้สรุป' + ปุ่มไปแผงควบคุม + ปุ่ม Export ยังอยู่", async () => {
    await res.goto(`${BASE}/teacher/results?room=${emptyRid}`);
    await res.waitForSelector('[data-testid="empty"]', { timeout: 30000 });
    assert.match(await res.textContent('[data-testid="empty"]'), /ยังไม่มีผลให้สรุป/);
    assert.equal(await res.locator('[data-testid="empty"] a[href*="/teacher/control?room="]').count(), 1);
    assert.equal(await res.locator('[data-testid="export-open"]').count(), 1);
    assert.match(await res.textContent('[data-testid="room-chip"]'), /ห้อง ม\.4\/2 · PIN \d{3} \d{3}/);
    await shot(res, "teacher-03-dashboard-6");
    await res.click('[data-id="scores"]');
    assert.match(await res.textContent('[data-testid="empty"]'), /ยังไม่มีผู้เล่นในห้อง/);
  });

  // ── สร้างข้อมูลหลายผู้เล่น ──
  const pin = emptyPin;
  const rid = emptyRid;
  await dev.addBots(38);
  await dev.next(); // สอบก่อน
  await dev.botsExam();
  for (const m of MISSIONS) {
    await dev.next(); // ด่าน m (เปิดด่านถัดไปจะปิดด่านเดิมให้)
    await dev.botsFinish(m);
  }
  await dev.next(); // สอบหลัง
  await dev.botsExam();
  await dev.next(); // จบเกม
  await injectSpecials(dev.page, rid);
  const db = await readDb(dev.page);
  const playerNos = Object.values(db.players).filter((p) => p.roomId === rid).map((p) => p.studentNumber).sort((a, b) => a - b);
  const attemptCount = Object.values(db.attempts).filter((a) => a.roomId === rid).length;
  console.log(`  ข้อมูล: ผู้เล่น ${playerNos.length} คน, ครั้งที่ทำ ${attemptCount} ครั้ง (PIN ${pin})`);
  assert.equal(playerNos.length, 41);

  // ── เปิดหน้า ──
  await res.goto(`${BASE}/teacher/results?room=${rid}`);
  await res.waitForSelector('[data-testid="domain-calculation"]', { timeout: 30000 });
  const docsAdvice = parseAdvice();

  await step("เอกสารจริง: addendum 8 รหัส + SCORING ข้อ 6 ครบ 16 รหัส (รวม 24 รหัส)", async () => {
    assert.equal(docsAdvice.addendum.size, 8, `addendum ${[...docsAdvice.addendum.keys()]}`);
    assert.equal(docsAdvice.scoring.size, 16, `scoring ${[...docsAdvice.scoring.keys()]}`);
  });

  await step("หัวหน้า: ห้อง/PIN, เมนู แผงควบคุม + ผลวิจัย (aria-current), จอโปรเจกเตอร์, ออกจากระบบ", async () => {
    assert.match(await res.textContent('[data-testid="room-chip"]'), new RegExp(`ห้อง ม\\.4/2 · PIN ${pin.slice(0, 3)} ${pin.slice(3)}`));
    assert.equal(await res.locator('nav a[aria-current="page"]').textContent(), "ผลวิจัย");
    assert.equal(await res.locator('nav a[href*="/teacher/control?room="]').count(), 1);
    assert.equal(await res.locator('a[href*="/projector?room="]').count(), 1);
    assert.equal(await res.locator("button", { hasText: "ออกจากระบบ" }).count(), 1);
  });

  await step("ตัวเลขสรุป 4 ช่อง: 41 คน, สอบก่อน/หลัง, ด่านที่คะแนนด่านเฉลี่ยต่ำสุด, คำใบ้ที่เปิด (ข้อ · คน จาก 41)", async () => {
    assert.match(await res.textContent('[data-testid="kpi-players"]'), /41\s*คน · ทำครบ 4 ด่าน \d+/);
    assert.match(await res.textContent('[data-testid="kpi-exam"]'), /\d\.\d \/ \d+\.\d\s*จาก 10 \(หลัง 38 คน\)/);
    assert.match(await res.textContent('[data-testid="kpi-lowest"]'), /ด่าน [1-4]\s*เฉลี่ย \d+(\.\d)? จาก 100/);
    assert.match(await res.textContent('[data-testid="kpi-lowest"]'), /คะแนนด่านเฉลี่ยต่ำสุด \(ครั้งแรก\)/);
    assert.match(await res.textContent('[data-testid="kpi-hints"]'), /คำใบ้ที่เปิด ครั้งแรกทุกด่าน\s*0\s*ข้อ · 0 คน จาก 41/); // ผู้เล่นจำลองไม่เปิดคำใบ้
    assert.equal(await res.locator('[data-testid="kpi-attempts"]').count(), 0, "ช่องจำนวนครั้งที่ทำถูกแทนด้วยคำใบ้ที่เปิด (จำนวนครั้งยังอยู่ใน Excel)");
  });

  const barsBy = {}; // scope → bars (เทียบกับ xlsx ภายหลัง)
  for (const scope of ["all", 1, 2, 3, 4]) {
    await step(`สรุป 3 ด้าน (${scope === "all" ? "ทุกด่านรวม" : `ด่าน ${scope}`}): 3 คอลัมน์ ≤ 3 แท่ง/ด้าน มีกล่องคำแนะนำจากรหัสอันดับ 1 ตรงเอกสาร`, async () => {
      await res.click(`[data-testid="seg-scope"] [data-id="${scope}"]`);
      await res.waitForFunction((s) => document.querySelector(`[data-testid="seg-scope"] [aria-pressed="true"]`)?.getAttribute("data-id") === String(s), scope);
      const cols = await readBars(res);
      barsBy[scope] = cols;
      assert.deepEqual(cols.map((c) => c.domain), ["calculation", "equipment", "procedural"]);
      let anyBars = false;
      for (const c of cols) {
        assert.ok(c.bars.length <= 3, `${c.domain} มี ${c.bars.length} แท่ง`);
        for (let i = 1; i < c.bars.length; i++) assert.ok(c.bars[i - 1].wrong + c.bars[i - 1].hinted >= c.bars[i].wrong + c.bars[i].hinted, "เรียงตาม ผิด + ใช้คำใบ้ มาก→น้อย");
        for (const b of c.bars) {
          assert.equal(domainOfCode(b.code), c.domain, `${b.code} อยู่ผิดด้าน`);
          assert.ok(b.wrong + b.hinted > 0, "แท่งที่แสดงต้องมีคนผิดหรือใช้คำใบ้");
          assert.equal(b.hinted, 0, "ผู้เล่นจำลองไม่เปิดคำใบ้ → กลุ่ม ทำถูกหลังใช้คำใบ้ = 0");
          if (scope !== "all") assert.equal(b.mission, scope);
          assert.match(b.label, /ทำผิด/);
          assert.match(b.label, /ทำถูกหลังใช้คำใบ้/);
          assert.match(b.label, /ทำถูกเอง/);
        }
        if (c.bars.length) {
          anyBars = true;
          const want0 = docsAdvice.scoring.get(c.bars[0].code) ?? docsAdvice.addendum.get(c.bars[0].code);
          if (want0) {
            assert.equal(c.adviceCode, c.bars[0].code, "คำแนะนำมาจากรหัสหลักของข้ออันดับ 1");
            assert.equal(c.adviceText, want0, `คำแนะนำของ ${c.adviceCode} ไม่ตรงเอกสาร`);
            assert.ok(c.adviceCount.includes(`${c.bars[0].wrong + c.bars[0].hinted}`), c.adviceCount);
            assert.ok(c.adviceCount.includes(`ผิด ${c.bars[0].wrong} + ใช้คำใบ้ ${c.bars[0].hinted}`), c.adviceCount);
          } else if (c.adviceCode) {
            const w = docsAdvice.scoring.get(c.adviceCode) ?? docsAdvice.addendum.get(c.adviceCode);
            assert.equal(c.adviceText, w, `คำแนะนำสำรองของ ${c.adviceCode} ไม่ตรงเอกสาร`);
          }
        }
      }
      assert.ok(anyBars, "ต้องมีข้อที่ผิดอย่างน้อยหนึ่งด้าน");
      const foot = await res.textContent('[data-testid="err-foot"]');
      assert.match(foot, /ฐาน \d+ คน/);
      assert.match(foot, /ข้อที่ผู้เล่นเปิดคำใบ้แล้วยังผิด นับเป็น ทำผิด/);
      if (scope === "all") assert.match(foot, /ทุกด่านรวม แสดงแยกเป็นด่าน/);
      const s = await noHScroll(res);
      assert.ok(s.sw <= s.cw, `มีสกรอลล์แนวนอน ${s.sw} > ${s.cw}`);
      assert.ok(s.sh <= s.ch, `หน้ายาวเกินจอ ${s.sh} > ${s.ch}`);
      await shot(res, `teacher-03-dashboard-${SHOT_NAME[scope]}`);
    });
  }
  await res.click('[data-testid="seg-scope"] [data-id="all"]');

  await step("คำแนะนำของรหัสที่เป็นรหัสหลักของข้อให้คะแนน (จาก 24 รหัสในเอกสาร) แสดงตรงเอกสารเมื่อข้อนั้นเป็นอันดับ 1 ของด้าน + นับรวมผิดกับใช้คำใบ้", async () => {
    const codes = [...docsAdvice.addendum.keys(), ...docsAdvice.scoring.keys()];
    assert.equal(new Set(codes).size, 24);
    const defs = readScoreDefs();
    assert.equal(defs.length, 33, `ตารางข้อให้คะแนนต้องมี 33 ข้อ (อ่านได้ ${defs.length})`);
    // รหัสที่เป็นรหัสหลัก (codes[0]) ของข้ออย่างน้อยหนึ่งข้อ = ขึ้นเป็นอันดับ 1 ของด้านได้ (รหัสย่อยไม่ขึ้นเป็นป้ายแท่นแล้ว ตาม Q3 ก)
    const reachable = codes.filter((c) => defs.some((d) => d.codes[0] === c));
    assert.ok(reachable.length >= 12, `รหัสที่เป็นรหัสหลักของข้อต้องมีอย่างน้อย 12 จาก 24 (ได้ ${reachable.length})`);
    await injectCodeRooms(dev.page, rid, reachable, defs);
    for (const code of reachable) {
      await res.goto(`${BASE}/teacher/results?room=adv-${code}`);
      await res.waitForSelector(`[data-testid="advice-${domainOfCode(code)}"][data-code="${code}"]`, { timeout: 20000 });
      const got = await res.textContent(`[data-testid="advice-${domainOfCode(code)}"] p`);
      const want = docsAdvice.addendum.get(code) ?? docsAdvice.scoring.get(code);
      assert.equal(got, want, `${code}`);
      const title = await res.textContent(`[data-testid="advice-${domainOfCode(code)}"] .t`);
      assert.match(title, new RegExp(`คำแนะนำสอนซ่อมเสริม จาก ${code}$`));
      assert.match(await res.textContent(`[data-testid="advice-count-${domainOfCode(code)}"]`), /นับรวมผิดกับใช้คำใบ้\s*3\s*จาก 3 คน \(ผิด 3 \+ ใช้คำใบ้ 0\)/);
    }
    console.log(`      ตรวจแล้ว ${reachable.length} รหัสที่เป็นรหัสหลักของข้อ (อีก ${codes.length - reachable.length} รหัสเป็นรหัสย่อย ครอบคลุมด้วย model.test.ts ADDENDUM_CODES/adviceTextFor)`);
  });

  await res.goto(`${BASE}/teacher/results?room=${rid}`);
  await res.waitForSelector('[data-testid="domain-calculation"]', { timeout: 30000 });

  // ── ตารางรายบุคคล ──
  await res.click('[data-id="scores"]');
  await res.waitForSelector('[data-testid="score-row"]');
  const tables = {};
  for (const view of ["first", "best"]) {
    await step(`ตารางรายบุคคล (${view === "first" ? "ครั้งแรก" : "ครั้งดีสุด"}): 41 แถวตามเลขที่ ไม่มีชื่อ ตรงข้อมูลดิบ ค่าว่าง≠ไม่เสร็จ`, async () => {
      await res.click(`[data-testid="seg-attempt"] [data-id="${view}"]`);
      await res.waitForFunction((v) => document.querySelector(`[data-testid="seg-attempt"] [aria-pressed="true"]`)?.getAttribute("data-id") === v, view);
      const rows = await readTable(res);
      tables[view] = rows;
      assert.equal(rows.length, playerNos.length, "จำนวนแถว = จำนวนผู้เล่น");
      assert.deepEqual(rows.map((r) => r.n), playerNos, "เรียงตามเลขที่");
      const want = expectedCells(await readDb(dev.page), rid, view);
      for (const [i, w] of want.entries()) {
        const got = rows[i];
        assert.equal(got.n, w.n);
        for (const m of MISSIONS) {
          if (w.cells[m].state) assert.deepEqual(got.cells[m], { state: w.cells[m].state }, `เลขที่ ${w.n} ด่าน ${m}`);
          else assert.deepEqual(got.cells[m], { cog: w.cells[m].cog, proc: w.cells[m].proc, score: w.cells[m].score, hints: w.cells[m].hints }, `เลขที่ ${w.n} ด่าน ${m}`);
        }
      }
      // ไม่มีชื่อ: ทุกเซลล์เป็นตัวเลข/ป้ายสถานะ/รหัสเท่านั้น
      for (const r of rows) {
        assert.match(r.text, /^[\d\s–.+/A-Zก-๙-]*$/u);
        for (const c of r.codes) assert.match(c, /^([CEP]-[A-Z0-9-]+|\+\d+)$/);
        for (const t of [r.pre, r.post]) assert.match(t, /^(\d+|–)$/);
      }
      assert.equal(await res.locator('input[type="text"], input:not([type])').count(), 0);
      // เลขที่พิเศษ
      const by = Object.fromEntries(rows.map((r) => [r.n, r]));
      assert.deepEqual(by[5].cells[1], { state: "blank" });
      assert.deepEqual(by[5].cells[2], { state: "blank" });
      assert.deepEqual(by[6].cells[2], { state: "incomplete" });
      assert.equal(by[7].post, "–");
      assert.match(by[7].pre, /^\d+$/);
      if (view === "first") assert.deepEqual(by[7].cells[2], { cog: "40", proc: "50", score: "45", hints: "0" });
      else assert.deepEqual(by[7].cells[2], { cog: "100", proc: "100", score: "100", hints: "0" });
      // ตารางเลื่อนภายในกรอบ ไม่เลื่อนทั้งหน้า
      const sc = await res.evaluate(() => {
        const el = document.querySelector(".tbscroll");
        return { inner: el.scrollHeight > el.clientHeight, w: el.scrollWidth <= el.clientWidth + 1 };
      });
      assert.ok(sc.inner, "41 แถวต้องเลื่อนในกรอบ");
      const s = await noHScroll(res);
      assert.ok(s.sw <= s.cw && s.sh <= s.ch, `เลื่อนทั้งหน้า ${JSON.stringify(s)}`);
      await shot(res, `teacher-03-dashboard-${view === "first" ? "4" : "5"}`);
    });
  }
  await step("ฉลากเชิงความหมาย: ป้าย 'ไม่เสร็จ' และข้อความ 'ค่าว่าง' ไม่ปนกัน + คำอธิบายใต้ตาราง", async () => {
    const t = await res.textContent('[data-testid="scores"]');
    assert.match(t, /ไม่เสร็จ = เริ่มแล้วไม่ได้ผลก่อนปิดด่าน · ค่าว่าง = ไม่ได้ทำ/);
    assert.equal(await res.locator('[data-testid="r6-m2-state"] .pill.warn').textContent(), "ไม่เสร็จ");
    assert.equal((await res.textContent('[data-testid="r5-m1-state"]')).trim(), "ค่าว่าง");
    assert.equal(await res.locator('[data-testid="r5-m1-state"] .pill').count(), 0);
  });

  // ── ส่งออก Excel ──
  await res.click('[data-id="errors"]');
  await res.waitForSelector('[data-testid="domain-calculation"]');
  await step("ปุ่ม Export Excel → หน้าต่างบอก 4 แผ่น ไม่มีสกรอลล์แนวนอน", async () => {
    await res.click('[data-testid="export-open"]');
    await res.waitForSelector('[data-testid="export-dialog"]');
    const t = await res.textContent('[data-testid="export-dialog"]');
    for (const s of ["รายบุคคล", "ทุกครั้งที่ทำ", "ข้อสอบ", "สรุปข้อผิดพลาด", "ไม่มีชื่อนักเรียน", "ดาวน์โหลด .xlsx", "Cognitive Procedural ก่อนหัก, คะแนนด่าน, จำนวนข้อที่เปิดคำใบ้", "พร้อมระดับคำใบ้รายข้อ", "แยก 3 กลุ่ม ทำถูกเอง / ทำถูกหลังใช้คำใบ้ / ทำผิด"]) assert.ok(t.includes(s), s);
    const s = await noHScroll(res);
    assert.ok(s.sw <= s.cw);
    await shot(res, "teacher-03-dashboard-7");
  });

  let xlsxPath = "";
  let suggested = "";
  await step("กดดาวน์โหลด → ได้ไฟล์ .xlsx จริง ชื่อไฟล์เดียวกับที่แสดงบนข้อความยืนยัน (4 แผ่น, 41 คน)", async () => {
    const [dl] = await Promise.all([res.waitForEvent("download", { timeout: 20000 }), res.click('[data-testid="export-download"]')]);
    suggested = dl.suggestedFilename();
    assert.match(suggested, /^chemcraft-.+-\d{8}\.xlsx$/);
    xlsxPath = path.join(tmp, suggested);
    await dl.saveAs(xlsxPath);
    await res.waitForSelector('[data-testid="export-toast"]');
    assert.equal(await res.textContent('[data-testid="export-filename"]'), suggested);
    assert.match(await res.textContent('[data-testid="export-toast"]'), /ส่งออกแล้ว.*4 แผ่น, 41 คน/);
    assert.equal(await res.locator('[data-testid="export-dialog"]').count(), 0, "หน้าต่างปิดหลังดาวน์โหลด");
    await shot(res, "teacher-03-dashboard-8");
  });

  await step("อ่านไฟล์กลับด้วย xlsx: 4 แผ่นชื่อตามเอกสาร, เลขที่ตรงกับตารางบนหน้า, คะแนนครั้งแรก/ดีสุดตรง, ค่าว่างเป็นช่องว่าง", async () => {
    const wb = XLSX.readFile(xlsxPath);
    assert.deepEqual(wb.SheetNames, ["รายบุคคล", "ทุกครั้งที่ทำ", "ข้อสอบ", "สรุปข้อผิดพลาด"]);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets["รายบุคคล"], { defval: null });
    assert.equal(rows.length, 41);
    assert.deepEqual(rows.map((r) => r["เลขที่"]), tables.first.map((r) => r.n), "เลขที่ตรงกับตารางบนหน้า");
    assert.ok(!Object.keys(rows[0]).some((k) => /ชื่อ/.test(k)), "ไม่มีคอลัมน์ชื่อ");
    for (const view of ["first", "best"]) {
      const word = view === "first" ? "ครั้งแรก" : "ครั้งดีสุด";
      for (const [i, t] of tables[view].entries()) {
        const x = rows[i];
        assert.equal(x["เลขที่"], t.n);
        for (const m of MISSIONS) {
          const cog = x[`ด่าน ${m} Cognitive ${word}`];
          const proc = x[`ด่าน ${m} Procedural ${word}`];
          const c = t.cells[m];
          if (c.state) assert.ok(cog === null && proc === null, `เลขที่ ${t.n} ด่าน ${m} (${word}) ต้องเป็นช่องว่าง`);
          else {
            assert.deepEqual([fmtScore(cog), fmtScore(proc)], [c.cog, c.proc], `เลขที่ ${t.n} ด่าน ${m} ${word}`);
            // คะแนนด่านและจำนวนข้อที่เปิดคำใบ้ใน Excel = ตัวเลขบนหน้า (หน้าแสดงทศนิยม 1 ตำแหน่งเมื่อมีเศษ)
            assert.equal(fmtStage(x[`ด่าน ${m} คะแนนด่าน${word}`]), c.score, `เลขที่ ${t.n} ด่าน ${m} คะแนนด่าน ${word}`);
            assert.equal(String(x[`ด่าน ${m} จำนวนข้อที่เปิดคำใบ้${word}`]), c.hints, `เลขที่ ${t.n} ด่าน ${m} คำใบ้ ${word}`);
          }
          // สถานะใน Excel สอดคล้องกับป้ายบนหน้า (เฉพาะมุมมองครั้งแรก)
          if (view === "first" && c.state === "blank") assert.equal(x[`ด่าน ${m} สถานะ`], "ไม่ได้ทำ");
          if (view === "first" && c.state === "incomplete") assert.equal(x[`ด่าน ${m} สถานะ`], "ไม่เสร็จ");
        }
        const pre = t.pre === "–" ? null : Number(t.pre);
        const post = t.post === "–" ? null : Number(t.post);
        assert.equal(x["คะแนนสอบก่อน"], pre, `เลขที่ ${t.n} สอบก่อน`);
        assert.equal(x["คะแนนสอบหลัง"], post, `เลขที่ ${t.n} สอบหลัง`);
      }
    }
    const attempts = XLSX.utils.sheet_to_json(wb.Sheets["ทุกครั้งที่ทำ"], { defval: null });
    assert.equal(attempts.length, attemptCount, "แผ่นทุกครั้งที่ทำ = ครั้งที่ทำทั้งหมดในห้อง");
    const exam = XLSX.utils.sheet_to_json(wb.Sheets["ข้อสอบ"], { defval: null });
    assert.equal(exam.length, 41);
    assert.equal(Object.keys(exam[0]).length, 21, "เลขที่ + 10 ข้อก่อน + 10 ข้อหลัง");
    const errs = XLSX.utils.sheet_to_json(wb.Sheets["สรุปข้อผิดพลาด"], { defval: null });
    assert.ok(errs.length > 0);
    // 3 กลุ่มของแท่งบนหน้า (รายด่าน) = คอลัมน์ ทำผิด/ทำถูกหลังใช้คำใบ้/ทำถูกเอง ของแผ่นสรุปข้อผิดพลาด (แถวของรหัสหลักของข้อนั้น)
    assert.ok(errs[0]["ข้อให้คะแนน"] !== undefined && "ทำถูกเอง" in errs[0] && "ทำถูกหลังใช้คำใบ้" in errs[0] && "ทำผิด" in errs[0], "แผ่นสรุปข้อผิดพลาดต้องมีคอลัมน์ 3 กลุ่ม");
    let compared = 0;
    for (const m of MISSIONS) {
      for (const col of barsBy[m]) {
        for (const b of col.bars) {
          const row = errs.find((e) => e["ด่าน"] === m && e["รหัส"] === b.code);
          assert.ok(row, `ไม่พบ ${b.code} ด่าน ${m} ในแผ่นสรุปข้อผิดพลาด`);
          assert.deepEqual([row["ทำผิด"], row["ทำถูกหลังใช้คำใบ้"], row["ทำถูกเอง"]], [b.wrong, b.hinted, b.own], `${b.code} ด่าน ${m}`);
          compared += 1;
        }
      }
    }
    assert.ok(compared >= 4, `เทียบแท่งกับ Excel ได้ ${compared} แท่ง`);
    const att = XLSX.utils.sheet_to_json(wb.Sheets["ทุกครั้งที่ทำ"], { defval: null });
    for (const col of ["คะแนนด่าน", "จำนวนข้อที่เปิดคำใบ้", "ระดับคำใบ้รายข้อ"]) assert.ok(col in att[0], `แผ่นทุกครั้งที่ทำต้องมีคอลัมน์ ${col}`);
    console.log(`      ${suggested}: ${wb.SheetNames.length} แผ่น, รายบุคคล ${rows.length} แถว, ทุกครั้งที่ทำ ${attempts.length} แถว, สรุปข้อผิดพลาด ${errs.length} แถว`);
  });

  await step("ทดสอบ Esc ปิดหน้าต่าง Export และยกเลิก", async () => {
    await res.click('[data-testid="export-open"]');
    await res.waitForSelector('[data-testid="export-dialog"]');
    await res.keyboard.press("Escape");
    await res.waitForSelector('[data-testid="export-dialog"]', { state: "detached" });
    await res.click('[data-testid="export-open"]');
    await res.click('[data-testid="export-dialog"] >> text=ยกเลิก');
    await res.waitForSelector('[data-testid="export-dialog"]', { state: "detached" });
  });

  // ── อัปเดตสดเมื่อข้อมูลเปลี่ยน + สถานะ "กำลังทำ" ──
  await step("ข้อมูลเปลี่ยน (ปิดด่านทันที) หน้าตารางอัปเดตเอง: 'กำลังทำ' → 'ไม่เสร็จ'", async () => {
    const ctxLive = await newContext(browser, W, H);
    assert.ok((await ctxLive.request.post(`${BASE}/api/teacher/login`, { data: { code: CODE } })).ok());
    const live = await Dev.open(ctxLive);
    const livePin = await live.createRoom("ม.4/3");
    const liveRid = await roomIdByPin(live.page, livePin);
    await live.addBots(2);
    await live.next(); // สอบก่อน
    await live.next(); // ด่าน 1
    await live.botsFinish(1);
    // ผู้เล่นเลขที่ 3 เริ่มด่าน 1 แล้วยังไม่จบ (ครั้งที่ค้าง)
    await live.page.evaluate(
      ({ rid }) => {
        const db = window.__chemcraftMock.mockInternals.readDb();
        const room = db.rooms[rid];
        const t = structuredClone(Object.values(db.attempts).find((a) => a.roomId === rid && a.player.studentNumber === 21));
        t.id = `${rid}|inj|3|1|1`;
        t.player = { ...t.player, studentNumber: 3 };
        Object.assign(t, { status: "incomplete", result: null, durationSec: null, endedAtMs: null, inProgress: true });
        db.attempts[t.id] = t;
        db.players[`${rid}|3`] = { roomId: rid, classroom: room.classroom, studentNumber: 3, token: "inj-3", joinedPhase: "lobby", joinedAtMs: Date.now(), bot: true };
        window.__chemcraftMock.mockInternals.writeDb(db);
      },
      { k: DB_KEY, rid: liveRid },
    );
    const lp = await ctxLive.newPage();
    await lp.goto(`${BASE}/teacher/results?room=${liveRid}`);
    await lp.waitForSelector('[data-testid="domain-calculation"]', { timeout: 30000 });
    await lp.click('[data-id="scores"]');
    await lp.waitForSelector('[data-testid="r3-m1-state"]');
    assert.equal(await lp.getAttribute('[data-testid="r3-m1-state"]', "data-state"), "working");
    assert.equal((await lp.textContent('[data-testid="r3-m1-state"]')).trim(), "กำลังทำ");
    // ด่านที่ยังไม่มีใครส่งผล: ไม่แสดงกราฟเปล่า ๆ
    await lp.click('[data-id="errors"]');
    await lp.click('[data-testid="seg-scope"] [data-id="3"]');
    await lp.waitForSelector('[data-testid="scope-empty"]');
    assert.match(await lp.textContent('[data-testid="scope-empty"]'), /ด่าน 3 ยังไม่มีผลให้สรุป/);
    await lp.click('[data-id="scores"]');
    await lp.waitForSelector('[data-testid="r3-m1-state"]');
    await live.closeNow();
    await lp.waitForFunction(() => document.querySelector('[data-testid="r3-m1-state"]')?.getAttribute("data-state") === "incomplete", null, { timeout: 15000 });
    assert.equal((await lp.textContent('[data-testid="r3-m1-state"]')).trim(), "ไม่เสร็จ");
    await ctxLive.close();
  });

  // ── เน็ตหลุดระหว่างดู + ขนาดหน้าต่างอื่น ──
  await step("เน็ตหลุดระหว่างดู: ขึ้นแถบ 'ขาดการเชื่อมต่อ' ตัวเลขเดิมยังอยู่ แล้วหายเองเมื่อกลับมา", async () => {
    await res.route("**/api/teacher/op", (r) => r.abort());
    await res.waitForSelector(".offl", { timeout: 20000 });
    assert.equal(await res.locator('[data-testid="kpis"]').count(), 1, "ตัวเลขเดิมต้องยังแสดง");
    await shot(res, "teacher-03-dashboard-offline");
    await res.unroute("**/api/teacher/op");
    await res.waitForSelector(".offl", { state: "detached", timeout: 20000 });
  });

  for (const [w, h] of [
    [1280, 720],
    [1920, 1080],
    [1024, 768],
  ]) {
    await step(`หน้าต่าง ${w}×${h}: ไม่มีสกรอลล์แนวนอนของหน้า ทั้งสรุปข้อผิดพลาดและตารางรายบุคคล`, async () => {
      await res.setViewportSize({ width: w, height: h });
      await res.click('[data-id="errors"]');
      await res.waitForSelector('[data-testid="domain-calculation"]');
      let s = await noHScroll(res);
      assert.ok(s.sw <= s.cw, `สรุป ${JSON.stringify(s)}`);
      await shot(res, `teacher-03-dashboard-1-${w}x${h}`);
      await res.click('[data-id="scores"]');
      await res.waitForSelector('[data-testid="score-row"]');
      s = await noHScroll(res);
      assert.ok(s.sw <= s.cw, `ตาราง ${JSON.stringify(s)}`);
      await shot(res, `teacher-03-dashboard-4-${w}x${h}`);
    });
  }
  await res.setViewportSize({ width: W, height: H });

  // ── สิทธิ์และเส้นทางผิดปกติ ──
  await step("ไม่มีห้อง/ห้องไม่พบ: แสดงข้อความและลิงก์กลับหน้าครู", async () => {
    await res.goto(`${BASE}/teacher/results`);
    await res.waitForSelector('[data-testid="empty"]', { timeout: 20000 });
    assert.match(await res.textContent('[data-testid="empty"]'), /ไม่ได้ระบุห้องเกม/);
    await res.goto(`${BASE}/teacher/results?room=ไม่มีห้องนี้`);
    await res.waitForFunction(() => /ไม่พบห้องเกมนี้/.test(document.body.textContent ?? ""), null, { timeout: 20000 });
  });

  await step("ไม่มีคุกกี้ครู → พาไปหน้า /teacher (ไม่เห็นข้อมูลห้อง)", async () => {
    const ctx2 = await newContext(browser, W, H);
    const p = await ctx2.newPage();
    await p.goto(`${BASE}/teacher/results?room=${rid}`);
    await p.waitForURL(/\/teacher$/, { timeout: 20000 });
    assert.equal(await p.locator('[data-testid="kpis"]').count(), 0);
    await ctx2.close();
  });

  await step("ออกจากระบบ → กลับ /teacher แล้วเปิดหน้าผลวิจัยซ้ำไม่ได้", async () => {
    const ctx3 = await newContext(browser, W, H);
    assert.ok((await ctx3.request.post(`${BASE}/api/teacher/login`, { data: { code: CODE } })).ok());
    const p = await ctx3.newPage();
    await p.goto(`${BASE}/teacher/results?room=${rid}`);
    // ข้อมูล mock อยู่ใน localStorage ของ context เดียวกันเท่านั้น (context ใหม่ไม่เห็นห้อง) จึงตรวจแค่การออกจากระบบ
    await p.waitForSelector("button:has-text('ออกจากระบบ')", { timeout: 30000 });
    await p.click("button:has-text('ออกจากระบบ')");
    await p.waitForURL(/\/teacher$/, { timeout: 20000 });
    await p.goto(`${BASE}/teacher/results?room=${rid}`);
    await p.waitForURL(/\/teacher$/, { timeout: 20000 });
    await ctx3.close();
  });
} catch (e) {
  console.log(`  ✗ สคริปต์ล้มเหลวก่อนจบ: ${e?.stack ?? e}`);
  process.exitCode = 1;
} finally {
  await ctx?.close().catch(() => undefined);
  await browser.close();
}
const f = failures();
console.log(f ? `\nล้มเหลว ${f} ขั้น` : "\nผ่านทุกขั้น");
if (f) process.exitCode = 1;
