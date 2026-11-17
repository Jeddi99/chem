/**
 * คำใบ้แลกคะแนนฝั่งนักเรียน (การ์ด Dev 7b) — Chrome จริง โหมด mock
 *   ใช้: npm run dev -- -p 3100   แล้ว   node e2e/dev7b-hints.mjs [กว้าง] [สูง]      (ค่าเริ่มต้น 360 800; ใช้ได้ที่ 320 700)
 *   ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพ hint-<สถานะ>-<กว้าง>x<สูง>.png ตามสถานะในแบบ design/r3-hints/student/01-02
 *
 * ตรวจ: ปุ่มคำใบ้ (ไม่มีเลข 0) · แผ่นก่อนเปิด (ไม่หักคะแนน: ปิดด้วย Esc/ยังไม่เปิด แล้วไม่มีบันทึก) · เปิดระดับ 1→2→3 ทีละระดับ
 *   (ปุ่มระดับถัดไปมีช่วงกันแตะซ้ำ ไม่ข้ามระดับ) · ตัวเลขบนปุ่มนับข้อไม่ใช่ระดับ · อ่านซ้ำไม่เสียเพิ่ม · รีเฟรชแล้วไม่หาย
 *   สะสมข้ามครั้ง (ทำใหม่แล้วเห็นระดับเดิม ติดมาในครั้งที่ 2; ครั้งที่ 1 ไม่ถูกหักย้อนหลัง) · แผ่นอยู่ร่วมแถบ "ครูกำลังปิดด่าน"
 *   ไม่มีหัวข้อ/รหัสข้อ/จำนวนข้อที่ขาดรั่วบนหน้า · หน้าผลที่จบแล้วไม่มีปุ่ม · ปุ่มอยู่ในหน้าของด่าน 2-4 · ไม่ล้นด้านข้าง เป้าแตะ ≥ 44 px
 */
import assert from "node:assert/strict";
import { Dev, failures, launch, layoutProblems, newContext, shot, step } from "./helpers.mjs";
import { joinAs, playMission1, playMission2UntilSubmit } from "./play.mjs";

const W = Number(process.argv[2] || 360);
const H = Number(process.argv[3] || 800);
const SIZE = `${W}x${H}`;
const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const BANNER = '[data-testid="closing-banner"]';
const SHEET = '[data-testid="hint-sheet"]';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await launch();
const ctx = await newContext(browser, W, H);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/2");
console.log(`คำใบ้แลกคะแนน (7b) ที่ ${W}×${H} · PIN ${PIN}`);

const readDb = (fn) => dev.page.evaluate(`(${fn.toString()})(window.__chemcraftMock.mockInternals.readDb())`);
const hintRecords = () => readDb((db) => Object.values(db.hints ?? {}).map((h) => ({ mission: h.mission, rowId: h.rowId, level: h.level, attemptNo: h.attemptNo })));
const attemptLevels = () => readDb((db) => Object.values(db.attempts).map((a) => ({ mission: a.mission, attemptNo: a.attemptNo, inProgress: a.inProgress, hintLevels: a.hintLevels ?? null })));
const setClosing = (mission, remainMs = 26000) =>
  dev.page.evaluate(
    ([m, ms]) =>
      window.__chemcraftMock.mockInternals.mutate((db) => {
        for (const r of Object.values(db.rooms)) r.closing = m ? { mission: m, endsAtMs: Date.now() + ms } : null;
      }),
    [mission, remainMs],
  );

const A = await joinAs(ctx, PIN, 14);
const pageErrors = [];
A.on("pageerror", (e) => pageErrors.push(e.message));
await dev.next(2); // pretest → mission-1
await A.waitForSelector('[data-testid="m1-pick"]');

const badge = async (p = A) => ((await rid(p, "hint-count").count()) ? Number(await rid(p, "hint-count").innerText()) : 0);
const sheetText = () => rid(A, "hint-sheet").innerText();
const openSheet = async (p = A) => {
  await rid(p, "hint-btn").click();
  await p.waitForSelector(SHEET);
  await p.waitForFunction(() => document.querySelector('[data-testid="hint-sheet"]')?.getAttribute("data-state") !== "loading");
};
const state = () => A.getAttribute(SHEET, "data-state");
const closed = () => A.waitForSelector(SHEET, { state: "detached" });
/** แผ่น/หน้าต้องไม่รั่วรหัสข้อ หัวข้อที่ขาด หรือจำนวนข้อที่ขาด */
const noLeak = async (tag) => {
  const html = await A.evaluate(() => document.querySelector('[data-testid="hint-sheet"]')?.outerHTML ?? "");
  assert.doesNotMatch(html, /\b[sp]\d\.[a-z]+|rowid|row-id|data-row/i, `${tag}: แผ่นรั่วรหัสข้อ`);
  const t = await sheetText();
  assert.doesNotMatch(t, /เหลือ\s*\d+\s*ข้อ|ขาด\s*\d+|อีก\s*\d+\s*ข้อ|ยังไม่ได้\s*\d+|\d+\s*ข้อที่ยัง/, `${tag}: แผ่นบอกจำนวนข้อที่ขาด`);
};

await step("ด่าน 1: ปุ่มคำใบ้อยู่ที่หัวจอ ไม่มีเลข 0 ชื่อปุ่มบอกว่ายังไม่เปิด ขนาดแตะได้", async () => {
  const b = rid(A, "hint-btn");
  assert.equal(await b.count(), 1);
  assert.equal(await rid(A, "hint-count").count(), 0, "ยังไม่เปิดต้องไม่มีตัวเลข");
  assert.equal(await b.getAttribute("aria-label"), "ขอคำใบ้ ยังไม่เปิดในด่านนี้");
  assert.match(await b.innerText(), /คำใบ้/);
  const r = await b.boundingBox();
  assert.ok(r.height >= 44 && r.width >= 44, `ปุ่มเล็กกว่า 44px: ${r.width}×${r.height}`);
  assert.ok(r.x + r.width <= W + 0.5 && r.x >= 0, `ปุ่มล้นขอบ x ${r.x} w ${r.width}`);
  assert.deepEqual(await layoutProblems(A), []);
  await shot(A, `hint-0-button-${SIZE}`);
});

await step("แผ่นก่อนเปิด: ราคา 3 ระดับ ไม่มีข้อความคำใบ้ ปิดด้วย Esc / ยังไม่เปิด / พื้นมืด ไม่เสียคะแนนและไม่มีบันทึก", async () => {
  await openSheet();
  assert.equal(await state(), "pre");
  assert.equal(await A.getAttribute(SHEET, "role"), "dialog");
  assert.equal(await A.getAttribute(SHEET, "aria-modal"), "true");
  const t = await sheetText();
  assert.match(t, /ขอคำใบ้/);
  assert.match(t, /เปิดคำใบ้แล้วเสียคะแนน/);
  assert.match(t, /ระดับ 1[\s\S]*หัก 15%/);
  assert.match(t, /ระดับ 2[\s\S]*หัก 30%/);
  assert.match(t, /ระดับ 3[\s\S]*หัก 50%/);
  assert.match(await rid(A, "hint-open").innerText(), /เปิดระดับ 1 หัก 15%/);
  assert.equal(await rid(A, "hint-text-1").count(), 0, "ก่อนเปิดต้องไม่มีข้อความคำใบ้");
  await noLeak("pre");
  assert.deepEqual(await layoutProblems(A), []);
  const g = await A.evaluate(() => {
    const s = document.querySelector('[data-testid="hint-sheet"]').getBoundingClientRect();
    const f = document.querySelector('[data-testid="hint-open"]').getBoundingClientRect();
    const sk = document.querySelector('[data-testid="hint-skip"]').getBoundingClientRect();
    return { top: s.top, bottom: s.bottom, left: s.left, right: s.right, openBottom: f.bottom, skipBottom: sk.bottom, vh: innerHeight, vw: innerWidth };
  });
  assert.ok(g.top >= 0 && g.bottom <= g.vh + 1 && g.left >= 0 && g.right <= g.vw + 1, `แผ่นล้นจอ ${JSON.stringify(g)}`);
  assert.ok(g.openBottom <= g.vh && g.skipBottom <= g.vh, `ปุ่มท้ายแผ่นล้นจอ ${JSON.stringify(g)}`);
  await shot(A, `hint-1-pre-${SIZE}`);
  await A.keyboard.press("Escape");
  await closed();
  assert.equal(await A.evaluate(() => document.activeElement?.getAttribute("data-testid")), "hint-btn", "ปิดแล้วต้องคืนโฟกัสที่ปุ่มคำใบ้");
  await openSheet();
  await rid(A, "hint-skip").click();
  await closed();
  await openSheet();
  await rid(A, "hint-scrim").click({ position: { x: 20, y: 20 } });
  await closed();
  await openSheet();
  await rid(A, "hint-close").click();
  await closed();
  assert.deepEqual(await hintRecords(), [], "เปิดแผ่น/ปิดแผ่นต้องไม่บันทึกการเปิดคำใบ้ (ไม่หักคะแนน)");
  assert.equal(await badge(), 0);
});

await step("เปิดระดับ 1: ข้อความขึ้น ตัวเลขบนปุ่ม = 1 (นับข้อ) บันทึก 1 รายการ", async () => {
  await openSheet();
  await rid(A, "hint-open").click();
  await A.waitForSelector('[data-testid="hint-text-1"]');
  assert.equal(await state(), "row");
  assert.ok((await rid(A, "hint-text-1").innerText()).trim().length > 5, "ข้อความระดับ 1 ว่าง");
  assert.match(await rid(A, "hint-status").innerText(), /ข้อนี้ถูกหัก 15%/);
  assert.equal(await rid(A, "hint-text-2").count(), 0, "ยังไม่เปิดระดับ 2 ต้องไม่มีข้อความ");
  assert.match(await rid(A, "hint-next").innerText(), /เปิดระดับ 2 หักรวม 30%[\s\S]*ตอนนี้ 15% ไม่บวกกัน/);
  await noLeak("l1");
  assert.deepEqual(await layoutProblems(A), []);
  await shot(A, `hint-2-level1-${SIZE}`);
  const recs = await hintRecords();
  assert.equal(recs.length, 1);
  assert.deepEqual([recs[0].mission, recs[0].level, recs[0].attemptNo], [1, 1, 1]);
  await rid(A, "hint-back").click();
  await closed();
  assert.equal(await badge(), 1);
  assert.equal(await rid(A, "hint-btn").getAttribute("aria-label"), "ขอคำใบ้ เปิดแล้ว 1 ข้อในด่านนี้");
  assert.equal(await rid(A, "hint-count").getAttribute("aria-hidden"), "true");
});

await step("ระดับถัดไปมีช่วงกันแตะซ้ำ (ไม่ข้ามระดับ) → เปิดระดับ 2 แล้ว 3 ตัวเลขบนปุ่มยัง 1 อ่านซ้ำระดับเก่าไม่เสียเพิ่ม", async () => {
  await openSheet();
  assert.equal(await rid(A, "hint-text-1").count(), 1, "เปิดซ้ำต้องเห็นระดับ 1 ที่เปิดไว้");
  await sleep(700);
  await rid(A, "hint-next").click();
  await A.waitForSelector('[data-testid="hint-text-2"]');
  // แตะซ้ำทันที (ภายในช่วงกัน) ต้องไม่เปิดระดับ 3
  assert.equal(await rid(A, "hint-next").getAttribute("aria-disabled"), "true", "ปุ่มระดับ 3 ต้อง aria-disabled ช่วงแรก");
  // Playwright ถือ aria-disabled เป็น "ปิดอยู่" แล้วรอให้หาย — ใช้ click() ตรง ๆ จำลองแตะซ้ำเร็ว ๆ
  await A.evaluate(() => document.querySelector('[data-testid="hint-next"]').click());
  await sleep(250);
  assert.equal((await hintRecords()).length, 2, "แตะซ้ำในช่วงกันต้องไม่ข้ามไประดับ 3");
  assert.equal(await rid(A, "hint-text-3").count(), 0);
  assert.match(await rid(A, "hint-status").innerText(), /ข้อนี้ถูกหัก 30%[\s\S]*ไม่บวกกับระดับ 1/);
  await shot(A, `hint-3-level2-${SIZE}`);
  await sleep(600);
  assert.equal(await rid(A, "hint-next").getAttribute("aria-disabled"), null);
  await rid(A, "hint-next").click();
  await A.waitForSelector('[data-testid="hint-text-3"]');
  assert.equal(await rid(A, "hint-next").count(), 0, "เปิดครบ 3 ระดับแล้วต้องไม่มีปุ่มเปิดต่อ");
  assert.match(await rid(A, "hint-status").innerText(), /ข้อนี้ถูกหัก 50%/);
  const texts = [];
  for (const l of [1, 2, 3]) texts.push(((await rid(A, `hint-text-${l}`).textContent()) ?? "").trim()); // textContent: details ที่พับอยู่ innerText ว่าง
  assert.equal(new Set(texts).size, 3, "ข้อความ 3 ระดับต้องต่างกัน");
  await noLeak("l3");
  assert.deepEqual(await layoutProblems(A), []);
  await shot(A, `hint-4-level3-${SIZE}`);
  const recs = await hintRecords();
  assert.deepEqual(recs.map((r) => r.level).sort(), [1, 2, 3]);
  assert.equal(new Set(recs.map((r) => r.rowId)).size, 1, "ต้องเป็นข้อเดียวกันทุกระดับ");
  await rid(A, "hint-back").click();
  await closed();
  assert.equal(await badge(), 1, "ตัวเลขบนปุ่มนับข้อ ไม่ใช่ระดับ (เปิด 3 ระดับของข้อเดียว = 1)");
  await openSheet(); // อ่านซ้ำ
  assert.equal(await rid(A, "hint-text-3").count(), 1);
  await rid(A, "hint-close").click();
  await closed();
  assert.equal((await hintRecords()).length, 3, "อ่านซ้ำต้องไม่เพิ่มบันทึก");
});

await step("รีเฟรชแล้วไม่หาย: ปุ่มยังเลข 1 อยู่หน้าเดิม เปิดแผ่นเห็นระดับ 3 เหมือนเดิม", async () => {
  await A.reload();
  await A.waitForSelector('[data-testid="m1-pick"]');
  await A.waitForSelector('[data-testid="hint-count"]');
  assert.equal(await badge(), 1);
  await openSheet();
  assert.equal(await state(), "row");
  for (const l of [1, 2, 3]) assert.equal(await rid(A, `hint-text-${l}`).count(), 1, `หลังรีเฟรชต้องเห็นระดับ ${l}`);
  await rid(A, "hint-close").click();
  await closed();
  assert.equal((await hintRecords()).length, 3);
});

await step("อยู่ร่วมแถบ \"ครูกำลังปิดด่าน\": แผ่นอยู่ใต้แถบ ไม่บังแถบ ปุ่มคำใบ้กดได้ตลอด แผ่นไม่ถูก mount ใหม่", async () => {
  await setClosing(1);
  await A.waitForSelector(BANNER);
  await A.waitForTimeout(300);
  assert.ok(await rid(A, "hint-btn").isVisible());
  await openSheet(); // เปิดแผ่นตอนแถบมีอยู่แล้ว
  const geo = () =>
    A.evaluate(() => {
      const q = (s) => document.querySelector(s)?.getBoundingClientRect();
      const bn = q('[data-testid="closing-banner"]');
      const sh = q('[data-testid="hint-sheet"]');
      const sc = q('[data-testid="hint-scrim"]');
      const ph = q("#phone");
      const hit = document.elementFromPoint(bn.left + bn.width / 2, bn.top + bn.height / 2);
      return { banTop: bn.top - ph.top, banBottom: bn.bottom - ph.top, shTop: sh.top - ph.top, shBottom: sh.bottom - ph.top, shLeft: sh.left, shRight: sh.right, scTop: sc.top - ph.top, phH: ph.height, bannerHit: !!hit?.closest('[data-testid="closing-banner"]'), inBody: !!document.querySelector('#stu-body [data-testid="hint-sheet"]'), vw: innerWidth };
    });
  const g = await geo();
  assert.equal(g.banTop, 0, "แถบต้องอยู่บนสุด");
  assert.ok(g.shTop >= g.banBottom - 0.5, `แผ่นต้องอยู่ใต้แถบ shTop ${g.shTop} banBottom ${g.banBottom}`);
  assert.ok(g.scTop >= g.banBottom - 0.5, `พื้นมืดต้องไม่คลุมแถบ scTop ${g.scTop}`);
  assert.equal(g.bannerHit, true, "แถบต้องไม่ถูกแผ่น/พื้นมืดบัง (เห็นเวลานับถอยหลังตลอด)");
  assert.equal(g.inBody, true, "แผ่นต้องอยู่ใน #stu-body (ใต้แถบ)");
  assert.ok(g.shBottom <= g.phH + 1 && g.shLeft >= 0 && g.shRight <= g.vw + 1);
  assert.deepEqual(await layoutProblems(A), []);
  await shot(A, `hint-7-closing-${SIZE}`);
  // แถบเริ่มทีหลังขณะแผ่นเปิดอยู่: ต้องเป็น node เดิมและยังอยู่ใต้แถบ
  await A.keyboard.press("Escape");
  await closed();
  await setClosing(null);
  await A.waitForFunction(() => !document.querySelector('[data-testid="closing-banner"]'));
  await openSheet();
  await A.evaluate(() => (document.querySelector('[data-testid="hint-sheet"]').__d7 = true));
  await setClosing(1);
  await A.waitForSelector(BANNER);
  await A.waitForTimeout(400);
  assert.equal(await A.evaluate(() => document.querySelector('[data-testid="hint-sheet"]')?.__d7 === true), true, "แถบมาแล้วแผ่นต้องไม่ถูก mount ใหม่");
  const g2 = await geo();
  assert.ok(g2.shTop >= g2.banBottom - 0.5, `แผ่นที่เปิดอยู่ก่อนแถบต้องถูกดันลงใต้แถบ shTop ${g2.shTop} banBottom ${g2.banBottom}`);
  await rid(A, "hint-close").click();
  await closed();
  await setClosing(null);
  await A.waitForFunction(() => !document.querySelector('[data-testid="closing-banner"]'));
});

await step("ครั้งที่ 1 ผิดแล้วจบ → หน้าผลไม่มีปุ่มคำใบ้ (ครั้งที่จบแล้ว) → ทำใหม่เป็นครั้งที่ 2", async () => {
  await A.click('[data-obj="beaker"]');
  await A.click('[data-reason="bigger-capacity"]');
  await rid(A, "confirm-reason").click();
  await A.waitForSelector('[data-testid="m1-zoom"]');
  assert.equal(await rid(A, "hint-btn").count(), 1, "หน้าอ่านท้องน้ำก็มีปุ่มคำใบ้");
  assert.equal(await badge(), 1);
  for (let i = 0; i < 4; i++) await A.click('[data-pip="0.1"]');
  await A.click('[data-pip="-0.01"]');
  await rid(A, "pipette-confirm").click();
  await A.waitForSelector('[data-testid="result"]');
  assert.equal(await rid(A, "hint-btn").count(), 0, "หน้าผลที่จบแล้วไม่มีปุ่มคำใบ้");
  await rid(A, "repeat").click();
  await A.waitForSelector('[data-testid="m1-pick"]');
});

await step("ครั้งที่ 2: ระดับที่เปิดไว้ติดมา (ปุ่มเลข 1, แผ่น \"คำใบ้ที่เปิดไว้แล้ว\" ติดมาจากครั้งที่ 1) อ่านซ้ำไม่เสียเพิ่ม", async () => {
  assert.equal(await badge(), 1, "สะสมข้ามครั้ง: ปุ่มยังแสดง 1 ข้อ");
  await openSheet();
  assert.equal(await state(), "row");
  assert.equal(await rid(A, "hint-title").innerText(), "คำใบ้ที่เปิดไว้แล้ว");
  assert.match(await rid(A, "hint-status").innerText(), /เปิดไว้แล้วตั้งแต่ครั้งที่ 1 ติดมาในครั้งที่ 2[\s\S]*อ่านซ้ำไม่เสียเพิ่ม[\s\S]*ข้อนี้ถูกหัก 50%/);
  for (const l of [1, 2, 3]) assert.equal(await rid(A, `hint-text-${l}`).count(), 1, `ครั้งที่ 2 ต้องเห็นระดับ ${l} ที่ติดมา`);
  assert.equal(await rid(A, "hint-next").count(), 0);
  await noLeak("carried");
  assert.deepEqual(await layoutProblems(A), []);
  await shot(A, `hint-5-carried-${SIZE}`);
  await rid(A, "hint-close").click();
  await closed();
  assert.equal((await hintRecords()).length, 3, "ครั้งที่ 2 ที่แค่อ่านซ้ำต้องไม่เพิ่มบันทึก");
  const at = await attemptLevels();
  const a1 = at.find((a) => a.mission === 1 && a.attemptNo === 1);
  const a2 = at.find((a) => a.mission === 1 && a.attemptNo === 2);
  const lv = (a) => Object.values(a?.hintLevels ?? {});
  assert.deepEqual(lv(a1), [3], `ครั้งที่ 1 ต้องติดระดับ 3 (เปิดในครั้งที่ 1): ${JSON.stringify(a1)}`);
  assert.deepEqual(lv(a2), [3], `ครั้งที่ 2 ต้องติดระดับ 3 ที่ติดมา: ${JSON.stringify(a2)}`);
});

await step("ครั้งที่ 2 ทำถูกจนจบ → หน้าผลไม่มีปุ่มคำใบ้ · ด่านอื่น (ด่าน 2) ปุ่มไม่มีเลขของด่าน 1 และมีปุ่มทุกหน้า", async () => {
  await playMission1(A);
  assert.equal(await rid(A, "hint-btn").count(), 0);
  await dev.next(); // mission-2
  await A.waitForSelector('[data-testid="builder"]');
  assert.equal(await rid(A, "hint-btn").count(), 1, "Builder ด่าน 2 ต้องมีปุ่มคำใบ้");
  assert.equal(await badge(), 0, "ด่าน 2 ต้องไม่ติดเลขของด่าน 1");
  assert.deepEqual(await layoutProblems(A), []);
  await shot(A, `hint-8-builder-${SIZE}`);
});

await step("ด่าน 2: ทำถูกครบก่อนส่ง → ขอคำใบ้ได้ \"ไม่มีคำใบ้ตอนนี้\" ไม่หักคะแนน ไม่มีบันทึก", async () => {
  await playMission2UntilSubmit(A);
  assert.equal(await rid(A, "hint-btn").count(), 1, "หน้าโต๊ะแล็บด่าน 2 ต้องมีปุ่มคำใบ้");
  const before = (await hintRecords()).length;
  await openSheet();
  const st = await state();
  console.log(`      (สถานะแผ่นหลังทำถูกครบ = ${st})`);
  assert.equal(st, "none", "ทำถูกครบทุกข้อแล้วต้องไม่มีคำใบ้ให้");
  assert.match(await sheetText(), /ตอนนี้ยังไม่มีคำใบ้ให้[\s\S]*ไม่ได้หักคะแนน/);
  assert.equal(await rid(A, "hint-open").count(), 0);
  assert.deepEqual(await layoutProblems(A), []);
  await shot(A, `hint-6-none-${SIZE}`);
  await rid(A, "hint-back").click();
  await closed();
  assert.equal((await hintRecords()).length, before);
});

await step("ด่าน 3 และด่าน 4: ปุ่มคำใบ้อยู่ในหน้าด่าน (Builder ด่าน 3, หน้าเลือกแผนด่าน 4) ไม่มีเลขของด่านก่อนหน้า แผ่นเปิดได้ไม่ล้น", async () => {
  await dev.next(); // mission-3 (ด่าน 2 ปิด ครั้งที่ค้างเป็นไม่เสร็จ)
  await A.waitForSelector('[data-testid="builder"]');
  assert.equal(await rid(A, "hint-btn").count(), 1, "Builder ด่าน 3 ต้องมีปุ่มคำใบ้");
  assert.equal(await badge(), 0);
  await openSheet();
  assert.notEqual(await state(), "error", "แผ่นด่าน 3 ต้องไม่ error");
  assert.deepEqual(await layoutProblems(A), []);
  await shot(A, `hint-9-m3-builder-${SIZE}`);
  await A.keyboard.press("Escape");
  await closed();
  await dev.next(); // mission-4
  await A.waitForSelector('[data-testid="plan-view"]');
  assert.equal(await rid(A, "hint-btn").count(), 1, "หน้าเลือกแผนด่าน 4 ต้องมีปุ่มคำใบ้");
  await openSheet();
  assert.notEqual(await state(), "error", "แผ่นด่าน 4 ต้องไม่ error");
  assert.deepEqual(await layoutProblems(A), []);
  await shot(A, `hint-9-m4-plan-${SIZE}`);
  await A.keyboard.press("Escape");
  await closed();
});

assert.deepEqual(pageErrors, [], `มี pageerror: ${pageErrors.join(" | ")}`);
await browser.close();
if (failures() > 0) {
  console.log(`\nไม่ผ่าน ${failures()} ขั้น`);
  process.exit(1);
}
console.log("\nคำใบ้แลกคะแนน (7b): ผ่านทุกขั้น");
