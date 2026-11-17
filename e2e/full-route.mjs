/**
 * เส้นทางเต็ม (การ์ด Dev 2d) ในโหมด mock ด้วย Chrome จริง: เข้าห้อง → สอบก่อน → ด่าน 1 → 2 → 3 → 4 → สอบหลัง → จบเกม
 * รวมแถบ "ครูกำลังปิดด่าน" ด้านบน (นับถอยหลัง 30 วินาทีจริง ผู้เล่นอยู่หน้าเดิม ทั้งมี/ไม่มีครั้งที่ค้าง) และหน้าหลังปิดด่าน (ไม่เสร็จ, รอด่านถัดไป) เฉลยรายด่าน (ล็อก/เปิด) และหน้าจบเกม
 * ผู้เล่น 2 คนในห้องเดียวกัน: เลขที่ 14 เล่นครบทุกด่าน · เลขที่ 16 เข้าห้องสายตอนด่าน 3 (ด่าน 1-2 เป็นค่าว่าง) แล้วทิ้งด่าน 4 (ไม่เสร็จ)
 *   → ตรวจหน้าจบเกมที่ด่านขาดนับ 0 พร้อมข้อความ (คำตอบเจ้าของ)
 *   ใช้: npm run dev -- -p 3100   แล้ว   node e2e/full-route.mjs [กว้าง] [สูง]      (ค่าเริ่มต้น 360 800; ใช้เวลา ~3-4 นาที เพราะนับถอยหลังปิดด่านจริง 2 ครั้ง)
 *   ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพ (ชื่อตามภาพในแบบ: 07-between-2.png, 08-answers-0.png, 09-finish-1.png ...)
 * ตรวจ: ไม่ล้นด้านข้าง เป้าแตะ ≥ 44 px ทุกหน้า · ไม่มีนาฬิกา/ลำดับขั้นตอนในหน้าแล็บ · ไม่มีชื่อนักเรียน · ไม่แสดงคะแนนสอบ · รีเฟรชกลางหน้ารอ/จบเกมแล้วอยู่ที่เดิม
 */
import assert from "node:assert/strict";
import { Dev, failures, launch, layoutProblems, newContext, shot, step } from "./helpers.mjs";
import { joinAs, playExam, playMission1, playMission2UntilSubmit, playMission3, playMission4, submitResult } from "./play.mjs";

const W = Number(process.argv[2] || 360);
const H = Number(process.argv[3] || 800);
const bodyText = (p) => p.locator("body").innerText();
const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const browser = await launch();
const ctx = await newContext(browser, W, H);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/2");
console.log(`เส้นทางเต็ม ที่ ${W}×${H} · PIN ${PIN}`);

const check = async (page, label) => {
  const problems = await layoutProblems(page);
  assert.deepEqual(problems, [], `${label}: ${problems.join(" | ")}`);
};
const noNames = async (page, label) => {
  const t = await bodyText(page);
  assert.ok(!/นาย|นางสาว|ชื่อ-สกุล/.test(t), `${label}: พบข้อความคล้ายชื่อนักเรียน`);
};
const noClockOrOrder = async (page, label) => {
  const t = await bodyText(page);
  assert.ok(!/\b\d{1,2}:\d{2}\b/.test(t), `${label}: พบข้อความคล้ายนาฬิกา/เวลา`);
  assert.ok(!/ขั้นตอนที่ \d|ขั้นที่ \d|ลำดับที่ \d|ก่อนอื่น|ต่อไปให้|จากนั้น/.test(t), `${label}: พบข้อความบอกลำดับขั้นตอน`);
  await noNames(page, label);
};
const between = (p, state) => p.waitForSelector(`[data-testid="between"][data-state="${state}"]`, { timeout: 60000 });

// ───────── เข้าห้อง ─────────
let A;
await step("เข้าห้อง: เลขที่ 14 → หน้ารอครู มีผู้เล่นจำลอง 37 คน", async () => {
  A = await joinAs(ctx, PIN, 14);
  await dev.addBots(37);
  await A.waitForFunction(() => /เข้าห้องแล้ว\s*38\s*คน/.test(document.body.innerText));
  await shot(A, "01-join-4");
  await check(A, "รอครู");
});

// ───────── สอบก่อนเรียน ─────────
await dev.next(); // pretest
await step("สอบก่อนเรียน 10 ข้อ ส่ง → หน้าส่งแล้ว ไม่แสดงคะแนน/เฉลย", async () => {
  await A.waitForSelector('[data-testid="exam-intro"]');
  await A.click('[data-testid="exam-start"]');
  await A.waitForSelector('[data-testid="exam-question"]');
  await shot(A, "02-test-2");
  await check(A, "สอบ ข้อ 1");
  await A.click('[data-testid="exam-opt-0"]');
  await A.click('[data-testid="exam-next"]');
  for (let i = 1; i < 10; i++) {
    await rid(A, "exam-opt-0").click();
    await rid(A, "exam-next").click();
  }
  await A.waitForSelector('[data-testid="exam-summary"]');
  await rid(A, "exam-submit").click();
  await rid(A, "exam-confirm-send").click();
  await A.waitForSelector('[data-testid="exam-submitted"]');
  const t = await bodyText(A);
  assert.match(t, /ส่งคำตอบแล้ว/);
  assert.doesNotMatch(t, /คะแนนที่ได้|ถูก \d|เฉลย:/);
  await check(A, "ส่งสอบแล้ว");
});

// ───────── ด่าน 1 ─────────
await dev.next(); // mission-1
await dev.botsFinish(1);
await step("ด่าน 1: เลือกบีกเกอร์ก่อน (ครั้งที่ 1 ผิด) แล้วทำซ้ำด้วยปิเปตต์ (ครั้งที่ 2) → ผล 100.00 %", async () => {
  await A.waitForSelector('[data-testid="m1-pick"]');
  await A.click('[data-obj="beaker"]');
  await A.click('[data-reason="bigger-capacity"]');
  await rid(A, "confirm-reason").click();
  await A.waitForSelector('[data-testid="m1-zoom"]');
  for (let i = 0; i < 4; i++) await A.click('[data-pip="0.1"]');
  await A.click('[data-pip="-0.01"]');
  await rid(A, "pipette-confirm").click();
  await A.waitForSelector('[data-testid="result"]');
  await rid(A, "repeat").click();
  await playMission1(A);
  assert.match(await bodyText(A), /ความแม่นยำ\s*100\.00 %/);
  await A.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
  await shot(A, "03-m1-equipment-4");
  await check(A, "ผลด่าน 1");
});

await dev.closeNow(); // ปิดด่าน 1 ทันที (ผู้เล่นได้ผลครบแล้ว)
await step("ปิดด่าน 1 แล้ว: หน้ารอ 'ด่าน 1 ปิดแล้ว รอครูเปิดด่าน 2' (07-5) ไม่มีปุ่มข้ามขั้น รีเฟรชแล้วอยู่ที่เดิม", async () => {
  await between(A, "waiting-next");
  const t = await bodyText(A);
  assert.match(t, /ด่าน 1 ปิดแล้ว/);
  assert.match(t, /รอครูเปิดด่าน 2/);
  assert.match(t, /เฉลยวิธีคิดด่าน 1 เปิดให้ดูแล้ว/);
  assert.match(t, /หน้านี้จะเปลี่ยนเองเมื่อครูเปิดด่าน 2/);
  await noNames(A, "รอด่านถัดไป");
  await shot(A, "07-between-5");
  await check(A, "รอด่านถัดไป");
  await A.reload();
  await between(A, "waiting-next");
});

await step("เฉลยด่าน 1: เปิดได้ (ปิดแล้ว) มี 'สิ่งที่พบในครั้งแรก' จากรหัสจริง (ใช้บีกเกอร์) และหมายเหตุของคู่มือ; ด่าน 2-4 ยังล็อก", async () => {
  await rid(A, "between-answers").click();
  await A.waitForSelector('[data-testid="answers"][data-mission="1"][data-locked="0"]');
  const t = await bodyText(A);
  assert.match(t, /ตวง NaCl 10\.00 mL ให้แม่นยำ: ใช้ปิเปตต์/);
  assert.match(t, /สิ่งที่พบในครั้งแรกของเธอ/);
  assert.match(t, /อุปกรณ์\s*ใช้บีกเกอร์แทนปิเปตต์ในการตวง/);
  assert.match(t, /ภาพขยายปิเปตต์ในเกมเป็นภาพแทนเพื่อให้อ่านง่าย/);
  for (const m of [2, 3, 4]) assert.equal(await rid(A, `answers-tab-${m}`).getAttribute("data-locked"), "1");
  assert.equal(await rid(A, "answers-tab-1").getAttribute("data-locked"), "0");
  await noNames(A, "เฉลยด่าน 1");
  await shot(A, "08-answers-1");
  await check(A, "เฉลยด่าน 1");
  await rid(A, "header-back").click();
  await between(A, "waiting-next");
});

// ───────── ด่าน 2 + หน้ารอระหว่างด่าน (นับถอยหลังจริง มีครั้งที่ค้าง) ─────────
await dev.next(); // mission-2
await dev.botsFinish(2);
await step("ด่าน 2: เล่นถูกทุกขั้น ชั่ง 2.338 g → 0.4001 mol/L ความแม่นยำ 99.98", async () => {
  await playMission2UntilSubmit(A);
  await submitResult(A);
  assert.equal(await rid(A, "result-value").innerText(), "0.4001");
  assert.match(await bodyText(A), /ความแม่นยำ\s*99\.98 %/);
  await A.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
  await shot(A, "04-m2-nacl-6");
  await check(A, "ผลด่าน 2");
});

await step("ครูกดปิดด่าน 2 ขณะผู้เล่นเริ่มครั้งที่ 2 ค้างอยู่: อยู่หน้า Builder เดิม เห็นแถบเล็ก 'ครูกำลังปิดด่าน 2' พร้อมวินาที ไม่มีหน้าเต็มจอ/ปุ่ม 'กลับไปทำต่อ' (07-1)", async () => {
  await rid(A, "repeat").click();
  await A.waitForSelector('[data-testid="builder"]');
  await dev.startClosing();
  await A.waitForSelector('[data-testid="closing-banner"]');
  assert.equal(await rid(A, "builder").count(), 1, "ต้องอยู่หน้า Builder เดิม");
  assert.equal(await rid(A, "between").count(), 0, "ห้ามมีหน้า between เต็มจอ");
  assert.equal(await rid(A, "between-back").count(), 0);
  const t = await bodyText(A);
  assert.match(t, /ครูกำลังปิดด่าน 2/);
  assert.match(t, /ถ้ายังไม่ได้ผล ครั้งนี้จะบันทึกเป็น ไม่เสร็จ/);
  assert.doesNotMatch(t, /กลับไปทำต่อ|วินาทีก่อนปิดด่าน/);
  const sec = Number((await rid(A, "closing-seconds").innerText()).trim());
  assert.ok(sec >= 1 && sec <= 30, `ตัวเลขนับถอยหลังต้อง 1-30 ได้ ${sec}`);
  assert.equal(await rid(A, "closing-banner").getAttribute("aria-live"), "polite");
  await noClockOrOrder(A, "แล็บมีแถบปิดด่าน");
  await shot(A, "07-between-1");
  await check(A, "Builder มีแถบปิดด่าน");
  await A.reload(); // รีเฟรชระหว่างนับถอยหลัง: อยู่หน้าเดิม เวลาไม่เริ่มใหม่
  await A.waitForSelector('[data-testid="builder"]');
  await A.waitForSelector('[data-testid="closing-banner"]');
  const sec2 = Number((await rid(A, "closing-seconds").innerText()).trim());
  assert.ok(sec2 <= sec, `เวลาต้องต่อเนื่องหลังรีเฟรช: ${sec} → ${sec2}`);
});

await step("หมดเวลา (นับจริงไม่เกิน 30 วินาที): ครั้งที่ 2 บันทึกเป็น ไม่เสร็จ ครั้งที่ 1 ยังมีผล (07-4)", async () => {
  await between(A, "incomplete");
  const t = await bodyText(A);
  assert.match(t, /ครูปิดด่าน 2 แล้ว/);
  assert.match(t, /ครั้งที่ 2 บันทึกเป็น ไม่เสร็จ/);
  assert.match(t, /ครั้งที่ 1\s*ผลแล้ว 99\.98 %/);
  assert.match(t, /ครั้งที่ 2\s*ไม่เสร็จ/);
  assert.match(t, /ไม่ใช่ความผิดของเธอ/);
  await shot(A, "07-between-4");
  await check(A, "ไม่เสร็จ");
});

await step("เฉลยด่าน 2: สูตร 2.3 g, 0.3936 mol/L, ค่าจำลองที่ตัวละลายหาย, หมายเหตุปัดเลขนัยสำคัญ; แท็บด่าน 3 ล็อก (08-0) แสดงเหตุผลและทางลัดไปด่านที่เปิดแล้ว", async () => {
  await rid(A, "between-answers").click();
  await A.waitForSelector('[data-testid="answers"][data-mission="2"][data-locked="0"]');
  const t = await bodyText(A);
  assert.match(t, /เตรียม NaCl 0\.40 mol\/L 100 mL จากผลึก/);
  assert.match(t, /2\.3 g NaCl/);
  assert.match(t, /0\.3936 mol\/L \(ความแม่นยำ 98\.4 %\)/);
  assert.match(t, /ไม่ชะบีกเกอร์\s*ตัวละลายหาย 2\.0 %/);
  assert.match(t, /ค่าที่ยังไม่ปัดคือ 2\.3376 g/);
  assert.equal(await A.locator('[data-testid="answers"] .calc').count() >= 1, true);
  assert.ok((await A.locator(".u.cx").count()) >= 4, "หน่วยที่ตัดกันต้องถูกขีดฆ่า");
  await shot(A, "08-answers-2");
  await check(A, "เฉลยด่าน 2");
  await rid(A, "answers-tab-3").click();
  await A.waitForSelector('[data-testid="answers-locked"]');
  const lk = await bodyText(A);
  assert.match(lk, /เฉลยด่าน 3 จะเปิดเมื่อครูปิดด่าน/);
  assert.match(lk, /ดูเฉลยด่าน 2 และ 1 ได้เลย/);
  assert.equal(await A.locator('[data-testid="answers"] .calc').count(), 0, "ด่านที่ล็อกต้องไม่เห็นเนื้อหาเฉลย");
  await shot(A, "08-answers-0");
  await check(A, "เฉลยล็อก");
  await rid(A, "answers-go-1").click();
  await A.waitForSelector('[data-testid="answers"][data-mission="1"][data-locked="0"]');
  await rid(A, "header-back").click();
  await between(A, "incomplete");
});

// ───────── ด่าน 3 (+ ผู้เล่นเข้าสาย) ─────────
await dev.next(); // mission-3
await dev.botsFinish(3);
let C;
await step("ด่าน 3: เลขที่ 14 เล่นถูก → 0.04001 mol/L", async () => {
  await playMission3(A);
  assert.equal(await rid(A, "result-value").innerText(), "0.04001");
  await A.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
  await shot(A, "05-m3-dilute-7");
  await check(A, "ผลด่าน 3");
});
await step("เลขที่ 16 เข้าห้องสายตอนด่าน 3 → เล่นด่าน 3 ได้ผล (ด่าน 1-2 เป็นค่าว่าง)", async () => {
  C = await joinAs(ctx, PIN, 16, "c");
  await C.waitForSelector('[data-testid="late-join"]');
  await C.click('[data-testid="late-start"]');
  await playMission3(C);
  assert.equal(await rid(C, "result-value").innerText(), "0.04001");
});

await step("ครูกดปิดด่าน 3 ขณะทุกคนได้ผลแล้ว: อยู่หน้าผลเดิม เห็นแถบเดียวกัน ไม่มีหน้าเต็มจอ/ปุ่มให้กด (07-3) แล้วหมดเวลา → รอด่านถัดไป", async () => {
  await dev.startClosing();
  await A.waitForSelector('[data-testid="closing-banner"]');
  assert.equal(await rid(A, "result").count(), 1, "ต้องอยู่หน้าผลเดิม");
  assert.equal(await rid(A, "between").count(), 0);
  assert.equal(await rid(A, "repeat").count(), 0);
  assert.doesNotMatch(await bodyText(A), /หน้านี้จะเปลี่ยนเองเมื่อครบเวลา|กลับไปทำต่อ|เข้าไปทำด่านนี้/);
  await shot(A, "07-between-3");
  await check(A, "หน้าผลมีแถบปิดด่าน");
  await between(A, "waiting-next"); // หมดเวลา → ปิดด่านจริง
  assert.match(await bodyText(A), /รอครูเปิดด่าน 4/);
});

await step("เฉลยด่าน 3: 0.0040 mol → 10 mL, อีกวิธี M₁V₁ = M₂V₂ ; ไม่มีปุ่ม Molecular X-Ray (flag ปิด) (10-xray ซ่อน)", async () => {
  await rid(A, "between-answers").click();
  await A.waitForSelector('[data-testid="answers"][data-mission="3"][data-locked="0"]');
  const t = await bodyText(A);
  assert.match(t, /เจือจาง NaCl 0\.4001 mol\/L เป็น 0\.040 mol\/L 100 mL/);
  assert.match(t, /0\.0040 mol NaCl/);
  assert.match(t, /10 mL sol/);
  assert.match(t, /0\.4001 × V1 = 0\.040 × 100/);
  assert.doesNotMatch(t, /X-Ray|Molecular/);
  await shot(A, "08-answers-3");
  await check(A, "เฉลยด่าน 3");
  await A.evaluate(() => document.querySelector('[data-testid="answers"]').scrollTo(0, 1e6));
  await shot(A, "10-xray-flag-off");
  await rid(A, "header-back").click();
  await between(A, "waiting-next");
});

// ───────── ด่าน 4 ─────────
await dev.next(); // mission-4
await dev.botsFinish(4);
await step("ด่าน 4: เลขที่ 14 เลือกแผนขวด 100 mL แบ่งใช้ 75 mL → ปิเปตต์ 6 mL → ผล 0.003 mol/L; เลขที่ 16 เปิดด่านแล้วไม่ทำต่อ", async () => {
  await playMission4(A);
  assert.equal(await rid(A, "result-value").innerText(), "0.003");
  await A.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
  await shot(A, "06-m4-kmno4-9");
  await check(A, "ผลด่าน 4");
  await C.waitForSelector('[data-testid="plan-view"]'); // เลขที่ 16 อยู่หน้าแผน ไม่ได้เล่นต่อ
});

await dev.closeNow(); // ปิดด่าน 4
await step("ปิดด่าน 4: เลขที่ 14 'รอครูเปิดสอบหลังเรียน' · เลขที่ 16 ด่าน 4 ไม่เสร็จ (ไม่ใช่ค่าว่าง เพราะเริ่มทำแล้ว) (07-4b)", async () => {
  await between(A, "waiting-next");
  assert.match(await bodyText(A), /รอครูเปิดสอบหลังเรียน/);
  await between(C, "incomplete");
  const t = await bodyText(C);
  assert.match(t, /ด่าน 4 บันทึกเป็น ไม่เสร็จ/);
  assert.match(t, /ไม่ใช่ค่าว่าง เพราะเธอเริ่มทำแล้ว/);
  assert.match(t, /ครั้งที่ 1\s*ไม่เสร็จ/);
  await shot(C, "07-between-4b");
  await check(C, "ไม่เสร็จ ครั้งแรก");
});

// ───────── สอบหลังเรียน + จบเกม ─────────
await dev.next(); // posttest
await step("สอบหลังเรียน: ส่งแล้วไม่เห็นคะแนนและเฉลย (เจ้าของอนุมัติ)", async () => {
  await A.waitForSelector('[data-testid="exam-intro"][data-phase="post"]');
  await playExam(A);
  const t = await bodyText(A);
  assert.match(t, /ส่งคำตอบแล้ว/);
  assert.doesNotMatch(t, /คะแนนที่ได้|ถูก \d|เฉลย:|อันดับรวม/);
  await check(A, "ส่งสอบหลังแล้ว");
});
await dev.next(); // closed = จบเกม

await step("จบเกม เลขที่ 14: อันดับรวม + ตารางครบ 4 ด่าน + ผลรวม/เวลารวม + กติกา ไม่มีคะแนนสอบ (09-1)", async () => {
  await A.waitForSelector('[data-testid="finish"]');
  const t = await bodyText(A);
  assert.match(t, /อันดับรวม 4 ด่านของเลขที่ 14/);
  assert.match(await rid(A, "finish-rank-value").innerText(), /^\d+\s*จาก \d+ คน$/);
  assert.equal(await A.locator('[data-testid="finish-table"] tbody tr[data-row="result"]').count(), 4);
  assert.match(await rid(A, "finish-total").innerText(), /^\d+\.\d จาก 400$/);
  assert.match(await rid(A, "finish-rank-sub").innerText(), /เวลารวม\s*\d\d:\d\d/);
  assert.match(t, /อันดับรวมคิดอย่างไร[\s\S]*เรียงจากผลรวมคะแนนด่านของ 4 ด่าน เต็ม 400[\s\S]*ด่านที่ขาดนับ 0 ถ้าเท่ากัน ดูความแม่นยำรวม แล้วดูเวลารวม/);
  assert.equal((await A.locator('[data-testid="finish-table"] thead th').allInnerTexts()).join("|"), "ด่าน|คะแนนด่าน|ความแม่นยำ|อันดับด่าน|คำใบ้ (ข้อ)");
  assert.doesNotMatch(await rid(A, "finish-rank-sub").innerText(), /ด่านที่ขาดนับ 0/, "ครบ 4 ด่านไม่ต้องมีข้อความด่านขาด");
  assert.doesNotMatch(t, /คะแนนสอบ|ก่อนเรียน.*คะแนน|\d+\s*\/\s*10/);
  await noNames(A, "จบเกม");
  await shot(A, "09-finish-1");
  await check(A, "จบเกม");
  await A.reload();
  await A.waitForSelector('[data-testid="finish"]');
});

await step("จบเกม เลขที่ 16 (เข้าสาย + ทิ้งด่าน 4): มีอันดับรวม ด่านที่ขาดนับ 0 พร้อมข้อความ ไม่ใช่ 'ยังไม่มีอันดับรวม' (09-2 ตามคำตอบเจ้าของ)", async () => {
  await C.waitForSelector('[data-testid="finish"]');
  const t = await bodyText(C);
  assert.doesNotMatch(t, /ยังไม่มีอันดับรวม/);
  assert.match(await rid(C, "finish-rank-value").innerText(), /^\d+\s*จาก \d+ คน$/);
  assert.equal(await C.locator('[data-testid="finish-table"] tbody tr[data-row="blank"]').count(), 2);
  assert.equal(await C.locator('[data-testid="finish-table"] tbody tr[data-row="incomplete"]').count(), 1);
  assert.equal(await C.locator('[data-testid="finish-table"] tbody tr[data-row="result"]').count(), 1);
  assert.match(t, /ค่าว่าง นับ 0 ในอันดับรวม/);
  assert.match(t, /ไม่เสร็จ นับ 0 ในอันดับรวม/);
  assert.match(await rid(C, "finish-rank-sub").innerText(), /มี 2 ด่านที่เป็นค่าว่าง[\s\S]*มี 1 ด่านที่ไม่เสร็จ[\s\S]*ด่านที่ขาดนับ 0/);
  assert.match(await rid(C, "finish-total").innerText(), /^\d+\.\d จาก 400$/); // ด่าน 3 อย่างเดียว = คะแนนด่านของด่าน 3 (ไม่ใช่ผลรวมความแม่นยำ)
  assert.match(t, /ดูเฉลยด่านที่ทำ/);
  await noNames(C, "จบเกม ขาดด่าน");
  await shot(C, "09-finish-2");
  await check(C, "จบเกม ขาดด่าน");
});

await step("จบเกมแล้วเฉลยเปิดทุกด่าน (เลขที่ 14): ด่าน 4 มีหมายเหตุ KMnO₄ ตามคู่มือครู (08-4)", async () => {
  await rid(A, "finish-answers").click();
  await A.waitForSelector('[data-testid="answers"]');
  for (const m of [1, 2, 3, 4]) assert.equal(await rid(A, `answers-tab-${m}`).getAttribute("data-locked"), "0");
  await rid(A, "answers-tab-4").click();
  await A.waitForSelector('[data-testid="answers"][data-mission="4"][data-locked="0"]');
  const t = await bodyText(A);
  assert.match(t, /3 × 10−4 mol KMnO4/);
  assert.match(t, /6 mL sol/);
  assert.match(t, /แบ่งมาใช้ปริมาตร 75 mL/);
  assert.match(t, /หมายเหตุจากคู่มือครู/);
  assert.match(t, /ไม่สามารถเตรียมสารละลาย KMnO4 ให้มีความเข้มข้นตามที่ต้องการได้ เนื่องจากเป็นสารที่ไม่บริสุทธิ์/);
  assert.ok((await A.locator('[data-testid="answers"] sub').count()) > 0, "KMnO4 ต้องมีตัวห้อย");
  await shot(A, "08-answers-4");
  await check(A, "เฉลยด่าน 4");
  await rid(A, "header-back").click();
  await A.waitForSelector('[data-testid="finish"]');
});

await browser.close();
console.log(failures() === 0 ? "ผ่านทุกขั้น" : `ไม่ผ่าน ${failures()} ขั้น`);
process.exit(failures() === 0 ? 0 : 1);
