/**
 * เส้นทางด่าน 1 และด่าน 2 (การ์ด Dev 2b) ในโหมด mock ด้วย Chrome จริง
 *   ใช้: npm run dev -- -p 3100   แล้ว   node e2e/missions-1-2.mjs [กว้าง] [สูง]      (ค่าเริ่มต้น 360 800)
 *   ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพหน้าจอตามชื่อภาพในแบบ (03-m1-equipment-1.png, 04-m2-nacl-1.png ...)
 * ตรวจ: เล่นด่าน 2 ถูกทุกขั้น ชั่ง 2.338 g ได้ 0.4001 mol/L · ไม่ชะ → คำใบ้ขั้นตอนปฏิบัติ · เกินขีด → เททิ้งทำใหม่ · รีเฟรชกลางด่านทำต่อได้
 * · ไม่มีนาฬิกา/ลำดับขั้นตอน/ชื่อนักเรียนในหน้าแล็บ · ไม่ล้นด้านข้างและเป้าแตะ ≥ 44 px ทุกหน้า
 */
import assert from "node:assert/strict";
import { BASE, Dev, failures, launch, layoutProblems, newContext, shot, step } from "./helpers.mjs";

const W = Number(process.argv[2] || 360);
const H = Number(process.argv[3] || 800);
const bodyText = (p) => p.locator("body").innerText();
const browser = await launch();
const ctx = await newContext(browser, W, H);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/2");
console.log(`เส้นทางด่าน 1-2 ที่ ${W}×${H} · PIN ${PIN}`);

const check = async (page, label) => {
  const problems = await layoutProblems(page);
  assert.deepEqual(problems, [], `${label}: ${problems.join(" | ")}`);
};
const noClockOrOrder = async (page, label) => {
  const t = await bodyText(page);
  assert.ok(!/\b\d{1,2}:\d{2}\b/.test(t), `${label}: พบข้อความคล้ายนาฬิกา/เวลา`);
  assert.ok(!/ขั้นตอนที่ \d|ขั้นที่ \d|ลำดับที่ \d|ก่อนอื่น|ต่อไปให้|จากนั้น/.test(t), `${label}: พบข้อความบอกลำดับขั้นตอน`);
  assert.ok(!/นาย|นางสาว|ชื่อ-สกุล/.test(t), `${label}: พบข้อความคล้ายชื่อนักเรียน`);
};
const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const tapObj = async (p, key) => p.click(`[data-obj="${key}"]`);
const act = async (p, id) => p.click(`[data-act-id="${id}"]`);
const view = (p) => p.getAttribute('section[data-testid="lab-bench"]', "data-view");

// เข้าห้องเลขที่ 14 + ผู้เล่นจำลอง
const A = await ctx.newPage();
await A.goto(`${BASE}/`);
await A.fill("#pin-input", PIN);
await A.click("button[type=submit]");
await A.fill("#no-input", "14");
await A.click("button[type=submit]");
await A.waitForSelector('[data-testid="waiting"]');
await dev.addBots(37);
await dev.next(2); // lobby → pretest → mission-1

// ───────── ด่าน 1 ─────────
await step("ด่าน 1: โต๊ะ 3 ชิ้น ยังไม่ได้เลือก ไม่มีนาฬิกา/ลำดับ/ชื่อ", async () => {
  await A.waitForSelector('[data-testid="m1-pick"]');
  const t = await bodyText(A);
  assert.match(t, /ตวง NaCl 10\.00 mL/);
  assert.match(t, /ยังไม่ได้เลือก/);
  await noClockOrOrder(A, "ด่าน 1");
  await shot(A, "03-m1-equipment-1");
  await check(A, "ด่าน 1 โต๊ะ");
});

await step("ด่าน 1: เลือกบีกเกอร์ → เหตุผล 4 ข้อ (ลำดับสลับต่อผู้เล่น) ยืนยันไม่ได้จนกว่าจะเลือก", async () => {
  await tapObj(A, "beaker");
  await A.waitForSelector('[data-testid="reason-sheet"]');
  assert.equal(await A.locator("[data-reason]").count(), 4);
  assert.equal(await rid(A, "confirm-reason").isDisabled(), true);
  await shot(A, "03-m1-equipment-2");
  await check(A, "เหตุผล");
  await A.click('[data-reason="bigger-capacity"]');
  assert.equal(await rid(A, "confirm-reason").isDisabled(), false);
  await rid(A, "confirm-reason").click();
  await A.waitForSelector('[data-testid="m1-zoom"]');
});

await step("ด่าน 1: อ่านท้องน้ำ (ตวงด้วยบีกเกอร์) → ผลบีกเกอร์: คลาดเคลื่อน คำใบ้อุปกรณ์ควรทบทวน ขั้นตอน ยังไม่มีผล", async () => {
  assert.match(await bodyText(A), /บีกเกอร์ ตวง 10\.00 mL/);
  await shot(A, "03-m1-equipment-3");
  await check(A, "อ่านท้องน้ำ");
  for (let i = 0; i < 4; i++) await A.click('[data-pip="0.1"]');
  await A.click('[data-pip="-0.01"]');
  await rid(A, "pipette-confirm").click();
  await A.waitForSelector('[data-testid="result"]');
  const t = await bodyText(A);
  assert.match(t, /ตวง NaCl 10\.00 mL ด้วยบีกเกอร์/);
  assert.match(t, /อุปกรณ์\s*ควรทบทวน/);
  assert.match(t, /ขั้นตอนปฏิบัติ\s*ยังไม่มีผลด้านนี้/);
  assert.match(t, /เวลาที่ใช้\s*\d\d:\d\d/);
  await A.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
  await shot(A, "03-m1-equipment-4b");
  await check(A, "ผลด่าน 1 บีกเกอร์");
});

await step("ด่าน 1: ทำซ้ำ → เลือกปิเปตต์ ตั้ง 10.00 mL → ผลปิเปตต์ ผ่านทั้ง 2 ด้าน", async () => {
  await rid(A, "repeat").click();
  await A.waitForSelector('[data-testid="m1-pick"]');
  assert.match(await bodyText(A), /ครั้งที่ 2/);
  await tapObj(A, "pipette");
  await A.waitForSelector('[data-testid="reason-sheet"]');
  await A.click('[data-reason="fine-graduation"]');
  await rid(A, "confirm-reason").click();
  await A.waitForSelector('[data-testid="m1-zoom"]');
  // เริ่มต่ำกว่าขีด 0.38 mL → +0.30 +0.08
  for (let i = 0; i < 3; i++) await A.click('[data-pip="0.1"]');
  for (let i = 0; i < 8; i++) await A.click('[data-pip="0.01"]');
  await rid(A, "pipette-confirm").click();
  await A.waitForSelector('[data-testid="result"]');
  const t = await bodyText(A);
  assert.match(t, /ด้วยปิเปตต์/);
  assert.match(t, /ความแม่นยำ\s*100\.00 %/);
  assert.equal(await A.locator('[data-hint="ok"]').count(), 2);
  await shot(A, "03-m1-equipment-4");
  await check(A, "ผลด่าน 1 ปิเปตต์");
});

// ───────── ด่าน 2 ─────────
await dev.next(1); // mission-2
await step("ด่าน 2 ต่อบล็อก: เริ่มว่าง ผลตอนนี้ 0 ปุ่มเข้าแล็บกดได้เสมอ", async () => {
  await A.waitForSelector('[data-testid="builder"]');
  assert.match(await bodyText(A), /ต่อบล็อกให้หน่วยตัดกันเหลือ g/);
  assert.equal(await rid(A, "readout-value").innerText(), "0");
  assert.equal(await rid(A, "enter-lab").isDisabled(), false);
  assert.equal(await A.locator("[data-add]").count(), 6);
  await noClockOrOrder(A, "ต่อบล็อก");
  await check(A, "ต่อบล็อกเริ่ม");
});

await step("ด่าน 2 ต่อบล็อก: หน่วยตัดกัน เหลือ g NaCl ผล 2.3; กลับด้าน/เอาออกได้; ไม่มีเครื่องหมายถูกผิด", async () => {
  await A.click('[data-add="conc"]');
  await A.click('[data-add="vol"]');
  assert.match(await rid(A, "readout-units").innerText(), /mL sol/); // ยังเหลือหน่วยอื่น (เป็นข้อเท็จจริง ไม่ใช่ผิด)
  await A.click('[data-add="mm"]');
  await shot(A, "04-m2-nacl-1");
  await A.click('[data-add="l1000"]');
  assert.equal(await rid(A, "readout-value").innerText(), "2.3");
  assert.equal((await rid(A, "readout-units").innerText()).trim(), "g NaCl");
  // บล็อกที่เพิ่งวางถูกเลือกอยู่แล้ว: กลับด้านแล้วกลับคืน
  await A.click('[data-act="flip"]');
  assert.notEqual(await rid(A, "readout-value").innerText(), "2.3");
  await A.click('[data-act="flip"]');
  assert.equal(await rid(A, "readout-value").innerText(), "2.3");
  const t = await bodyText(A);
  assert.ok(!/ถูกต้อง|ผิด|✓|✗/.test(t), "ห้ามมีเครื่องหมาย/คำบอกถูกผิดระหว่างต่อ");
  await check(A, "ต่อบล็อกครบ");
});

await step("รีเฟรชกลางด่าน (ยังต่อบล็อกอยู่): chain ยังอยู่ครบ", async () => {
  await A.reload();
  await A.waitForSelector('[data-testid="builder"]');
  assert.equal(await rid(A, "readout-value").innerText(), "2.3");
  assert.equal(await A.locator('[data-testid="chain"] [data-block]').count(), 4);
});

await step("เข้าแล็บ: โต๊ะ 9 ชิ้น การ์ด 'มวลที่เธอคำนวณ 2.3 g' ไม่มีนาฬิกา/ลำดับ/ชื่อ", async () => {
  await rid(A, "enter-lab").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  assert.equal(await A.locator("[data-obj]").count(), 9);
  const t = await bodyText(A);
  assert.match(t, /มวลที่เธอคำนวณ\s*2\.3 g/);
  assert.match(t, /แตะอุปกรณ์บนโต๊ะ/);
  assert.match(t, /ครั้งที่ 1/);
  await noClockOrOrder(A, "โต๊ะแล็บ");
  await shot(A, "04-m2-nacl-2");
  await check(A, "โต๊ะแล็บ");
});

await step("ชั่งสาร: กดค้างแล้วปรับละเอียดถึง 2.338 g แล้วยกบีกเกอร์ออก (บันทึกเป็นการกระทำ)", async () => {
  await tapObj(A, "scale");
  await A.waitForSelector('[data-testid="weigh-scene"]');
  const box = await A.locator('[data-hold="1"]').boundingBox();
  await A.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await A.mouse.down();
  // กดค้างจนค่าเกิน 0.5 g (ไม่ผูกเวลาตายตัว: เครื่องโหลดสูงทำให้ตัวตั้งเวลาช้า ได้ไม่ถึง 500 mg ใน 1.8 วินาที)
  await A.waitForFunction(() => parseFloat(document.querySelector('[data-testid="scale-reading"]')?.textContent ?? "0") > 0.5, null, { timeout: 15000 });
  await A.mouse.up();
  const read = async () => Math.round(parseFloat(await rid(A, "scale-reading").innerText()) * 1000);
  const first = await read();
  assert.ok(first > 500, `กดค้างต้องเพิ่มค่าบนจอ (ได้ ${first} mg)`);
  for (let i = 0; i < 400; i++) {
    const cur = await read();
    const diff = 2338 - cur;
    if (diff === 0) break;
    await A.click(`[data-dm="${Math.abs(diff) >= 10 ? (diff > 0 ? "0.01" : "-0.01") : diff > 0 ? "0.001" : "-0.001"}"]`);
  }
  assert.equal(await rid(A, "scale-reading").innerText(), "2.338");
  assert.ok(!(await bodyText(A)).includes("±0.05"), "จอชั่งไม่บอกช่วงเต็มคะแนน");
  await shot(A, "04-m2-nacl-3");
  await check(A, "ชั่งสาร");
});

await step("รีเฟรชขณะอยู่หน้าเครื่องชั่ง: ค่าบนจอยังอยู่ ทำต่อได้", async () => {
  await A.reload();
  await A.waitForSelector('[data-testid="weigh-scene"]');
  assert.equal(await rid(A, "scale-reading").innerText(), "2.338");
  await rid(A, "lift-beaker").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
});

// ลำดับที่ผู้เล่นเลือกเอง: ละลาย → วางกรวย → เท → ชะบีกเกอร์ → ชะแท่งแก้ว → หมุนวน → เติมน้ำเป็นช่วง → หยด
await step("ละลาย วางกรวย เทลงขวด ชะบีกเกอร์ ชะแท่งแก้ว หมุนวน (แผ่นการกระทำเรียงตามตัวอักษร มีตัวที่ไม่เหมาะปน)", async () => {
  await tapObj(A, "beaker");
  await A.waitForSelector('[data-testid="object-sheet"][data-object="beaker"]');
  assert.match(await bodyText(A), /ไม่ใช่ลำดับที่ต้องทำ/);
  await act(A, "bk-dissolve");
  await tapObj(A, "funnel");
  await act(A, "funnel-on");
  assert.match(await bodyText(A), /ว่าง กรวยอยู่บนขวด/);
  await tapObj(A, "beaker");
  await act(A, "bk-pour");
  await act(A, "bk-rinse");
  await tapObj(A, "rod");
  await act(A, "rod-rinse");
  await tapObj(A, "flask");
  const labels = await A.locator('[data-testid="object-sheet"] .act:not([data-testid])').allInnerTexts();
  assert.ok(labels.includes("เทสารละลายทิ้ง") && labels.includes("ดูดออกด้วยปิเปตต์"), "แผ่นขวดต้องมีตัวเลือกที่ไม่เหมาะปนอยู่");
  await act(A, "flask-swirl");
  await shot(A, "04-m2-nacl-4");
  await check(A, "ระหว่างทาง");
});

await step("เติมน้ำเป็นช่วง แล้วหยดด้วยหลอดหยดจนตรงขีด (1 หยด = 0.05 mL)", async () => {
  await act(A, "flask-water");
  await A.waitForSelector('[data-testid="water-sheet"]');
  for (const ml of [25, 10, 10, 1, 1, 1, 1]) await A.click(`[data-water="${ml}"]`);
  await A.click("text=ปิดแผ่นนี้");
  await act(A, "flask-drip");
  await A.waitForSelector('[data-testid="neck-scene"]');
  assert.match(await bodyText(A), /ท้องน้ำโค้งเว้า/);
  assert.equal(await A.locator('[data-testid="over-banner"]').isVisible(), false);
  await shot(A, "04-m2-nacl-5");
  await check(A, "หยดปรับ");
  for (let i = 0; i < 4; i++) await A.click('[data-drop="5"]');
  assert.equal(await A.locator('[data-testid="over-banner"]').isVisible(), false, "ถึงขีดพอดีต้องยังไม่เกิน");
});

await step("ส่งผล: หน้าต่างยืนยัน (ยังไม่ส่ง ทำต่อ อยู่ซ้าย) → ผล 0.4001 mol/L ชั่ง 2.338 g ทุกด้านผ่าน", async () => {
  await A.click('button[aria-label="ส่งผลครั้งนี้"]');
  await A.waitForSelector('[data-testid="confirm-sheet"]');
  assert.match(await bodyText(A), /ส่งผลครั้งนี้ตอนนี้ใช่ไหม/);
  await shot(A, "04-m2-nacl-5c");
  await check(A, "ยืนยันส่งผล");
  await rid(A, "confirm-go").click();
  await A.waitForSelector('[data-testid="result"]');
  assert.equal(await rid(A, "result-value").innerText(), "0.4001");
  const t = await bodyText(A);
  assert.match(t, /ความแม่นยำ\s*99\.98 %/);
  assert.match(t, /ชั่งได้\s*2\.338 g/);
  assert.match(t, /ปริมาตรสุดท้าย\s*100 mL/);
  assert.match(t, /เวลาที่ใช้\s*\d\d:\d\d/);
  await A.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
  assert.equal(await A.locator('[data-hint="ok"]').count(), 3);
  assert.match(t, /เฉลยเต็มจะเปิดเมื่อครูปิดด่าน/);
  await shot(A, "04-m2-nacl-6");
  await check(A, "ผลด่าน 2");
});

await step("ทำซ้ำ: ต่อบล็อกใหม่ (ครั้งที่ 2) → เติมน้ำเกินขีด → เกินขีด เททิ้งทำใหม่ (ครั้งนี้ยังนับ)", async () => {
  await rid(A, "repeat").click();
  await A.waitForSelector('[data-testid="builder"]');
  for (const id of ["conc", "vol", "mm", "l1000"]) await A.click(`[data-add="${id}"]`);
  await rid(A, "enter-lab").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  assert.match(await bodyText(A), /ครั้งที่ 2/);
  await tapObj(A, "flask");
  await act(A, "flask-water");
  for (let i = 0; i < 5; i++) await A.click('[data-water="25"]');
  await A.waitForSelector('[data-testid="over-banner"]', { state: "visible" });
  assert.match(await bodyText(A), /ท้องน้ำเกินขีดแล้ว/);
  assert.equal(await A.locator('button[aria-label="ส่งผลครั้งนี้"]').isDisabled(), true);
  assert.equal(await A.locator('[data-drop="1"]').isVisible(), false, "เกินขีดต้องซ่อนปุ่มหยด");
  await shot(A, "04-m2-nacl-5b");
  await check(A, "เกินขีด");
  await A.reload();
  await A.waitForSelector('[data-testid="over-banner"]', { state: "visible" });
  await rid(A, "discard").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  assert.match(await bodyText(A), /ครั้งที่ 3/);
  assert.equal(await A.locator('[data-testid="over-banner"]').isVisible(), false);
  assert.match(await bodyText(A), /มวลที่เธอคำนวณ\s*2\.3 g/, "ครั้งใหม่ใช้ค่าคำนวณเดิม");
});

await step("ครั้งที่ 3: ไม่ชะบีกเกอร์/แท่งแก้ว → ผล คำใบ้ขั้นตอนปฏิบัติ 'ควรทบทวน'", async () => {
  await tapObj(A, "scale");
  const box = await A.locator('[data-hold="1"]').boundingBox();
  await A.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await A.mouse.down();
  // กดค้างจนค่าเกิน 0.5 g (ไม่ผูกเวลาตายตัว: เครื่องโหลดสูงทำให้ตัวตั้งเวลาช้า ได้ไม่ถึง 500 mg ใน 1.8 วินาที)
  await A.waitForFunction(() => parseFloat(document.querySelector('[data-testid="scale-reading"]')?.textContent ?? "0") > 0.5, null, { timeout: 15000 });
  await A.mouse.up();
  for (let i = 0; i < 400; i++) {
    const cur = Math.round(parseFloat(await rid(A, "scale-reading").innerText()) * 1000);
    const diff = 2338 - cur;
    if (diff === 0) break;
    await A.click(`[data-dm="${Math.abs(diff) >= 10 ? (diff > 0 ? "0.01" : "-0.01") : diff > 0 ? "0.001" : "-0.001"}"]`);
  }
  await rid(A, "lift-beaker").click();
  await tapObj(A, "beaker");
  await act(A, "bk-dissolve");
  await tapObj(A, "funnel");
  await act(A, "funnel-on");
  await tapObj(A, "beaker");
  await act(A, "bk-pour");
  await tapObj(A, "flask");
  await act(A, "flask-swirl");
  await act(A, "flask-water");
  for (const ml of [25, 25, 10, 5]) await A.click(`[data-water="${ml}"]`);
  await A.click("text=ปิดแผ่นนี้");
  await act(A, "flask-drip");
  await A.click('[data-drop="5"]');
  await A.click('button[aria-label="ส่งผลครั้งนี้"]');
  await rid(A, "confirm-go").click();
  await A.waitForSelector('[data-testid="result"]');
  const hints = await A.locator('[data-testid="result"] .hint-row').allInnerTexts();
  const proc = hints.find((h) => h.includes("ขั้นตอนปฏิบัติ")) ?? "";
  assert.match(proc, /ควรทบทวน/, `คำใบ้ด้านขั้นตอนปฏิบัติต้องเป็น ควรทบทวน แต่ได้: ${proc}`);
  assert.notEqual(await rid(A, "result-value").innerText(), "0.4001", "ไม่ชะ/ไม่ตรงขีด → ความเข้มข้นต้องต่างจากครั้งที่ถูกต้อง");
  await check(A, "ผลไม่ชะ");
});


await browser.close();
console.log(failures() === 0 ? "ผ่านทุกขั้น" : `ไม่ผ่าน ${failures()} ขั้น`);
process.exit(failures() === 0 ? 0 : 1);
