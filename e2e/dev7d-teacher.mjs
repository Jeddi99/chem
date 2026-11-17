/**
 * e2e หน้าครู /teacher/results ตามสัญญา Dev 7d (แท่ง 3 กลุ่มต่อข้อ, คำนับรวมผิด+ใช้คำใบ้, ตารางคะแนนด่านหลังหักคำใบ้,
 * ป้ายทำถูกหลังใช้คำใบ้, KPI คำใบ้, จอโปรเจกเตอร์แท่นรางวัลเลขที่ล้วน, Excel คอลัมน์ใหม่) — Chrome จริง 1366×768
 * ต้องรัน dev server ค้างไว้: TEACHER_CODE=chem-demo-2026 npm run dev -- -p 3100 (โหมด mock)
 *   TEACHER_CODE=chem-demo-2026 node e2e/dev7d-teacher.mjs    ตัวแปร: BASE_URL, TEACHER_CODE, SHOTS_DIR (ค่าเริ่มต้น evidence/dev7d)
 *
 * สถานการณ์: ห้อง ม.4/2 + ผู้เล่นจำลอง 10 คน (เลขที่ 21-30) เล่นครบ 4 ด่านจริงผ่านหน้า /dev แล้ว "แทรก" ข้อมูลลงที่เก็บ mock ของเบราว์เซอร์
 * (db.attempts + db.hints รูปแบบเดียวกับที่ saveAttempt/openHint เขียน) ให้ด่าน 2 ของทั้ง 10 คนควบคุมได้ทุกข้อ:
 *   idx0 (เลขที่ 21) ทำถูกหมด แต่เปิดคำใบ้ P-RINSE-B ระดับ 3 + ข้อละลาย ระดับ 2 (+ ด่าน 3 ข้ออุปกรณ์ ระดับ 1)  → กลุ่ม "ถูกหลังใช้คำใบ้" คะแนนด่าน 2 = (100+91)/2 = 95.5
 *   idx1 (22)         ครั้งแรก: ชะบีกเกอร์ระดับ 2 + ขวดระดับ 3 ถูก แต่ข้อกรวยผิด → 88.2; ครั้งที่ 2 ถูกหมด (เปิดเพิ่ม one-shot ระดับ 2) → 91.7 (ครั้งดีสุด)
 *   idx2 (23)         ชะบีกเกอร์ระดับ 1 + ชะแท่งแก้วระดับ 1 → (100+97)/2 = 98.5
 *   idx3,4 (24,25)    ชะบีกเกอร์ผิด ได้ 0 ไม่เปิดคำใบ้ → 94
 *   idx5 (26)         ชะบีกเกอร์ผิดแต่เปิดคำใบ้ระดับ 2 แล้ว (ยังผิด = ทำผิด ไม่มีอะไรให้หัก) → 94
 *   idx6-9 (27-30)    ถูกเอง ยกเว้นข้ออื่นข้อเดียว (ชั่งได้ครึ่ง 95 / คำตอบผิด 85 / แฟกเตอร์ผิด 75 / ถูกหมด 100)
 * ค่าที่คาดทั้งหมดคำนวณในสคริปต์นี้จากข้อมูลดิบ (db.attempts + db.hints + ตัวคูณ 0.85/0.70/0.50 เขียนตรง ๆ) ไม่เรียกโค้ดของแอป
 * ตรวจ: (1) แท่งด่าน 2 + ผลรวม 3 กลุ่ม = ฐาน  (2) บรรทัดนับรวมผิดกับใช้คำใบ้  (3) คะแนนด่านและจำนวนข้อคำใบ้ในตาราง ครั้งแรก/ดีสุด
 * (4) ป้ายกรอบประ (data-hinted=1)  (5) KPI คำใบ้  (6) จอโปรเจกเตอร์แท่นรางวัลมีแต่เลขที่ (7) Excel อ่านกลับด้วยแพ็กเกจ xlsx
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE, Dev, failures, launch, newContext, step } from "./helpers.mjs";

const XLSX = createRequire(import.meta.url)("xlsx");
const CODE = process.env.TEACHER_CODE || "chem-demo-2026";
const W = 1366;
const H = 768;
const MISSIONS = [1, 2, 3, 4];
const OUT = process.env.SHOTS_DIR || fileURLToPath(new URL("../evidence/dev7d/", import.meta.url));
mkdirSync(OUT, { recursive: true });
const snap = async (page, name) => {
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
};

// ───────── เอกสารจริง/ตารางชื่อข้อ (อ่านจากไฟล์ ไม่ผ่านโค้ดของแอป) ─────────
const docs = (rel) => readFileSync(new URL(`../../docs/${rel}`, import.meta.url), "utf8");
function scoringAdvice() {
  const out = new Map();
  const sec6 = docs("SCORING.md").split("## 6.")[1].split("## 7.")[0];
  for (const line of sec6.split("\n")) {
    const m = /^\|\s*([CEP]-[A-Z0-9, -]+?)\s*\|\s*(Calculation|Equipment|Procedural)\s*\|\s*(.+?)\s*\|\s*$/.exec(line);
    if (m) for (const c of m[1].split(",").map((x) => x.trim())) out.set(c, m[3]);
  }
  return out;
}
const ADVICE = scoringAdvice();
const ROW_NAME = Object.fromEntries([...readFileSync(new URL("../src/core/score-row-names.ts", import.meta.url), "utf8").matchAll(/"(s\d\.\w+)":\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]));
assert.ok(ROW_NAME["s2.rinseBeaker"], "อ่านชื่อข้อจาก score-row-names.ts ไม่ได้");
/** รหัสหลัก (codes[0]) ของแต่ละข้อจากตาราง SCORE_TABLE (ค่าคงที่ของไฟล์ตั้งค่า ผ่าน tsx — ไม่ใช่ตัวคำนวณ) — ข้อที่ผ่านใน breakdown จริงมี codes = [] จึงอ่านจากครั้งที่ทำไม่ได้ */
function readRowCodes() {
  const code = "import {SCORE_TABLE} from './src/core/scoring-config'; console.log(JSON.stringify(Object.values(SCORE_TABLE).flat().map((d) => [d.id, d.codes[0]])))";
  const out = execFileSync("npx", ["tsx", "-e", code], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" });
  return Object.fromEntries(JSON.parse(out.trim().split("\n").pop()));
}
const ROW_CODE = readRowCodes();
assert.equal(Object.keys(ROW_CODE).length, 33, "ตาราง SCORE_TABLE ต้องมี 33 ข้อ");

// ───────── ตัวคูณคำใบ้ + คะแนนด่าน (คำนวณเองจากข้อมูลดิบ) ─────────
const MULT = { 1: 0.85, 2: 0.7, 3: 0.5 };
const r6 = (x) => Math.round(x * 1e6) / 1e6;
const fmtScore = (n) => String(Number.isInteger(n) ? n : Number(n.toFixed(1)));
/** คะแนนด่านบนจอ: ทศนิยม 1 ตำแหน่งเมื่อมีเศษ */
const fmtStage = (x) => {
  const r = Math.round((x + 1e-9) * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};
/** ระดับสูงสุดต่อข้อ ณ จบครั้งที่ upto (จากบันทึกการเปิดคำใบ้ db.hints เท่านั้น ไม่ใช้ hintLevels ที่ติดบนครั้งที่ทำ) */
function levelsOf(db, rid, n, mission, upto) {
  const out = {};
  for (const h of Object.values(db.hints ?? {})) {
    if (h.roomId !== rid || h.studentNumber !== n || h.mission !== mission || h.attemptNo > upto) continue;
    out[h.rowId] = Math.max(out[h.rowId] ?? 0, h.level);
  }
  return out;
}
function stageOf(att, levels) {
  let cog = 0;
  let proc = 0;
  for (const r of att.result.breakdown) {
    const v = r.awarded * (MULT[levels[r.id]] ?? 1);
    if (r.part === "cognitive") cog += v;
    else proc += v;
  }
  return r6((r6(cog) + r6(proc)) / 2);
}
const hintRows = (levels) => Object.values(levels).filter((l) => l > 0).length;
const rankable = (a) => a.status === "completed" && a.result && a.result.accuracyPct != null;

/** แยกครั้งที่ทำตามผู้เล่น/ด่านจากข้อมูลดิบ */
function listsOf(db, rid) {
  const by = new Map(); // `${n}|${m}` → attempts เรียงตามครั้ง
  for (const a of Object.values(db.attempts)) {
    if (a.roomId !== rid) continue;
    const k = `${a.player.studentNumber}|${a.mission}`;
    by.set(k, [...(by.get(k) ?? []), a]);
  }
  for (const v of by.values()) v.sort((a, b) => a.attemptNo - b.attemptNo);
  return by;
}
const playersOf = (db, rid) =>
  Object.values(db.players)
    .filter((p) => p.roomId === rid)
    .map((p) => p.studentNumber)
    .sort((a, b) => a - b);

/** ครั้งที่ที่แสดงในตาราง: ครั้งแรก = attemptNo น้อยสุด · ดีสุด = คะแนนด่านมาก → ความแม่นยำมาก → เวลาน้อย → ครั้งก่อน */
function pickAttempt(db, rid, list, view) {
  if (view === "first") return list[0] ?? null;
  const ok = list.filter(rankable).map((a) => ({ a, s: stageOf(a, levelsOf(db, rid, a.player.studentNumber, a.mission, a.attemptNo)) }));
  ok.sort((x, y) => y.s - x.s || y.a.result.accuracyPct - x.a.result.accuracyPct || (x.a.durationSec ?? 1e9) - (y.a.durationSec ?? 1e9) || x.a.attemptNo - y.a.attemptNo);
  return ok[0]?.a ?? null;
}

function expectedCells(db, rid, view) {
  const lists = listsOf(db, rid);
  return playersOf(db, rid).map((n) => {
    const cells = {};
    for (const m of MISSIONS) {
      const list = lists.get(`${n}|${m}`) ?? [];
      const pick = pickAttempt(db, rid, list, view);
      if (pick && pick.result) {
        const lv = levelsOf(db, rid, n, m, pick.attemptNo);
        cells[m] = { cog: fmtScore(pick.result.cognitive), proc: fmtScore(pick.result.procedural), score: fmtStage(stageOf(pick, lv)), hints: String(hintRows(lv)) };
      } else cells[m] = { state: list.length ? "incomplete" : "blank" };
    }
    return { n, cells };
  });
}

/** ป้ายท้ายแถว (ครั้งแรกของทุกด่าน): รหัสที่ผิดก่อน แล้วรหัสหลักของข้อที่ถูกหลังใช้คำใบ้ */
function expectedChips(db, rid, n) {
  const lists = listsOf(db, rid);
  const wrong = [];
  const hinted = [];
  for (const m of MISSIONS) {
    const first = (lists.get(`${n}|${m}`) ?? [])[0];
    if (!first?.result) continue;
    for (const e of first.result.errors) if (!wrong.includes(e.code)) wrong.push(e.code);
    const lv = levelsOf(db, rid, n, m, first.attemptNo);
    for (const r of first.result.breakdown) if (r.awarded >= r.maxPoints - 1e-9 && (lv[r.id] ?? 0) > 0 && !hinted.includes(ROW_CODE[r.id])) hinted.push(ROW_CODE[r.id]);
  }
  return [...wrong.map((code) => ({ code, hinted: false })), ...hinted.map((code) => ({ code, hinted: true }))];
}

/** นับ 3 กลุ่มต่อข้อของด่านหนึ่งจากครั้งแรกที่มีผล + แท่งที่ควรเห็นต่อด้าน (ผิด+ใช้คำใบ้ มาก→น้อย เสมอ = ตามลำดับในตาราง สูงสุด 3) */
function expectedBars(db, rid, mission) {
  const lists = listsOf(db, rid);
  const counts = new Map(); // rowId → {code, wrong, hinted, own}
  let base = 0;
  for (const n of playersOf(db, rid)) {
    const first = (lists.get(`${n}|${mission}`) ?? [])[0];
    if (!first?.result) continue;
    base += 1;
    const lv = levelsOf(db, rid, n, mission, first.attemptNo);
    for (const r of first.result.breakdown) {
      const c = counts.get(r.id) ?? { row: r.id, code: ROW_CODE[r.id], wrong: 0, hinted: 0, own: 0 };
      if (r.awarded < r.maxPoints - 1e-9) c.wrong += 1;
      else if ((lv[r.id] ?? 0) > 0) c.hinted += 1;
      else c.own += 1;
      counts.set(r.id, c);
    }
  }
  const dom = { C: "calculation", E: "equipment", P: "procedural" };
  const byDomain = {};
  for (const d of Object.values(dom)) {
    byDomain[d] = [...counts.values()]
      .filter((c) => dom[c.code[0]] === d && c.wrong + c.hinted > 0)
      .sort((a, b) => b.wrong + b.hinted - (a.wrong + a.hinted))
      .slice(0, 3);
  }
  return { base, byDomain, counts };
}

// ───────── ตัวช่วยหน้าเว็บ ─────────
const readDb = (page) => page.evaluate(() => window.__chemcraftMock.mockInternals.readDb());
const noHScroll = (page) => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight }));
const readBars = (page) =>
  page.evaluate(() =>
    ["calculation", "equipment", "procedural"].map((d) => {
      const col = document.querySelector(`[data-testid="domain-${d}"]`);
      return {
        domain: d,
        bars: [...col.querySelectorAll('[data-testid="err-bar"]')].map((b) => ({ code: b.getAttribute("data-code"), row: b.getAttribute("data-row"), mission: Number(b.getAttribute("data-mission")), wrong: Number(b.getAttribute("data-wrong")), hinted: Number(b.getAttribute("data-hinted")), own: Number(b.getAttribute("data-own")), label: b.textContent })),
        note: col.querySelector(".none-note")?.textContent ?? null,
        adviceCode: col.querySelector(`[data-testid="advice-${d}"]`)?.getAttribute("data-code"),
        adviceText: col.querySelector(`[data-testid="advice-${d}"] p`)?.textContent,
        adviceCount: col.querySelector(`[data-testid="advice-count-${d}"]`)?.textContent ?? null,
      };
    }),
  );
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
      const codes = q("codes") ?? tr.querySelector('[data-testid="codes"]');
      const chips = [...tr.querySelectorAll('[data-testid="codes"] .tag3')].map((c) => ({ text: c.textContent, hinted: c.getAttribute("data-hinted") }));
      out.push({ n, cells, chips, title: codes?.getAttribute("title") ?? "", text: tr.textContent });
    }
    return out;
  });

/** แทรกข้อมูลที่ควบคุมได้ลงที่เก็บ mock (รูปแบบเดียวกับที่ saveAttempt/openHint เขียน) */
async function inject(page, rid, plan) {
  return page.evaluate(
    ({ rid, plan, rowCode }) => {
      const mi = window.__chemcraftMock.mockInternals;
      const db = mi.readDb();
      db.hints = db.hints ?? {};
      const dom = (c) => ({ C: "calculation", E: "equipment", P: "procedural" })[c[0]];
      const nums = Object.values(db.players)
        .filter((p) => p.roomId === rid)
        .map((p) => p.studentNumber)
        .sort((a, b) => a - b);
      const firstOf = (n, m) => Object.values(db.attempts).find((a) => a.roomId === rid && a.player.studentNumber === n && a.mission === m && a.attemptNo === 1);
      const setAwarded = (att, awarded) => {
        // breakdown จริง: ข้อที่ผ่านมี codes = [] ข้อที่ไม่เต็มมีรหัสที่เกิด (ที่นี่ใช้รหัสหลักของข้อ)
        const bd = att.result.breakdown.map((r) => {
          const awardedPts = awarded[r.id] ?? r.maxPoints;
          return { ...r, awarded: awardedPts, codes: awardedPts < r.maxPoints ? [rowCode[r.id]] : [] };
        });
        att.result.breakdown = bd;
        att.result.cognitive = bd.filter((r) => r.part === "cognitive").reduce((s, r) => s + r.awarded, 0);
        att.result.procedural = bd.filter((r) => r.part === "procedural").reduce((s, r) => s + r.awarded, 0);
        att.result.errors = bd.filter((r) => r.awarded < r.maxPoints).map((r) => ({ code: r.codes[0], domain: dom(r.codes[0]) }));
      };
      const touched = [];
      plan.forEach((p, idx) => {
        const n = nums[idx];
        touched.push(n);
        if (p.clean) for (const m of [1, 2, 3, 4]) setAwarded(firstOf(n, m), {});
        setAwarded(firstOf(n, 2), p.m2 ?? {});
        if (p.acc) firstOf(n, 2).result.accuracyPct = p.acc[0];
        if (p.second) {
          const t = structuredClone(firstOf(n, 2));
          t.id = `${rid}|inj7d|${n}|2|2`;
          t.attemptNo = 2;
          t.startedAtMs = (t.endedAtMs ?? t.startedAtMs) + 1000;
          t.endedAtMs = t.startedAtMs + 60000;
          t.durationSec = 60;
          setAwarded(t, p.second);
          t.result.accuracyPct = p.acc[1];
          db.attempts[t.id] = t;
        }
        // เปิดคำใบ้ทีละระดับตามลำดับ (ระดับ 1..L ทุกระดับมีบันทึก เหมือนผู้เล่นกดจริง)
        for (const h of p.hints ?? []) {
          for (let level = 1; level <= h.level; level++) {
            db.hints[`${rid}|${n}|${h.mission}|${h.row}|${level}`] = { roomId: rid, studentNumber: n, mission: h.mission, rowId: h.row, level, attemptNo: h.att, atMs: Date.now() + level };
          }
        }
      });
      // ติดระดับคำใบ้ ณ ครั้งที่ทำนั้นลงครั้งที่ทำ (เหมือน withHintLevels ตอนเขียน: เปิดในครั้งที่ ≤ k)
      for (const a of Object.values(db.attempts)) {
        if (a.roomId !== rid || !touched.includes(a.player.studentNumber)) continue;
        const lv = {};
        for (const h of Object.values(db.hints)) if (h.roomId === rid && h.studentNumber === a.player.studentNumber && h.mission === a.mission && h.attemptNo <= a.attemptNo) lv[h.rowId] = Math.max(lv[h.rowId] ?? 0, h.level);
        if (Object.keys(lv).length) a.hintLevels = lv;
        else delete a.hintLevels;
      }
      mi.writeDb(db);
      return { nums, hintRecords: Object.keys(db.hints).length, attempts: Object.values(db.attempts).filter((a) => a.roomId === rid).length };
    },
    { rid, plan, rowCode: ROW_CODE },
  );
}

const RB = "s2.rinseBeaker";
const PLAN = [
  { clean: true, hints: [{ mission: 2, row: RB, level: 3, att: 1 }, { mission: 2, row: "s2.dissolve", level: 2, att: 1 }, { mission: 3, row: "s3.equipment", level: 1, att: 1 }] },
  { clean: true, m2: { "s2.funnel": 0 }, second: {}, acc: [88, 96], hints: [{ mission: 2, row: RB, level: 2, att: 1 }, { mission: 2, row: "s2.vessel", level: 3, att: 1 }, { mission: 2, row: "s2.oneShot", level: 2, att: 2 }] },
  { clean: true, hints: [{ mission: 2, row: RB, level: 1, att: 1 }, { mission: 2, row: "s2.rinseRod", level: 1, att: 1 }] },
  { m2: { [RB]: 0 } },
  { m2: { [RB]: 0 } },
  { m2: { [RB]: 0 }, hints: [{ mission: 2, row: RB, level: 2, att: 1 }] },
  { m2: { "s2.weigh": 10 } },
  { m2: { "s2.answer": 0 } },
  { m2: { "s2.factors": 0 } },
  { m2: {} },
];
// ค่าที่คำนวณด้วยมือล่วงหน้า (ไม่ผ่านโค้ด): เลขที่ → {ครั้งแรก, ดีสุด} = [Cognitive/Procedural ก่อนหัก, คะแนนด่าน 2, ข้อที่เปิดคำใบ้]
const HAND = {
  21: { first: ["100/100", "95.5", "2"], best: ["100/100", "95.5", "2"] }, // proc 100 −6 (12×0.50) −3 (10×0.70) = 91 → (100+91)/2
  22: { first: ["100/90", "88.2", "2"], best: ["100/100", "91.7", "3"] }, // ครั้งแรก cog 100−10 (20×0.50)=90 proc 90−3.6=86.4 → 88.2; ครั้งที่ 2 proc 100−3.6−3=93.4 → 91.7
  23: { first: ["100/100", "98.5", "2"], best: ["100/100", "98.5", "2"] }, // proc 100 −1.8 −1.2 = 97
  24: { first: ["100/88", "94", "0"], best: ["100/88", "94", "0"] },
  25: { first: ["100/88", "94", "0"], best: ["100/88", "94", "0"] },
  26: { first: ["100/88", "94", "1"], best: ["100/88", "94", "1"] }, // เปิดคำใบ้แล้วยังผิด: 0×0.70 = 0 ไม่มีอะไรให้หัก แต่นับเป็น 1 ข้อที่เปิด
  27: { first: ["100/90", "95", "0"], best: ["100/90", "95", "0"] },
  28: { first: ["70/100", "85", "0"], best: ["70/100", "85", "0"] },
  29: { first: ["50/100", "75", "0"], best: ["50/100", "75", "0"] },
  30: { first: ["100/100", "100", "0"], best: ["100/100", "100", "0"] },
};

// ═════════════════════════════════════════════════════════════
console.log(`dev7d-teacher: ${BASE}  viewport ${W}×${H}  ภาพ → ${OUT}`);
const browser = await launch();
const tmp = mkdtempSync(path.join(tmpdir(), "dev7d-teacher-"));
let ctx;
let xlsxPath = "";
try {
  ctx = await newContext(browser, W, H);
  const login = await ctx.request.post(`${BASE}/api/teacher/login`, { data: { code: CODE } });
  assert.ok(login.ok(), `ล็อกอินครูไม่สำเร็จ (${login.status()}) — ตั้ง TEACHER_CODE ให้ตรงกับเซิร์ฟเวอร์`);

  // ── สร้างข้อมูล ──
  const dev = await Dev.open(ctx);
  await dev.reset();
  const pin = await dev.createRoom("ม.4/2");
  await dev.addBots(10);
  await dev.next(); // สอบก่อน
  await dev.botsExam();
  for (const m of MISSIONS) {
    await dev.next();
    await dev.botsFinish(m);
  }
  await dev.next(); // สอบหลัง
  await dev.botsExam();
  await dev.next(); // จบเกม
  let rid = "";
  {
    const db0 = await readDb(dev.page);
    rid = Object.values(db0.rooms).find((r) => r.pin === pin).id;
  }
  const info = await inject(dev.page, rid, PLAN);
  console.log(`  แทรกข้อมูลแล้ว: ผู้เล่น ${info.nums.join(",")} · บันทึกคำใบ้ ${info.hintRecords} รายการ · ครั้งที่ทำ ${info.attempts} ครั้ง (PIN ${pin})`);
  assert.deepEqual(info.nums, [21, 22, 23, 24, 25, 26, 27, 28, 29, 30]);
  const db = await readDb(dev.page);
  const N = info.nums.length;

  const res = await ctx.newPage();
  await res.setViewportSize({ width: W, height: H });
  await res.goto(`${BASE}/teacher/results?room=${rid}`);
  await res.waitForSelector('[data-testid="domain-calculation"]', { timeout: 30000 });

  // ── ข้อมูลดิบ: ยืนยันว่าแทรกได้ตามแผนก่อนเทียบกับหน้า ──
  await step("ข้อมูลดิบที่แทรก: เลขที่ 21-23 ถูกข้อ P-RINSE-B เต็มแต่มีบันทึกคำใบ้ระดับ 3/2/1 · 24-26 ได้ 0 (26 มีคำใบ้) · hintLevels ติดครั้งที่ทำตรงกับบันทึก", async () => {
    const lists = listsOf(db, rid);
    const rb = (n) => lists.get(`${n}|2`)[0].result.breakdown.find((r) => r.id === RB);
    for (const [n, lvl] of [[21, 3], [22, 2], [23, 1]]) {
      assert.equal(rb(n).awarded, rb(n).maxPoints, `เลขที่ ${n} ต้องถูกเต็ม`);
      assert.equal(levelsOf(db, rid, n, 2, 1)[RB], lvl);
      assert.equal(lists.get(`${n}|2`)[0].hintLevels[RB], lvl);
    }
    for (const n of [24, 25, 26]) assert.equal(rb(n).awarded, 0);
    assert.equal(levelsOf(db, rid, 26, 2, 1)[RB], 2);
    assert.equal(rb(26).awarded, 0);
    assert.equal(rb(27).awarded, 12);
    assert.equal(lists.get("22|2").length, 2);
    assert.equal(lists.get("22|2")[0].hintLevels["s2.oneShot"], undefined, "คำใบ้ที่เปิดในครั้งที่ 2 ต้องไม่ติดครั้งแรก");
    assert.equal(lists.get("22|2")[1].hintLevels["s2.oneShot"], 2);
    assert.equal(lists.get("22|2")[1].hintLevels[RB], 2, "ระดับสะสมข้ามครั้งที่ทำ");
  });

  // ═════ (1) แท่งด่าน 2 ═════
  const exp2 = expectedBars(db, rid, 2);
  const rbExp = exp2.counts.get(RB);
  await step("(1) ด่าน 2 · ข้อ s2.rinseBeaker: ทำผิด/ทำถูกหลังใช้คำใบ้/ทำถูกเอง = 3/3/4 จากข้อมูลดิบ และ ผิด+ใช้คำใบ้+ถูกเอง = ฐาน 10", async () => {
    assert.deepEqual([rbExp.wrong, rbExp.hinted, rbExp.own], [3, 3, 4], "ค่าที่คำนวณจากข้อมูลดิบต้องตรงกับแผน");
    assert.equal(exp2.base, N);
    await res.click('[data-testid="seg-scope"] [data-id="2"]');
    await res.waitForFunction(() => document.querySelector('[data-testid="seg-scope"] [aria-pressed="true"]')?.getAttribute("data-id") === "2");
    const cols = await readBars(res);
    const proc = cols.find((c) => c.domain === "procedural");
    const bar = proc.bars.find((b) => b.row === RB);
    assert.ok(bar, "ต้องมีแท่ง s2.rinseBeaker ในคอลัมน์ Procedural");
    assert.equal(proc.bars[0].row, RB, "ข้อที่ต้องช่วยมากสุดต้องอยู่แท่งแรก");
    assert.equal(bar.code, "P-RINSE-B");
    assert.equal(bar.mission, 2);
    assert.deepEqual([bar.wrong, bar.hinted, bar.own], [rbExp.wrong, rbExp.hinted, rbExp.own]);
    assert.equal(bar.wrong + bar.hinted + bar.own, exp2.base, "ผลรวม 3 กลุ่ม = ฐานของด่าน 2");
    assert.match(await res.textContent('[data-testid="err-foot"]'), new RegExp(`ฐาน ${exp2.base} คน`));
    assert.match(bar.label, /ทำผิด/);
    assert.match(bar.label, /ทำถูกหลังใช้คำใบ้/);
    assert.match(bar.label, /ทำถูกเอง/);
    // ทุกแท่งในทุกด้านตรงกับการนับอิสระ ลำดับ/จำนวนแท่งตามกติกา (ผิด+ใช้คำใบ้ มาก→น้อย สูงสุด 3 ข้อ)
    for (const c of cols) {
      const want = exp2.byDomain[c.domain];
      assert.deepEqual(
        c.bars.map((b) => [b.row, b.wrong, b.hinted, b.own]),
        want.map((w) => [w.row, w.wrong, w.hinted, w.own]),
        `แท่งของ ${c.domain}`,
      );
      for (const b of c.bars) assert.equal(b.wrong + b.hinted + b.own, exp2.base, `${b.row} ผลรวม 3 กลุ่ม`);
      if (c.bars.length === 0) assert.equal(c.note, "ยังไม่มีข้อที่ผิดหรือใช้คำใบ้ในด้านนี้");
    }
    const s = await noHScroll(res);
    assert.ok(s.sw <= s.cw && s.sh <= s.ch, `เลื่อนทั้งหน้า ${JSON.stringify(s)}`);
    await snap(res, "teacher-errors-3groups");
    // ภาพขาวดำ: ตัวเลข/ชื่อกลุ่มเป็นตัวหนังสือ ไม่พึ่งสี
    const gray = await res.addStyleTag({ content: "html{filter:grayscale(1)}" });
    await snap(res, "teacher-errors-3groups-gray");
    await gray.evaluate((el) => el.remove());
  });

  await step("(2) กล่องคำแนะนำ: จากข้อที่ต้องช่วยมากสุดของแต่ละด้าน · บรรทัด 'นับรวมผิดกับใช้คำใบ้ N จาก M คน (ผิด a + ใช้คำใบ้ b)' ตรงข้อมูลดิบ · ข้อความตรง SCORING", async () => {
    const cols = await readBars(res);
    for (const c of cols) {
      const top = exp2.byDomain[c.domain][0];
      if (!top) {
        assert.equal(c.adviceCount, null);
        continue;
      }
      assert.equal(c.adviceCode, top.code, `${c.domain} คำแนะนำมาจากรหัสหลักของข้ออันดับ 1`);
      assert.equal(c.adviceCount, `นับรวมผิดกับใช้คำใบ้ ${top.wrong + top.hinted} จาก ${exp2.base} คน (ผิด ${top.wrong} + ใช้คำใบ้ ${top.hinted})`, c.adviceCount);
      const want = ADVICE.get(top.code);
      if (want) assert.equal(c.adviceText, want, `ข้อความคำแนะนำ ${top.code} ต้องตรง SCORING ข้อ 6`);
    }
    const proc = cols.find((c) => c.domain === "procedural");
    assert.equal(proc.adviceCode, "P-RINSE-B");
    assert.equal(proc.adviceCount, "นับรวมผิดกับใช้คำใบ้ 6 จาก 10 คน (ผิด 3 + ใช้คำใบ้ 3)");
  });

  await step("ทุกด่านรวม: แท่ง s2.rinseBeaker แสดงเป็น 'ด่าน 2 · …' ตัวเลขเท่าเดิม ฐานท้ายหน้าตามหน้าที่มีผล", async () => {
    await res.click('[data-testid="seg-scope"] [data-id="all"]');
    await res.waitForFunction(() => document.querySelector('[data-testid="seg-scope"] [aria-pressed="true"]')?.getAttribute("data-id") === "all");
    const cols = await readBars(res);
    const bar = cols.flatMap((c) => c.bars).find((b) => b.row === RB);
    assert.ok(bar, "ทุกด่านรวมต้องมีแท่ง s2.rinseBeaker (ผิด+ใช้คำใบ้ = 6 สูงสุดของด้าน)");
    assert.deepEqual([bar.wrong, bar.hinted, bar.own, bar.mission], [3, 3, 4, 2]);
    assert.match(bar.label, /ด่าน 2 · /);
    assert.match(await res.textContent('[data-testid="err-foot"]'), new RegExp(`ฐาน ${N} คน \\(ทุกด่านรวม แสดงแยกเป็นด่าน`));
    await res.click('[data-testid="seg-scope"] [data-id="2"]');
  });

  // ═════ (5) KPI ═════
  await step("(5) KPI คำใบ้: ข้อ · คน จาก 10 ตรงกับการนับจากข้อมูลดิบ (ครั้งแรกของทุกด่าน นับข้อที่ระดับ > 0) · ด่านที่เฉลี่ยต่ำสุดหลังหักคำใบ้", async () => {
    const lists = listsOf(db, rid);
    let rows = 0;
    let players = 0;
    const per = { 1: [], 2: [], 3: [], 4: [] };
    for (const n of info.nums) {
      let any = false;
      for (const m of MISSIONS) {
        const first = (lists.get(`${n}|${m}`) ?? [])[0];
        if (!first) continue;
        const lv = levelsOf(db, rid, n, m, first.attemptNo);
        const k = hintRows(lv);
        rows += k;
        if (k > 0) any = true;
        if (first.result) per[m].push(stageOf(first, lv));
      }
      if (any) players += 1;
    }
    assert.deepEqual([rows, players], [8, 4], "ตามแผน: 21 มี 3 ข้อ (ด่าน 2 สองข้อ + ด่าน 3 หนึ่งข้อ), 22 มี 2, 23 มี 2, 26 มี 1; ครั้งที่ 2 ของ 22 ไม่นับ");
    const kpi = await res.textContent('[data-testid="kpi-hints"]');
    assert.match(kpi, new RegExp(`คำใบ้ที่เปิด ครั้งแรกทุกด่าน\\s*${rows}\\s*ข้อ · ${players} คน จาก ${N}`), kpi);
    assert.match(await res.textContent('[data-testid="kpi-players"]'), new RegExp(`${N}\\s*คน · ทำครบ 4 ด่าน ${N}`));
    const avgs = MISSIONS.map((m) => ({ m, avg: per[m].reduce((a, b) => a + b, 0) / per[m].length }));
    const low = avgs.reduce((a, b) => (b.avg < a.avg ? b : a));
    assert.match(await res.textContent('[data-testid="kpi-lowest"]'), new RegExp(`ด่าน ${low.m}\\s*เฉลี่ย ${fmtStage(low.avg).replace(".", "\\.")} จาก 100`));
  });

  // ═════ (3)(4) ตารางรายบุคคล ═════
  await res.click('[data-id="scores"]');
  await res.waitForSelector('[data-testid="score-row"]');
  for (const view of ["first", "best"]) {
    await step(`(3) ตารางรายบุคคล (${view === "first" ? "ครั้งแรก" : "ครั้งดีสุด"}): Cognitive/Procedural ก่อนหัก · คะแนนด่าน · จำนวนข้อที่เปิดคำใบ้ ตรงข้อมูลดิบและตรงค่าที่คำนวณด้วยมือ`, async () => {
      await res.click(`[data-testid="seg-attempt"] [data-id="${view}"]`);
      await res.waitForFunction((v) => document.querySelector('[data-testid="seg-attempt"] [aria-pressed="true"]')?.getAttribute("data-id") === v, view);
      const rows = await readTable(res);
      assert.deepEqual(rows.map((r) => r.n), info.nums);
      const want = expectedCells(db, rid, view);
      for (const [i, w] of want.entries()) {
        for (const m of MISSIONS) {
          if (w.cells[m].state) assert.deepEqual(rows[i].cells[m], { state: w.cells[m].state });
          else assert.deepEqual(rows[i].cells[m], w.cells[m], `เลขที่ ${w.n} ด่าน ${m}`);
        }
      }
      // ค่าที่คำนวณด้วยมือ (ด่าน 2)
      for (const [n, h] of Object.entries(HAND)) {
        const c = rows.find((r) => r.n === Number(n)).cells[2];
        const [cp, score, hints] = h[view];
        assert.deepEqual([`${c.cog}/${c.proc}`, c.score, c.hints], [cp, score, hints], `เลขที่ ${n} ด่าน 2 (${view})`);
      }
      // เลขที่ 21 ด่าน 3: ข้ออุปกรณ์ระดับ 1 → 20 → 17 → Cognitive 97 → (97+100)/2 = 98.5 เปิด 1 ข้อ (ครั้งแรก = ครั้งดีสุด)
      const m3 = rows.find((r) => r.n === 21).cells[3];
      assert.deepEqual([m3.cog, m3.proc, m3.score, m3.hints], ["100", "100", "98.5", "1"]);
      const s = await noHScroll(res);
      assert.ok(s.sw <= s.cw && s.sh <= s.ch, `เลื่อนทั้งหน้า ${JSON.stringify(s)}`);
      // ที่ 1366 px ตารางต้องไม่ล้นกรอบ (SPEC 5.9; QA 7d M1): เนื้อหา ≤ กรอบ · หัวคอลัมน์สุดท้ายอยู่ในกรอบครบ · ป้ายรหัสท้ายแถวไม่ถูกตัด
      const ov = await res.evaluate(() => {
        const el = document.querySelector(".tbscroll");
        const fr = el.getBoundingClientRect();
        const lastTh = document.querySelector(".tbl2 thead tr.g th:last-child").getBoundingClientRect();
        let clipped = 0;
        let chipsMax = 0;
        for (const box of document.querySelectorAll(".tbl2 tbody .codes")) {
          const br = box.getBoundingClientRect();
          const kids = [...box.children];
          chipsMax = Math.max(chipsMax, kids.length);
          for (const k of kids) if (k.getBoundingClientRect().right > br.right + 0.5) clipped += 1;
        }
        return { sw: el.scrollWidth, cw: el.clientWidth, thRight: Math.round(lastTh.right), frRight: Math.round(fr.right), clipped, chipsMax };
      });
      console.log(`      .tbscroll (${view}): เนื้อหากว้าง ${ov.sw} px / กรอบ ${ov.cw} px · หัวคอลัมน์ท้ายขวา ${ov.thRight} / กรอบขวา ${ov.frRight} · ป้ายสูงสุดต่อแถว ${ov.chipsMax} · ป้ายที่ถูกตัด ${ov.clipped}`);
      assert.ok(ov.sw <= ov.cw, `ตารางล้นกรอบที่ ${W} px: เนื้อหา ${ov.sw} > กรอบ ${ov.cw}`);
      assert.ok(ov.thRight <= ov.frRight + 1, `หัวคอลัมน์สุดท้ายถูกตัด (${ov.thRight} > ${ov.frRight})`);
      assert.equal(ov.clipped, 0, "ป้ายรหัสท้ายแถวถูกตัด");
      await snap(res, view === "first" ? "teacher-scores-first" : "teacher-scores-best");
    });
  }
  await step("(3) ครั้งดีสุดของเลขที่ 22: ครั้งที่ 2 (91.7 เปิด 3 ข้อ) ดีกว่าครั้งแรก (88.2 เปิด 2 ข้อ) · ตารางครั้งแรก/ดีสุดต่างกันที่ด่าน 2 เท่านั้นของแถวนี้", async () => {
    await res.click('[data-testid="seg-attempt"] [data-id="first"]');
    await res.waitForFunction(() => document.querySelector('[data-testid="r22-m2-score"]')?.textContent.trim() === "88.2");
    assert.equal((await res.textContent('[data-testid="r22-m2-hints"]')).trim(), "2");
    await res.click('[data-testid="seg-attempt"] [data-id="best"]');
    await res.waitForFunction(() => document.querySelector('[data-testid="r22-m2-score"]')?.textContent.trim() === "91.7");
    assert.equal((await res.textContent('[data-testid="r22-m2-hints"]')).trim(), "3");
    assert.equal((await res.textContent('[data-testid="r22-m2-cp"]')).replace(/\s+/g, ""), "100/100");
    await res.click('[data-testid="seg-attempt"] [data-id="first"]');
  });

  await step("(4) ป้ายรหัสท้ายแถว: ผิด = ป้ายทึบ (data-hinted=0) · ถูกหลังใช้คำใบ้ = ป้ายกรอบประมีหลอดไฟ (data-hinted=1) ตรงข้อมูลดิบ · ผู้เล่นที่เปิดคำใบ้แล้วยังผิดเป็นป้ายผิด", async () => {
    const rows = await readTable(res);
    const by = Object.fromEntries(rows.map((r) => [r.n, r]));
    for (const n of info.nums) {
      const exp = expectedChips(db, rid, n);
      const titleWant = exp.map((c) => (c.hinted ? `${c.code} (ถูกหลังใช้คำใบ้)` : c.code)).join(", ");
      assert.equal(by[n].title, titleWant, `เลขที่ ${n} รายการป้ายทั้งหมด`);
      const shown = by[n].chips.filter((c) => !c.text.startsWith("+"));
      assert.deepEqual(shown.map((c) => [c.text, c.hinted === "1"]), exp.slice(0, 2).map((c) => [c.code, c.hinted]), `เลขที่ ${n} ป้ายที่เห็น (สูงสุด 2)`);
      if (exp.length > 2) assert.deepEqual(by[n].chips.filter((c) => c.text.startsWith("+")).map((c) => c.text), [`+${exp.length - 2}`]);
    }
    // รายละเอียดตามแผน
    assert.deepEqual(by[21].chips.map((c) => [c.text, c.hinted]), [["P-DISSOLVE", "1"], ["P-RINSE-B", "1"], ["+1", null]]);
    assert.ok(by[23].chips.some((c) => c.hinted === "1" && c.text === "P-RINSE-B"));
    assert.ok(by[22].chips.some((c) => c.hinted === "1"), "เลขที่ 22 ต้องมีป้ายถูกหลังใช้คำใบ้อย่างน้อยหนึ่งป้าย");
    assert.equal(by[22].chips[0].hinted, "0"); // ข้อกรวยผิด (ครั้งแรก) อยู่หน้าป้ายคำใบ้
    // เลขที่ 26 เปิดคำใบ้ P-RINSE-B แล้วยังผิด = ป้ายผิด (ทึบ) อย่างเดียว ไม่มีป้ายถูกหลังใช้คำใบ้ (ด่านอื่นของผู้เล่นจำลองยังมีรหัสผิดของตัวเองได้ จึงตรวจจากรายการเต็มใน title)
    const t26 = by[26].title.split(", ");
    assert.ok(t26.includes("P-RINSE-B"), `เลขที่ 26 ต้องมีป้ายผิด P-RINSE-B (ทึบ): ${by[26].title}`);
    assert.ok(!by[26].title.includes("ถูกหลังใช้คำใบ้"), `เลขที่ 26 ต้องไม่มีป้ายถูกหลังใช้คำใบ้: ${by[26].title}`);
    assert.ok(by[26].chips.every((c) => c.hinted !== "1"));
    assert.ok(by[24].title.split(", ").includes("P-RINSE-B") && !by[24].title.includes("ถูกหลังใช้คำใบ้"));
    assert.ok(await res.locator('[data-testid="codes"] .tag3[data-hinted="1"] svg').count() >= 3, "ป้ายกรอบประมีหลอดไฟ");
    for (const r of rows) assert.match(r.text, /^[\d\s–.+/A-Zก-๙-]*$/u, `เลขที่ ${r.n} ต้องไม่มีชื่อ/ข้อความอื่น`);
  });

  // ═════ (7) ส่งออก Excel ═════
  await res.click('[data-id="errors"]');
  await res.waitForSelector('[data-testid="domain-calculation"]');
  await res.click('[data-testid="seg-scope"] [data-id="2"]');
  const barsOnPage = await readBars(res);
  await step("(7) Export: หน้าต่างบอกคอลัมน์คำใบ้/3 กลุ่ม → ดาวน์โหลด .xlsx จริง", async () => {
    await res.click('[data-testid="export-open"]');
    await res.waitForSelector('[data-testid="export-dialog"]');
    const t = await res.textContent('[data-testid="export-dialog"]');
    for (const s of ["Cognitive Procedural ก่อนหัก, คะแนนด่าน, จำนวนข้อที่เปิดคำใบ้", "พร้อมระดับคำใบ้รายข้อ", "แยก 3 กลุ่ม ทำถูกเอง / ทำถูกหลังใช้คำใบ้ / ทำผิด", "ไม่มีชื่อนักเรียน"]) assert.ok(t.includes(s), s);
    await snap(res, "teacher-export-dialog");
    const [dl] = await Promise.all([res.waitForEvent("download", { timeout: 20000 }), res.click('[data-testid="export-download"]')]);
    xlsxPath = path.join(tmp, dl.suggestedFilename());
    await dl.saveAs(xlsxPath);
    await res.waitForSelector('[data-testid="export-toast"]');
    assert.match(await res.textContent('[data-testid="export-toast"]'), /ส่งออกแล้ว.*4 แผ่น, 10 คน/);
  });

  await step("(7) อ่านไฟล์กลับ: รายบุคคล คะแนนด่าน/จำนวนข้อคำใบ้ (ครั้งแรก/ดีสุด) ตรงข้อมูลดิบ · Cognitive/Procedural ยังเป็นค่าก่อนหัก (ไม่คูณ)", async () => {
    const wb = XLSX.readFile(xlsxPath);
    assert.deepEqual(wb.SheetNames, ["รายบุคคล", "ทุกครั้งที่ทำ", "ข้อสอบ", "สรุปข้อผิดพลาด"]);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets["รายบุคคล"], { defval: null });
    assert.equal(rows.length, N);
    for (const k of ["ด่าน 2 คะแนนด่านครั้งแรก", "ด่าน 2 จำนวนข้อที่เปิดคำใบ้ครั้งแรก", "ด่าน 2 คะแนนด่านครั้งดีสุด", "ด่าน 2 จำนวนข้อที่เปิดคำใบ้ครั้งดีสุด"]) assert.ok(k in rows[0], `ขาดคอลัมน์ ${k}`);
    const lists = listsOf(db, rid);
    for (const x of rows) {
      const n = x["เลขที่"];
      for (const m of MISSIONS) {
        for (const [view, word] of [["first", "ครั้งแรก"], ["best", "ครั้งดีสุด"]]) {
          const pick = pickAttempt(db, rid, lists.get(`${n}|${m}`) ?? [], view);
          const lv = levelsOf(db, rid, n, m, pick.attemptNo);
          assert.ok(Math.abs(x[`ด่าน ${m} คะแนนด่าน${word}`] - stageOf(pick, lv)) < 1e-6, `เลขที่ ${n} ด่าน ${m} คะแนนด่าน${word}: ${x[`ด่าน ${m} คะแนนด่าน${word}`]} ≠ ${stageOf(pick, lv)}`);
          assert.equal(x[`ด่าน ${m} จำนวนข้อที่เปิดคำใบ้${word}`], hintRows(lv), `เลขที่ ${n} ด่าน ${m} จำนวนข้อคำใบ้ ${word}`);
          // Cognitive/Procedural ใน Excel = ค่าก่อนหักที่เก็บ (ไม่คูณตัวคูณ)
          assert.equal(x[`ด่าน ${m} Cognitive ${word}`], pick.result.cognitive, `เลขที่ ${n} ด่าน ${m} Cognitive ${word}`);
          assert.equal(x[`ด่าน ${m} Procedural ${word}`], pick.result.procedural, `เลขที่ ${n} ด่าน ${m} Procedural ${word}`);
        }
      }
    }
    const by = Object.fromEntries(rows.map((r) => [r["เลขที่"], r]));
    // ค่าที่คำนวณด้วยมือ
    assert.deepEqual([by[21]["ด่าน 2 Cognitive ครั้งแรก"], by[21]["ด่าน 2 Procedural ครั้งแรก"], by[21]["ด่าน 2 คะแนนด่านครั้งแรก"], by[21]["ด่าน 2 จำนวนข้อที่เปิดคำใบ้ครั้งแรก"]], [100, 100, 95.5, 2]);
    assert.deepEqual([by[22]["ด่าน 2 คะแนนด่านครั้งแรก"], by[22]["ด่าน 2 คะแนนด่านครั้งดีสุด"], by[22]["ด่าน 2 จำนวนข้อที่เปิดคำใบ้ครั้งแรก"], by[22]["ด่าน 2 จำนวนข้อที่เปิดคำใบ้ครั้งดีสุด"], by[22]["ด่าน 2 จำนวนครั้งที่ทำ"]], [88.2, 91.7, 2, 3, 2]);
    assert.deepEqual([by[24]["ด่าน 2 Procedural ครั้งแรก"], by[24]["ด่าน 2 คะแนนด่านครั้งแรก"]], [88, 94]);
    assert.deepEqual([by[26]["ด่าน 2 คะแนนด่านครั้งแรก"], by[26]["ด่าน 2 จำนวนข้อที่เปิดคำใบ้ครั้งแรก"]], [94, 1]);
    assert.deepEqual([by[21]["ด่าน 3 คะแนนด่านครั้งแรก"], by[21]["ด่าน 3 จำนวนข้อที่เปิดคำใบ้ครั้งแรก"]], [98.5, 1]);
  });

  await step("(7) แผ่นทุกครั้งที่ทำ: ระดับคำใบ้รายข้อ ('ชื่อข้อ: ระดับ N; …') ตามข้อมูลดิบทุกครั้งที่ทำ · แผ่นสรุปข้อผิดพลาด 3 กลุ่มตรงกับแท่งบนหน้า", async () => {
    const wb = XLSX.readFile(xlsxPath);
    const att = XLSX.utils.sheet_to_json(wb.Sheets["ทุกครั้งที่ทำ"], { defval: null });
    const raw = Object.values(db.attempts).filter((a) => a.roomId === rid);
    assert.equal(att.length, raw.length);
    for (const a of raw) {
      const x = att.find((r) => r["เลขที่"] === a.player.studentNumber && r["ด่าน"] === a.mission && r["ครั้งที่"] === a.attemptNo);
      assert.ok(x, `ไม่พบเลขที่ ${a.player.studentNumber} ด่าน ${a.mission} ครั้งที่ ${a.attemptNo}`);
      const lv = levelsOf(db, rid, a.player.studentNumber, a.mission, a.attemptNo);
      const text = a.result.breakdown
        .filter((r) => (lv[r.id] ?? 0) > 0)
        .map((r) => `${ROW_NAME[r.id]}: ระดับ ${lv[r.id]}`)
        .join("; ");
      assert.equal(x["ระดับคำใบ้รายข้อ"] ?? "", text, `เลขที่ ${a.player.studentNumber} ด่าน ${a.mission} ครั้งที่ ${a.attemptNo}`);
      assert.equal(x["จำนวนข้อที่เปิดคำใบ้"], hintRows(lv));
      assert.ok(Math.abs(x["คะแนนด่าน"] - stageOf(a, lv)) < 1e-6);
      assert.equal(x["Cognitive"], a.result.cognitive, "Cognitive ในแผ่นทุกครั้งที่ทำเป็นค่าก่อนหัก");
      assert.equal(x["Procedural"], a.result.procedural, "Procedural ในแผ่นทุกครั้งที่ทำเป็นค่าก่อนหัก");
    }
    const a22a = att.find((r) => r["เลขที่"] === 22 && r["ด่าน"] === 2 && r["ครั้งที่"] === 1);
    const a22b = att.find((r) => r["เลขที่"] === 22 && r["ด่าน"] === 2 && r["ครั้งที่"] === 2);
    assert.equal(a22a["ระดับคำใบ้รายข้อ"], `${ROW_NAME["s2.vessel"]}: ระดับ 3; ${ROW_NAME[RB]}: ระดับ 2`);
    assert.equal(a22b["ระดับคำใบ้รายข้อ"], `${ROW_NAME["s2.vessel"]}: ระดับ 3; ${ROW_NAME[RB]}: ระดับ 2; ${ROW_NAME["s2.oneShot"]}: ระดับ 2`);
    assert.equal(att.find((r) => r["เลขที่"] === 21 && r["ด่าน"] === 2)["ระดับคำใบ้รายข้อ"], `${ROW_NAME["s2.dissolve"]}: ระดับ 2; ${ROW_NAME[RB]}: ระดับ 3`);
    assert.equal(att.find((r) => r["เลขที่"] === 24 && r["ด่าน"] === 2)["ระดับคำใบ้รายข้อ"] ?? "", "");

    const errs = XLSX.utils.sheet_to_json(wb.Sheets["สรุปข้อผิดพลาด"], { defval: null });
    for (const c of ["ข้อให้คะแนน", "ทำถูกเอง", "ทำถูกหลังใช้คำใบ้", "ทำผิด"]) assert.ok(c in errs[0], `ขาดคอลัมน์ ${c}`);
    let compared = 0;
    for (const col of barsOnPage) {
      for (const b of col.bars) {
        const row = errs.find((e) => e["ด่าน"] === 2 && e["รหัส"] === b.code);
        assert.ok(row, `ไม่พบ ${b.code} ด่าน 2`);
        assert.deepEqual([row["ทำผิด"], row["ทำถูกหลังใช้คำใบ้"], row["ทำถูกเอง"]], [b.wrong, b.hinted, b.own], `${b.code} ด่าน 2`);
        assert.equal(row["ข้อให้คะแนน"], ROW_NAME[b.row]);
        compared += 1;
      }
    }
    assert.ok(compared >= 5, `เทียบแท่งกับ Excel ได้ ${compared} แท่ง`);
    const rbRow = errs.find((e) => e["ด่าน"] === 2 && e["รหัส"] === "P-RINSE-B");
    assert.deepEqual([rbRow["ทำผิด"], rbRow["ทำถูกหลังใช้คำใบ้"], rbRow["ทำถูกเอง"], rbRow["จำนวนผู้เล่นที่พบ"]], [3, 3, 4, 3]);
    // ทุกแถวของแผ่น: 3 กลุ่มรวมกัน = ฐานของด่าน (ครบทุกรหัสที่มีข้อสังกัด)
    for (const e of errs) assert.equal(e["ทำผิด"] + e["ทำถูกหลังใช้คำใบ้"] + e["ทำถูกเอง"], N, `${e["ด่าน"]}/${e["รหัส"]} ผลรวม 3 กลุ่ม`);
    console.log(`      ${path.basename(xlsxPath)}: รายบุคคล ${N} แถว, ทุกครั้งที่ทำ ${att.length} แถว, สรุปข้อผิดพลาด ${errs.length} แถว, เทียบแท่ง ${compared}`);
  });

  // ═════ (6) จอโปรเจกเตอร์ ═════
  await step("(6) จอโปรเจกเตอร์แท่นรางวัลด่าน 2 + อันดับรวม: มีแต่เลขที่ ไม่มีคะแนน/ชื่อ · เลขที่ตรงการจัดอันดับตามคะแนนด่านหลังหักคำใบ้ที่คำนวณเอง", async () => {
    const P = await ctx.newPage();
    await P.setViewportSize({ width: 1920, height: 1080 });
    await P.goto(`${BASE}/projector?room=${rid}`);
    const setView = (v) =>
      dev.page.evaluate(
        ([id, view]) => {
          const d = window.__chemcraftMock.mockInternals.readDb();
          d.rooms[id].projector = view;
          window.__chemcraftMock.mockInternals.writeDb(d);
          new BroadcastChannel("chemcraft-mock").postMessage("changed");
        },
        [rid, v],
      );
    const lists = listsOf(db, rid);
    const slotsOf = () =>
      P.evaluate(() => {
        const out = {};
        for (const el of document.querySelectorAll('[data-testid^="slot-"]')) out[el.dataset.testid.replace("slot-", "")] = el.dataset.numbers.split(",").map(Number);
        return out;
      });
    // อันดับด่าน 2: คะแนนด่านหลังหักของครั้งดีสุด มาก→น้อย (ไม่เสมอในข้อมูลชุดนี้: 100, 98.5, 95.5, 95, 94 ×3, 91.7, 85, 75)
    const rank2 = info.nums
      .map((n) => {
        const best = pickAttempt(db, rid, lists.get(`${n}|2`), "best");
        return { n, s: stageOf(best, levelsOf(db, rid, n, 2, best.attemptNo)), acc: best.result.accuracyPct, dur: best.durationSec };
      })
      .sort((a, b) => b.s - a.s || b.acc - a.acc || a.dur - b.dur || a.n - b.n);
    assert.deepEqual(rank2.slice(0, 3).map((r) => r.s), [100, 98.5, 95.5]);
    await setView({ mode: "podium", scope: 2, startedAtMs: Date.now() - 30000 });
    await P.waitForSelector('section.screen[data-scope="2"]');
    const slots = await slotsOf();
    assert.deepEqual([slots[1], slots[2], slots[3]], [[rank2[0].n], [rank2[1].n], [rank2[2].n]], `อันดับด่าน 2: จอ ${JSON.stringify(slots)} คำนวณ ${JSON.stringify(rank2.slice(0, 3))}`);
    assert.deepEqual([rank2[0].n, rank2[1].n, rank2[2].n], [30, 23, 21], "ตามแผน: 30 ถูกหมด · 23 ใช้คำใบ้ 2 ข้อ 98.5 · 21 ใช้คำใบ้ 2 ข้อ 95.5");
    const nums = (await P.locator(".tag .nums b").allInnerTexts()).map(Number);
    assert.deepEqual(nums.sort((a, b) => a - b), [21, 23, 30]);
    let t = await P.locator("body").innerText();
    for (const a of ["เรียงตามคะแนนด่าน หลังหักคำใบ้", "เรียงตามผลรวมคะแนนด่าน เต็ม 400", "เสมอกันดูความแม่นยำ แล้วดูเวลา"]) t = t.split(a).join("");
    for (const w of ["คะแนน", "ชื่อ", "%", "ความแม่นยำ", "เวลาที่ใช้", "95.5", "98.5", "88.2", "91.7"]) assert.ok(!t.includes(w), `จอโปรเจกเตอร์พบคำต้องห้าม "${w}"`);
    assert.ok(!/\d+\s*(คะแนน|pts|points)/i.test(t));
    // อันดับรวม: ผลรวมคะแนนด่านหลังหักของครั้งดีสุดทั้ง 4 ด่าน
    const total = info.nums
      .map((n) => ({
        n,
        s: r6(MISSIONS.reduce((sum, m) => { const b = pickAttempt(db, rid, lists.get(`${n}|${m}`), "best"); return sum + stageOf(b, levelsOf(db, rid, n, m, b.attemptNo)); }, 0)),
        acc: MISSIONS.reduce((sum, m) => sum + pickAttempt(db, rid, lists.get(`${n}|${m}`), "best").result.accuracyPct, 0),
        dur: MISSIONS.reduce((sum, m) => sum + pickAttempt(db, rid, lists.get(`${n}|${m}`), "best").durationSec, 0),
      }))
      .sort((a, b) => b.s - a.s || b.acc - a.acc || a.dur - b.dur || a.n - b.n);
    await setView({ mode: "podium", scope: "overall", startedAtMs: Date.now() - 30000 });
    await P.waitForSelector('section.screen[data-scope="overall"]');
    const so = await slotsOf();
    const distinct = new Set(total.slice(0, 4).map((r) => `${r.s}|${r.acc}|${r.dur}`)).size === 4;
    if (distinct) assert.deepEqual([so[1], so[2], so[3]], [[total[0].n], [total[1].n], [total[2].n]], `อันดับรวม: จอ ${JSON.stringify(so)} คำนวณ ${JSON.stringify(total.slice(0, 3))}`);
    else console.log("      (หมายเหตุ: มีเสมอในอันดับต้นของอันดับรวม — ข้ามการเทียบเลขที่แบบตรงตัว)", JSON.stringify(total.slice(0, 4)));
    t = await P.locator("body").innerText();
    for (const a of ["เรียงตามคะแนนด่าน หลังหักคำใบ้", "เรียงตามผลรวมคะแนนด่าน เต็ม 400", "เสมอกันดูความแม่นยำ แล้วดูเวลา"]) t = t.split(a).join("");
    for (const w of ["คะแนน", "ชื่อ", "%", "ความแม่นยำ"]) assert.ok(!t.includes(w), `อันดับรวมพบคำต้องห้าม "${w}"`);
    await snap(P, "teacher-projector-podium-overall");
    await P.close();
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
