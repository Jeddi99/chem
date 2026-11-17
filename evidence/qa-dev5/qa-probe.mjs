/**
 * QA probe (Dev 5 review) — อิสระจาก e2e ของ Dev: ผู้เล่น 6 คน อยู่ 6 หน้าต่างกันของด่าน 3 ที่ 320×700 (หรือขนาดที่ส่งมา)
 * ครูกดปิดด่านจริง (นับ 30 วินาทีจริง) แล้วตรวจทุกคนพร้อมกัน:
 *   ไม่มีหน้า between · ไม่มี dialog/แผ่นเพิ่ม · node หน้าเดิม · scrollTop ของทุก element ที่เลื่อนได้ไม่เปลี่ยน · หัวจอไม่ถูกแถบบัง ·
 *   ปุ่มที่กดได้ก่อน ยังกดโดนตัวเอง (elementFromPoint) · โฟกัสไม่เปลี่ยน · แถบไม่ล้น
 * แล้ว: P4 (หยดปรับ) และ P6 (หน้าต่างยืนยัน) ส่งผลทันก่อนหมดเวลา → ต้องถูกนับ; P1-P3 ไม่ส่ง → ไม่เสร็จ; P5 หน้าผล → รอด่านถัดไป
 *   ใช้: node evidence/qa-dev5/qa-probe.mjs [W] [H]   (dev server :3100)
 */
import assert from "node:assert/strict";
import { Dev, failures, launch, newContext, shot, step } from "../../e2e/helpers.mjs";
import { joinAs, playMission3 } from "../../e2e/play.mjs";

const W = Number(process.argv[2] || 320);
const H = Number(process.argv[3] || 700);
const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const tapObj = (p, key) => p.click(`[data-obj="${key}"]`);
const act = (p, id) => p.click(`[data-act-id="${id}"]`);

const browser = await launch();
const ctx = await newContext(browser, W, H);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/9");
console.log(`QA probe ${W}×${H} PIN ${PIN}`);

const STATE = (sel) => {
  const q = (s) => document.querySelector(s);
  const phone = q("#phone").getBoundingClientRect();
  const scrolls = [];
  for (const el of document.querySelectorAll("*")) {
    if (el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY !== "visible") scrolls.push({ tag: el.tagName + "." + [...el.classList].join("."), top: el.scrollTop });
  }
  const bn = q('[data-testid="closing-banner"]');
  const bb = bn ? bn.getBoundingClientRect() : null;
  const header = q(".stu-body header, .stu-body .lab-head, .stu-body [data-testid='lab-header']") || q(".stu-body h1")?.closest("header, div");
  const hb = header ? header.getBoundingClientRect() : null;
  const buttons = [];
  for (const el of document.querySelectorAll("button, [role=radio], [role=button], a[href]")) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx < 0 || cx > innerWidth || cy < 0 || cy > innerHeight) continue;
    const hit = document.elementFromPoint(cx, cy);
    buttons.push({ label: (el.getAttribute("aria-label") || el.getAttribute("data-testid") || el.textContent || "").trim().slice(0, 20), cy: Math.round(cy), ok: !!hit && (el.contains(hit) || hit.contains(el)) });
  }
  return {
    node: !!q(sel) && q(sel).__qa === true,
    between: !!q('[data-testid="between"]'),
    dialogs: document.querySelectorAll('.scrim, [role="dialog"], [role="alertdialog"]').length,
    banner: bb ? { top: bb.top - phone.top, h: bb.height, w: bb.width, clipped: bn.scrollWidth > bn.clientWidth + 1 } : null,
    headerTop: hb ? hb.top - phone.top : null,
    headerTag: header ? header.tagName + "." + [...header.classList].join(".") : null,
    scrolls,
    buttons,
    focus: document.activeElement ? document.activeElement.outerHTML.slice(0, 50) : null,
    text: document.body.innerText,
    sec: q('[data-testid="closing-seconds"]')?.textContent ?? null,
  };
};
const mark = (p, sel) => p.evaluate((s) => void (document.querySelector(s).__qa = true), sel);

const players = {};
await step("เตรียมผู้เล่น 6 คน 6 หน้าของด่าน 3", async () => {
  const nums = [31, 32, 33, 34, 35, 36];
  const dv = ["", "b", "c", "d", "e", "f"];
  for (let i = 0; i < nums.length; i++) players[nums[i]] = await joinAs(ctx, PIN, nums[i], dv[i] || undefined);
  await dev.next(4); // → mission-3
  const P = players;
  // P1: Builder (ขั้นแรก ยังไม่ใส่บล็อก)
  await P[31].waitForSelector('[data-testid="builder"]');
  // P2: โต๊ะแล็บ
  await P[32].waitForSelector('[data-testid="builder"]');
  await P[32].click('[data-add="c040"]'); await P[32].click('[data-add="v100"]'); await rid(P[32], "next-step").click();
  await P[32].waitForSelector('[data-testid="builder"][data-step="1"]');
  await P[32].click('[data-add="c4001"]'); await P[32].click('[data-act="flip"]'); await rid(P[32], "enter-lab").click();
  await P[32].waitForSelector('[data-testid="bench-scene"]');
  // P3: ปิเปตต์
  await P[33].waitForSelector('[data-testid="builder"]');
  await P[33].click('[data-add="c040"]'); await P[33].click('[data-add="v100"]'); await rid(P[33], "next-step").click();
  await P[33].waitForSelector('[data-testid="builder"][data-step="1"]');
  await P[33].click('[data-add="c4001"]'); await P[33].click('[data-act="flip"]'); await rid(P[33], "enter-lab").click();
  await P[33].waitForSelector('[data-testid="bench-scene"]');
  await tapObj(P[33], "reagent"); await P[33].waitForSelector('[data-testid="object-sheet"][data-object="reagent"]'); await act(P[33], "pip-take");
  await P[33].waitForSelector('[data-testid="pipette-scene"]');
  // P4: หยดปรับ พร้อมส่ง
  await playMission3(P[34], { submit: false });
  await P[34].waitForSelector('[data-testid="neck-scene"]');
  // P5: หน้าผล
  await playMission3(P[35]);
  // P6: หน้าต่างยืนยันส่งผล เปิดค้าง
  await playMission3(P[36], { submit: false });
  await P[36].click('button[aria-label="ส่งผลครั้งนี้"]');
  await P[36].waitForSelector('[data-testid="confirm-sheet"]');
});

const SEL = { 31: '[data-testid="builder"]', 32: '[data-testid="bench-scene"]', 33: '[data-testid="pipette-scene"]', 34: '[data-testid="neck-scene"]', 35: '[data-testid="result"]', 36: '[data-testid="confirm-sheet"]' };
const NAME = { 31: "Builder", 32: "โต๊ะแล็บ", 33: "ปิเปตต์", 34: "หยดปรับ", 35: "หน้าผล", 36: "หน้าต่างยืนยัน" };
const before = {};
let t0;
await step("ครูกดปิดด่าน 3 จริง: ทุกคนอยู่หน้าเดิม ไม่มีอะไรบัง scroll ไม่ขยับ หัวจอไม่ถูกบัง ปุ่มกดโดน โฟกัสเดิม", async () => {
  for (const n of Object.keys(SEL)) {
    await mark(players[n], SEL[n]);
    before[n] = await players[n].evaluate(STATE, SEL[n]);
    assert.equal(before[n].node, true);
  }
  await dev.startClosing();
  t0 = Date.now();
  for (const n of Object.keys(SEL)) await players[n].waitForSelector('[data-testid="closing-banner"]', { timeout: 15000 });
  await players[31].waitForTimeout(600);
  const rows = [];
  for (const n of Object.keys(SEL)) {
    const p = players[n];
    const a = await p.evaluate(STATE, SEL[n]);
    const tag = `${NAME[n]}`;
    assert.equal(a.node, true, `${tag}: node เดิม`);
    assert.equal(a.between, false, `${tag}: มีหน้า between`);
    assert.equal(a.dialogs, before[n].dialogs, `${tag}: dialog เพิ่ม ${before[n].dialogs}→${a.dialogs}`);
    assert.ok(a.banner && a.banner.top === 0, `${tag}: แถบไม่อยู่บนสุด`);
    assert.ok(a.banner.h <= 72, `${tag}: แถบสูง ${a.banner.h}`);
    assert.equal(a.banner.clipped, false, `${tag}: แถบล้น`);
    assert.doesNotMatch(a.text, /กลับไปทำต่อ|วินาทีก่อนปิดด่าน|เข้าไปทำด่านนี้/, `${tag}: ข้อความหน้าเต็มจอเดิม`);
    // เทียบเฉพาะ scrollTop ที่ > 0 (element ที่เพิ่งเลื่อนได้เพราะพื้นที่สั้นลง 48px แต่ scrollTop ยัง 0 = ไม่ได้เลื่อน) และไม่นับ span.sr
    const moved = a.scrolls.filter((s) => s.tag !== "SPAN.sr" && s.top > 0 && !before[n].scrolls.some((b) => b.tag === s.tag && b.top === s.top));
    assert.deepEqual(moved, [], `${tag}: มี element ถูกเลื่อนหลังแถบโผล่ ${JSON.stringify(moved)} (ก่อน ${JSON.stringify(before[n].scrolls)})`);
    assert.equal(a.focus, before[n].focus, `${tag}: โฟกัสเปลี่ยน`);
    if (a.headerTop !== null) assert.ok(a.headerTop >= a.banner.h - 0.5, `${tag}: หัวจอ (${a.headerTag}) top ${a.headerTop} < แถบ ${a.banner.h}`);
    const okBefore = before[n].buttons.filter((b) => b.ok).map((b) => b.label);
    const afterMap = new Map(a.buttons.map((b) => [b.label, b]));
    const covered = okBefore.filter((l) => afterMap.has(l) && !afterMap.get(l).ok);
    assert.deepEqual(covered, [], `${tag}: ปุ่มถูกบัง ${covered.join(",")}`);
    const pushedOut = okBefore.filter((l) => !afterMap.has(l));
    rows.push({ หน้า: tag, แถบสูง: Math.round(a.banner.h), หัวจอtop: a.headerTop === null ? "-" : Math.round(a.headerTop), ปุ่มก่อน: okBefore.length, ปุ่มหลุดจอ: pushedOut.length, scroll: JSON.stringify(a.scrolls), วินาที: a.sec });
    await shot(p, `qa-closing-${n}-${NAME[n]}-${W}x${H}`);
  }
  console.table(rows);
});

await step("P4 หยดปรับ และ P6 หน้าต่างยืนยัน ส่งผลทันก่อนหมดเวลา → หน้าผล (ไม่ต้องกดปุ่มใดก่อน)", async () => {
  await players[34].click('button[aria-label="ส่งผลครั้งนี้"]');
  await players[34].waitForSelector('[data-testid="confirm-sheet"]');
  await rid(players[34], "confirm-go").click();
  await players[34].waitForSelector('[data-testid="result"]');
  await rid(players[36], "confirm-go").click();
  await players[36].waitForSelector('[data-testid="result"]');
  assert.ok((Date.now() - t0) / 1000 < 28, "ส่งไม่ทันใน 28 วินาที — การตรวจนี้ใช้ไม่ได้");
  for (const n of [34, 36]) assert.equal(await players[n].locator('[data-testid="closing-banner"]').count(), 1, `${n}: หน้าผลต้องยังมีแถบ`);
  // P2 ทำต่อได้ทันทีระหว่างนับ (กดอุปกรณ์)
  await tapObj(players[32], "scale");
  await players[32].waitForSelector('[data-testid="weigh-scene"]', { timeout: 5000 }).catch(() => {});
});

await step("หมดเวลา: P1-P3 ไม่เสร็จ (หน้าไม่เสร็จ) · P4-P6 รอด่านถัดไป · สถานะใน DB ถูกต้อง", async () => {
  for (const n of [31, 32, 33]) await players[n].waitForSelector('[data-testid="between"][data-state="incomplete"]', { timeout: 45000 });
  for (const n of [34, 35, 36]) await players[n].waitForSelector('[data-testid="between"][data-state="waiting-next"]', { timeout: 45000 });
  const sec = (Date.now() - t0) / 1000;
  assert.ok(sec >= 24 && sec <= 40, `ปิดหลัง ${sec}s`);
  for (const n of Object.keys(SEL)) assert.equal(await players[n].locator('[data-testid="closing-banner"]').count(), 0, `${n}: แถบต้องหายหลังปิด`);
  const db = await dev.page.evaluate(() => Object.values(window.__chemcraftMock.mockInternals.readDb().attempts).filter((a) => a.mission === 3).map((a) => ({ n: a.player.studentNumber, no: a.attemptNo, status: a.status, inProgress: a.inProgress, acc: a.result?.accuracyPct ?? null })).sort((a, b) => a.n - b.n));
  console.table(db);
  const by = Object.fromEntries(db.map((r) => [r.n, r]));
  for (const n of [31, 32, 33]) assert.equal(by[n].status, "incomplete", `${n} ต้องไม่เสร็จ`), assert.equal(by[n].inProgress, false);
  for (const n of [34, 35, 36]) assert.ok(by[n].acc !== null && by[n].status !== "incomplete", `${n} ต้องมีผล ได้ ${JSON.stringify(by[n])}`);
  await shot(players[31], `qa-after-incomplete-${W}x${H}`);
  await shot(players[34], `qa-after-waiting-${W}x${H}`);
});

await browser.close();
console.log(failures() ? "มีขั้นที่ล้ม" : "ผ่านทุกขั้น");
process.exit(failures() ? 1 : 0);
