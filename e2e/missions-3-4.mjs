/**
 * เส้นทางด่าน 3 และด่าน 4 (การ์ด Dev 2c) ในโหมด mock ด้วย Chrome จริง
 *   ใช้: npm run dev -- -p 3100   แล้ว   node e2e/missions-3-4.mjs [กว้าง] [สูง]      (ค่าเริ่มต้น 360 800)
 *   ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพตามชื่อภาพในแบบ (05-m3-dilute-1.png, 06-m4-kmno4-1.png ...)
 * ตรวจ: ด่าน 3 Builder 2 ขั้น → ปิเปตต์ 10 mL → 0.04001 mol/L · ด่าน 4 เลือกแผน → Builder 2 ขั้น → ปิเปตต์ 6 mL → แบ่งใช้ 75 mL
 * · แผนบีกเกอร์ → E-NO75 (ภาชนะขีด 75 mL) · เกินขีดแล้วเททิ้งทำใหม่ยังใช้ภาชนะตามแผน · รีเฟรชกลางด่านทำต่อได้
 * · ไม่มีนาฬิกา/ลำดับขั้นตอน/ชื่อในหน้าแล็บ · ไม่ล้นด้านข้างและเป้าแตะ ≥ 44 px ทุกหน้า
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
console.log(`เส้นทางด่าน 3-4 ที่ ${W}×${H} · PIN ${PIN}`);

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

const A = await ctx.newPage();
await A.goto(`${BASE}/`);
await A.fill("#pin-input", PIN);
await A.click("button[type=submit]");
await A.fill("#no-input", "14");
await A.click("button[type=submit]");
await A.waitForSelector('[data-testid="waiting"]');
await dev.addBots(37);
await dev.next(4); // lobby → pretest → mission-1 → mission-2 → mission-3

/** ปิเปตต์: ตั้งค่าจากจุดเริ่มต้น (ขีด − 0.38 mL) ให้ตรงขีดแล้วยืนยัน */
async function pipetteTo(p, label) {
  await tapObj(p, "reagent");
  await p.waitForSelector('[data-testid="object-sheet"][data-object="reagent"]');
  await act(p, "pip-take");
  await p.waitForSelector('[data-testid="pipette-scene"]');
  for (let i = 0; i < 3; i++) await p.click('[data-pip="0.1"]');
  for (let i = 0; i < 8; i++) await p.click('[data-pip="0.01"]');
  if (label) await shot(p, label);
  await rid(p, "pipette-confirm").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
}
/** เติมน้ำให้ระดับ = ขีด − 1 mL แล้วหยด 20 หยด (1 mL) ให้ตรงขีด (ปิเปตต์ตวงไปแล้ว `have` mL, ขีด `mark`) */
async function fillToMark(p, have, mark, shots = {}) {
  await tapObj(p, "flask");
  await act(p, "flask-swirl");
  await act(p, "flask-water");
  await p.waitForSelector('[data-testid="water-sheet"]');
  let need = mark - 1 - have;
  for (const ml of [25, 10, 5, 1]) {
    while (need >= ml) {
      await p.click(`[data-water="${ml}"]`);
      need -= ml;
    }
  }
  assert.equal(need, 0);
  await p.click("text=ปิดแผ่นนี้");
  await act(p, "flask-drip");
  await p.waitForSelector('[data-testid="neck-scene"]');
  if (shots.drip) await shot(p, shots.drip);
  for (let i = 0; i < 4; i++) await p.click('[data-drop="5"]');
  assert.equal(await p.locator('[data-testid="over-banner"]').isVisible(), false, "ถึงขีดพอดีต้องยังไม่เกิน");
}

// ───────── ด่าน 3 ─────────
await step("ด่าน 3 ขั้น 1: ต่อบล็อกหา mol NaCl → 0.0040 (ป้ายขั้นที่ 1 หาจำนวนโมล)", async () => {
  await A.waitForSelector('[data-testid="builder"]');
  const t = await bodyText(A);
  assert.match(t, /ขั้นที่ 1 หาจำนวนโมล/);
  assert.match(t, /ขั้นที่ 2 หาปริมาตร/);
  assert.match(t, /ต้องมี NaCl กี่ mol ในสารละลาย 0\.040 mol\/L ปริมาตร 100 mL/);
  assert.equal(await A.locator("[data-add]").count(), 6);
  await A.click('[data-add="c040"]');
  await A.click('[data-add="v100"]');
  assert.equal(await rid(A, "readout-value").innerText(), "0.0040");
  assert.equal((await rid(A, "readout-units").innerText()).trim(), "mol NaCl");
  assert.ok(!/ถูกต้อง|ผิด|✓|✗/.test(await bodyText(A)), "ห้ามมีเครื่องหมาย/คำบอกถูกผิดระหว่างต่อ");
  await shot(A, "05-m3-dilute-1");
  await check(A, "ด่าน 3 ขั้น 1");
});

await step("ด่าน 3 ขั้น 2: บล็อกแรกคือค่าจากขั้น 1 (ล็อก) + 0.4001 กลับด้าน → 10 mL sol; รีเฟรชแล้วอยู่ขั้น 2", async () => {
  await rid(A, "next-step").click();
  await A.waitForSelector('[data-testid="builder"][data-step="1"]');
  assert.equal(await A.locator('[data-block="carry"]').count(), 1);
  await A.click('[data-add="c4001"]');
  await A.click('[data-act="flip"]');
  assert.equal(await rid(A, "readout-value").innerText(), "10");
  assert.equal((await rid(A, "readout-units").innerText()).trim(), "mL sol");
  await shot(A, "05-m3-dilute-2");
  await check(A, "ด่าน 3 ขั้น 2");
  await A.reload();
  await A.waitForSelector('[data-testid="builder"][data-step="1"]');
  assert.equal(await rid(A, "readout-value").innerText(), "10");
});

await step("เข้าแล็บ: โต๊ะ 9 ชิ้น ขวดสารละลาย NaCl 0.4001 การ์ด 'ปิเปตต์ที่เธอคำนวณ 10 mL' ไม่มีนาฬิกา/ลำดับ/ชื่อ", async () => {
  await rid(A, "enter-lab").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  assert.equal(await A.locator("[data-obj]").count(), 9);
  const t = await bodyText(A);
  assert.match(t, /ปิเปตต์ที่เธอคำนวณ\s*10 mL/);
  assert.match(t, /สารละลาย NaCl/);
  await noClockOrOrder(A, "โต๊ะแล็บด่าน 3");
  await shot(A, "05-m3-dilute-3");
  await check(A, "โต๊ะแล็บด่าน 3");
});

await step("ดูดสารละลายด้วยปิเปตต์ → ภาพขยาย 'ขีด 10 mL ที่เธอคำนวณ' → ปล่อยสารลงขวดกำหนดปริมาตร", async () => {
  await tapObj(A, "reagent");
  await act(A, "pip-take");
  await A.waitForSelector('[data-testid="pipette-scene"]');
  const t = await bodyText(A);
  assert.match(t, /ปิเปตต์ ดูดสารละลาย NaCl/);
  assert.match(t, /ขีด 10 mL\s*ที่เธอคำนวณ/);
  assert.match(t, /ปล่อยสารลงขวดกำหนดปริมาตร/);
  await check(A, "ปิเปตต์ด่าน 3");
  await A.click('[data-testid="pipette-scene"] >> text=กลับโต๊ะ');
  await A.waitForSelector('[data-testid="bench-scene"]');
  await pipetteTo(A, "05-m3-dilute-4");
});

await step("ขวดหลังปล่อยสาร: 'ดูดออกด้วยปิเปตต์' ไม่เติมสารเพิ่ม · เติมน้ำ + หยดถึงขีด · ไม่ชะ/ไม่ต้องใช้กรวย", async () => {
  await tapObj(A, "flask");
  const labels = await A.locator('[data-testid="object-sheet"] .act:not([data-testid])').allInnerTexts();
  assert.deepEqual(labels, ["ดูดออกด้วยปิเปตต์", "เติมน้ำกลั่น", "เทสารละลายทิ้ง", "หมุนวนขวด", "หยดด้วยหลอดหยด"]);
  await shot(A, "05-m3-dilute-5");
  await act(A, "flask-pip");
  await A.click('[data-testid="close-sheet"]');
  await fillToMark(A, 10, 100, { drip: "05-m3-dilute-6" });
  await check(A, "หยดปรับด่าน 3");
});

await step("ส่งผล: 0.04001 mol/L ความแม่นยำ ≈ 99.98 % ปิเปตต์ได้ 10 mL ปริมาตรสุดท้าย 100 mL ทุกด้านผ่าน", async () => {
  await A.click('button[aria-label="ส่งผลครั้งนี้"]');
  await A.waitForSelector('[data-testid="confirm-sheet"]');
  await rid(A, "confirm-go").click();
  await A.waitForSelector('[data-testid="result"]');
  assert.equal(await rid(A, "result-value").innerText(), "0.04001");
  const t = await bodyText(A);
  assert.match(t, /ความแม่นยำ\s*99\.9[78] %/);
  assert.match(t, /ปิเปตต์ได้\s*10 mL/);
  assert.match(t, /ปริมาตรสุดท้าย\s*100 mL/);
  await A.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
  assert.equal(await A.locator('[data-hint="ok"]').count(), 3);
  await shot(A, "05-m3-dilute-7");
  await check(A, "ผลด่าน 3");
});

await step("ด่าน 3 ทำซ้ำ: เกินขีดแล้วเททิ้งทำใหม่ (ค่าคำนวณเดิม) · เหมือนด่าน 2", async () => {
  await rid(A, "repeat").click();
  await A.waitForSelector('[data-testid="builder"]');
  await A.click('[data-add="c040"]');
  await A.click('[data-add="v100"]');
  await rid(A, "next-step").click();
  await A.click('[data-add="c4001"]');
  await A.click('[data-act="flip"]');
  await rid(A, "enter-lab").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(A, "flask");
  await act(A, "flask-water");
  for (let i = 0; i < 5; i++) await A.click('[data-water="25"]');
  await A.waitForSelector('[data-testid="over-banner"]', { state: "visible" });
  await shot(A, "05-m3-dilute-6b");
  await check(A, "เกินขีดด่าน 3");
  await rid(A, "discard").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  assert.match(await bodyText(A), /ปิเปตต์ที่เธอคำนวณ\s*10 mL/);
});

// ───────── ด่าน 4 ─────────
await dev.next(1); // mission-4

await step("ด่าน 4 หน้าแผน: โจทย์ + 'ไม่มีขวด 75 mL' + 3 แผน (ไม่เลือกไว้ก่อน ยืนยันไม่ได้จนกว่าจะเลือก) ไม่มีข้อไหนถูกเน้น", async () => {
  await A.waitForSelector('[data-testid="plan-view"]');
  const t = await bodyText(A);
  assert.match(t, /ต้องการ KMnO4 0\.003 mol\/L ปริมาตร 75 mL จากสารละลาย 0\.050 mol\/L/);
  assert.match(t, /บนโต๊ะมีขวดกำหนดปริมาตรขนาด 100 mL เท่านั้น ไม่มีขวดขนาด 75 mL/);
  assert.match(t, /ลำดับแผนของแต่ละเครื่องไม่เหมือนกัน/);
  assert.equal(await A.locator("[data-plan]").count(), 3);
  assert.equal(await A.locator('[data-plan][aria-checked="true"]').count(), 0);
  assert.equal(await rid(A, "confirm-plan").isDisabled(), true);
  assert.ok(!/ถูกต้อง|ผิด/.test(t), "หน้าแผนห้ามบอกถูกผิด");
  await noClockOrOrder(A, "หน้าแผน");
  await check(A, "หน้าแผน");
  await A.click('[data-plan="flask100-split"]');
  assert.equal(await rid(A, "confirm-plan").isDisabled(), false);
  await shot(A, "06-m4-kmno4-1");
  await A.reload(); // รีเฟรช: แผนที่เลือกยังอยู่
  await A.waitForSelector('[data-testid="plan-view"]');
  assert.equal(await A.locator('[data-plan="flask100-split"][aria-checked="true"]').count(), 1);
  await rid(A, "confirm-plan").click();
});

await step("ด่าน 4 ขั้น 1-2: 3 × 10⁻⁴ mol KMnO4 → 6 mL sol (ตัวห้อย KMnO₄) มีบล็อก 75 และ 100 mL", async () => {
  await A.waitForSelector('[data-testid="builder"]');
  assert.equal(await A.locator('[data-add="v75"]').count(), 1);
  assert.equal(await A.locator('[data-add="v100"]').count(), 1);
  assert.ok((await A.locator('[data-testid="builder"] sub').count()) > 0, "KMnO4 ต้องมีตัวห้อย");
  await A.click('[data-add="c003"]');
  await A.click('[data-add="v100"]');
  assert.equal(await rid(A, "readout-value").innerText(), "3 × 10⁻⁴");
  assert.equal((await rid(A, "readout-units").innerText()).trim(), "mol KMnO4");
  await shot(A, "06-m4-kmno4-2");
  await check(A, "ด่าน 4 ขั้น 1");
  await rid(A, "next-step").click();
  await A.waitForSelector('[data-testid="builder"][data-step="1"]');
  await A.click('[data-add="c050"]');
  await A.click('[data-act="flip"]');
  assert.equal(await rid(A, "readout-value").innerText(), "6");
  assert.equal((await rid(A, "readout-units").innerText()).trim(), "mL sol");
  await shot(A, "06-m4-kmno4-3");
  await check(A, "ด่าน 4 ขั้น 2");
  await rid(A, "enter-lab").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
});

await step("ด่าน 4 โต๊ะ: สารละลาย KMnO4 0.050 mol/L การ์ด 'สารตั้งต้นที่เธอคำนวณ 6 mL' ไม่มีนาฬิกา/ลำดับ/ชื่อ", async () => {
  assert.equal(await A.locator("[data-obj]").count(), 9);
  const t = await bodyText(A);
  assert.match(t, /สารตั้งต้นที่เธอคำนวณ\s*6 mL/);
  assert.match(t, /KMnO4 0\.003 mol\/L/);
  await noClockOrOrder(A, "โต๊ะแล็บด่าน 4");
  await shot(A, "06-m4-kmno4-4");
  await check(A, "โต๊ะแล็บด่าน 4");
});

await step("ปิเปตต์ 6 mL (ภาพขยาย 'ขีด 6 mL ที่เธอคำนวณ') → ขวดหลังปล่อยสาร มีแบ่งใช้ 75 mL ในรายการตามตัวอักษร", async () => {
  await pipetteTo(A, "06-m4-kmno4-5");
  await tapObj(A, "flask");
  const labels = await A.locator('[data-testid="object-sheet"] .act:not([data-testid])').allInnerTexts();
  assert.deepEqual(labels, ["ดูดออกด้วยปิเปตต์", "เติมน้ำกลั่น", "เทสารละลายทิ้ง", "แบ่งใช้ 75 mL", "หมุนวนขวด", "หยดด้วยหลอดหยด"]);
  assert.match(await bodyText(A), /ขวดกำหนดปริมาตร 100 mL/);
  await shot(A, "06-m4-kmno4-6");
  await check(A, "ขวดด่าน 4");
});

await step("แบ่งใช้ก่อนเตรียมเสร็จ → ไม่มีอะไรเปลี่ยน (ยังไม่ถือว่าแบ่ง) แล้วเติมน้ำ+หยดถึงขีด 100 mL", async () => {
  await act(A, "flask-split");
  assert.equal(await rid(A, "split-sheet").count(), 0, "ยังไม่พร้อมแบ่ง ต้องไม่ขึ้นหน้าแบ่งแล้ว");
  assert.match(await bodyText(A), /ยังไม่มีอะไรเปลี่ยนกับสารละลาย/);
  await fillToMark(A, 6, 100, { drip: "06-m4-kmno4-7" });
  await check(A, "หยดปรับด่าน 4");
});

await step("แบ่งใช้ 75 mL → 'แบ่งใช้ 75 mL แล้ว' ส่วนที่แบ่ง 75 mL เหลือในขวด 25 mL; รีเฟรชแล้วยังอยู่", async () => {
  await A.click('[data-testid="neck-scene"] >> text=กลับโต๊ะ');
  await A.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(A, "flask");
  await act(A, "flask-split");
  await A.waitForSelector('[data-testid="split-sheet"]');
  const t = await bodyText(A);
  assert.match(t, /แบ่งใช้ 75 mL แล้ว/);
  assert.match(t, /ส่วนที่แบ่งใช้ \(บีกเกอร์\)\s*75 mL/);
  assert.match(t, /ที่เหลือในขวด\s*25 mL/);
  assert.match(t, /ความเข้มข้นเท่าเดิมทั้งสองส่วน/);
  await shot(A, "06-m4-kmno4-8b");
  await check(A, "หลังแบ่งใช้");
  await A.reload();
  await A.waitForSelector('[data-testid="split-sheet"]');
});

await step("ส่งผลด่านนี้: 0.003 mol/L ปิเปตต์ได้ 6 mL เตรียม 100 mL แบ่งใช้ 75 mL ทุกด้านผ่าน", async () => {
  await rid(A, "split-submit").click();
  await A.waitForSelector('[data-testid="confirm-sheet"]');
  await rid(A, "confirm-go").click();
  await A.waitForSelector('[data-testid="result"]');
  assert.equal(await rid(A, "result-value").innerText(), "0.003");
  const t = await bodyText(A);
  assert.match(t, /ปิเปตต์ได้\s*6 mL/);
  assert.match(t, /เตรียม 100 mL แบ่งใช้\s*75 mL/);
  await A.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
  assert.equal(await A.locator('[data-hint="ok"]').count(), 3);
  await shot(A, "06-m4-kmno4-9");
  await check(A, "ผลด่าน 4");
});

await step("ทำซ้ำด่าน 4 เลือกแผนบีกเกอร์ 75 mL → ภาชนะเป็น 'บีกเกอร์ ขีด 75 mL' เติมเกินขีด → เททิ้งทำใหม่ ยังเป็นบีกเกอร์ → ผล E-NO75 (ภาชนะ → ควรทบทวน)", async () => {
  await rid(A, "repeat").click();
  await A.waitForSelector('[data-testid="plan-view"]');
  await A.click('[data-plan="beaker75"]');
  await rid(A, "confirm-plan").click();
  await A.waitForSelector('[data-testid="builder"]');
  await A.click('[data-add="c003"]');
  await A.click('[data-add="v100"]');
  await rid(A, "next-step").click();
  await A.click('[data-add="c050"]');
  await A.click('[data-act="flip"]');
  await rid(A, "enter-lab").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(A, "flask");
  assert.match(await bodyText(A), /บีกเกอร์ ขีด 75 mL/);
  await act(A, "flask-water");
  for (let i = 0; i < 4; i++) await A.click('[data-water="25"]');
  await A.waitForSelector('[data-testid="over-banner"]', { state: "visible" });
  await rid(A, "discard").click();
  await A.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(A, "flask");
  assert.match(await bodyText(A), /บีกเกอร์ ขีด 75 mL/, "ครั้งใหม่หลังเททิ้งต้องใช้ภาชนะตามแผนเดิม");
  await A.click('[data-testid="close-sheet"]');
  await pipetteTo(A, null);
  await fillToMark(A, 6, 75);
  await A.click('[data-testid="neck-scene"] >> text=กลับโต๊ะ');
  await A.click('button[aria-label="ส่งผลครั้งนี้"]');
  await rid(A, "confirm-go").click();
  await A.waitForSelector('[data-testid="result"]');
  const hints = await A.locator('[data-testid="result"] .hint-row').allInnerTexts();
  assert.match(hints.find((h) => h.includes("การคำนวณ")) ?? "", /ผ่าน/);
  assert.match(hints.find((h) => h.includes("อุปกรณ์")) ?? "", /ควรทบทวน/, `แผนบีกเกอร์ต้องติดด้านอุปกรณ์ (E-NO75) แต่ได้: ${hints.join(" / ")}`);
  await check(A, "ผลแผนบีกเกอร์");
});

await browser.close();
console.log(failures() === 0 ? "ผ่านทุกขั้น" : `ไม่ผ่าน ${failures()} ขั้น`);
process.exit(failures() === 0 ? 0 : 1);
