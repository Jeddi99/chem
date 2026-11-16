/**
 * QA probe (ไม่อยู่ใน repo): ทำผิดขั้นตอน ≥ 5 แบบในด่าน 1-4 ผ่าน UI จริง แล้วอ่านผลจาก localStorage (ที่ core ให้คะแนน)
 * เทียบกับ docs/SCORING.md — รัน: node wrong-steps.mjs   (ต้องมี next dev ที่ :3100)
 */
import assert from "node:assert/strict";
import { Dev, launch, newContext } from "/Users/jeddilok/c/allproject/เคมี/app/e2e/helpers.mjs";
import { joinAs, playExam, submitResult } from "/Users/jeddilok/c/allproject/เคมี/app/e2e/play.mjs";

const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const tapObj = (p, key) => p.click(`[data-obj="${key}"]`);
const act = (p, id) => p.click(`[data-act-id="${id}"]`);
const NO = 14;

async function lastAttempt(p, mission) {
  return p.evaluate(({ mission, NO }) => {
    const db = JSON.parse(localStorage.getItem("chemcraft:mock:v1"));
    const list = Object.values(db.attempts).filter((a) => a.mission === mission && a.player.studentNumber === NO);
    list.sort((a, b) => a.attemptNo - b.attemptNo);
    const a = list[list.length - 1];
    return { attemptNo: a.attemptNo, status: a.status, result: a.result && { cognitive: a.result.cognitive, procedural: a.result.procedural, accuracyPct: a.result.accuracyPct, conc: a.result.concentrationMolL, vol: a.result.finalVolumeMl, measured: a.result.measuredValue, errors: a.result.errors.map((e) => e.code), rows: a.result.breakdown.filter((r) => r.awarded < r.maxPoints).map((r) => `${r.id}:${r.awarded}/${r.maxPoints}${r.codes.length ? "(" + r.codes.join(",") + ")" : ""}`) } };
  }, { mission, NO });
}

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
  await rid(p, "lift-beaker").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
}

/** ด่าน 2 แบบกำหนดเอง */
async function mission2(p, o) {
  const { blocks = ["conc", "vol", "mm", "l1000"], mg = 2338, dissolve = true, funnel = true, rinseB = true, rinseR = true, swirl = true, drops = 4, submit = true } = o;
  await p.waitForSelector('[data-testid="builder"]');
  for (const id of blocks) await p.click(`[data-add="${id}"]`);
  await rid(p, "enter-lab").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
  await weighTo(p, mg);
  await tapObj(p, "beaker");
  if (dissolve) await act(p, "bk-dissolve");
  if (funnel) {
    await tapObj(p, "funnel");
    await act(p, "funnel-on");
    await tapObj(p, "beaker");
  }
  await act(p, "bk-pour");
  if (rinseB) await act(p, "bk-rinse");
  if (rinseR) {
    await tapObj(p, "rod");
    await act(p, "rod-rinse");
  }
  await tapObj(p, "flask");
  if (swirl) await act(p, "flask-swirl");
  await act(p, "flask-water");
  await p.waitForSelector('[data-testid="water-sheet"]');
  const extra = (dissolve ? 30 : 0) + (rinseB ? 10 : 0) + (rinseR ? 10 : 0);
  let need = (o.targetMl ?? 99) - extra;
  const plan = [];
  for (const ml of [25, 10, 5, 1]) while (need >= ml) { plan.push(ml); need -= ml; }
  assert.equal(need, 0);
  for (const ml of plan) await p.click(`[data-water="${ml}"]`);
  await p.click("text=ปิดแผ่นนี้");
  if (drops > 0) {
    await act(p, "flask-drip");
    await p.waitForSelector('[data-testid="neck-scene"]');
    for (let i = 0; i < drops; i++) await p.click('[data-drop="5"]');
  }
  if (submit) await submitResult(p);
}

const browser = await launch();
const ctx = await newContext(browser, 360, 800);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("QA-wrong");
const A = await joinAs(ctx, PIN, NO);
await dev.addBots(5);
await dev.next(); // pretest
await A.waitForSelector('[data-testid="exam-intro"]');
await playExam(A);
await dev.next(); // mission 1
const out = [];
const log = (name, r) => { out.push({ name, ...r }); console.log(name, JSON.stringify(r)); };

// ───── ด่าน 1 ─────
await A.waitForSelector('[data-testid="m1-pick"]');
await tapObj(A, "beaker");
await A.waitForSelector('[data-testid="reason-sheet"]');
const reasons = await A.locator("[data-reason]").evaluateAll((els) => els.map((e) => e.getAttribute("data-reason")));
console.log("reasons:", reasons);
const wrongReason = reasons.find((r) => r !== "fine-graduation");
await A.click(`[data-reason="${wrongReason}"]`);
await rid(A, "confirm-reason").click();
await A.waitForSelector('[data-testid="m1-zoom"], [data-testid="result"]');
if (await rid(A, "m1-zoom").count()) {
  await rid(A, "pipette-confirm").click();
  await A.waitForSelector('[data-testid="result"]');
}
log("M1 บีกเกอร์+เหตุผลผิด", await lastAttempt(A, 1));
await rid(A, "repeat").click();
// ปิเปตต์ เหตุผลถูก แต่อ่านท้องน้ำผิด (ขีด −0.38 + 0.1 = −0.28 mL)
await A.waitForSelector('[data-testid="m1-pick"]');
await tapObj(A, "pipette");
await A.waitForSelector('[data-testid="reason-sheet"]');
await A.click('[data-reason="fine-graduation"]');
await rid(A, "confirm-reason").click();
await A.waitForSelector('[data-testid="m1-zoom"]');
await A.click('[data-pip="0.1"]');
await rid(A, "pipette-confirm").click();
await A.waitForSelector('[data-testid="result"]');
log("M1 ปิเปตต์ อ่านผิด −0.28 mL", await lastAttempt(A, 1));

// ───── ด่าน 2 ─────
await dev.next(); // mission 2
const cases = [
  ["M2 ถูกทุกขั้น (ควบคุม)", {}],
  ["M2 ไม่ชะบีกเกอร์", { rinseB: false }],
  ["M2 ไม่ละลายก่อนเท", { dissolve: false }],
  ["M2 ไม่ใช้กรวย", { funnel: false }],
  ["M2 ไม่หมุนวน + ไม่ชะแท่งแก้ว", { swirl: false, rinseR: false }],
  ["M2 เติมน้ำทีเดียว 100 mL ไม่ใช้หลอดหยด", { targetMl: 100, drops: 0 }],
  ["M2 ต่ำกว่าขีด 0.25 mL", { drops: 3 }],
  ["M2 ชั่ง 2.400 g (ห่าง 0.062 g)", { mg: 2400 }],
  ["M2 ลืม mL→L (บล็อก conc vol mm)", { blocks: ["conc", "vol", "mm"] }],
];
let first = true;
for (const [name, o] of cases) {
  if (!first) await rid(A, "repeat").click();
  first = false;
  try {
    await mission2(A, o);
    log(name, await lastAttempt(A, 2));
  } catch (e) {
    console.log("✗", name, String(e.message).slice(0, 300));
    const t = await A.locator("body").innerText();
    console.log("   body:", t.replace(/\s+/g, " ").slice(0, 400));
    break;
  }
}
// เกินขีด → ต้องเททิ้งทำใหม่
await rid(A, "repeat").click();
await mission2(A, { drops: 6, submit: false });
await A.waitForTimeout(300);
const bodyOver = await A.locator("body").innerText();
log("M2 เกินขีด (ก่อนเททิ้ง)", { ...(await lastAttempt(A, 2)), uiHasRedo: /เททิ้ง/.test(bodyOver), submitVisible: await A.locator('button[aria-label="ส่งผลครั้งนี้"]:not([disabled])').count() });

await browser.close();
console.log("DONE");
