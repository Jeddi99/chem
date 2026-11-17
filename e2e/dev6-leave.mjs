/**
 * ปุ่ม "กลับไปหน้าแรก" ที่หน้าจบเกม (การ์ด Dev 6) — Chrome จริง โหมด mock
 *   ใช้: TEACHER_CODE=chem-demo-2026 npm run dev -- -p 3100   แล้ว   node e2e/dev6-leave.mjs [กว้าง] [สูง]      (ค่าเริ่มต้น 360 800; ใช้ได้ที่ 320 700)
 *   ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพ leave-1-finish / leave-2-dialog / leave-3-pin ชื่อ ...-<กว้าง>x<สูง>.png
 *
 * ผู้เล่นเลขที่ 14 เล่นจริง (สอบก่อน + ด่าน 1) แล้วครูเปิดขั้นจนจบเกม · เลขที่ 15 เป็นเครื่องที่สองที่ค้างหน้าจบเกมไว้ (ต้องไม่กระทบ)
 * ตรวจ: ปุ่มรองอยู่ใต้ปุ่มเฉลย (ปุ่มหลักยังเป็นเฉลย) · ไม่มีปุ่มนี้ในหน้าอื่น · กด "อยู่ต่อ"/Esc ไม่มีอะไรเปลี่ยน (localStorage, ที่เก็บ, ที่อยู่, ตำแหน่งเลื่อน, โฟกัสกลับที่ปุ่ม)
 *   · โฟกัสถูกกักในหน้าต่าง (Tab/Shift+Tab วน, พื้นหลังโฟกัสไม่ได้) · หน้าต่างและข้อความไม่ล้นที่ขนาดจอ
 *   · ยืนยันออก → หน้า PIN, session ถูกล้าง token คงเดิม, รีเฟรชยังอยู่หน้า PIN, ที่เก็บ (ผู้เล่น/ครั้งที่ทำ/สอบ) ไม่เปลี่ยนเลย, Export Excel จริงยังมีเลขที่ 14
 *   · ลิงก์ QR (?pin=&device=) ออกแล้ว ?pin= ถูกตัด ?device= คงเดิม รีเฟรชแล้วช่อง PIN ว่าง
 */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { BASE, Dev, failures, launch, layoutProblems, newContext, shot, step } from "./helpers.mjs";
import { joinAs, playExam, playMission1 } from "./play.mjs";

const XLSX = createRequire(import.meta.url)("xlsx");
const CODE = process.env.TEACHER_CODE || "chem-demo-2026";
const W = Number(process.argv[2] || 360);
const H = Number(process.argv[3] || 800);
const SIZE = `${W}x${H}`;
const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const bodyText = (p) => p.locator("body").innerText();
const LEAVE = "กลับไปหน้าแรก";
const DETAIL = "ออกจากห้องเกมนี้และกลับไปหน้าใส่ PIN คะแนนของเธอถูกบันทึกแล้ว แต่จะกลับมาดูอันดับและเฉลยในเครื่องนี้ไม่ได้";

const readDb = (p) => p.evaluate(() => JSON.stringify(window.__chemcraftMock.mockInternals.readDb()));
const deviceRec = (p, name = "main") => p.evaluate((n) => JSON.parse(localStorage.getItem(`chemcraft:device:${n}`) ?? "null"), name);
const noLeave = async (p, label) => {
  assert.equal(await rid(p, "finish-leave").count(), 0, `${label}: ต้องไม่มีปุ่ม`);
  assert.ok(!(await bodyText(p)).includes(LEAVE), `${label}: ต้องไม่มีข้อความ "${LEAVE}"`);
};
const activeId = (p) => p.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName ?? null);
const scrollTop = (p) => p.evaluate(() => document.querySelector('[data-testid="finish"]').scrollTop);
const scrollToBottom = (p) => p.evaluate(() => { const s = document.querySelector('[data-testid="finish"]'); s.scrollTop = s.scrollHeight; });
const check = async (p, label) => {
  const problems = await layoutProblems(p);
  assert.deepEqual(problems, [], `${label}: ${problems.join(" | ")}`);
};

const browser = await launch();
const ctx = await newContext(browser, W, H);
const login = await ctx.request.post(`${BASE}/api/teacher/login`, { data: { code: CODE } });
assert.ok(login.ok(), `ล็อกอินครูไม่สำเร็จ (${login.status()}) — ตั้ง TEACHER_CODE ให้ตรงกับเซิร์ฟเวอร์`);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/2");
const roomId = await dev.page.evaluate((pin) => Object.values(window.__chemcraftMock.mockInternals.readDb().rooms).find((r) => r.pin === pin).id, PIN);
console.log(`กลับไปหน้าแรกที่หน้าจบเกม ที่ ${SIZE} · PIN ${PIN}`);

let A;
let B;
await step("เข้าห้อง: เลขที่ 14 (เครื่องหลัก) + เลขที่ 15 (เครื่อง b) + ผู้เล่นจำลอง · ยังไม่มีปุ่มกลับไปหน้าแรก", async () => {
  A = await joinAs(ctx, PIN, 14);
  B = await joinAs(ctx, PIN, 15, "b");
  await dev.addBots(8);
  await noLeave(A, "หน้ารอครู");
});
await dev.next(); // pretest
await step("สอบก่อนเรียน: ไม่มีปุ่ม", async () => {
  await A.waitForSelector('[data-testid="exam-intro"]');
  await noLeave(A, "หน้าก่อนสอบ");
  await playExam(A);
  await noLeave(A, "หน้าส่งสอบแล้ว");
});
await dev.next(); // mission-1
await step("ด่าน 1: เล่นจริงถึงหน้าผล · ไม่มีปุ่ม", async () => {
  await playMission1(A);
  await noLeave(A, "หน้าผลด่าน 1");
  await dev.botsFinish(1);
});
await dev.next(5); // mission-2 → 3 → 4 → posttest → closed
await step("ขึ้นหน้าจบเกม: มีปุ่มรอง 'กลับไปหน้าแรก' ใต้ปุ่มเฉลย ปุ่มหลักยังเป็นเฉลย", async () => {
  await A.waitForSelector('[data-testid="finish"]');
  await B.waitForSelector('[data-testid="finish"]');
  assert.equal(await rid(A, "finish-leave").count(), 1);
  assert.equal((await rid(A, "finish-leave").innerText()).trim(), LEAVE);
  const r = await A.evaluate(() => {
    const a = document.querySelector('[data-testid="finish-answers"]');
    const l = document.querySelector('[data-testid="finish-leave"]');
    const ab = a.getBoundingClientRect();
    const lb = l.getBoundingClientRect();
    return { aPrimary: a.classList.contains("primary"), lPrimary: l.classList.contains("primary"), below: lb.top >= ab.bottom - 0.5, sameWidth: Math.abs(lb.width - ab.width) < 1, lh: lb.height, ah: ab.height, aText: a.textContent.trim() };
  });
  assert.equal(r.aPrimary, true, "ปุ่มเฉลยเป็นปุ่มหลัก");
  assert.equal(r.lPrimary, false, "ปุ่มกลับไปหน้าแรกเป็นปุ่มรอง");
  assert.equal(r.below, true, "ปุ่มกลับไปหน้าแรกอยู่ใต้ปุ่มเฉลย");
  assert.equal(r.sameWidth, true);
  assert.ok(r.lh >= 44, `สูง ${r.lh}`);
  assert.match(r.aText, /^ดูเฉลย/);
  await scrollToBottom(A);
  await check(A, "หน้าจบเกม");
  await shot(A, `leave-1-finish-${SIZE}`);
});
await step("หน้าเฉลย (เข้าจากหน้าจบเกม) ไม่มีปุ่มนี้ แล้วย้อนกลับมาหน้าจบเกมได้", async () => {
  await rid(A, "finish-answers").click();
  await A.waitForSelector('[data-testid="answers"]');
  await noLeave(A, "หน้าเฉลย");
  await rid(A, "header-back").click();
  await A.waitForSelector('[data-testid="finish"]');
});

// ───────── อยู่ต่อ (กดปุ่ม) ─────────
let before;
const snapshot = async (p) => ({ db: await readDb(p), dev: JSON.stringify(await deviceRec(p)), url: p.url(), text: await rid(p, "finish").evaluate((e) => [...e.children].filter((c) => c.getAttribute("data-testid") !== "leave-confirm" && !c.classList.contains("scrim")).map((c) => c.innerText).join("\n")), top: await scrollTop(p) });
const same = (a, b, label) => {
  assert.equal(b.db, a.db, `${label}: ที่เก็บเปลี่ยน`);
  assert.equal(b.dev, a.dev, `${label}: localStorage ของเครื่องเปลี่ยน`);
  assert.equal(b.url, a.url, `${label}: ที่อยู่เปลี่ยน`);
  assert.equal(b.text, a.text, `${label}: เนื้อหาหน้าเปลี่ยน`);
  assert.equal(b.top, a.top, `${label}: ตำแหน่งเลื่อนเปลี่ยน`);
};
await step("กดปุ่ม → หน้าต่างยืนยัน: ข้อความตามสั่ง, role=dialog aria-modal, โฟกัสที่ 'อยู่ต่อ', อยู่ในกรอบจอ ไม่ล้น", async () => {
  await scrollToBottom(A);
  before = await snapshot(A);
  const sc = await A.evaluate(() => { const s = document.querySelector('[data-testid="finish"]'); return { sh: s.scrollHeight, ch: s.clientHeight }; });
  if (sc.sh > sc.ch) assert.ok(before.top > 0, `หน้ายาวกว่าจอ (${sc.sh} > ${sc.ch}) ต้องเลื่อนลงล่างสุดแล้ว: top ${before.top}`);
  console.log(`      หน้าจบเกมสูง ${sc.sh} px ในกรอบ ${sc.ch} px · ตำแหน่งเลื่อนก่อนเปิดหน้าต่าง ${before.top} px (ทดสอบคืนตำแหน่ง${sc.sh > sc.ch ? "จริง" : " — หน้าไม่ยาวกว่าจอ จึงไม่ได้ทดสอบส่วนนี้"})`);
  await rid(A, "finish-leave").click();
  await A.waitForSelector('[data-testid="leave-confirm"]');
  const d = rid(A, "leave-confirm");
  assert.equal(await d.getAttribute("role"), "dialog");
  assert.equal(await d.getAttribute("aria-modal"), "true");
  assert.equal(await d.getAttribute("aria-label"), "ยืนยันออกจากห้องเกม");
  const t = await d.innerText();
  assert.ok(t.includes(DETAIL), `ข้อความ: ${t}`);
  assert.equal((await rid(A, "leave-stay").innerText()).trim(), "อยู่ต่อ");
  assert.equal((await rid(A, "leave-go").innerText()).trim(), "ออกจากห้องเกม");
  assert.equal(await activeId(A), "leave-stay", "โฟกัสเริ่มที่ปุ่มที่ปลอดภัย (อยู่ต่อ)");
  assert.equal(await A.evaluate(() => document.querySelector('[data-testid="finish"] > .col').hasAttribute("inert")), true, "พื้นหลังโฟกัส/กดไม่ได้");
  const geo = await A.evaluate(() => {
    const phone = document.querySelector("#phone").getBoundingClientRect();
    const d = document.querySelector('[data-testid="leave-confirm"]');
    const b = d.getBoundingClientRect();
    const kids = [...d.querySelectorAll("h2, p, button")].map((e) => ({ tag: e.tagName, over: e.scrollWidth > e.clientWidth + 1, r: e.getBoundingClientRect().right, l: e.getBoundingClientRect().left }));
    return { inside: b.left >= phone.left - 0.5 && b.right <= phone.right + 0.5 && b.top >= phone.top - 0.5 && b.bottom <= phone.bottom + 0.5, top: b.top, bottom: b.bottom, left: b.left, right: b.right, kidsOver: kids.filter((k) => k.over || k.r > phone.right + 0.5 || k.l < phone.left - 0.5), h: b.height, docOver: document.documentElement.scrollWidth > window.innerWidth };
  });
  assert.equal(geo.inside, true, `หน้าต่างอยู่ในกรอบจอ ${JSON.stringify(geo)}`);
  assert.deepEqual(geo.kidsOver, [], "ข้อความ/ปุ่มไม่ล้น");
  assert.equal(geo.docOver, false);
  console.log(`      หน้าต่างสูง ${Math.round(geo.h)} px บนจอ ${SIZE}`);
  await check(A, "หน้าต่างยืนยัน");
  await shot(A, `leave-2-dialog-${SIZE}`);
});
await step("กด 'อยู่ต่อ' → หน้าต่างหาย ไม่มีอะไรเปลี่ยน (localStorage, ที่เก็บ, ที่อยู่, เนื้อหา, ตำแหน่งเลื่อน) โฟกัสกลับที่ปุ่ม", async () => {
  await rid(A, "leave-stay").click();
  await A.waitForSelector('[data-testid="leave-confirm"]', { state: "detached" });
  assert.equal(await activeId(A), "finish-leave", "โฟกัสกลับที่ปุ่มที่เปิดหน้าต่าง");
  assert.equal(await A.evaluate(() => document.querySelector('[data-testid="finish"] > .col').hasAttribute("inert")), false);
  same(before, await snapshot(A), "อยู่ต่อ");
});

// ───────── คีย์บอร์ด ─────────
await step("คีย์บอร์ด: Enter เปิด → Tab/Shift+Tab วนอยู่ในหน้าต่าง · พื้นหลังโฟกัสไม่ได้", async () => {
  await A.keyboard.press("Enter"); // โฟกัสอยู่ที่ปุ่ม "กลับไปหน้าแรก"
  await A.waitForSelector('[data-testid="leave-confirm"]');
  assert.equal(await activeId(A), "leave-stay");
  const seq = [];
  for (let i = 0; i < 5; i++) {
    await A.keyboard.press("Tab");
    seq.push(await activeId(A));
  }
  assert.deepEqual(seq, ["leave-go", "leave-stay", "leave-go", "leave-stay", "leave-go"], `Tab วน: ${seq}`);
  const back = [];
  for (let i = 0; i < 3; i++) {
    await A.keyboard.press("Shift+Tab");
    back.push(await activeId(A));
  }
  assert.deepEqual(back, ["leave-stay", "leave-go", "leave-stay"], `Shift+Tab วน: ${back}`);
  // พยายามโฟกัสปุ่ม/ตัวอื่นด้านหลังด้วยโค้ด (เช่น เครื่องมือช่วย) → ไม่ได้ ยังอยู่ในหน้าต่าง
  await A.evaluate(() => document.querySelector('[data-testid="finish-answers"]').focus());
  assert.ok(["leave-stay", "leave-go"].includes(await activeId(A)), `โฟกัสหลุด: ${await activeId(A)}`);
  await A.evaluate(() => document.body.focus());
  await A.keyboard.press("Tab");
  assert.ok(["leave-stay", "leave-go"].includes(await activeId(A)), `Tab จาก body ต้องเข้าหน้าต่าง: ${await activeId(A)}`);
});
await step("กด Esc = อยู่ต่อ: หน้าต่างหาย ไม่มีอะไรเปลี่ยน โฟกัสกลับที่ปุ่ม และ Esc เมื่อไม่มีหน้าต่างไม่ทำอะไร", async () => {
  await A.keyboard.press("Escape");
  await A.waitForSelector('[data-testid="leave-confirm"]', { state: "detached" });
  assert.equal(await activeId(A), "finish-leave");
  same(before, await snapshot(A), "Esc");
  await A.keyboard.press("Escape");
  assert.equal(await rid(A, "finish").count(), 1);
  same(before, await snapshot(A), "Esc ตอนไม่มีหน้าต่าง");
  assert.equal(await A.locator("#pin-input").count(), 0);
});

// ───────── ยืนยันออก ─────────
let rec0;
let dbBefore;
await step("กด 'ออกจากห้องเกม' → หน้าใส่ PIN · session ถูกล้าง token เครื่องคงเดิม · ที่เก็บไม่เปลี่ยนเลย", async () => {
  rec0 = await deviceRec(A);
  assert.ok(rec0.session && rec0.session.studentNumber === 14, "ก่อนออกมี session");
  dbBefore = await readDb(A);
  await rid(A, "finish-leave").click();
  await rid(A, "leave-go").click();
  await A.waitForSelector("#pin-input");
  assert.equal(await rid(A, "finish").count(), 0);
  assert.equal(await rid(A, "leave-confirm").count(), 0);
  const rec1 = await deviceRec(A);
  assert.equal(rec1.session, null, "session ถูกล้าง");
  assert.equal(rec1.token, rec0.token, "token เครื่องคงเดิม (การจองเลขที่ไม่ถูกปลด)");
  assert.deepEqual(rec1.flags, {});
  assert.equal(await readDb(A), dbBefore, "ที่เก็บ (ผู้เล่น/ครั้งที่ทำ/คำตอบสอบ) ต้องไม่เปลี่ยนเลย");
  assert.equal(await A.locator("#pin-input").inputValue(), "");
  assert.ok(!(await bodyText(A)).includes("เลขที่ 14"), "หน้า PIN ไม่โชว์เลขที่เดิม");
  await shot(A, `leave-3-pin-${SIZE}`);
  await check(A, "หน้า PIN หลังออก");
});
await step("รีเฟรชแล้วยังอยู่หน้า PIN (ไม่เด้งกลับห้อง) ที่เก็บยังเหมือนเดิม", async () => {
  await A.reload();
  await A.waitForSelector("#pin-input");
  await A.waitForTimeout(1500);
  assert.equal(await rid(A, "finish").count(), 0);
  assert.equal((await deviceRec(A)).session, null);
  assert.equal(await readDb(A), dbBefore);
});
await step("เครื่อง b (เลขที่ 15) ที่ค้างหน้าจบเกมไม่กระทบ", async () => {
  await B.waitForTimeout(3500); // เกินรอบตรวจ session ของเครื่อง (3 วินาที)
  assert.equal(await rid(B, "finish").count(), 1);
  assert.equal(await rid(B, "finish-leave").count(), 1);
  assert.ok((await deviceRec(B, "b")).session);
});
await step("ห้องจบแล้วเข้ากลับด้วยเลขที่ 14 ไม่ได้ (ตรงกับข้อความในหน้าต่างยืนยัน) และข้อมูลยังเหมือนเดิม", async () => {
  await A.fill("#pin-input", PIN);
  await A.click("button[type=submit]");
  await A.waitForFunction(() => /ไม่พบห้องเกมที่ใช้ PIN นี้/.test(document.body.innerText));
  assert.equal(await A.locator("#no-input").count(), 0);
  assert.equal(await readDb(A), dbBefore);
});
await step("Export Excel จริงจากหน้าครู: เลขที่ 14 ยังอยู่ (คะแนนด่าน 1, ครั้งที่ทำ, ข้อสอบก่อน)", async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), "dev6-export-"));
  const res = await ctx.newPage();
  await res.setViewportSize({ width: 1366, height: 768 });
  await res.goto(`${BASE}/teacher/results?room=${roomId}`);
  await res.waitForSelector('[data-testid="export-open"]', { timeout: 30000 });
  await res.click('[data-testid="export-open"]');
  await res.waitForSelector('[data-testid="export-dialog"]');
  const [dl] = await Promise.all([res.waitForEvent("download", { timeout: 20000 }), res.click('[data-testid="export-download"]')]);
  const file = path.join(tmp, dl.suggestedFilename());
  await dl.saveAs(file);
  const wb = XLSX.readFile(file);
  const ind = XLSX.utils.sheet_to_json(wb.Sheets["รายบุคคล"], { defval: null });
  const row = ind.find((r) => r["เลขที่"] === 14);
  assert.ok(row, `ไม่พบเลขที่ 14 ในแผ่นรายบุคคล (มี ${ind.map((r) => r["เลขที่"])})`);
  const m1 = Object.entries(row).filter(([k, v]) => /^ด่าน 1 /.test(k) && typeof v === "number");
  assert.ok(m1.length > 0, "ด่าน 1 ของเลขที่ 14 ต้องมีตัวเลขคะแนน");
  assert.equal(typeof row["คะแนนสอบก่อน"], "number", "คะแนนสอบก่อนของเลขที่ 14");
  const att = XLSX.utils.sheet_to_json(wb.Sheets["ทุกครั้งที่ทำ"], { defval: null }).filter((r) => r["เลขที่"] === 14);
  assert.ok(att.length >= 1, "ทุกครั้งที่ทำ ต้องมีของเลขที่ 14");
  const exam = XLSX.utils.sheet_to_json(wb.Sheets["ข้อสอบ"], { defval: null }).find((r) => r["เลขที่"] === 14);
  assert.ok(exam, "แผ่นข้อสอบต้องมีเลขที่ 14");
  console.log(`      ${dl.suggestedFilename()}: รายบุคคล ${ind.length} แถว (เลขที่ 14: ${m1.length} ช่องคะแนนด่าน 1) · ทุกครั้งที่ทำของเลขที่ 14 ${att.length} แถว`);
  await res.close();
});

// ───────── ลิงก์ QR (?pin=&device=) ─────────
await step("ลิงก์ QR: ออกจากห้องแล้ว ?pin= ถูกตัด ?device= คงเดิม รีเฟรชแล้วช่อง PIN ว่าง ไม่มีข้อความผิดพลาด", async () => {
  await dev.page.bringToFront();
  await dev.reset();
  const pin2 = await dev.createRoom("ม.4/3");
  const Q = await ctx.newPage();
  await Q.goto(`${BASE}/?device=q&pin=${pin2}`);
  await Q.fill("#no-input", "7");
  await Q.click("button[type=submit]");
  await Q.waitForSelector('[data-testid="waiting"], [data-testid="exam-intro"]');
  await dev.next(7); // → closed
  await Q.waitForSelector('[data-testid="finish"]');
  await Q.click('[data-testid="finish-leave"]');
  await Q.click('[data-testid="leave-go"]');
  await Q.waitForSelector("#pin-input");
  const u = new URL(Q.url());
  assert.equal(u.searchParams.has("pin"), false, `ที่อยู่ยังมี pin: ${Q.url()}`);
  assert.equal(u.searchParams.get("device"), "q");
  await Q.reload();
  await Q.waitForSelector("#pin-input");
  await Q.waitForTimeout(800);
  assert.equal(await Q.locator("#pin-input").inputValue(), "");
  assert.ok(!/ไม่พบห้องเกม/.test(await bodyText(Q)), "ไม่ควรขึ้นข้อความ PIN ผิดทันที");
  assert.equal((await deviceRec(Q, "q")).session, null);
  await Q.close();
});

await browser.close();
console.log(failures() === 0 ? "ผ่านทุกขั้น" : `ไม่ผ่าน ${failures()} ขั้น`);
process.exit(failures() === 0 ? 0 : 1);
