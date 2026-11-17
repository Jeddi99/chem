/**
 * นาฬิกาสอบรวมทั้งห้อง (การ์ด Dev 8b) ในโหมด mock ด้วย Chrome จริง
 *   ใช้: npm run dev -- -p 3100   แล้ว   node e2e/dev8b-exam-clock.mjs [กว้าง] [สูง]      (ค่าเริ่มต้น 360 800)
 * พิสูจน์ที่หน้าจอ: (1) เครื่องที่เข้าต่างเวลาเห็นเวลาที่เหลือของห้องเดียวกัน (ไม่ใช่ 10:00 ใหม่) (2) รีเฟรชแล้วเวลาไม่เริ่มใหม่
 * (3) หมดเวลา: ร่างที่ตอบไว้ถูกส่งให้เอง/คนเข้าหลังหมดเวลาเห็นหน้าหมดเวลา (ตอบแล้ว 0 ข้อ) แทนที่จะทำข้อสอบได้ (4) ครูปิดสอบก่อนหมดเวลา → หน้านักเรียนไปต่อได้ตามเดิม
 * หมายเหตุ: โหมด mock ใช้นาฬิกาเครื่องเดียวกันเป็น "เซิร์ฟเวอร์" — เรื่องนาฬิกาเครื่องนักเรียนผิดพิสูจน์ที่เทสต์ PG (src/server/exam-clock.integration.test.ts)
 */
import assert from "node:assert/strict";
import { BASE, Dev, failures, launch, layoutProblems, newContext, shot, step } from "./helpers.mjs";

const W = Number(process.argv[2] || 360);
const H = Number(process.argv[3] || 800);
const bodyText = (p) => p.locator("body").innerText();
const timer = (p) => p.locator('[data-testid="exam-timer"]').innerText();
const secsOf = (s) => {
  const m = s.match(/(\d\d):(\d\d)/);
  return Number(m[1]) * 60 + Number(m[2]);
};

const browser = await launch();
const ctx = await newContext(browser, W, H);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/8");
console.log(`นาฬิกาสอบรวมทั้งห้อง ที่ ${W}×${H} · PIN ${PIN}`);

/** ย้อนจุดเริ่มนาฬิกาของห้องในที่เก็บ mock ให้ผ่านไป sec วินาที (จำลองเวลาผ่านไป) — แล้วผู้เรียกรีเฟรชเอง */
const setElapsed = (page, sec) =>
  page.evaluate((s) => {
    const db = window.__chemcraftMock.mockInternals.readDb();
    for (const room of Object.values(db.rooms)) {
      const o = room.examOpenedAtMs;
      if (!o) continue;
      const key = room.phase === "posttest" ? "post" : "pre";
      if (o[key] !== undefined) o[key] = Date.now() - s * 1000;
    }
    window.__chemcraftMock.mockInternals.writeDb(db);
  }, sec);

async function join(device, n) {
  const p = await ctx.newPage();
  await p.goto(`${BASE}/?device=${device}&pin=${PIN}`);
  await p.fill("#no-input", String(n));
  await p.click("button[type=submit]");
  return p;
}

const A = await join("a", 11);
await A.waitForSelector('[data-testid="waiting"]');
await dev.next(); // → สอบก่อนเรียน (ครูเปิดขั้นสอบ = เริ่มนับ 10 นาทีของทั้งห้อง)
await A.waitForSelector('[data-testid="exam-intro"]');

let B;
await step("1 สองเครื่องเข้าต่างเวลา: เครื่อง B เข้าตอนผ่านไป 6 นาที เห็นเวลาที่เหลือ ~4 นาที (ไม่ใช่ 10:00) และเครื่อง A ก็เหลือเท่ากัน", async () => {
  await setElapsed(A, 6 * 60);
  B = await join("b", 12);
  await B.waitForSelector('[data-testid="exam-intro"]');
  await A.reload();
  await A.waitForSelector('[data-testid="exam-intro"]');
  await A.click('[data-testid="exam-start"]');
  await B.click('[data-testid="exam-start"]');
  await A.waitForSelector('[data-testid="exam-timer"]');
  await B.waitForSelector('[data-testid="exam-timer"]');
  const ta = secsOf(await timer(A));
  const tb = secsOf(await timer(B));
  assert.ok(ta >= 3 * 60 + 50 && ta <= 4 * 60, `A เหลือ ${ta} วินาที ควร ~4 นาที`);
  assert.ok(Math.abs(ta - tb) <= 2, `A ${ta} กับ B ${tb} ต้องต่างกันไม่เกิน 2 วินาที (หมดพร้อมกัน)`);
  await shot(B, "dev8b-1-late-joiner");
  assert.deepEqual(await layoutProblems(B), []);
});

await step("2 รีเฟรชไม่เริ่มใหม่: ตอบข้อ 1 แล้วรีเฟรช เวลาไม่เพิ่มกลับเป็น 10:00 และคำตอบอยู่", async () => {
  await B.click('[data-testid="exam-opt-1"]');
  const before = secsOf(await timer(B));
  await B.reload();
  await B.waitForSelector('[data-testid="exam-timer"]');
  const after = secsOf(await timer(B));
  assert.ok(after <= before && before - after < 15, `เวลาต้องต่อเนื่อง ${before} → ${after}`);
  assert.equal(await B.locator("[role=radio][aria-checked=true]").count(), 1);
  // กด "ถัดไป" แล้วรีเฟรชอีกรอบ ก็ยังต่อเนื่อง
  await A.click('[data-testid="exam-opt-0"]');
});

let C;
await step("3 หมดเวลา: เลย 10:05 — ร่างที่ตอบไว้ถูกส่งให้ (เครื่อง A,B) และเครื่องที่เข้าหลังหมดเวลา (C) เห็นหน้าหมดเวลา ตอบแล้ว 0 จาก 10 ข้อ", async () => {
  await setElapsed(A, 10 * 60 + 5);
  await A.reload();
  await B.reload();
  for (const [name, page] of [["A", A], ["B", B]]) {
    await page.waitForSelector('[data-testid="exam-submitted"]', { timeout: 15000 });
    assert.equal(await page.locator('[data-testid="exam-submitted"]').getAttribute("data-by"), "timeout", `${name} ต้องเป็นหมดเวลา`);
    assert.match(await bodyText(page), /หมดเวลา ระบบส่งคำตอบที่ตอบไว้ให้แล้ว \(ตอบแล้ว 1 จาก 10 ข้อ\)/);
  }
  C = await join("c", 13); // เข้าห้องหลังหมดเวลา (ห้องยังอยู่ขั้นสอบ)
  await C.waitForSelector('[data-testid="exam-submitted"]', { timeout: 15000 });
  assert.equal(await C.locator('[data-testid="exam-submitted"]').getAttribute("data-by"), "timeout");
  assert.match(await bodyText(C), /ตอบแล้ว 0 จาก 10 ข้อ/);
  assert.equal(await C.locator('[data-testid="exam-question"]').count(), 0, "C ต้องไม่ได้ทำข้อสอบหลังหมดเวลา");
  await shot(C, "dev8b-3-after-deadline");
  assert.deepEqual(await layoutProblems(C), []);
});

await step("4 ครูปิดสอบก่อนหมดเวลาได้ตามเดิม: สอบหลังเรียนเปิดใหม่ (นับ 10 นาทีใหม่ของห้อง) ครูกดไปขั้นถัดไปตอนยังเหลือเวลา → หน้านักเรียนไปหน้าจบเกม", async () => {
  await dev.next(5); // ด่าน 1 → 2 → 3 → 4 → สอบหลังเรียน
  await A.waitForSelector('[data-testid="exam-intro"][data-phase="post"]');
  await A.click('[data-testid="exam-start"]');
  await A.waitForSelector('[data-testid="exam-timer"]');
  const t = secsOf(await timer(A));
  assert.ok(t >= 9 * 60 + 30, `สอบหลังเรียนต้องเริ่มนับใหม่ที่ ~10:00 ไม่ใช่ของชุดก่อน: ${t}`);
  await dev.next(); // ครูปิดสอบตอนเหลือ ~9:5x
  await A.waitForSelector('[data-testid="exam-timer"]', { state: "detached", timeout: 15000 });
  assert.equal(await A.locator('[data-testid="exam-question"]').count(), 0);
});

await browser.close();
const f = failures();
console.log(f === 0 ? "ผ่านทั้งหมด" : `ไม่ผ่าน ${f} ข้อ`);
process.exit(f === 0 ? 0 : 1);
