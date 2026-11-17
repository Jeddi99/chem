/**
 * ครูปิดด่าน: แถบเล็กด้านบนแทนหน้านับถอยหลังเต็มจอ (การ์ด Dev 5) — Chrome จริง โหมด mock
 *   ใช้: npm run dev -- -p 3100   แล้ว   node e2e/dev5-closing-bar.mjs [กว้าง] [สูง]      (ค่าเริ่มต้น 360 800; ใช้ได้ที่ 320 700)
 *   ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพแถบบน 4 หน้า (Builder, โต๊ะแล็บ, หยดปรับ, หน้าผล) ชื่อ closing-<หน้า>-<กว้าง>x<สูง>.png
 *   ถ้าเปิดธง NEXT_PUBLIC_FEATURE_XRAY=1 จะตรวจหน้าต่าง Molecular X-Ray ด้วย (ธงปิด = ข้ามส่วนนี้)
 *
 * ส่วน 1 (ตรวจรายหน้า): ผู้เล่นเดินด่าน 1-4 ตามปกติ แล้วตั้งสถานะ "ครูกำลังปิดด่าน" ตรง ๆ ที่ที่เก็บ mock (ตะขอทดสอบของแอป; ไม่ต้องรอ 30 วินาทีต่อหน้า)
 *   ทุกหน้า: ผู้เล่นยังอยู่หน้าเดิม (node เดิม ไม่ mount ใหม่) · ไม่มีหน้า "between"/ปุ่ม "กลับไปทำต่อ" · ไม่มีหน้าต่าง/แผ่นเพิ่มขึ้น ·
 *   แถบอยู่บนสุด ความสูงคงที่ ข้อความไม่ล้น · ปุ่มที่กดได้ก่อนมีแถบยังกดได้ (ไม่ถูกบัง) · role=status aria-live=polite ไม่แย่งโฟกัส · ไม่ล้นด้านข้าง
 *   หน้า: ด่าน 1 (เลือก/เหตุผล/อ่านท้องน้ำ/ผล) · ด่าน 2 (Builder/โต๊ะแล็บ/ชั่ง) · ด่าน 3 (ปิเปตต์/หยดปรับ/ยืนยันส่งผล/ผล/X-Ray) · ด่าน 4 (แผน) · เข้าสาย
 * ส่วน 2 (นับถอยหลังจริง 30 วินาทีที่ครูกดปิดด่าน): ผู้เล่น A ส่งผลทันก่อนหมดเวลา → ถูกนับ · ผู้เล่น B ไม่ส่ง → ไม่เสร็จ (หน้าหลังปิดด่านเหมือนเดิม)
 *   แถบสูงเท่าเดิมตลอด 30 วินาที (ไม่มีเนื้อหากระโดดทุกวินาที) · รีเฟรชระหว่างนับ: อยู่หน้าเดิม เวลาต่อเนื่อง
 */
import assert from "node:assert/strict";
import { Dev, failures, launch, layoutProblems, newContext, shot, step } from "./helpers.mjs";
import { joinAs } from "./play.mjs";

const W = Number(process.argv[2] || 360);
const H = Number(process.argv[3] || 800);
const SIZE = `${W}x${H}`;
const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const tapObj = (p, key) => p.click(`[data-obj="${key}"]`);
const act = (p, id) => p.click(`[data-act-id="${id}"]`);
const BANNER = '[data-testid="closing-banner"]';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await launch();
let ctx = await newContext(browser, W, H);
let dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/2");
console.log(`ครูปิดด่าน: แถบเล็ก ที่ ${W}×${H} · PIN ${PIN}`);

/** ตั้ง/ล้างสถานะนับถอยหลังปิดด่านที่ที่เก็บ mock (ตะขอ window.__chemcraftMock ที่ helpers เปิดไว้ให้สคริปต์ทดสอบเท่านั้น) */
const setClosing = (mission, remainMs = 26000) =>
  dev.page.evaluate(
    ([m, ms]) =>
      window.__chemcraftMock.mockInternals.mutate((db) => {
        for (const r of Object.values(db.rooms)) r.closing = m ? { mission: m, endsAtMs: Date.now() + ms } : null;
      }),
    [mission, remainMs],
  );

/** ภาพรวมเป้าที่กดได้ในจอ: กดโดนตัวเอง (ไม่ถูกอะไรทับ) หรือไม่ */
const SNAP = () => {
  const body = document.querySelector("#stu-body");
  const bb = body.getBoundingClientRect();
  const items = [];
  const seen = new Map();
  for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role="radio"], [role="button"]')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const label = (el.getAttribute("aria-label") || el.getAttribute("data-testid") || el.textContent || el.tagName).trim().slice(0, 24);
    const n = (seen.get(label) ?? 0) + 1;
    seen.set(label, n);
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const inView = cx >= 0 && cx <= innerWidth && cy >= bb.top && cy <= bb.bottom;
    const hit = inView ? document.elementFromPoint(cx, cy) : null;
    items.push({ key: `${label}#${n}`, cy, inView, ok: !!hit && (el.contains(hit) || hit.contains(el)) });
  }
  return { bodyTop: bb.top, bodyBottom: bb.bottom, items };
};

const MEASURE = () => {
  const q = (s) => document.querySelector(s);
  const bn = q('[data-testid="closing-banner"]');
  const phone = q("#phone").getBoundingClientRect();
  const b = bn.getBoundingClientRect();
  const kids = [...bn.children].filter((c) => !c.classList.contains("sr"));
  const num = q('[data-testid="closing-seconds"]');
  const nb = num.getBoundingClientRect();
  return {
    top: b.top - phone.top,
    left: b.left - phone.left,
    width: b.width,
    phoneWidth: phone.width,
    height: b.height,
    bodyTop: q("#stu-body").getBoundingClientRect().top - phone.top,
    role: bn.getAttribute("role"),
    live: bn.getAttribute("aria-live"),
    numHidden: num.getAttribute("aria-hidden"),
    sec: Number(num.textContent),
    secVisible: nb.width > 0 && nb.right <= b.right + 0.5 && nb.left >= b.left - 0.5,
    announce: q('[data-testid="closing-announce"]').textContent.trim(),
    clipped: bn.scrollWidth > bn.clientWidth + 1,
    kidsOut: kids.some((c) => {
      const r = c.getBoundingClientRect();
      return r.right > b.right + 0.5 || r.left < b.left - 0.5;
    }),
    focusInBanner: bn.contains(document.activeElement),
    between: !!q('[data-testid="between"]'),
    backBtn: /กลับไปทำต่อ|เข้าไปทำด่านนี้/.test(document.body.innerText),
    dialogs: document.querySelectorAll('.scrim, [role="dialog"], [role="alertdialog"]').length,
    banners: document.querySelectorAll('[data-testid="closing-banner"]').length,
  };
};

const report = [];

/**
 * ตรวจหน้าปัจจุบัน (selector = ตัวระบุหน้านี้) ขณะที่ครูกำลังปิดด่านของ mission
 * เรียกซ้ำได้ต่อเนื่องโดยไม่ล้างการนับถอยหลังระหว่างหน้า (เหมือนผู้เล่นจริงที่ทำต่อ)
 */
async function probe(P, label, selector, mission, { shotName } = {}) {
  await P.waitForSelector(selector, { timeout: 20000 });
  const hadBanner = (await P.locator(BANNER).count()) > 0;
  // ก่อน: จดตัวตนของ node หน้านี้ ตำแหน่งและเป้าที่กดได้ (ถ้าแถบยังไม่มี = จุดเทียบการกระโดด)
  const marked = await P.evaluate((sel) => {
    document.querySelector(sel).__dev5 = true;
    return document.querySelectorAll('.scrim, [role="dialog"], [role="alertdialog"]').length;
  }, selector);
  const before = { dialogs: marked, snap: await P.evaluate(SNAP) };
  const focusBefore = await P.evaluate(() => document.activeElement?.outerHTML.slice(0, 60) ?? null);
  await setClosing(mission);
  await P.waitForSelector(BANNER, { timeout: 8000 });
  await P.waitForTimeout(450);
  const m = await P.evaluate(MEASURE);
  const after = await P.evaluate(SNAP);
  const same = await P.evaluate((sel) => document.querySelector(sel)?.__dev5 === true, selector);
  const focusAfter = await P.evaluate(() => document.activeElement?.outerHTML.slice(0, 60) ?? null);
  const tag = `${label}`;
  assert.equal(same, true, `${tag}: หน้าเดิมต้องเป็น node เดิม (ไม่ถูก mount ใหม่/สลับหน้า)`);
  assert.equal(m.between, false, `${tag}: ต้องไม่มีหน้า between เต็มจอ`);
  assert.equal(m.backBtn, false, `${tag}: ต้องไม่มีปุ่ม กลับไปทำต่อ / เข้าไปทำด่านนี้`);
  assert.equal(m.banners, 1, `${tag}: ต้องมีแถบเดียว`);
  assert.equal(m.top, 0, `${tag}: แถบอยู่บนสุดของจอ`);
  assert.ok(Math.abs(m.width - m.phoneWidth) < 1, `${tag}: แถบกว้างเต็มจอ ${m.width} vs ${m.phoneWidth}`);
  assert.ok(m.height >= 36 && m.height <= 72, `${tag}: แถบต้องเป็นแถบเล็ก (36-72 px) ได้ ${m.height}`);
  assert.ok(Math.abs(m.bodyTop - m.height) < 1, `${tag}: เนื้อหาเริ่มใต้แถบพอดี body ${m.bodyTop} bar ${m.height}`);
  assert.equal(m.role, "status");
  assert.equal(m.live, "polite");
  assert.equal(m.numHidden, "true", `${tag}: ตัวเลขบนจอต้องซ่อนจากโปรแกรมอ่านจอ (ประกาศเป็นช่วง ๆ แทน)`);
  assert.match(m.announce, new RegExp(`ครูกำลังปิดด่าน ${mission} เหลือไม่เกิน (30|20|10|5) วินาที ถ้ายังไม่ได้ผล ครั้งนี้จะบันทึกเป็น ไม่เสร็จ`));
  assert.ok(m.sec >= 1 && m.sec <= 30, `${tag}: วินาที 1-30 ได้ ${m.sec}`);
  assert.equal(m.secVisible, true, `${tag}: ตัวเลขวินาทีต้องอยู่ในแถบ`);
  assert.equal(m.clipped || m.kidsOut, false, `${tag}: ข้อความในแถบต้องไม่ล้น`);
  assert.equal(m.focusInBanner, false, `${tag}: แถบต้องไม่แย่งโฟกัส`);
  assert.equal(focusAfter, focusBefore, `${tag}: โฟกัสต้องไม่เปลี่ยน`);
  assert.equal(m.dialogs, before.dialogs, `${tag}: ต้องไม่มีหน้าต่าง/แผ่นเพิ่ม (${before.dialogs} → ${m.dialogs})`);
  // เป้าที่กดได้ก่อนมีแถบ ต้องยังกดได้ หรือถูกดันลงต่ำกว่าจอ (เลื่อนลงถึง) — ห้ามถูกอะไรทับ
  const afterByKey = new Map(after.items.map((i) => [i.key, i]));
  let pushed = 0;
  const covered = [];
  for (const b of before.snap.items) {
    if (!b.ok) continue;
    const a = afterByKey.get(b.key);
    if (!a) continue;
    if (a.ok) continue;
    if (a.cy > after.bodyBottom) pushed++;
    else covered.push(b.key);
  }
  assert.deepEqual(covered, [], `${tag}: ปุ่มที่กดได้ถูกบัง ${covered.join(", ")}`);
  const problems = await layoutProblems(P);
  assert.deepEqual(problems, [], `${tag}: ${problems.join(" | ")}`);
  const shift = Math.round(after.bodyTop - before.snap.bodyTop);
  // เวลาเดินแล้วแถบสูงเท่าเดิม และเนื้อหาไม่ขยับ
  await P.waitForTimeout(1300);
  const m2 = await P.evaluate(MEASURE);
  assert.equal(m2.height, m.height, `${tag}: แถบสูงเปลี่ยนระหว่างนับ ${m.height} → ${m2.height}`);
  assert.equal(m2.bodyTop, m.bodyTop, `${tag}: เนื้อหาขยับระหว่างนับ`);
  assert.ok(m2.sec < m.sec, `${tag}: ตัวเลขต้องลดลง ${m.sec} → ${m2.sec}`);
  if (shotName) await shot(P, `closing-${shotName}-${SIZE}`);
  report.push({ หน้า: label, สูงแถบ: Math.round(m.height), "ดันเนื้อหา(px)": hadBanner ? 0 : shift, ปุ่มถูกดันลงต่ำกว่าจอ: pushed, วินาที: m.sec });
}

/** หน้านี้ผู้เล่นยังทำต่อได้ทันที: ล้างค่าตั้งนับถอยหลังของส่วน 1 แล้วตรวจว่าแถบหาย โดยหน้าเดิมอยู่ที่เดิม */
async function clearAndCheck(P, selector) {
  await P.evaluate((sel) => (document.querySelector(sel).__dev5 = true), selector);
  await setClosing(null);
  await P.waitForFunction(() => !document.querySelector('[data-testid="closing-banner"]'), null, { timeout: 8000 });
  assert.equal(await P.evaluate((sel) => document.querySelector(sel)?.__dev5 === true, selector), true, "แถบหายแล้วหน้าเดิมต้องไม่ถูก mount ใหม่");
}

// ───────────────────────── ส่วน 1: ตรวจรายหน้า ─────────────────────────
const A = await joinAs(ctx, PIN, 14);
await dev.next(2); // pretest → mission-1
let XRAY = false;

await step("ด่าน 1: หน้าเลือกอุปกรณ์ → เหตุผล → อ่านท้องน้ำ → ผล ครูปิดด่านระหว่างนั้นอยู่หน้าเดิม ทำต่อได้ทันที", async () => {
  await probe(A, "ด่าน 1 เลือกอุปกรณ์", '[data-testid="m1-pick"]', 1);
  await tapObj(A, "pipette"); // ทำต่อได้ทันทีโดยไม่ต้องกดปุ่มใดก่อน
  await probe(A, "ด่าน 1 หน้าต่างเลือกเหตุผล", '[data-testid="reason-sheet"]', 1);
  await A.click('[data-reason="fine-graduation"]');
  await rid(A, "confirm-reason").click();
  await probe(A, "ด่าน 1 อ่านท้องน้ำ (ปิเปตต์)", '[data-testid="m1-zoom"]', 1);
  for (let i = 0; i < 3; i++) await A.click('[data-pip="0.1"]');
  for (let i = 0; i < 8; i++) await A.click('[data-pip="0.01"]');
  await rid(A, "pipette-confirm").click(); // ส่งผลทันขณะนับ → หน้าผล
  await probe(A, "ด่าน 1 หน้าผล (ส่งทันก่อนหมดเวลา)", '[data-testid="result"]', 1);
  assert.equal(await rid(A, "repeat").count(), 0, "ระหว่างนับถอยหลังไม่มีปุ่มทำซ้ำ (เหมือนเดิม)");
  await clearAndCheck(A, '[data-testid="result"]');
});

await dev.next(); // mission-2
await step("ด่าน 2: Factor-Label Builder → โต๊ะแล็บ → ชั่ง ครูปิดด่านระหว่างนั้นทำต่อได้ทันที", async () => {
  await A.waitForSelector('[data-testid="builder"]');
  for (const id of ["conc", "vol", "mm", "l1000"]) await A.click(`[data-add="${id}"]`);
  await setClosing(null);
  await probe(A, "ด่าน 2 Factor-Label Builder", '[data-testid="builder"]', 2, { shotName: "builder" });
  await rid(A, "enter-lab").click(); // ทำต่อทันที ไม่ต้องกดปุ่มใด
  await probe(A, "ด่าน 2 โต๊ะแล็บ", '[data-testid="bench-scene"]', 2, { shotName: "bench" });
  await tapObj(A, "scale");
  await probe(A, "ด่าน 2 ชั่ง", '[data-testid="weigh-scene"]', 2);
  await setClosing(null);
});

await dev.next(); // mission-3
await step("ด่าน 3: ปิเปตต์ → หยดปรับ → ยืนยันส่งผล → หน้าผล (+ Molecular X-Ray ถ้าเปิดธง) ครูปิดด่านระหว่างนั้นอยู่หน้าเดิม", async () => {
  await A.waitForSelector('[data-testid="builder"]');
  await A.click('[data-add="c040"]');
  await A.click('[data-add="v100"]');
  await rid(A, "next-step").click();
  await A.waitForSelector('[data-testid="builder"][data-step="1"]');
  await A.click('[data-add="c4001"]');
  await A.click('[data-act="flip"]');
  await rid(A, "enter-lab").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(A, "reagent");
  await A.waitForSelector('[data-testid="object-sheet"][data-object="reagent"]');
  await act(A, "pip-take");
  await probe(A, "ด่าน 3 ปิเปตต์", '[data-testid="pipette-scene"]', 3);
  for (let i = 0; i < 3; i++) await A.click('[data-pip="0.1"]');
  for (let i = 0; i < 8; i++) await A.click('[data-pip="0.01"]');
  await rid(A, "pipette-confirm").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(A, "flask");
  await act(A, "flask-swirl");
  await act(A, "flask-water");
  await A.waitForSelector('[data-testid="water-sheet"]');
  let need = 100 - 1 - 10;
  for (const ml of [25, 10, 5, 1]) {
    while (need >= ml) {
      await A.click(`[data-water="${ml}"]`);
      need -= ml;
    }
  }
  await A.click("text=ปิดแผ่นนี้");
  await act(A, "flask-drip");
  await probe(A, "ด่าน 3 หยดปรับ", '[data-testid="neck-scene"]', 3, { shotName: "drip" });
  for (let i = 0; i < 4; i++) await A.click('[data-drop="5"]');
  await A.click('button[aria-label="ส่งผลครั้งนี้"]');
  await probe(A, "ด่าน 3 หน้าต่างยืนยันส่งผล", '[data-testid="confirm-sheet"]', 3);
  await rid(A, "confirm-go").click();
  await probe(A, "ด่าน 3 หน้าผล", '[data-testid="result"]', 3, { shotName: "result" });
  XRAY = (await rid(A, "xray-entry").count()) > 0;
  if (XRAY) {
    await rid(A, "xray-entry").click();
    await probe(A, "ด่าน 3 Molecular X-Ray", "[data-xray-screen]", 3);
    // หน้าต่าง X-Ray เปิดใต้แถบ: ปุ่มปิดของหน้าต่างกดได้ ปิดแล้วกลับหน้าผล
    await A.keyboard.press("Escape");
    await A.waitForSelector("[data-xray-screen]", { state: "detached" });
    await A.waitForSelector('[data-testid="result"]');
  }
  await setClosing(null);
});

await dev.next(); // mission-4
await step("ด่าน 4: หน้าแผนด่าน 4 ครูปิดด่านระหว่างนั้นอยู่หน้าเดิม ทำต่อได้ทันที (เลือกแผน → ยืนยัน)", async () => {
  await A.waitForSelector('[data-testid="plan-view"]');
  await probe(A, "ด่าน 4 หน้าแผน", '[data-testid="plan-view"]', 4);
  await A.click('[data-plan="flask100-split"]');
  await rid(A, "confirm-plan").click();
  await probe(A, "ด่าน 4 Builder (หลังยืนยันแผน)", '[data-testid="builder"]', 4);
  await setClosing(null);
});

let C;
await step("เข้าห้องสายตอนด่าน 4 (ยังไม่ได้เริ่มครั้งที่ทำ): ครูปิดด่านแล้วเห็นแถบเดียวกัน หน้าเข้าสายอยู่เดิม ไม่มีหน้าเต็มจอ", async () => {
  C = await joinAs(ctx, PIN, 16, "c");
  await C.waitForSelector('[data-testid="late-join"]');
  await probe(C, "เข้าสาย (ยังไม่เริ่มครั้งที่ทำ)", '[data-testid="late-join"]', 4);
  await C.click('[data-testid="late-start"]'); // เริ่มทำระหว่างนับ → เข้าหน้าด่านพร้อมแถบ (ครั้งที่ 1 ถูกสร้าง)
  await probe(C, "ด่าน 4 ผู้เล่นที่เพิ่งเริ่มระหว่างนับ", '[data-testid="plan-view"]', 4);
  await setClosing(null);
  await C.close();
});
await A.close();

// ───────────────────────── ส่วน 2: นับถอยหลังจริง 30 วินาที ─────────────────────────
await ctx.close();
ctx = await newContext(browser, W, H);
dev = await Dev.open(ctx);
// ───────────────────────── ส่วน 2: นับถอยหลังจริง 30 วินาที ─────────────────────────
await ctx.close();
ctx = await newContext(browser, W, H);
dev = await Dev.open(ctx);
await dev.reset();
const PIN2 = await dev.createRoom("ม.4/5");
const P1 = await joinAs(ctx, PIN2, 21); // A: ส่งผลทันก่อนหมดเวลา
const P2 = await joinAs(ctx, PIN2, 22); // B: ไม่ส่ง
await dev.next(4); // lobby → pretest → mission-1 → mission-2 → mission-3

const LITE = () => {
  const bn = document.querySelector('[data-testid="closing-banner"]');
  if (!bn) return null;
  const phone = document.querySelector("#phone").getBoundingClientRect();
  return { h: Math.round(bn.getBoundingClientRect().height * 10) / 10, body: Math.round((document.querySelector("#stu-body").getBoundingClientRect().top - phone.top) * 10) / 10, sec: Number(document.querySelector('[data-testid="closing-seconds"]').textContent) };
};
const attemptsOf = (n) =>
  dev.page.evaluate(
    (num) => Object.values(window.__chemcraftMock.mockInternals.readDb().attempts).filter((a) => a.mission === 3 && a.player.studentNumber === num).map((a) => ({ no: a.attemptNo, status: a.status, inProgress: a.inProgress, acc: a.result?.accuracyPct ?? null })),
    n,
  );

const samples = { A: [], B: [] };
let sampling = false;
let t0 = 0;
await step("เตรียม: A ทำด่าน 3 ถึงหน้าหยดปรับพร้อมส่งผล · B อยู่หน้า Builder ครั้งที่ 1 ค้างอยู่ (ยังไม่ส่ง)", async () => {
  await P1.waitForSelector('[data-testid="builder"]');
  await P1.click('[data-add="c040"]');
  await P1.click('[data-add="v100"]');
  await rid(P1, "next-step").click();
  await P1.waitForSelector('[data-testid="builder"][data-step="1"]');
  await P1.click('[data-add="c4001"]');
  await P1.click('[data-act="flip"]');
  await rid(P1, "enter-lab").click();
  await P1.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(P1, "reagent");
  await act(P1, "pip-take");
  await P1.waitForSelector('[data-testid="pipette-scene"]');
  for (let i = 0; i < 3; i++) await P1.click('[data-pip="0.1"]');
  for (let i = 0; i < 8; i++) await P1.click('[data-pip="0.01"]');
  await rid(P1, "pipette-confirm").click();
  await P1.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(P1, "flask");
  await act(P1, "flask-swirl");
  await act(P1, "flask-water");
  await P1.waitForSelector('[data-testid="water-sheet"]');
  let need = 89;
  for (const ml of [25, 10, 5, 1]) while (need >= ml) { await P1.click(`[data-water="${ml}"]`); need -= ml; }
  await P1.click("text=ปิดแผ่นนี้");
  await act(P1, "flask-drip");
  await P1.waitForSelector('[data-testid="neck-scene"]');
  for (let i = 0; i < 4; i++) await P1.click('[data-drop="5"]');
  await P2.waitForSelector('[data-testid="builder"]');
  await P2.click('[data-add="c040"]');
  await P2.click('[data-add="v100"]');
  assert.equal((await attemptsOf(21)).length, 1);
  assert.equal((await attemptsOf(22)).length, 1);
});

await step("ครูกดปิดด่าน 3 (นับจริง 30 วินาที): A กับ B อยู่หน้าเดิมทันที มีแถบเล็ก ไม่มีหน้าเต็มจอ ไม่มีปุ่ม กลับไปทำต่อ", async () => {
  sampling = true;
  const loop = async (key, P) => {
    while (sampling) {
      const s = await P.evaluate(LITE).catch(() => null);
      if (s) samples[key].push(s);
      await sleep(500);
    }
  };
  void loop("A", P1);
  void loop("B", P2);
  await dev.startClosing();
  t0 = Date.now();
  for (const [P, sel] of [[P1, '[data-testid="neck-scene"]'], [P2, '[data-testid="builder"]']]) {
    await P.waitForSelector(BANNER, { timeout: 8000 });
    await P.waitForSelector(sel);
    assert.equal(await rid(P, "between").count(), 0);
    assert.doesNotMatch(await P.locator("body").innerText(), /กลับไปทำต่อ|เข้าไปทำด่านนี้/);
    const m = await P.evaluate(MEASURE);
    assert.ok(m.sec >= 25 && m.sec <= 30, `วินาทีเริ่มต้น ${m.sec}`);
  }
  await shot(P1, `closing-live-${SIZE}`);
});

await step("A ส่งผลทันก่อนหมดเวลา (ยืนยัน → หน้าผล) ผลถูกนับเป็น ผลแล้ว ทั้งที่ยังมีแถบ", async () => {
  await P1.click('button[aria-label="ส่งผลครั้งนี้"]');
  await P1.waitForSelector('[data-testid="confirm-sheet"]');
  assert.equal(await P1.locator(BANNER).count(), 1, "แถบต้องอยู่เหนือหน้าต่างยืนยัน");
  await rid(P1, "confirm-go").click();
  await P1.waitForSelector('[data-testid="result"]');
  assert.equal(await P1.locator(BANNER).count(), 1);
  assert.equal(await rid(P1, "repeat").count(), 0);
  const a = await attemptsOf(21);
  assert.deepEqual(a.map((x) => [x.status, x.inProgress]), [["completed", false]]);
  assert.ok(a[0].acc !== null && a[0].acc > 99, `ผลต้องถูกนับ ${JSON.stringify(a)}`);
});

await step("B รีเฟรชกลางนับถอยหลัง: อยู่หน้า Builder เดิม เวลาต่อเนื่อง (ไม่เริ่ม 30 ใหม่) ยังมีแถบ", async () => {
  const before = await P2.evaluate(MEASURE);
  await P2.reload();
  await P2.waitForSelector('[data-testid="builder"]');
  await P2.waitForSelector(BANNER);
  await P2.waitForTimeout(500);
  const after = await P2.evaluate(MEASURE);
  assert.ok(after.sec <= before.sec, `เวลาต้องต่อเนื่อง ${before.sec} → ${after.sec}`);
  assert.equal(await rid(P2, "between").count(), 0);
});

await step("หมดเวลา (ไม่เกิน ~30 วินาทีจริง): พฤติกรรมเดิม — A รอด่านถัดไป · B ครั้งที่ค้างเป็น ไม่เสร็จ", async () => {
  await P1.waitForSelector('[data-testid="between"][data-state="waiting-next"]', { timeout: 45000 });
  await P2.waitForSelector('[data-testid="between"][data-state="incomplete"]', { timeout: 45000 });
  sampling = false;
  const secs = (Date.now() - t0) / 1000;
  assert.ok(secs >= 22 && secs <= 40, `ใช้เวลา ${secs}s`);
  const tb = await P2.locator("body").innerText();
  assert.match(tb, /ครูปิดด่าน 3 แล้ว/);
  assert.match(tb, /ด่าน 3 บันทึกเป็น ไม่เสร็จ/);
  assert.match(tb, /ไม่ใช่ความผิดของเธอ/);
  assert.match(await P1.locator("body").innerText(), /รอครูเปิดด่าน 4/);
  assert.equal(await P1.locator(BANNER).count() + (await P2.locator(BANNER).count()), 0, "ปิดด่านแล้วแถบต้องหาย");
  const a = await attemptsOf(21);
  const b = await attemptsOf(22);
  assert.deepEqual(a.map((x) => x.status), ["completed"]);
  assert.deepEqual(b.map((x) => [x.status, x.inProgress, x.acc]), [["incomplete", false, null]]);
  await shot(P2, `closing-after-incomplete-${SIZE}`);
});

await step("ระหว่างนับจริง ~30 วินาที: ความสูงแถบและตำแหน่งเนื้อหาไม่เปลี่ยนเลยทุกวินาที (ไม่มีเนื้อหากระโดด) ตัวเลขลดลงเท่านั้น", async () => {
  for (const key of ["A", "B"]) {
    const s = samples[key];
    assert.ok(s.length >= 25, `${key}: ตัวอย่าง ${s.length}`);
    assert.equal(new Set(s.map((x) => x.h)).size, 1, `${key}: ความสูงแถบเปลี่ยน ${[...new Set(s.map((x) => x.h))]}`);
    assert.equal(new Set(s.map((x) => x.body)).size, 1, `${key}: เนื้อหาขยับ ${[...new Set(s.map((x) => x.body))]}`);
    for (let i = 1; i < s.length; i++) assert.ok(s[i].sec <= s[i - 1].sec, `${key}: ตัวเลขต้องไม่เพิ่ม`);
    assert.ok(s[0].sec >= 28 && s[s.length - 1].sec <= 3, `${key}: ช่วงตัวเลข ${s[0].sec} → ${s[s.length - 1].sec}`);
    console.log(`      (${key}: แถบสูง ${s[0].h} px คงที่ ${s.length} ตัวอย่าง วินาที ${s[0].sec} → ${s[s.length - 1].sec})`);
  }
});

console.log("\nสรุปรายหน้า (ส่วน 1)");
console.table(report);
await browser.close();
console.log(failures() === 0 ? "ผ่านทุกขั้น" : `ไม่ผ่าน ${failures()} ขั้น`);
process.exit(failures() === 0 ? 0 : 1);
