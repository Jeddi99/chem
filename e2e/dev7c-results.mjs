/**
 * หน้าผล / จบเกม / เฉลย แบบคะแนนด่าน (การ์ด Dev 7c) — Chrome จริง โหมด mock
 *   ใช้: TEACHER_CODE=chem-demo-2026 npm run dev -- -p 3100   แล้ว   node e2e/dev7c-results.mjs [กว้าง] [สูง]   (ค่าเริ่มต้น 360 800; ใช้ได้ที่ 320 700)
 *   ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพ ...-<กว้าง>x<สูง>.png
 *
 * เลขที่ 14 เล่นจริง: ด่าน 1 ครั้งที่ 1 เปิดคำใบ้ระดับ 1 แล้วเลือกบีกเกอร์ (ข้อนั้นยังได้ 0 → หน้าผลต้องไม่เรียกชื่อข้อ)
 *   → ทำซ้ำเป็นครั้งที่ 2 เลือกปิเปตต์ถูก (คำใบ้ติดมา หัก 15% ของ 60 = 9 → ความคิด 91) → ด่าน 2-4 ไม่เปิดคำใบ้ → จบเกม → เฉลย
 * ตรวจ: การ์ดคะแนนด่านตรงสูตร (ความคิด + ทักษะ ÷ 2) · แผงคำใบ้ที่ใช้ · ข้อความติดมา · ไม่เรียกชื่อข้อที่ยังได้ 0 บนหน้าผล ·
 *   ตารางจบเกมรวมจาก 400 = ผลรวมคะแนนด่านในตาราง · จำนวนข้อที่เปิดคำใบ้ · กล่องเฉลยเรียกชื่อข้อได้ · ไม่ล้นจอ
 */
import assert from "node:assert/strict";
import { Dev, failures, launch, layoutProblems, newContext, shot, step } from "./helpers.mjs";
import { joinAs, playMission1, playMission2UntilSubmit, playMission3, playMission4, submitResult } from "./play.mjs";

const W = Number(process.argv[2] || 360);
const H = Number(process.argv[3] || 800);
const SIZE = `${W}x${H}`;
const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const bodyText = (p) => p.locator("body").innerText();
const check = async (p, label) => {
  const problems = await layoutProblems(p);
  assert.deepEqual(problems, [], `${label}: ${problems.join(" | ")}`);
};

const browser = await launch();
const ctx = await newContext(browser, W, H);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/2");
console.log(`คะแนนด่าน หน้าผล/จบเกม/เฉลย (7c) ที่ ${SIZE} · PIN ${PIN}`);

const A = await joinAs(ctx, PIN, 14);
const pageErrors = [];
A.on("pageerror", (e) => pageErrors.push(e.message));
await dev.addBots(8);
await dev.next(2); // pretest → mission-1
await A.waitForSelector('[data-testid="m1-pick"]');

await step("ด่าน 1 ครั้งที่ 1: เปิดคำใบ้ระดับ 1 แล้วเลือกบีกเกอร์ → หน้าผลไม่เรียกชื่อข้อที่ยังได้ 0 (H-08) นับรวมเป็นประโยคเดียว", async () => {
  await rid(A, "hint-btn").click();
  await A.waitForSelector('[data-testid="hint-sheet"]');
  await A.waitForFunction(() => document.querySelector('[data-testid="hint-sheet"]')?.getAttribute("data-state") !== "loading");
  await rid(A, "hint-open").click();
  await A.waitForSelector('[data-testid="hint-text-1"]');
  await rid(A, "hint-back").click();
  await A.waitForSelector('[data-testid="hint-sheet"]', { state: "detached" });
  await A.click('[data-obj="beaker"]');
  await A.click('[data-reason="bigger-capacity"]');
  await rid(A, "confirm-reason").click();
  await A.waitForSelector('[data-testid="m1-zoom"]');
  for (let i = 0; i < 4; i++) await A.click('[data-pip="0.1"]');
  await A.click('[data-pip="-0.01"]');
  await rid(A, "pipette-confirm").click();
  await A.waitForSelector('[data-testid="result"]');
  const panel = rid(A, "result-hints");
  assert.equal(await panel.getAttribute("data-count"), "1");
  assert.equal(await rid(A, "result-hint-row").count(), 0, "ข้อที่ยังได้ 0 ต้องไม่ถูกเรียกชื่อ");
  assert.equal(await rid(A, "result-hint-hidden").innerText(), "คำใบ้ 1 ข้อที่เปิดไว้ ข้อนั้นยังไม่ได้คะแนน จึงไม่มีคะแนนให้หัก เฉลยเต็มเปิดเมื่อครูปิดด่าน");
  assert.equal(await rid(A, "result-hint-sum").count(), 0);
  const t = await panel.innerText();
  assert.doesNotMatch(t, /เลือกปิเปตต์|อุปกรณ์|บีกเกอร์/, "แผงคำใบ้รั่วชื่อข้อ");
  assert.match(await rid(A, "score-formula").innerText(), /^คะแนนด่าน = \(.+ \+ .+\) ÷ 2 หลังหักคำใบ้$/);
  assert.equal(await rid(A, "result-rank-note").innerText(), "อันดับจัดตามคะแนนด่าน ใช้ครั้งที่ได้คะแนนด่านสูงสุดของเธอ");
  assert.equal(await rid(A, "repeat-note").innerText(), "ทำซ้ำได้ คำใบ้ที่เปิดแล้วยังนับในทุกครั้งที่ทำด่านนี้");
  assert.equal(await A.getAttribute('[aria-label="ภาพรวมรายด้าน"]', "aria-label"), "ภาพรวมรายด้าน");
  await shot(A, `result-1-hidden-${SIZE}`);
  await check(A, "ผลด่าน 1 ครั้งที่ 1");
});

await step("ด่าน 1 ครั้งที่ 2: ทำซ้ำ เลือกปิเปตต์ถูก → คำใบ้ติดมา หัก 15% ของ 60 = −9 (เหลือ 51 จาก 60) ความคิด 91 ก่อนหัก 100", async () => {
  await rid(A, "repeat").click();
  await playMission1(A);
  assert.equal(await rid(A, "score-cog").innerText(), "91");
  assert.equal(await rid(A, "score-card").getAttribute("data-hinted"), "1");
  const card = await rid(A, "score-card").innerText();
  assert.match(card, /ก่อนหัก 100/);
  assert.match(await rid(A, "score-nohint").innerText(), /^ถ้าไม่เปิดคำใบ้เลย ด่านนี้ได้ \d+(\.\d)?$/);
  const row = rid(A, "result-hint-row");
  assert.equal(await row.count(), 1);
  const rt = await row.innerText();
  assert.match(rt, /เลือกปิเปตต์/);
  assert.match(rt, /เปิดถึงระดับ 1 ทวนหลักการ หัก 15%/);
  assert.match(rt, /\u22129/);
  assert.match(rt, /เหลือ 51 จาก 60/);
  assert.equal(await rid(A, "result-hint-sum").innerText().then((x) => x.replace(/\s+/g, " ")), "คะแนนข้อที่ถูกหักรวม \u22129");
  assert.equal(await rid(A, "result-hint-carried").innerText(), "คำใบ้นี้เปิดไว้ในครั้งที่ 1 ติดมาในครั้งที่ 2 ทำถูกทุกข้อก็ยังถูกหักเท่าเดิม อันดับใช้ครั้งที่ได้คะแนนด่านสูงสุด");
  assert.equal(await rid(A, "result-hint-hidden").count(), 0);
  const cog = Number(await rid(A, "score-cog").innerText());
  const proc = Number(await rid(A, "score-proc").innerText());
  const shown = Number(await rid(A, "score-value").innerText());
  assert.ok(Math.abs(shown - (cog + proc) / 2) < 0.051, `คะแนนด่าน ${shown} ไม่ตรง (${cog} + ${proc}) ÷ 2`);
  await shot(A, `result-2-carried-${SIZE}`);
  await check(A, "ผลด่าน 1 ครั้งที่ 2");
});

await step("ด่าน 2: ไม่เปิดคำใบ้ → 'ไม่ได้เปิดคำใบ้ ไม่มีคะแนนถูกหัก' ไม่มีบรรทัด ถ้าไม่เปิดคำใบ้เลย · ข้อความทำซ้ำเป็นแบบไม่มีคำใบ้", async () => {
  await dev.next();
  await playMission2UntilSubmit(A);
  await submitResult(A);
  assert.equal(await rid(A, "result-hint-none").innerText(), "ไม่ได้เปิดคำใบ้ ไม่มีคะแนนถูกหัก");
  assert.equal(await rid(A, "score-nohint").count(), 0);
  assert.equal(await rid(A, "repeat-note").innerText(), "ทำซ้ำได้ ทุกครั้งถูกเก็บ");
  assert.equal(await rid(A, "result-hint-row").count(), 0);
  await shot(A, `result-3-nohint-${SIZE}`);
  await check(A, "ผลด่าน 2");
});

await step("ด่าน 3 และ 4: เล่นจบ (ไม่เปิดคำใบ้)", async () => {
  await dev.next();
  await playMission3(A);
  await dev.next();
  await playMission4(A);
  assert.equal(await rid(A, "result-hint-none").count(), 1);
});

await dev.next(2); // posttest → closed

await step("จบเกม: ตารางคะแนนด่าน (1 ตำแหน่ง) + รวมจาก 400 = ผลรวมคะแนนด่านในตาราง · คำใบ้ (ข้อ) = 1,0,0,0 · กล่องอันดับรวมคิดอย่างไร", async () => {
  await A.waitForSelector('[data-testid="finish"]');
  assert.equal((await A.locator('[data-testid="finish-table"] thead th').allInnerTexts()).join("|"), "ด่าน|คะแนนด่าน|ความแม่นยำ|อันดับด่าน|คำใบ้ (ข้อ)");
  const rows = A.locator('[data-testid="finish-table"] tbody tr[data-row="result"]');
  assert.equal(await rows.count(), 4);
  const scores = (await A.locator('[data-testid="finish-table"] tbody td.sc').allInnerTexts()).map(Number);
  const hints = [];
  for (let i = 0; i < 4; i++) hints.push((await rows.nth(i).locator("td").nth(4).innerText()).trim());
  assert.deepEqual(hints, ["1", "0", "0", "0"]);
  for (const s of await A.locator('[data-testid="finish-table"] tbody td.sc').allInnerTexts()) assert.match(s, /^\d+\.\d$/);
  const total = await rid(A, "finish-total").innerText();
  assert.match(total, /^\d+\.\d จาก 400$/);
  const sum = scores.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(Number(total.split(" ")[0]) - sum) < 0.2, `รวม ${total} ไม่ตรงผลรวมในตาราง ${sum}`);
  assert.match(await rid(A, "finish-rank-sub").innerText(), /ผู้เล่นที่ทำอย่างน้อย 1 ด่าน เวลารวม \d\d:\d\d|อยู่บนแท่นรางวัลบนจอหน้าห้อง เวลารวม \d\d:\d\d/);
  const t = await bodyText(A);
  assert.match(t, /อันดับรวมคิดอย่างไร[\s\S]*เรียงจากผลรวมคะแนนด่านของ 4 ด่าน เต็ม 400[\s\S]*หลังหักคำใบ้ ใช้ครั้งที่ได้สูงสุดของแต่ละด่าน[\s\S]*ด่านที่ขาดนับ 0 ถ้าเท่ากัน ดูความแม่นยำรวม แล้วดูเวลารวม/);
  assert.equal(await rid(A, "finish-leave").innerText(), "กลับไปหน้าแรก");
  await shot(A, `finish-1-${SIZE}`);
  await check(A, "จบเกม");
  await A.evaluate(() => document.querySelector('[data-testid="finish"]').scrollTo(0, 99999));
  await shot(A, `finish-2-bottom-${SIZE}`);
});

await step("เฉลยด่าน 1: กล่อง 'คำใบ้ที่เธอเปิดในด่านนี้' เรียกชื่อข้อได้ · ครั้งแรกมีหมายเหตุ 'เปิดคำใบ้ระดับ 1 แล้วแต่ยังไม่ได้ทำ' · ด่าน 2 ไม่เปิด = บอกตรง ๆ", async () => {
  await rid(A, "finish-answers").click();
  await A.waitForSelector('[data-testid="answers"][data-mission="1"][data-locked="0"]');
  const box = rid(A, "answers-hints");
  assert.equal(await box.getAttribute("data-count"), "1");
  const bt = await box.innerText();
  assert.match(bt, /คำใบ้ที่เธอเปิดในด่านนี้\s*1 ข้อ/);
  assert.match(bt, /เลือกปิเปตต์/);
  assert.match(bt, /เปิดถึงระดับ 1 ทวนหลักการ หัก 15% ทำถูก หลังเปิดคำใบ้/);
  assert.match(bt, /\u22129[\s\S]*เหลือ 51 จาก 60/);
  assert.match(bt, /คะแนนข้อที่ถูกหักรวม\s*\u22129/);
  assert.match(bt, /คะแนนด่านหลังหักคำใบ้ \d+(\.\d)? จาก 100 \(ถ้าไม่เปิดคำใบ้เลย \d+(\.\d)?\) คำใบ้หักเฉพาะคะแนนที่ใช้จัดอันดับ/);
  const mine = await rid(A, "answers-mine").innerText();
  assert.match(mine, /ใช้บีกเกอร์แทนปิเปตต์ในการตวง \(เปิดคำใบ้ระดับ 1 แล้วแต่ยังไม่ได้ทำ\)/);
  await shot(A, `answers-1-${SIZE}`);
  await check(A, "เฉลยด่าน 1");
  await rid(A, "answers-tab-2").click();
  await A.waitForSelector('[data-testid="answers"][data-mission="2"][data-locked="0"]');
  const b2 = await rid(A, "answers-hints").innerText();
  assert.match(b2, /ไม่ได้เปิดคำใบ้ในด่านนี้ ไม่มีคะแนนถูกหัก/);
  assert.match(b2, /คะแนนด่าน\s*\d+(\.\d)? จาก 100/);
  await shot(A, `answers-2-${SIZE}`);
  await check(A, "เฉลยด่าน 2");
});

assert.deepEqual(pageErrors, [], `pageerror: ${pageErrors.join(" | ")}`);
await browser.close();
if (failures() > 0) process.exit(1);
console.log("ผ่านทุกขั้น");
