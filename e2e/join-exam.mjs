/**
 * เส้นทางเข้าห้อง + สอบก่อน/หลังเรียน (การ์ด Dev 2a) ในโหมด mock ด้วย Chrome จริง
 *   ใช้: npm run dev -- -p 3100   แล้ว   node e2e/join-exam.mjs [กว้าง] [สูง]      (ค่าเริ่มต้น 360 800)
 *   ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพหน้าจอตามชื่อภาพในแบบ (01-join-1.png ...)
 * ทุกขั้นตรวจ: ไม่ล้นด้านข้าง และเป้าแตะ ≥ 44px
 */
import assert from "node:assert/strict";
import { BASE, Dev, failures, launch, layoutProblems, newContext, shot, step } from "./helpers.mjs";

const W = Number(process.argv[2] || 360);
const H = Number(process.argv[3] || 800);
const bodyText = (p) => p.locator("body").innerText();
/**
 * ข้อความของหน้าที่ "ไม่ใช่โจทย์และตัวเลือก" — ส่วนที่ถ้ามีเฉลย/คะแนนจะโผล่ตรงนี้
 * (ตรวจ body ทั้งหน้าไม่ได้: โจทย์ข้อสอบมีคำว่า "ถูกต้อง" เช่น "…ข้อใดถูกต้อง" และลำดับข้อสุ่มตามรหัสห้อง ทำให้ผ่านบ้างไม่ผ่านบ้าง)
 */
const revealText = (p) =>
  p.evaluate(() => {
    const c = document.body.cloneNode(true);
    c.querySelectorAll("#exam-q, [role=radiogroup]").forEach((n) => n.remove());
    return c.textContent ?? "";
  });
const secsOf = (s) => {
  const m = s.match(/(\d\d):(\d\d)/);
  return Number(m[1]) * 60 + Number(m[2]);
};

const browser = await launch();
const ctx = await newContext(browser, W, H);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/2");
console.log(`เส้นทางเข้าห้อง+สอบ ที่ ${W}×${H} · PIN ${PIN}`);

const check = async (page, label) => {
  const problems = await layoutProblems(page);
  assert.deepEqual(problems, [], `${label}: ${problems.join(" | ")}`);
};

/**
 * จำลองเวลาผ่านไปของนาฬิกาสอบรวมทั้งห้อง (Dev 8b): ย้อนจุดเริ่มนาฬิกาของห้อง (rooms[*].examOpenedAtMs.pre/post) ให้ผ่านไป elapsedSec วินาทีแล้วรีเฟรช
 * (numberMarker คงไว้เพื่อให้สคริปต์เดิมเรียกได้ — นาฬิกาเป็นของทั้งห้อง ไม่ใช่ของผู้เล่นรายคนอีกแล้ว)
 */
const setExamElapsed = async (page, numberMarker, elapsedSec) => {
  await page.evaluate(
    ([marker, sec]) => {
      void marker;
      const db = window.__chemcraftMock.mockInternals.readDb();
      for (const room of Object.values(db.rooms)) {
        const o = room.examOpenedAtMs;
        if (!o) continue;
        const key = room.phase === "posttest" ? "post" : "pre";
        if (o[key] !== undefined) o[key] = Date.now() - sec * 1000;
      }
      window.__chemcraftMock.mockInternals.writeDb(db);
    },
    [numberMarker, elapsedSec],
  );
};

// ───────── เข้าห้อง ─────────
let A = await ctx.newPage();
await A.goto(`${BASE}/`);

await step("1 กรอก PIN: ปุ่มกดไม่ได้จนครบ 6 หลัก, พิมพ์ตัวอักษรไม่เข้า", async () => {
  await A.waitForSelector('[data-testid="join-pin"]');
  const btn = A.locator("button[type=submit]");
  assert.equal(await btn.isDisabled(), true);
  await A.fill("#pin-input", "48a29");
  assert.equal(await A.inputValue("#pin-input"), "4829");
  assert.equal(await btn.isDisabled(), true);
  await A.fill("#pin-input", "");
  await shot(A, "01-join-1");
  await check(A, "PIN");
});

await step("1b PIN ไม่ถูก: ข้อความบอกปัญหา ไม่บอกว่าห้องปิดหรือไม่มี", async () => {
  const wrong = PIN === "482901" ? "482902" : "482901";
  await A.fill("#pin-input", wrong);
  await A.click("button[type=submit]");
  await A.waitForSelector('[data-testid="join-error"]');
  assert.match(await bodyText(A), /ไม่พบห้องเกมที่ใช้ PIN นี้/);
  assert.equal(await A.getAttribute("#pin-input", "aria-invalid"), "true");
  await shot(A, "01-join-1b");
  await check(A, "PIN ผิด");
});

await step("2 กรอกเลขที่: แสดงห้อง ไม่มีช่องชื่อ ปุ่มเขียนเลขที่ที่พิมพ์ซ้ำ", async () => {
  await A.fill("#pin-input", PIN);
  await A.click("button[type=submit]");
  await A.waitForSelector('[data-testid="join-number"]');
  assert.match(await bodyText(A), /ห้อง ม\.4\/2/);
  assert.equal(await A.locator("input[type=text]").count(), 1, "ต้องมีช่องเดียว (เลขที่) ไม่มีช่องชื่อ");
  assert.equal(await A.locator("button[type=submit]").isDisabled(), true);
  await A.fill("#no-input", "1x");
  assert.equal(await A.inputValue("#no-input"), "1", "ตัวอักษรไม่เข้าช่องเลขที่");
  await A.fill("#no-input", "14");
  assert.equal(await A.inputValue("#no-input"), "14");
  assert.match(await A.locator("button[type=submit]").innerText(), /ยืนยันเลขที่ 14 และเข้าห้อง/);
  await shot(A, "01-join-2");
  await check(A, "เลขที่");
});

await step("2q มาจาก QR (?pin=): ข้ามหน้า PIN มีแถบ สแกน QR แล้ว", async () => {
  const Q = await ctx.newPage();
  await Q.goto(`${BASE}/?pin=${PIN}&device=q`);
  await Q.waitForSelector('[data-testid="join-qr-note"]');
  assert.match(await bodyText(Q), /สแกน QR แล้ว/);
  assert.equal(await Q.locator("button[type=submit]").isDisabled(), true);
  assert.match(await Q.locator("button[type=submit]").innerText(), /ใส่เลขที่ก่อน/);
  await shot(Q, "01-join-2q");
  await check(Q, "จาก QR");
  await Q.close();
});

await step("เข้าห้อง: เลขที่ 14 → หน้ารอครู (4) ไม่มีชื่อ", async () => {
  await A.click("button[type=submit]");
  await A.waitForSelector('[data-testid="waiting"]');
  const t = await bodyText(A);
  assert.match(t, /รอครูเริ่ม/);
  assert.match(t, /ห้อง ม\.4\/2 เลขที่ 14/);
  assert.match(t, /เข้าห้องแล้ว\s*1\s*คน/);
  await dev.addBots(37);
  await A.waitForFunction(() => /เข้าห้องแล้ว\s*38\s*คน/.test(document.body.innerText));
  await shot(A, "01-join-4");
  await check(A, "รอครู");
});

await step("3 เลขที่ซ้ำ: เครื่องอื่นถูกปฏิเสธ ข้อความไม่กล่าวหา มีทางแก้ 2 แบบ", async () => {
  const B = await ctx.newPage();
  await B.goto(`${BASE}/?device=b`);
  await B.fill("#pin-input", PIN);
  await B.click("button[type=submit]");
  await B.fill("#no-input", "14");
  await B.click("button[type=submit]");
  await B.waitForSelector('[data-testid="join-taken"]');
  const t = await bodyText(B);
  assert.match(t, /เลขที่ 14 มีเครื่องอื่นใช้อยู่แล้ว/);
  assert.match(t, /คะแนนเดิมไม่หาย/);
  await shot(B, "01-join-3");
  await check(B, "เลขที่ซ้ำ");
  await B.click('button:has-text("แก้เลขที่")'); // แก้เป็น 15 → เข้าได้
  await B.fill("#no-input", "15");
  await B.click("button[type=submit]");
  await B.waitForSelector('[data-testid="waiting"]');
  await B.close();
});

await step("เลขที่ซ้ำ → ครูปลดล็อก → เครื่องใหม่เข้าได้ ส่วนเครื่องเดิมถูกเด้งออก (คะแนนเดิมอยู่กับเลขที่)", async () => {
  const D = await ctx.newPage();
  await D.goto(`${BASE}/?device=d`);
  await D.fill("#pin-input", PIN);
  await D.click("button[type=submit]");
  await D.fill("#no-input", "16");
  await D.click("button[type=submit]");
  await D.waitForSelector('[data-testid="waiting"]');
  const D2 = await ctx.newPage();
  await D2.goto(`${BASE}/?device=e&pin=${PIN}`);
  await D2.fill("#no-input", "16");
  await D2.click("button[type=submit]");
  await D2.waitForSelector('[data-testid="join-taken"]');
  await dev.unlock(16);
  await D2.click('button:has-text("ครูปลดล็อกแล้ว ลองเข้าอีกครั้ง")');
  await D2.waitForSelector('[data-testid="waiting"]');
  await D.waitForSelector('[data-testid="join-pin"]', { timeout: 8000 }); // เครื่องเดิมออกจากห้อง
  await D.close();
  await D2.close();
});

await step("5 เน็ตหลุด: แถบส้ม ลองต่อครั้งที่ N ปุ่มลองต่อใหม่ → 6 กลับเข้าเอง แถบเขียวหายเอง ไม่ต้องกรอกใหม่", async () => {
  try {
    await offlineThenBack();
  } finally {
    await ctx.setOffline(false);
  }
});
async function offlineThenBack() {
  await ctx.setOffline(true);
  await A.waitForSelector('[data-testid="net-off"]');
  const t = await bodyText(A);
  assert.match(t, /เน็ตหลุด กำลังต่อใหม่/);
  assert.match(t, /ลองต่อครั้งที่ \d+ อีก \d+ วินาที/);
  assert.match(t, /เลขที่ 14 ยังจองไว้ให้เครื่องนี้/);
  assert.match(t, /ไม่ได้เชื่อมต่อ/);
  await shot(A, "01-join-5");
  await check(A, "เน็ตหลุด");
  await A.click('button:has-text("ลองต่อใหม่ตอนนี้")');
  await ctx.setOffline(false);
  await A.waitForSelector('[data-testid="net-on"]');
  assert.match(await bodyText(A), /กลับเข้าห้องแล้ว/);
  assert.match(await bodyText(A), /เลขที่ 14 ห้อง ม\.4\/2 ไม่ต้องกรอกใหม่/);
  await shot(A, "01-join-6");
  await check(A, "กลับเข้าเอง");
  await A.waitForSelector('[data-testid="net-on"]', { state: "detached", timeout: 8000 });
  assert.match(await bodyText(A), /รอครูเริ่ม/);
}

await step("รีเฟรช/ปิดแล้วเปิดแท็บใหม่ระหว่างรอครู: กลับเข้าห้องเอง (ไม่ต้องกรอก PIN/เลขที่ใหม่)", async () => {
  await A.reload();
  await A.waitForSelector('[data-testid="waiting"]');
  assert.match(await bodyText(A), /เลขที่ 14/);
  await A.close();
  A = await ctx.newPage();
  await A.goto(`${BASE}/`);
  await A.waitForSelector('[data-testid="waiting"]');
});

// ───────── สอบก่อนเรียน ─────────
await dev.next(); // → สอบก่อนเรียน
await step("สอบ 1 หน้าก่อนเริ่ม: บอกกติกา 10 ข้อ 10 นาที ไม่เห็นเฉลย/คะแนน", async () => {
  await A.waitForSelector('[data-testid="exam-intro"]');
  const t = await bodyText(A);
  for (const s of ["สอบก่อนเรียน", "10 ข้อ เลือกตอบ 4 ตัวเลือก ข้อละ 1 คะแนน", "เวลา 10 นาที นับพร้อมกันทั้งห้องตั้งแต่ครูเปิดสอบ", "กลับมาแก้คำตอบได้ ก่อนกดส่ง", "ระบบไม่แสดงเฉลยและคะแนนหลังส่ง", "ลำดับข้อและตัวเลือกของแต่ละเครื่องไม่เหมือนกัน"]) assert.ok(t.includes(s), `ไม่พบ: ${s}`);
  assert.equal(await A.locator('[data-testid="exam-timer"]').count(), 0, "ยังไม่เริ่ม ต้องไม่มีตัวนับเวลา");
  await shot(A, "02-test-1");
  await check(A, "สอบ intro");
});

let firstOption;
await step("สอบ 2 ข้อ 1: ตัวเลือกแตะได้ เลือกแล้วมีไอคอนติ๊ก ไม่มีสัญญาณถูก/ผิด", async () => {
  await A.click('[data-testid="exam-start"]');
  await A.waitForSelector('[data-testid="exam-question"]');
  assert.match(await bodyText(A), /ข้อ 1 จาก 10/);
  assert.match(await A.locator('[data-testid="exam-timer"]').innerText(), /เหลือ (09:[3-5]\d|10:00)/);
  assert.equal(await A.locator("[role=radio][aria-checked=true]").count(), 0);
  await shot(A, "02-test-2");
  await check(A, "สอบ ข้อ 1");
  await A.click('[data-testid="exam-opt-1"]');
  assert.equal(await A.locator("[role=radio][aria-checked=true]").count(), 1);
  firstOption = await A.locator("[role=radio][aria-checked=true]").getAttribute("data-option");
  assert.ok(["a", "b", "c", "d"].includes(firstOption));
  assert.doesNotMatch(await revealText(A), /ถูกต้อง|ผิด|เฉลย:/);
  assert.equal(await A.locator('.opt.correct, .opt.wrong, .opt.right, [data-correct], [data-testid*="answer-key"]').count(), 0, "ตัวเลือกต้องไม่มีเครื่องหมายถูก/ผิด");
});

await step("รีเฟรช/ปิดแล้วเปิดแท็บใหม่กลางสอบ: กลับที่ข้อเดิม คำตอบอยู่ครบ เวลาไม่เริ่มใหม่", async () => {
  await A.click('[data-testid="exam-next"]'); // ไปข้อ 2
  await A.click('[data-testid="exam-opt-2"]');
  const before = await A.locator('[data-testid="exam-timer"]').innerText();
  await A.reload();
  await A.waitForSelector('[data-testid="exam-question"]');
  assert.match(await bodyText(A), /ข้อ 2 จาก 10/);
  assert.equal(await A.locator("[role=radio][aria-checked=true]").count(), 1);
  await A.waitForFunction(() => /เหลือ \d\d:\d\d/.test(document.querySelector('[data-testid="exam-timer"]')?.textContent ?? ""));
  const after = await A.locator('[data-testid="exam-timer"]').innerText();
  assert.ok(secsOf(after) <= secsOf(before) && secsOf(before) - secsOf(after) < 20, `เวลาต้องต่อเนื่อง: ${before} → ${after}`);
  await A.click('[data-testid="exam-prev"]');
  assert.equal(await A.locator("[role=radio][aria-checked=true]").getAttribute("data-option"), firstOption, "ข้อ 1 ต้องยังเป็นคำตอบเดิม");
  await A.close();
  A = await ctx.newPage();
  await A.goto(`${BASE}/`);
  await A.waitForSelector('[data-testid="exam-question"]');
  assert.match(await bodyText(A), /ข้อ 1 จาก 10/); // ตำแหน่งที่ดูอยู่ถูกจำไว้
  assert.equal(await A.locator("[role=radio][aria-checked=true]").getAttribute("data-option"), firstOption);
});

await step("สอบ 3 ข้อ 4 เลือกแล้ว: แถบความคืบหน้าบอกเฉพาะข้อที่ตอบแล้ว", async () => {
  for (let i = 0; i < 3; i++) await A.click('[data-testid="exam-next"]');
  assert.match(await bodyText(A), /ข้อ 4 จาก 10/);
  await A.click('[data-testid="exam-opt-3"]');
  assert.equal(await A.locator(".segs i.done").count(), 3); // ข้อ 1, 2, 4
  assert.equal(await A.locator(".segs i.cur").count(), 1);
  await shot(A, "02-test-3");
  await check(A, "สอบ ข้อ 4");
});

await step("สอบ 4/5 ข้อ 10 ใกล้หมดเวลา: ตัวนับสีส้ม; สรุปก่อนส่งบอกข้อที่ยังไม่ตอบ", async () => {
  // ตอบข้อ 5, 6, 8, 9 (ข้อ 1, 2, 4 ตอบไว้แล้ว) ข้อ 10 ตอบหลังถ่ายภาพ → เหลือข้อ 3 และ 7 ไม่ตอบ ตรงกับแผนที่ในแบบ
  for (let n = 5; n <= 10; n++) {
    await A.click('[data-testid="exam-next"]');
    if ([5, 6, 8, 9].includes(n)) await A.click('[data-testid="exam-opt-0"]');
  }
  assert.match(await bodyText(A), /ข้อ 10 จาก 10/);
  await setExamElapsed(A, "|14|pre", 600 - 58); // เหลือ ~58 วินาที
  await A.reload();
  await A.waitForSelector('[data-testid="exam-question"]');
  await A.waitForFunction(() => document.querySelector('[data-testid="exam-timer"]')?.getAttribute("data-low") === "1");
  assert.match(await A.locator('[data-testid="exam-timer"]').innerText(), /เหลือ 00:[0-5]\d/);
  assert.match(await A.locator('[data-testid="exam-next"]').innerText(), /ดูสรุปก่อนส่ง/);
  await shot(A, "02-test-4");
  await check(A, "สอบ ข้อ 10");
  await A.click('[data-testid="exam-opt-3"]');
  await A.click('[data-testid="exam-next"]');
  await A.waitForSelector('[data-testid="exam-summary"]');
  assert.match(await bodyText(A), /ตอบแล้ว 8 จาก 10 ข้อ ข้อที่ยังไม่ได้ตอบ: 3 และ 7/);
  assert.equal(await A.locator('[data-testid^="exam-map-"][data-answered="0"]').count(), 2);
  await shot(A, "02-test-5");
  await check(A, "สรุปก่อนส่ง");
});

await step("สอบ 5b ยืนยันก่อนส่ง: ปุ่มหลักคือกลับไปตรวจ; ส่งแล้วแก้ไม่ได้ 6 ส่งแล้ว ไม่แสดงคะแนน/เฉลย", async () => {
  await A.click('[data-testid="exam-submit"]');
  await A.waitForSelector('[data-testid="exam-confirm"]');
  assert.match(await bodyText(A), /ส่งแล้วแก้ไม่ได้ ข้อที่ไม่ได้ตอบนับเป็นไม่ตอบ/);
  await shot(A, "02-test-5b");
  await A.click('[data-testid="exam-confirm-back"]');
  await A.waitForSelector('[data-testid="exam-confirm"]', { state: "detached" });
  await A.click('[data-testid="exam-submit"]');
  await A.click('[data-testid="exam-confirm-send"]');
  await A.waitForSelector('[data-testid="exam-submitted"]');
  const t = await bodyText(A);
  assert.match(t, /ส่งคำตอบแล้ว/);
  assert.match(t, /ส่งคำตอบเรียบร้อย ตอบแล้ว 8 จาก 10 ข้อ/);
  assert.match(t, /รอครูเปิดด่าน 1 หน้านี้จะเปลี่ยนเอง/);
  assert.doesNotMatch(t, /\d+\s*\/\s*10|คะแนนที่ได้|ถูก \d|เฉลย:/);
  await shot(A, "02-test-6");
  await check(A, "ส่งแล้ว");
  await A.reload();
  await A.waitForSelector('[data-testid="exam-submitted"]'); // รีเฟรชแล้วยังเป็นส่งแล้ว ทำซ้ำไม่ได้
});

await step("สอบ 7 หมดเวลา: ระบบส่งคำตอบที่ตอบไว้ให้เอง (เครื่องอื่น เลขที่ 15)", async () => {
  const B = await ctx.newPage();
  await B.goto(`${BASE}/?device=b`);
  await B.waitForSelector('[data-testid="exam-intro"]');
  await B.click('[data-testid="exam-start"]');
  // นาฬิกาเป็นของทั้งห้อง: ตอนนี้เหลือไม่ถึงนาทีจากขั้นก่อนหน้า → ย้อนให้ห้องเพิ่งเปิดสอบ (เหลือ ~9:55) ก่อนให้ B ตอบ
  await setExamElapsed(B, "|15|pre", 5);
  await B.reload();
  await B.waitForSelector('[data-testid="exam-question"]');
  for (let i = 0; i < 8; i++) {
    await B.click('[data-testid="exam-opt-1"]');
    if (i < 7) await B.click('[data-testid="exam-next"]');
  }
  await setExamElapsed(B, "|15|pre", 598);
  await B.reload();
  await B.waitForSelector('[data-testid="exam-submitted"]', { timeout: 15000 });
  assert.equal(await B.locator('[data-testid="exam-submitted"]').getAttribute("data-by"), "timeout");
  const t = await bodyText(B);
  assert.match(t, /ส่งคำตอบให้แล้ว/);
  assert.match(t, /หมดเวลา ระบบส่งคำตอบที่ตอบไว้ให้แล้ว \(ตอบแล้ว 8 จาก 10 ข้อ\)/);
  await shot(B, "02-test-7");
  await check(B, "หมดเวลา");
  await B.close();
});

// ───────── ด่านเริ่ม: เข้าสาย ─────────
await dev.next(3); // → ด่าน 1 → 2 → 3
await step("7 เข้าสาย: เข้าห้องตอนครูเปิดด่าน 3 → บอกว่าด่านก่อนหน้าเป็นค่าว่าง ไม่ต้องย้อนไปทำ", async () => {
  const C = await ctx.newPage();
  await C.goto(`${BASE}/?device=c&pin=${PIN}`);
  await C.fill("#no-input", "59");
  await C.click("button[type=submit]");
  await C.waitForSelector('[data-testid="late-join"]');
  const t = await bodyText(C);
  assert.match(t, /ครูเปิดด่าน 3 อยู่/);
  assert.match(t, /สอบก่อนเรียน\s*ค่าว่าง/);
  assert.match(t, /ด่าน 1\s*ค่าว่าง/);
  assert.match(t, /ด่าน 2\s*ค่าว่าง/);
  assert.match(t, /ด่าน 3\s*เริ่มตอนนี้/);
  assert.match(t, /ค่าว่างต่างจาก ไม่เสร็จ/);
  await shot(C, "01-join-7");
  await check(C, "เข้าสาย");
  await C.click('[data-testid="late-start"]');
  await C.waitForSelector('[data-testid="late-join"]', { state: "detached" });
  await C.reload(); // รับทราบแล้วไม่ถามซ้ำหลังรีเฟรช
  await C.waitForTimeout(800);
  assert.equal(await C.locator('[data-testid="late-join"]').count(), 0);
  await C.close();
});

// ───────── สอบหลังเรียน ─────────
await dev.next(2); // → ด่าน 4 → สอบหลังเรียน
await step("สอบหลังเรียน: หน้าเดียวกัน ชื่อ สอบหลังเรียน; ส่งแล้ว รอครูแสดงผลรวมของเกม", async () => {
  await A.waitForSelector('[data-testid="exam-intro"][data-phase="post"]');
  assert.match(await bodyText(A), /สอบหลังเรียน/);
  await shot(A, "02-test-1p");
  await check(A, "สอบหลัง intro");
  await A.click('[data-testid="exam-start"]');
  await A.waitForSelector('[data-testid="exam-question"]');
  await A.click('[data-testid="exam-opt-0"]');
  for (let i = 0; i < 10; i++) await A.click('[data-testid="exam-next"]');
  await A.waitForSelector('[data-testid="exam-summary"]');
  await A.click('[data-testid="exam-submit"]');
  await A.click('[data-testid="exam-confirm-send"]');
  await A.waitForSelector('[data-testid="exam-submitted"]');
  const t = await bodyText(A);
  assert.match(t, /ส่งคำตอบเรียบร้อย ตอบแล้ว 1 จาก 10 ข้อ/);
  assert.match(t, /รอครูแสดงผลรวมของเกม/);
  await shot(A, "02-test-8");
  await check(A, "ส่งแล้ว (หลัง)");
});

await browser.close();
console.log(failures() === 0 ? "ผ่านทุกขั้น" : `ไม่ผ่าน ${failures()} ขั้น`);
process.exit(failures() === 0 ? 0 : 1);
