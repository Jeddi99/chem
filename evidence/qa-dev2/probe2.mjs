/** QA probe 2: เกินขีด/ทำใหม่, รีเฟรช + ปิดเปิดแท็บกลางด่าน, ด่าน 3-4 ทำผิด */
import assert from "node:assert/strict";
import { Dev, launch, newContext } from "/Users/jeddilok/c/allproject/เคมี/app/e2e/helpers.mjs";
import { joinAs, playExam, playMission1, submitResult } from "/Users/jeddilok/c/allproject/เคมี/app/e2e/play.mjs";

const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const tapObj = (p, key) => p.click(`[data-obj="${key}"]`);
const act = (p, id) => p.click(`[data-act-id="${id}"]`);
const NO = 14;
const BASE = "http://localhost:3100";

async function lastAttempt(p, mission) {
  return p.evaluate(({ mission, NO }) => {
    const db = JSON.parse(localStorage.getItem("chemcraft:mock:v1"));
    const list = Object.values(db.attempts).filter((a) => a.mission === mission && a.player.studentNumber === NO);
    list.sort((a, b) => a.attemptNo - b.attemptNo);
    const a = list[list.length - 1];
    return { attemptNo: a.attemptNo, status: a.status, inProgress: a.inProgress, nActions: a.actions?.length, result: a.result && { cognitive: a.result.cognitive, procedural: a.result.procedural, accuracyPct: a.result.accuracyPct, conc: a.result.concentrationMolL, vol: a.result.finalVolumeMl, measured: a.result.measuredValue, errors: a.result.errors.map((e) => e.code), rows: a.result.breakdown.filter((r) => r.awarded < r.maxPoints).map((r) => `${r.id}:${r.awarded}/${r.maxPoints}${r.codes.length ? "(" + r.codes.join(",") + ")" : ""}`) } };
  }, { mission, NO });
}
const log = (name, r) => console.log(name, JSON.stringify(r));

async function weighTo(p, mg) {
  await tapObj(p, "scale");
  await p.waitForSelector('[data-testid="weigh-scene"]');
  const box = await p.locator('[data-hold="1"]').boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.waitForFunction((t) => parseFloat(document.querySelector('[data-testid="scale-reading"]')?.textContent ?? "0") > t, mg / 1000 - 0.3, { timeout: 30000 });
  await p.mouse.up();
  const read = async () => Math.round(parseFloat(await rid(p, "scale-reading").innerText()) * 1000);
  for (let i = 0; i < 600; i++) {
    const diff = mg - (await read());
    if (diff === 0) break;
    await p.click(`[data-dm="${Math.abs(diff) >= 10 ? (diff > 0 ? "0.01" : "-0.01") : diff > 0 ? "0.001" : "-0.001"}"]`);
  }
  assert.equal(await read(), mg);
}

const browser = await launch();
const ctx = await newContext(browser, 360, 800);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("QA-2");
let A = await joinAs(ctx, PIN, NO);
await dev.addBots(3);
await dev.next(); // pretest
await A.waitForSelector('[data-testid="exam-intro"]');
await playExam(A);
await dev.next(); // m1
await playMission1(A);
await dev.next(); // m2

// ── ด่าน 2: Builder → ชั่ง (ค้างค่าบนจอ) → รีเฟรช → ปิดแท็บ เปิดใหม่ → ค่ายังอยู่
await A.waitForSelector('[data-testid="builder"]');
for (const id of ["conc", "vol", "mm", "l1000"]) await A.click(`[data-add="${id}"]`);
await rid(A, "enter-lab").click();
await A.waitForSelector('[data-testid="bench-scene"]');
await weighTo(A, 2338);
await A.reload();
await A.waitForSelector('[data-testid="weigh-scene"]');
log("รีเฟรชกลางชั่ง: ค่าบนจอ", { reading: await rid(A, "scale-reading").innerText(), url: A.url() });
await A.close();
A = await ctx.newPage();
await A.goto(`${BASE}/`);
await A.waitForSelector('[data-testid="weigh-scene"], [data-testid="bench-scene"], #pin-input', { timeout: 15000 });
log("ปิดแท็บ เปิดใหม่: หน้าที่เห็น", { weigh: await rid(A, "weigh-scene").count(), pin: await A.locator("#pin-input").count(), reading: (await rid(A, "scale-reading").count()) ? await rid(A, "scale-reading").innerText() : null });
await rid(A, "lift-beaker").click();
await A.waitForSelector('[data-testid="bench-scene"]');
await tapObj(A, "beaker"); await act(A, "bk-dissolve");
await tapObj(A, "funnel"); await act(A, "funnel-on");
await tapObj(A, "beaker"); await act(A, "bk-pour"); await act(A, "bk-rinse");
await tapObj(A, "rod"); await act(A, "rod-rinse");
await tapObj(A, "flask"); await act(A, "flask-swirl"); await act(A, "flask-water");
await A.waitForSelector('[data-testid="water-sheet"]');
for (const ml of [25, 10, 10, 1, 1, 1, 1]) await A.click(`[data-water="${ml}"]`);
await A.click("text=ปิดแผ่นนี้");
await act(A, "flask-drip");
await A.waitForSelector('[data-testid="neck-scene"]');
for (let i = 0; i < 5; i++) await A.click('[data-drop="5"]'); // 100.25 → เกินขีด
await A.waitForTimeout(200);
const body = await A.locator("body").innerText();
log("เกินขีด: UI", { redoText: /ต้องเททิ้งแล้วทำใหม่/.test(body), dropBtn: await A.locator('[data-drop="5"]').count(), submitEnabled: await A.locator('button[aria-label="ส่งผลครั้งนี้"]:not([disabled])').count(), discard: await rid(A, "discard").count() });
log("เกินขีด: บันทึก", await lastAttempt(A, 2));
await A.reload();
await A.waitForSelector('[data-testid="discard"]');
log("รีเฟรชบนหน้าเกินขีด: ยังเป็นหน้าเกินขีด", { discard: await rid(A, "discard").count() });
await rid(A, "discard").click();
await A.waitForSelector('[data-testid="bench-scene"], [data-testid="builder"]');
log("หลังเททิ้ง: หน้า + ครั้งใหม่", { builder: await rid(A, "builder").count(), bench: await rid(A, "bench-scene").count(), ...(await lastAttempt(A, 2)) });
// ทำให้เสร็จแบบถูก
await weighTo(A, 2338); await rid(A, "lift-beaker").click(); await A.waitForSelector('[data-testid="bench-scene"]');
await tapObj(A, "beaker"); await act(A, "bk-dissolve");
await tapObj(A, "funnel"); await act(A, "funnel-on");
await tapObj(A, "beaker"); await act(A, "bk-pour"); await act(A, "bk-rinse");
await tapObj(A, "rod"); await act(A, "rod-rinse");
await tapObj(A, "flask"); await act(A, "flask-swirl"); await act(A, "flask-water");
await A.waitForSelector('[data-testid="water-sheet"]');
for (const ml of [25, 10, 10, 1, 1, 1, 1]) await A.click(`[data-water="${ml}"]`);
await A.click("text=ปิดแผ่นนี้");
await act(A, "flask-drip");
await A.waitForSelector('[data-testid="neck-scene"]');
for (let i = 0; i < 4; i++) await A.click('[data-drop="5"]');
await submitResult(A);
log("ครั้งที่ 2 ส่งผล + ข้อความหน้าผล", { ...(await lastAttempt(A, 2)), resultText: (await rid(A, "result").innerText()).replace(/\s+/g, " ").slice(0, 300) });

// ── ด่าน 3 ครั้งที่ 1: คำนวณผิด (ขั้น 2 ใช้ 0.040 แทน 0.4001 → 100 mL) ปิเปตต์ต่ำสุด ไม่เติมน้ำ หยดถึงขีด
await dev.next(); // m3
await A.waitForSelector('[data-testid="builder"]');
await A.click('[data-add="c040"]'); await A.click('[data-add="v100"]');
await rid(A, "next-step").click();
await A.waitForSelector('[data-testid="builder"][data-step="1"]');
await A.click('[data-add="c040"]'); await A.click('[data-act="flip"]');
log("ด่าน 3 Builder ผิด: ข้อความ", { text: (await rid(A, "builder").innerText()).replace(/\s+/g, " ").slice(0, 250) });
await rid(A, "enter-lab").click();
await A.waitForSelector('[data-testid="bench-scene"]');
await tapObj(A, "reagent"); await A.waitForSelector('[data-testid="object-sheet"][data-object="reagent"]'); await act(A, "pip-take");
await A.waitForSelector('[data-testid="pipette-scene"]');
log("ด่าน 3 ปิเปตต์เมื่อคำนวณได้ 100 mL: ข้อความ", { text: (await rid(A, "pipette-scene").innerText()).replace(/\s+/g, " ").slice(0, 250) });
for (let i = 0; i < 12; i++) await A.click('[data-pip="-0.1"]');
await rid(A, "pipette-confirm").click();
await A.waitForSelector('[data-testid="bench-scene"]');
await tapObj(A, "flask"); await act(A, "flask-swirl"); await act(A, "flask-drip");
await A.waitForSelector('[data-testid="neck-scene"]');
for (let i = 0; i < 5; i++) await A.click('[data-drop="5"]');
await A.click('[data-drop="1"]');
await submitResult(A);
log("ด่าน 3 คำนวณผิด 100 mL", await lastAttempt(A, 3));
// ── ด่าน 3 ครั้งที่ 2: คำนวณถูก ปิเปตต์ 9.72 mL (ห่าง 0.28)
await rid(A, "repeat").click();
await A.waitForSelector('[data-testid="builder"]');
await A.click('[data-add="c040"]'); await A.click('[data-add="v100"]');
await rid(A, "next-step").click();
await A.waitForSelector('[data-testid="builder"][data-step="1"]');
await A.click('[data-add="c4001"]'); await A.click('[data-act="flip"]');
await rid(A, "enter-lab").click();
await A.waitForSelector('[data-testid="bench-scene"]');
await tapObj(A, "reagent"); await A.waitForSelector('[data-testid="object-sheet"][data-object="reagent"]'); await act(A, "pip-take");
await A.waitForSelector('[data-testid="pipette-scene"]');
await A.click('[data-pip="0.1"]');
await rid(A, "pipette-confirm").click();
await A.waitForSelector('[data-testid="bench-scene"]');
await tapObj(A, "flask"); await act(A, "flask-swirl"); await act(A, "flask-water");
await A.waitForSelector('[data-testid="water-sheet"]');
for (const ml of [25, 25, 25, 10, 1, 1, 1]) await A.click(`[data-water="${ml}"]`); // 9.72 + 88 = 97.72
await A.click("text=ปิดแผ่นนี้");
await act(A, "flask-drip"); await A.waitForSelector('[data-testid="neck-scene"]');
for (let i = 0; i < 9; i++) await A.click('[data-drop="5"]'); // +2.25 → 99.97
await submitResult(A);
log("ด่าน 3 ปิเปตต์ 9.72", await lastAttempt(A, 3));

// ── ด่าน 4: แผนบีกเกอร์ 75 mL + ไม่แบ่งใช้
await dev.next(); // m4
await A.waitForSelector('[data-testid="plan-view"]');
await A.click('[data-plan="beaker75"]');
await rid(A, "confirm-plan").click();
await A.waitForSelector('[data-testid="builder"]');
await A.click('[data-add="c003"]'); await A.click('[data-add="v100"]');
await rid(A, "next-step").click();
await A.waitForSelector('[data-testid="builder"][data-step="1"]');
await A.click('[data-add="c050"]'); await A.click('[data-act="flip"]');
await rid(A, "enter-lab").click();
await A.waitForSelector('[data-testid="bench-scene"]');
const benchText = (await A.locator("body").innerText()).replace(/\s+/g, " ");
log("ด่าน 4 แผนบีกเกอร์: ข้อความบนโต๊ะ", { text: benchText.slice(0, 300) });
await tapObj(A, "reagent"); await A.waitForSelector('[data-testid="object-sheet"][data-object="reagent"]'); await act(A, "pip-take");
await A.waitForSelector('[data-testid="pipette-scene"]');
for (let i = 0; i < 3; i++) await A.click('[data-pip="0.1"]');
for (let i = 0; i < 8; i++) await A.click('[data-pip="0.01"]');
await rid(A, "pipette-confirm").click();
await A.waitForSelector('[data-testid="bench-scene"]');
await tapObj(A, "flask");
const acts4 = await A.locator("[data-act-id]").evaluateAll((els) => els.map((e) => e.getAttribute("data-act-id")));
log("ด่าน 4 แผ่นขวด: การกระทำ", acts4);
await act(A, "flask-swirl"); await act(A, "flask-water");
await A.waitForSelector('[data-testid="water-sheet"]');
for (const ml of [25, 25, 10, 5, 1, 1, 1]) await A.click(`[data-water="${ml}"]`); // บีกเกอร์ขีด 75: 6+68 = 74
await A.click("text=ปิดแผ่นนี้");
await act(A, "flask-drip"); await A.waitForSelector('[data-testid="neck-scene"]');
for (let i = 0; i < 4; i++) await A.click('[data-drop="5"]');
await submitResult(A);
log("ด่าน 4 แผนบีกเกอร์ ไม่แบ่งใช้", { ...(await lastAttempt(A, 4)), resultText: (await rid(A, "result").innerText()).replace(/\s+/g, " ").slice(0, 400) });

await browser.close();
console.log("DONE");
