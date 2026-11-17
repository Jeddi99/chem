/**
 * เดินครบคาบในโหมด mock ด้วย Chrome จริง (การ์ด Dev 3): หน้าครู + จอโปรเจกเตอร์ + ผู้เล่น 3 แท็บ ในเครื่องเดียว
 *   ครูสร้างห้อง → ผู้เล่นเข้า (เลขที่ซ้ำ → ถูกปฏิเสธ → ครูปลดล็อก → เครื่องใหม่เข้าได้) → สอบก่อน → ด่าน 1-4 (ครูปิดด่านด้วยนับถอยหลัง 30 วินาทีจริง ทุกด่าน)
 *   → สอบหลัง → แท่นรางวัลรายด่านและรวม → แดชบอร์ด → Export .xlsx (อ่านกลับด้วยแพ็กเกจ xlsx)
 * ใช้: TEACHER_CODE=chem-demo-2026 npm run dev -- -p 3100   (หรือ next start)   แล้ว   node e2e/dev3-session.mjs   (~8-10 นาที เพราะนับถอยหลังจริง 4 ครั้ง)
 * ตัวแปร: BASE_URL, SESSION_TEACHER_CODE (ค่าเริ่มต้น chem-demo-2026), SHOTS_DIR (ถ้าตั้ง = บันทึกภาพหลักฐาน 6 ภาพชื่อตามไฟล์แบบ + ภาพเพิ่ม)
 * ไม่ใช้หน้า /dev (ใช้ได้กับ production build ที่ไม่มี /dev)
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BASE, failures, launch, shot, step } from "./helpers.mjs";
import { joinAs, playExam, playMission1, playMission2UntilSubmit, playMission3, playMission4, submitResult } from "./play.mjs";

const XLSX = createRequire(import.meta.url)("xlsx");
const CODE = process.env.SESSION_TEACHER_CODE || "chem-demo-2026";
const tid = (p, id) => p.locator(`[data-testid="${id}"]`);
const body = (p) => p.locator("body").innerText();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, locale: "th-TH", acceptDownloads: true });
const T = await ctx.newPage();
const P = await ctx.newPage();
await P.setViewportSize({ width: 1920, height: 1080 });
const tmp = mkdtempSync(path.join(tmpdir(), "chemcraft-session-"));
const errors = [];
for (const [n, pg] of [["teacher", T], ["projector", P]]) pg.on("pageerror", (e) => errors.push(`${n}: ${e.message}`));
console.log(`เส้นทางเต็มคาบ (ครู + จอโปรเจกเตอร์ + ผู้เล่น 3 แท็บ) · ${BASE}`);

const noHScroll = async (page, label) => {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(m.sw <= m.cw + 1, `${label}: มีสกรอลล์แนวนอน ${m.sw} > ${m.cw}`);
};
const noNames = async (page, label) => {
  const t = await body(page);
  assert.ok(!/นาย|นางสาว|ชื่อ-สกุล/.test(t), `${label}: พบข้อความคล้ายชื่อนักเรียน`);
};

// ───────── ครู: ใส่รหัส + สร้างห้อง ─────────
let PIN = "";
let ROOM = "";
await step("ครู: ไม่มีคุกกี้ → /projector และ /teacher/control เด้งให้ใส่รหัส; คำสั่งครูผ่าน API โดยไม่มีรหัสถูกปฏิเสธ 401", async () => {
  const r = await ctx.request.post(`${BASE}/api/teacher/op`, { data: { op: "listRooms", args: [] } });
  assert.equal(r.status(), 401);
  const r2 = await ctx.request.post(`${BASE}/api/teacher/op`, { data: { op: "deleteRoom", args: ["x"] } });
  assert.equal(r2.status(), 401);
  await P.goto(`${BASE}/projector?room=nope`);
  await P.waitForSelector("text=/รหัสครู/");
});
await step("ครู: ใส่รหัสถูก → สร้างห้อง ม.4/2 → PIN + QR", async () => {
  await T.goto(`${BASE}/teacher`);
  await T.fill("#teacher-code", CODE);
  await shot(T, "teacher-01-login-create");
  await T.click('button:has-text("เข้าสู่ระบบ")');
  await T.waitForSelector("h1:has-text('สร้างห้องเกม')");
  await T.fill("#classroom-name", "ม.4/2");
  await T.click('button:has-text("สร้างห้องเกม")');
  await T.waitForSelector('[data-testid="created"]');
  PIN = (await tid(T, "created-pin").innerText()).trim().replace(" ", "");
  assert.match(PIN, /^\d{6}$/);
  const href = await T.locator('a:has-text("เปิดจอโปรเจกเตอร์")').getAttribute("href");
  ROOM = new URL(href, BASE).searchParams.get("room");
  assert.ok(ROOM);
  await noHScroll(T, "สร้างห้อง");
});
await step("ครู: เข้าแผงควบคุม + เปิดจอโปรเจกเตอร์ (1920×1080) → หน้ารอผู้เล่น: PIN ตรง, QR, 0 คน", async () => {
  await T.goto(`${BASE}/teacher/control?room=${ROOM}`);
  await tid(T, "cta").waitFor();
  await P.goto(`${BASE}/projector?room=${ROOM}`);
  await tid(P, "pin").waitFor();
  assert.equal((await tid(P, "pin").innerText()).replace(/\s/g, ""), PIN);
  assert.equal(Number.parseInt((await tid(P, "joined-count").innerText()).trim(), 10), 0);
  assert.ok((await P.locator("svg[role='img']").count()) >= 1, "ต้องมี QR");
  await noHScroll(P, "projector lobby");
});

// ───────── ผู้เล่น 3 แท็บ ─────────
const A = await joinAs(ctx, PIN, 5, "a");
const B = await joinAs(ctx, PIN, 12, "b");
const C = await joinAs(ctx, PIN, 21, "c");
for (const pg of [A, B, C]) await pg.setViewportSize({ width: 360, height: 800 });
let B2 = B;
await step("ผู้เล่น 3 แท็บเข้าห้อง (เลขที่ 5, 12, 21) → ครูและจอโปรเจกเตอร์เห็น 3 คน + เลขที่ที่เข้าแล้ว", async () => {
  await T.waitForFunction(() => Number.parseInt(document.querySelector('[data-testid="joined-count"]')?.textContent ?? "", 10) === 3, null, { timeout: 20000 });
  await P.waitForFunction(() => Number.parseInt(document.querySelector('[data-testid="joined-count"]')?.textContent ?? "", 10) === 3, null, { timeout: 20000 });
  const chips = (await P.locator('[data-testid="chips"]').innerText()).replace(/\s+/g, " ");
  for (const n of ["5", "12", "21"]) assert.ok(new RegExp(`\\b${n}\\b`).test(chips), `จอโปรเจกเตอร์ไม่แสดงเลขที่ ${n}: ${chips}`);
  await shot(P, "projector-01-lobby");
});
await step("เลขที่ซ้ำ: เครื่องที่สองใช้เลขที่ 12 ถูกปฏิเสธ → ครูปลดล็อกเลขที่ 12 → เครื่องใหม่เข้าได้ (เครื่องเดิมถูกปลดสิทธิ์)", async () => {
  const D = await ctx.newPage();
  await D.setViewportSize({ width: 360, height: 800 });
  await D.goto(`${BASE}/?device=dup`);
  await D.fill("#pin-input", PIN);
  await D.click("button[type=submit]");
  await D.fill("#no-input", "12");
  await D.click("button[type=submit]");
  await D.waitForSelector('[data-testid="join-taken"]');
  assert.match(await body(D), /เลขที่ 12 มีเครื่องอื่นใช้อยู่แล้ว/);
  await T.click('[data-testid="chips"] button[data-n="12"]');
  const dlg = T.locator('[role="dialog"]');
  await dlg.waitFor();
  await dlg.locator('[data-testid="unlock-confirm"]').click();
  await dlg.waitFor({ state: "detached" });
  await T.waitForSelector('[data-testid="chips"] button[data-n="12"].unl');
  await D.click('button:has-text("แก้เลขที่")');
  await D.fill("#no-input", "12");
  await D.click("button[type=submit]");
  await D.waitForSelector('[data-testid="waiting"], [data-testid="exam-intro"]', { timeout: 20000 });
  B2 = D;
  await B.close();
});

// ───────── ตัวช่วยครู ─────────
const clickCta = async (expectLabel) => {
  await T.waitForFunction((l) => document.querySelector('[data-testid="cta"]')?.textContent?.trim() === l && !document.querySelector('[data-testid="cta"]').disabled, expectLabel, { timeout: 60000 });
  await tid(T, "cta").click();
};
const remaining0 = () => T.waitForFunction(() => document.querySelector('[data-testid="remaining-n"]')?.textContent?.trim() === "0", null, { timeout: 90000 });
const players = [A, B2, C];
const all = (fn) => Promise.all(players.map((p) => fn(p)));
const allSeq = async (fn) => {
  for (const p of players) await fn(p); // ด่านที่กดค้าง/ลากตามเวลาจริง: เล่นทีละแท็บ (กันแท็บพื้นหลังถูกหน่วง)
};

await step("สอบก่อนเรียน: ครูเปิด → ผู้เล่น 3 คนสอบและส่ง → ครูเห็นยังไม่เสร็จ 0", async () => {
  await clickCta("เปิดสอบก่อนเรียน");
  await T.waitForSelector('h2:has-text("สอบก่อนเรียน")');
  await all(async (p) => { // พร้อมกัน 3 แท็บ (เดิมเลี่ยงด้วยการสอบทีละแท็บเพราะ mock-store เขียนทับกัน — แก้ที่ต้นเหตุแล้ว: Dev 3 fix 1)
    await p.waitForSelector('[data-testid="exam-intro"]', { timeout: 30000 });
    await playExam(p);
  });
  await remaining0();
});

const podiumCheck = async (label, scope) => {
  await tid(T, "podium-btn").click();
  await P.waitForSelector('[data-testid="slot-1"]', { timeout: 20000 });
  await sleep(14000); // รอแอนิเมชัน 3→2→1 จบ (SPEC ข้อ 6)
  const slots = await P.locator('[data-testid^="slot-"]').count();
  assert.ok(slots >= 1 && slots <= 3, `${label}: ช่องอันดับบนจอ ${slots} (ต้อง 1-3)`);
  const txt = (await P.locator("body").innerText()).replace(/\s+/g, " ");
  assert.ok(!/นาย|นางสาว|ชื่อ-สกุล/.test(txt), `${label}: พบชื่อบนจอโปรเจกเตอร์`);
  assert.ok(!/\d+(\.\d+)?\s*%/.test(txt), `${label}: พบเปอร์เซ็นต์/คะแนนบนจอโปรเจกเตอร์`);
  const nums = await P.locator('[data-testid^="slot-"]').allInnerTexts();
  const found = new Set((nums.join(" ").match(/\b\d{1,2}\b/g) ?? []).map(Number).filter((n) => [5, 12, 21].includes(n)));
  assert.ok(found.size >= 1, `${label}: ไม่พบเลขที่ผู้เล่นบนแท่น ${nums.join("|")}`);
  await noHScroll(P, `${label} projector`);
  if (scope === "m1") await shot(P, "projector-03-podium");
  await tid(T, "podium-btn").click(); // กลับ auto
  await sleep(800);
};

const runMission = async (m, play, label) => {
  await step(`ด่าน ${m}: ครูเปิด → ผู้เล่นเล่นจนส่งผล → ครูเห็นยังไม่เสร็จ 0 (${label})`, async () => {
    await clickCta(m === 1 ? "ปิดสอบ และเปิดด่าน 1" : `เปิดด่าน ${m}`);
    await T.waitForSelector(`h2:has-text("ด่าน ${m} ")`);
    await (m === 1 ? all : allSeq)(play);
    await remaining0();
    if (m === 1) {
      await P.waitForSelector('[data-testid="stat-done"]', { timeout: 20000 });
      await shot(T, "teacher-02-control");
    }
  });
  await step(`ด่าน ${m}: ครูกดปิดด่าน → ยืนยัน → นับถอยหลัง 30 วินาทีจริง (ไม่มีปุ่มยกเลิก; จอโปรเจกเตอร์เห็นวงแหวน) → ปิดด่าน`, async () => {
    await clickCta(`ปิดด่าน ${m} และเปิดเฉลย`);
    await T.locator('[role="alertdialog"] [data-testid="close-confirm"]').click();
    await tid(T, "countdown").waitFor();
    const t0 = Date.now();
    for (const p of players) { // ผู้เล่นอยู่หน้าเดิม เห็นแถบเล็ก ไม่มีหน้า between เต็มจอ (Dev 5)
      await p.waitForSelector('[data-testid="closing-banner"]', { timeout: 15000 });
      assert.equal(await tid(p, "between").count(), 0, "ระหว่างนับถอยหลังต้องไม่มีหน้า between เต็มจอ");
      assert.equal(await tid(p, "closing-banner").getAttribute("aria-live"), "polite");
    }
    assert.equal(await T.locator("button", { hasText: /ยกเลิก/ }).count(), 0, "ห้ามมีปุ่มยกเลิก");
    await tid(P, "closing-seconds").waitFor({ timeout: 15000 });
    if (m === 1) await shot(P, "projector-02-progress");
    await T.waitForSelector(`h2:has-text("ด่าน ${m} ปิดแล้ว")`, { timeout: 60000 });
    const sec = (Date.now() - t0) / 1000;
    assert.ok(sec >= 24, `ปิดเร็วเกินไป ${sec}s`);
    console.log(`      (ด่าน ${m} ปิดหลัง ${sec.toFixed(1)} วินาที)`);
    for (const p of players) await p.waitForSelector('[data-testid="between"][data-state="waiting-next"]', { timeout: 30000 }); // หมดเวลา → หน้ารอด่านถัดไปเหมือนเดิม
  });
  await step(`ด่าน ${m}: แท่นรางวัลรายด่านบนจอโปรเจกเตอร์ แสดงเฉพาะเลขที่ ≤ 3 อันดับ ไม่มีชื่อ/คะแนน`, async () => {
    await podiumCheck(`podium m${m}`, `m${m}`);
  });
};

await runMission(1, playMission1, "เลือกอุปกรณ์");
await runMission(2, async (p) => {
  await playMission2UntilSubmit(p);
  await submitResult(p);
}, "NaCl ผลึก");
await runMission(3, (p) => playMission3(p), "เจือจาง NaCl");
await runMission(4, playMission4, "KMnO₄");

await step("สอบหลังเรียน: ครูเปิด → ผู้เล่น 3 คนสอบและส่ง", async () => {
  await clickCta("เปิดสอบหลังเรียน");
  await T.waitForSelector('h2:has-text("สอบหลังเรียน")');
  await all(async (p) => { // พร้อมกัน 3 แท็บ (เดิมเลี่ยงด้วยการสอบทีละแท็บเพราะ mock-store เขียนทับกัน — แก้ที่ต้นเหตุแล้ว: Dev 3 fix 1)
    await p.waitForSelector('[data-testid="exam-intro"][data-phase="post"]', { timeout: 60000 });
    await playExam(p);
  });
  await remaining0();
});
await step("ครู: ปิดสอบและจบเกม → ผู้เล่นเห็นหน้าจบเกม; แท่นรางวัลอันดับรวม 4 ด่านบนจอโปรเจกเตอร์", async () => {
  await clickCta("ปิดสอบ และจบเกม");
  await T.waitForSelector("h2:has-text('จบเกมแล้ว')", { timeout: 30000 });
  await all((p) => p.waitForSelector('[data-testid="finish"]', { timeout: 60000 }));
  await T.waitForFunction(() => /แสดงแท่นรางวัลอันดับรวม/.test(document.querySelector('[data-testid="cta"]')?.textContent ?? ""), null, { timeout: 15000 });
  await tid(T, "cta").click();
  await P.waitForSelector('[data-testid="slot-1"]', { timeout: 20000 });
  await sleep(14000);
  const slots = await P.locator('[data-testid^="slot-"]').count();
  assert.ok(slots >= 1 && slots <= 3, `แท่นรวม ${slots} ช่อง`);
  const txt = (await P.locator("body").innerText()).replace(/\s+/g, " ");
  assert.ok(!/นาย|นางสาว|ชื่อ-สกุล/.test(txt) && !/\d+(\.\d+)?\s*%/.test(txt), "จอโปรเจกเตอร์ต้องไม่มีชื่อ/คะแนน");
  await shot(P, "projector-03-podium-overall");
});

// ───────── แดชบอร์ด + Export ─────────
await step("แดชบอร์ดวิจัย: สรุป 3 ด้าน + คำแนะนำ + ตารางรายบุคคล 3 แถว ไม่มีชื่อ", async () => {
  await T.goto(`${BASE}/teacher/results?room=${ROOM}`);
  await T.waitForSelector('[data-testid="export-open"]', { timeout: 20000 });
  await sleep(1200);
  await noHScroll(T, "dashboard");
  await noNames(T, "dashboard");
  const t = await body(T);
  assert.ok(t.includes("สรุป") || t.includes("ข้อผิดพลาด"), "ไม่พบสรุปข้อผิดพลาด");
  await shot(T, "teacher-03-dashboard");
});
await step("Export Excel: ดาวน์โหลด .xlsx จริง → อ่านกลับ: 4 แผ่น, รายบุคคล 3 แถว (5, 12, 21), ไม่มีคอลัมน์ชื่อ", async () => {
  await T.click('[data-testid="export-open"]');
  await T.waitForSelector('[data-testid="export-dialog"]');
  const [dl] = await Promise.all([T.waitForEvent("download", { timeout: 20000 }), T.click('[data-testid="export-download"]')]);
  const file = path.join(tmp, dl.suggestedFilename());
  await dl.saveAs(file);
  const wb = XLSX.readFile(file);
  assert.equal(wb.SheetNames.length, 4, wb.SheetNames.join(","));
  const ind = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null });
  assert.deepEqual(ind.map((r) => r["เลขที่"]).sort((a, b) => a - b), [5, 12, 21]);
  for (const sn of wb.SheetNames) for (const h of Object.keys(XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1 })[0] ?? {})) assert.ok(!/ชื่อ|name/i.test(String(h)), `คอลัมน์ชื่อใน ${sn}`);
  const heads = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })[0];
  assert.ok(heads.includes("ด่าน 1 ความแม่นยำครั้งแรก") && heads.includes("ด่าน 4 ความแม่นยำครั้งดีสุด"));
  for (const r of ind) assert.ok(typeof r["คะแนนสอบก่อน"] === "number" && typeof r["คะแนนสอบหลัง"] === "number", `สอบก่อน/หลังเลขที่ ${r["เลขที่"]}`);
  console.log(`      (${dl.suggestedFilename()} แผ่น: ${wb.SheetNames.join(" | ")})`);
});
await step("ไม่มี error ของหน้าเว็บ (pageerror) ตลอดคาบ", async () => {
  assert.deepEqual(errors, []);
});

await browser.close();
const f = failures();
console.log(f ? `\n✗ ล้ม ${f} ขั้น` : "\n✓ เดินครบคาบผ่านทุกขั้น");
process.exit(f ? 1 : 0);
