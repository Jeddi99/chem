/**
 * QA probe Dev 6 (มะลิ·QA) — เสริมจาก e2e/dev6-leave.mjs ของ Dev ที่ไม่ได้ตรวจ
 *   node evidence/qa-dev6/qa-probe.mjs [กว้าง] [สูง]   (เซิร์ฟเวอร์ :3100 โหมด mock, TEACHER_CODE=chem-demo-2026)
 * ตรวจ: (1) scrim ครอบทั้งจอและบังเนื้อหาจริง (elementFromPoint) + สีจาง  (2) คลิกพื้นหลัง/scrim ไม่ปิดหน้าต่าง ไม่ออกห้อง
 *       (3) หน้า "รอด่านถัดไป/ไม่เสร็จ" (between) และหน้ารอครู ไม่มีปุ่ม  (4) ส่วนหัว (PlainHeader) โฟกัสไม่ได้ขณะเปิดหน้าต่าง
 *       (5) กด "ออกจากห้องเกม" ซ้ำเร็ว ๆ ไม่พัง  (6) เครื่องที่ออกแล้ว: ที่เก็บยังมีคะแนน (Export ทำใน e2e Dev แล้ว ไม่ซ้ำ)
 */
import assert from "node:assert/strict";
import { Dev, failures, launch, newContext, step } from "../../e2e/helpers.mjs";
import { joinAs, playExam, playMission1 } from "../../e2e/play.mjs";

const W = Number(process.argv[2] || 320);
const H = Number(process.argv[3] || 700);
const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const browser = await launch();
const ctx = await newContext(browser, W, H);
const login = await ctx.request.post(`http://localhost:3100/api/teacher/login`, { data: { code: "chem-demo-2026" } });
assert.ok(login.ok());
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/2");
console.log(`QA probe Dev 6 ที่ ${W}x${H} · PIN ${PIN}`);

let A;
let C;
await step("เตรียม: เลขที่ 14 เล่นจริง · เลขที่ 16 ไม่เล่น (เพื่อดูหน้า between) · หน้ารอครูไม่มีปุ่ม", async () => {
  A = await joinAs(ctx, PIN, 14);
  C = await joinAs(ctx, PIN, 16, "c");
  await dev.addBots(4);
  assert.equal(await rid(A, "finish-leave").count(), 0);
  assert.equal(await rid(C, "finish-leave").count(), 0);
});
await dev.next();
await playExam(A);
await dev.next();
await playMission1(A);
await dev.botsFinish(1);
await dev.next();
await step("หน้า between ของเลขที่ 14 (ด่าน 2 ยังไม่เริ่ม) และหน้าของเลขที่ 16 ไม่มีปุ่ม/ข้อความ 'กลับไปหน้าแรก'", async () => {
  await A.waitForTimeout(800);
  for (const [p, n] of [[A, 14], [C, 16]]) {
    const txt = await p.locator("body").innerText();
    const ids = await p.evaluate(() => [...document.querySelectorAll("[data-testid]")].map((e) => e.getAttribute("data-testid")).slice(0, 6));
    console.log(`      เลขที่ ${n}: หน้า ${ids.join(",")}`);
    assert.equal(await rid(p, "finish-leave").count(), 0, `เลขที่ ${n}`);
    assert.ok(!txt.includes("กลับไปหน้าแรก"), `เลขที่ ${n}`);
  }
});
await dev.next(4); // 3 → 4 → posttest → closed
await step("หน้าจบเกม: scrim ครอบทั้งกรอบจอ สีจาง และอยู่บนสุดของพื้นหลัง (elementFromPoint ที่ 5 จุด)", async () => {
  await A.waitForSelector('[data-testid="finish"]');
  await C.waitForSelector('[data-testid="finish"]');
  await rid(A, "finish-leave").click();
  await A.waitForSelector('[data-testid="leave-confirm"]');
  const r = await A.evaluate(() => {
    const scrim = document.querySelector(".scrim");
    const sheet = document.querySelector('[data-testid="leave-confirm"]').getBoundingClientRect();
    const sb = scrim.getBoundingClientRect();
    const cs = getComputedStyle(scrim);
    const pts = [[8, 8], [innerWidth / 2, 60], [innerWidth - 8, 120], [innerWidth / 2, sheet.top - 4], [innerWidth / 2, (sheet.top + 40) / 2]];
    const hits = pts.map(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      return { x: Math.round(x), y: Math.round(y), top: el === scrim ? "scrim" : (el?.getAttribute("data-testid") || el?.className || el?.tagName) };
    });
    return { scrimRect: { t: sb.top, l: sb.left, w: sb.width, h: sb.height }, bg: cs.backgroundColor, sheetTop: sheet.top, sheetBottom: sheet.bottom, hits, vw: innerWidth, vh: innerHeight };
  });
  console.log(`      scrim ${JSON.stringify(r.scrimRect)} สี ${r.bg} · แผ่น ${Math.round(r.sheetTop)}–${Math.round(r.sheetBottom)} ของ ${r.vh}`);
  console.log(`      จุดตรวจ: ${r.hits.map((h) => `(${h.x},${h.y})=${h.top}`).join(" ")}`);
  assert.ok(r.scrimRect.t <= 0.5 && r.scrimRect.l <= 0.5 && r.scrimRect.w >= r.vw - 1 && r.scrimRect.h >= r.vh - 1, "scrim ต้องครอบทั้งกรอบ");
  assert.ok(r.bg.startsWith("rgba(") && !r.bg.endsWith(", 0)"), `scrim ต้องมีสีจาง ได้ ${r.bg}`);
  for (const h of r.hits) assert.ok(h.top === "scrim" || h.top === "leave-confirm" || h.top === "leave-stay" || h.top === "leave-go" || String(h.top).includes("sheet"), `จุด (${h.x},${h.y}) บนสุดคือ ${h.top}`);
  assert.ok(r.sheetBottom <= r.vh + 0.5, "แผ่นไม่ล้นล่าง");
});
await step("คลิกพื้นหลัง (scrim) 3 ครั้ง: หน้าต่างยังอยู่ ไม่ออกห้อง โฟกัสยังอยู่ในหน้าต่าง", async () => {
  for (let i = 0; i < 3; i++) await A.mouse.click(W / 2, 40);
  await A.waitForTimeout(300);
  assert.equal(await rid(A, "leave-confirm").count(), 1);
  assert.equal(await rid(A, "finish").count(), 1);
  const act = () => A.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName);
  const afterClick = await act();
  console.log(`      หลังคลิก scrim: activeElement=${afterClick} (สังเกต: ไม่ถูกดึงกลับเข้าหน้าต่างทันที)`);
  // คีย์บอร์ดหลังจากนั้น: Tab/Shift+Tab ต้องเข้าหน้าต่าง ไม่ไปพื้นหลัง · Esc จาก body ต้อง = อยู่ต่อ
  const seq = [];
  await A.keyboard.press("Tab"); seq.push(await act());
  await A.keyboard.press("Tab"); seq.push(await act());
  await A.keyboard.press("Tab"); seq.push(await act());
  await A.mouse.click(W / 2, 40);
  await A.keyboard.press("Shift+Tab"); seq.push(await act());
  console.log(`      Tab,Tab,Tab | คลิก scrim | Shift+Tab → ${seq.join(" → ")}`);
  for (const s of seq) assert.ok(s === "leave-stay" || s === "leave-go", `โฟกัสหลุดไป ${s}`);
  await A.mouse.click(W / 2, 40);
  await A.keyboard.press("Escape");
  await A.waitForTimeout(200);
  assert.equal(await rid(A, "leave-confirm").count(), 0, "Esc จาก body ต้องปิดหน้าต่าง (= อยู่ต่อ)");
  assert.equal(await rid(A, "finish").count(), 1);
  assert.equal(await act(), "finish-leave", "โฟกัสกลับที่ปุ่ม");
  await rid(A, "finish-leave").click();
  await A.waitForSelector('[data-testid="leave-confirm"]');
});
await step("ส่วนหัวและเนื้อหาใต้หน้าต่างโฟกัสไม่ได้ (focus() ตรง ๆ ถูกดึงกลับ) · กด Enter ที่ 'อยู่ต่อ' ปิดหน้าต่าง โฟกัสกลับที่ปุ่ม", async () => {
  const r = await A.evaluate(() => {
    const ans = document.querySelector('[data-testid="finish-answers"]');
    ans.focus();
    return { afterFocusBg: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName, headerFocusables: [...document.querySelectorAll('[data-testid="finish"] > :not(.col):not(.scrim):not([role=dialog]) button, [data-testid="finish"] > header button')].length };
  });
  console.log(`      focus() ปุ่มเฉลยใต้หน้าต่าง → activeElement=${r.afterFocusBg} · ปุ่มในส่วนหัว ${r.headerFocusables}`);
  assert.notEqual(r.afterFocusBg, "finish-answers");
  if (r.afterFocusBg !== "leave-stay") await A.keyboard.press("Tab");
  assert.equal(await A.evaluate(() => document.activeElement?.getAttribute("data-testid")), "leave-stay");
  await A.keyboard.press("Enter");
  await A.waitForTimeout(200);
  assert.equal(await rid(A, "leave-confirm").count(), 0, "Enter ที่ปุ่มอยู่ต่อ (โฟกัสแรก) ต้องปิดหน้าต่าง");
  assert.equal(await A.evaluate(() => document.activeElement?.getAttribute("data-testid")), "finish-leave");
});
await step("กด 'ออกจากห้องเกม' ซ้ำเร็ว ๆ (dblclick): ไปหน้า PIN ไม่มี error ใน console · ที่เก็บไม่เปลี่ยน", async () => {
  const errors = [];
  A.on("pageerror", (e) => errors.push(String(e)));
  A.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const before = await A.evaluate(() => JSON.stringify(window.__chemcraftMock.mockInternals.readDb()));
  await rid(A, "finish-leave").click();
  await rid(A, "leave-go").dblclick();
  await A.waitForSelector("#pin-input");
  await A.waitForTimeout(500);
  const after = await A.evaluate(() => JSON.stringify(window.__chemcraftMock.mockInternals.readDb()));
  assert.equal(after, before, "ที่เก็บต้องไม่เปลี่ยน");
  assert.deepEqual(errors, [], `console errors: ${errors.join(" | ")}`);
  const db = JSON.parse(after);
  const p14 = Object.values(db.players ?? {}).filter((p) => p.studentNumber === 14 || p.number === 14);
  const att14 = Object.values(db.attempts ?? {}).filter((a) => a.studentNumber === 14 || a.number === 14);
  console.log(`      ผู้เล่นเลขที่ 14 ในที่เก็บ ${p14.length} · ครั้งที่ทำ ${att14.length} · keys ที่เก็บ: ${Object.keys(db).join(",")}`);
  assert.ok(p14.length >= 1, "ผู้เล่นเลขที่ 14 ต้องยังอยู่");
});
await step("เลขที่ 16 (เครื่อง c) ยังอยู่หน้าจบเกม มีปุ่ม กด Esc ตอนไม่มีหน้าต่าง ไม่เกิดอะไร", async () => {
  assert.equal(await rid(C, "finish").count(), 1);
  assert.equal(await rid(C, "finish-leave").count(), 1);
  await C.keyboard.press("Escape");
  await C.waitForTimeout(200);
  assert.equal(await rid(C, "finish").count(), 1);
});
await browser.close();
console.log(failures() === 0 ? "ผ่านทุกขั้น" : `ไม่ผ่าน ${failures()} ขั้น`);
process.exit(failures() === 0 ? 0 : 1);
