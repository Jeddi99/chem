/**
 * ขั้นเล่นแต่ละหน้าจอแบบ "เล่นถูกทุกขั้น" ใช้ซ้ำในสคริปต์เส้นทางเต็ม (full-route.mjs) — selector/ลำดับการกดตรงกับสคริปต์ย่อย
 * join-exam.mjs / missions-1-2.mjs / missions-3-4.mjs (ซึ่งตรวจรายละเอียดและถ่ายภาพตามแบบครบทุกสถานะ)
 * ที่นี่เน้นเดินให้ครบเส้นทางเร็ว ๆ ด้วยผู้เล่นหลายคน
 */
import assert from "node:assert/strict";
import { BASE } from "./helpers.mjs";

const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const tapObj = (p, key) => p.click(`[data-obj="${key}"]`);
const act = (p, id) => p.click(`[data-act-id="${id}"]`);

/** เข้าห้องด้วย PIN + เลขที่ (device = ชื่อ "เครื่อง" ใน mock; ไม่ส่ง = เครื่องหลัก) แล้วคืนหน้านั้น */
export async function joinAs(ctx, pin, number, device) {
  const p = await ctx.newPage();
  await p.goto(device ? `${BASE}/?device=${device}` : `${BASE}/`);
  await p.fill("#pin-input", pin);
  await p.click("button[type=submit]");
  await p.fill("#no-input", String(number));
  await p.click("button[type=submit]");
  await p.waitForSelector('[data-testid="waiting"], [data-testid="late-join"], [data-testid="exam-intro"]');
  return p;
}

/** สอบ 10 ข้อ (เลือกตัวเลือกแรกทุกข้อ) แล้วส่ง */
export async function playExam(p) {
  await rid(p, "exam-start").click();
  for (let i = 0; i < 10; i++) {
    await p.waitForSelector('[data-testid="exam-question"]');
    await rid(p, "exam-opt-0").click();
    await rid(p, "exam-next").click();
  }
  await p.waitForSelector('[data-testid="exam-summary"]');
  await rid(p, "exam-submit").click();
  await rid(p, "exam-confirm-send").click();
  await p.waitForSelector('[data-testid="exam-submitted"]');
}

/** ด่าน 1: เลือกปิเปตต์ + เหตุผลถูก + ตั้ง 10.00 mL → หน้าผล */
export async function playMission1(p, { reason = "fine-graduation" } = {}) {
  await p.waitForSelector('[data-testid="m1-pick"]');
  await tapObj(p, "pipette");
  await p.waitForSelector('[data-testid="reason-sheet"]');
  await p.click(`[data-reason="${reason}"]`);
  await rid(p, "confirm-reason").click();
  await p.waitForSelector('[data-testid="m1-zoom"]');
  for (let i = 0; i < 3; i++) await p.click('[data-pip="0.1"]');
  for (let i = 0; i < 8; i++) await p.click('[data-pip="0.01"]');
  await rid(p, "pipette-confirm").click();
  await p.waitForSelector('[data-testid="result"]');
}

/** ด่าน 2: ต่อบล็อก → ชั่ง 2.338 g → ละลาย กรวย เท ชะ หมุนวน เติมน้ำ หยดตรงขีด (หยุดที่หน้าแล็บ ยังไม่ส่งผล) */
export async function playMission2UntilSubmit(p) {
  await p.waitForSelector('[data-testid="builder"]');
  for (const id of ["conc", "vol", "mm", "l1000"]) await p.click(`[data-add="${id}"]`);
  await rid(p, "enter-lab").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(p, "scale");
  await p.waitForSelector('[data-testid="weigh-scene"]');
  const box = await p.locator('[data-hold="1"]').boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.waitForFunction(() => parseFloat(document.querySelector('[data-testid="scale-reading"]')?.textContent ?? "0") > 2.0, null, { timeout: 30000 });
  await p.mouse.up();
  const read = async () => Math.round(parseFloat(await rid(p, "scale-reading").innerText()) * 1000);
  for (let i = 0; i < 400; i++) {
    const diff = 2338 - (await read());
    if (diff === 0) break;
    await p.click(`[data-dm="${Math.abs(diff) >= 10 ? (diff > 0 ? "0.01" : "-0.01") : diff > 0 ? "0.001" : "-0.001"}"]`);
  }
  assert.equal(await rid(p, "scale-reading").innerText(), "2.338");
  await rid(p, "lift-beaker").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(p, "beaker");
  await act(p, "bk-dissolve");
  await tapObj(p, "funnel");
  await act(p, "funnel-on");
  await tapObj(p, "beaker");
  await act(p, "bk-pour");
  await act(p, "bk-rinse");
  await tapObj(p, "rod");
  await act(p, "rod-rinse");
  await tapObj(p, "flask");
  await act(p, "flask-swirl");
  await act(p, "flask-water");
  await p.waitForSelector('[data-testid="water-sheet"]');
  for (const ml of [25, 10, 10, 1, 1, 1, 1]) await p.click(`[data-water="${ml}"]`);
  await p.click("text=ปิดแผ่นนี้");
  await act(p, "flask-drip");
  await p.waitForSelector('[data-testid="neck-scene"]');
  for (let i = 0; i < 4; i++) await p.click('[data-drop="5"]');
}

export async function submitResult(p) {
  await p.click('button[aria-label="ส่งผลครั้งนี้"]');
  await p.waitForSelector('[data-testid="confirm-sheet"]');
  await rid(p, "confirm-go").click();
  await p.waitForSelector('[data-testid="result"]');
}

/** ปิเปตต์: ตั้งค่าจากจุดเริ่มต้น (ขีด − 0.38 mL) ให้ตรงขีดแล้วยืนยัน */
async function pipetteTo(p) {
  await tapObj(p, "reagent");
  await p.waitForSelector('[data-testid="object-sheet"][data-object="reagent"]');
  await act(p, "pip-take");
  await p.waitForSelector('[data-testid="pipette-scene"]');
  for (let i = 0; i < 3; i++) await p.click('[data-pip="0.1"]');
  for (let i = 0; i < 8; i++) await p.click('[data-pip="0.01"]');
  await rid(p, "pipette-confirm").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
}

/** เติมน้ำถึงขีด − 1 mL แล้วหยด 20 หยดให้ตรงขีด (ปิเปตต์ตวงไปแล้ว have mL) */
async function fillToMark(p, have, mark) {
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
  for (let i = 0; i < 4; i++) await p.click('[data-drop="5"]');
}

/** ด่าน 3: Builder 2 ขั้น → ปิเปตต์ 10 mL → เติมน้ำถึง 100 mL → ส่งผล (หยุดที่หน้าแล็บถ้า submit = false) */
export async function playMission3(p, { submit = true } = {}) {
  await p.waitForSelector('[data-testid="builder"]');
  await p.click('[data-add="c040"]');
  await p.click('[data-add="v100"]');
  await rid(p, "next-step").click();
  await p.waitForSelector('[data-testid="builder"][data-step="1"]');
  await p.click('[data-add="c4001"]');
  await p.click('[data-act="flip"]');
  await rid(p, "enter-lab").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
  await pipetteTo(p);
  await fillToMark(p, 10, 100);
  if (submit) await submitResult(p);
}

/** ด่าน 4: เลือกแผน 100 mL แบ่งใช้ → Builder 2 ขั้น → ปิเปตต์ 6 mL → เติมถึง 100 mL → แบ่งใช้ 75 mL → ส่งผล */
export async function playMission4(p) {
  await p.waitForSelector('[data-testid="plan-view"]');
  await p.click('[data-plan="flask100-split"]');
  await rid(p, "confirm-plan").click();
  await p.waitForSelector('[data-testid="builder"]');
  await p.click('[data-add="c003"]');
  await p.click('[data-add="v100"]');
  await rid(p, "next-step").click();
  await p.waitForSelector('[data-testid="builder"][data-step="1"]');
  await p.click('[data-add="c050"]');
  await p.click('[data-act="flip"]');
  await rid(p, "enter-lab").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
  await pipetteTo(p);
  await fillToMark(p, 6, 100);
  await p.click('[data-testid="neck-scene"] >> text=กลับโต๊ะ');
  await p.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(p, "flask");
  await act(p, "flask-split");
  await p.waitForSelector('[data-testid="split-sheet"]');
  await rid(p, "split-submit").click();
  await p.waitForSelector('[data-testid="confirm-sheet"]');
  await rid(p, "confirm-go").click();
  await p.waitForSelector('[data-testid="result"]');
}
