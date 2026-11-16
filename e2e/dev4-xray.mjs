/**
 * Molecular X-Ray (การ์ด Dev 4) ในโหมด mock ด้วย Chrome จริง — ใช้ได้ทั้งสองสถานะของธง:
 *   เปิดธง : NEXT_PUBLIC_FEATURE_XRAY=1 npm run dev -- -p 3500      แล้ว   BASE_URL=http://localhost:3500 node e2e/dev4-xray.mjs on  [กว้าง] [สูง]
 *   ปิดธง  : npm run dev -- -p 3510 (ไม่ตั้งธง)                      แล้ว   BASE_URL=http://localhost:3510 node e2e/dev4-xray.mjs off [กว้าง] [สูง]
 *   (ค่าเริ่มต้น 360 800) ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพ 10-xray-1..5.png (สถานะตามแบบ) — ใช้ compare-shots.mjs เทียบแบบ
 *
 * โหมด on: เล่นด่าน 3 และด่าน 4 จริงผ่าน UI 2 กรณีต่อด่าน (ปิเปตต์ตามขีด / ปิเปตต์คลาดจากขีดจนจำนวนจุดเปลี่ยน) แล้วตรวจว่า
 *   - ตัวเลขใน X-Ray (จุด โมล ปริมาตร ความเข้มข้น) ตรงกับค่าที่หน้าผลแสดง (ปิเปตต์ได้ × ความเข้มข้นสารตั้งต้น) — คำนวณฝั่งสคริปต์เอง ไม่ใช้โค้ดของแอป
 *   - 5 สถานะตามแบบ (ด่าน 3: 10 / 40 / 100 mL, ด่าน 4: 100 mL, แบ่งใช้ 75 mL) · ไม่ล้นด้านข้าง/เป้าแตะ ≥ 44 px · ปุ่ม Esc/✕ ปิดได้ โฟกัสกลับ ·
 *     ระหว่างเปิดหน้าข้างล่างโฟกัสไม่ได้ (inert) · เปิด/เลื่อน/ปิดไม่แก้ครั้งที่ทำที่เก็บ (คะแนนเท่าเดิม ไม่มีการกระทำเพิ่ม) · prefers-reduced-motion หยุดขยับ
 *   - จุดเปิด 4 จุด (ผลด่าน 3, ผลด่าน 4, เฉลยด่าน 3, เฉลยด่าน 4) และโค้ด X-Ray ไม่ถูกโหลดจนกว่าจะกดเปิด
 * โหมด off: ไม่มีปุ่ม/ข้อความ X-Ray ที่หน้าผลและเฉลยด่าน 3-4 และไม่มีโค้ด X-Ray ถูกโหลดมาที่เบราว์เซอร์เลย
 */
import assert from "node:assert/strict";
import { BASE, Dev, failures, launch, layoutProblems, newContext, shot, step } from "./helpers.mjs";
import { joinAs } from "./play.mjs";

const MODE = process.argv[2] === "off" ? "off" : "on";
const W = Number(process.argv[3] || 360);
const H = Number(process.argv[4] || 800);
const MARKER = "data-xray-screen"; // อยู่ในโค้ดหน้าต่าง X-Ray เท่านั้น
const rid = (p, id) => p.locator(`[data-testid="${id}"]`);
const bodyText = (p) => p.locator("body").innerText();
const tapObj = (p, key) => p.click(`[data-obj="${key}"]`);
const act = (p, id) => p.click(`[data-act-id="${id}"]`);
const check = async (page, label) => {
  const problems = await layoutProblems(page);
  assert.deepEqual(problems, [], `${label}: ${problems.join(" | ")}`);
};

const browser = await launch();
const ctx = await newContext(browser, W, H);
const dev = await Dev.open(ctx);
await dev.reset();
const PIN = await dev.createRoom("ม.4/2");
console.log(`Molecular X-Ray โหมด ${MODE === "on" ? "เปิดธง" : "ปิดธง"} ที่ ${W}×${H} · PIN ${PIN} · ${BASE}`);

const A = await joinAs(ctx, PIN, 14);
await dev.addBots(37);
await dev.next(4); // lobby → pretest → mission-1 → mission-2 → mission-3

// ───────── ตัวช่วยเล่นด่าน (ปรับปริมาตรปิเปตต์ได้) ─────────
/** ปิเปตต์: delta = "ขีด" (ตั้งตรงขีด ± 0 mL) | "max" (+1.4 mL สูงสุดที่ปรับได้) | "min" (−1.3 mL ต่ำสุด) */
async function pipette(p, delta) {
  await tapObj(p, "reagent");
  await p.waitForSelector('[data-testid="object-sheet"][data-object="reagent"]');
  await act(p, "pip-take");
  await p.waitForSelector('[data-testid="pipette-scene"]');
  if (delta === "mark") {
    for (let i = 0; i < 3; i++) await p.click('[data-pip="0.1"]');
    for (let i = 0; i < 8; i++) await p.click('[data-pip="0.01"]');
  } else if (delta === "max") {
    for (let i = 0; i < 18; i++) await p.click('[data-pip="0.1"]');
  } else {
    for (let i = 0; i < 10; i++) await p.click('[data-pip="-0.1"]');
  }
  await rid(p, "pipette-confirm").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
}
/** เติมน้ำ+หยดให้ระดับ = ขีด พอดี (คิดเป็นหยดจำนวนเต็มกันทศนิยมลอยตัว) have = mL ที่ปิเปตต์ใส่ไป */
async function fillToMark(p, have, mark) {
  await tapObj(p, "flask");
  await act(p, "flask-swirl");
  await act(p, "flask-water");
  await p.waitForSelector('[data-testid="water-sheet"]');
  const haveDrops = Math.round(have * 20); // 1 หยด = 0.05 mL
  const markDrops = mark * 20;
  let water = Math.floor((markDrops - haveDrops - 20) / 20); // น้ำ (mL เต็ม) ให้เหลือที่ว่างให้หยดอย่างน้อย 1 mL
  const rem = markDrops - haveDrops - water * 20; // หยดที่ต้องเติมต่อ
  for (const ml of [25, 10, 5, 1]) {
    while (water >= ml) {
      await p.click(`[data-water="${ml}"]`);
      water -= ml;
    }
  }
  await p.click("text=ปิดแผ่นนี้");
  await act(p, "flask-drip");
  await p.waitForSelector('[data-testid="neck-scene"]');
  for (let i = 0; i < Math.floor(rem / 5); i++) await p.click('[data-drop="5"]');
  for (let i = 0; i < rem % 5; i++) await p.click('[data-drop="1"]');
  assert.equal(await rid(p, "over-banner").isVisible(), false, "ถึงขีดพอดีต้องยังไม่เกิน");
}
async function submit(p) {
  await p.click('button[aria-label="ส่งผลครั้งนี้"]');
  await rid(p, "confirm-go").click();
  await p.waitForSelector('[data-testid="result"]');
  await p.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
}
async function buildM3(p) {
  await p.waitForSelector('[data-testid="builder"]');
  await p.click('[data-add="c040"]');
  await p.click('[data-add="v100"]');
  await rid(p, "next-step").click();
  await p.waitForSelector('[data-testid="builder"][data-step="1"]');
  await p.click('[data-add="c4001"]');
  await p.click('[data-act="flip"]');
  await rid(p, "enter-lab").click();
  await p.waitForSelector('[data-testid="bench-scene"]');
}
async function buildM4(p) {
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
}
/** ด่าน 3: have mL ที่ปิเปตต์ได้จริง = ขีด/มาก/น้อย → ส่งผล */
async function playM3(p, delta) {
  await buildM3(p);
  await pipette(p, delta);
  const pip = await pipOf(p);
  await fillToMark(p, pip, 100);
  await submit(p);
}
async function playM4(p, delta) {
  await buildM4(p);
  await pipette(p, delta);
  const pip = await pipOf(p);
  await fillToMark(p, pip, 100);
  await p.click('[data-testid="neck-scene"] >> text=กลับโต๊ะ');
  await p.waitForSelector('[data-testid="bench-scene"]');
  await tapObj(p, "flask");
  await act(p, "flask-split");
  await p.waitForSelector('[data-testid="split-sheet"]');
  await rid(p, "split-submit").click();
  await rid(p, "confirm-go").click();
  await p.waitForSelector('[data-testid="result"]');
  await p.waitForFunction(() => /อันดับของด่านนี้\s*\d+ จาก \d+ คน/.test(document.body.innerText));
}
/** mL ที่ปิเปตต์ได้จริง (อ่านจากครั้งที่ทำที่เก็บ ไม่ใช่จากโค้ด X-Ray) */
async function pipOf(p) {
  return p.evaluate(() => {
    const db = window.__chemcraftMock.mockInternals.readDb();
    const open = Object.values(db.attempts).filter((a) => a.inProgress).sort((a, b) => b.attemptNo - a.attemptNo)[0];
    const t = open.actions.filter((x) => x.type === "measure-liquid" && x.volumeMl > 0).pop();
    return t.volumeMl;
  });
}
/** ค่าที่หน้าผลแสดง: ปิเปตต์ได้ (mL) + ปริมาตรสุดท้าย */
async function resultFacts(p) {
  const t = await rid(p, "result-facts").innerText();
  const pip = Number(/ปิเปตต์ได้\s*([\d.]+) mL/.exec(t)?.[1]);
  assert.ok(Number.isFinite(pip), `อ่านปิเปตต์ได้จากหน้าผลไม่ได้: ${t}`);
  return { pip, text: t };
}
const attemptsJson = (p) => p.evaluate(() => JSON.stringify(window.__chemcraftMock.mockInternals.readDb().attempts));
async function scriptsContain(p, marker) {
  return p.evaluate(async (mk) => {
    const urls = performance.getEntriesByType("resource").map((r) => r.name).filter((u) => /\.js(\?|$)/.test(u) || /\/_next\//.test(u));
    for (const u of new Set(urls)) {
      try {
        const t = await (await fetch(u)).text();
        if (t.includes(mk)) return u;
      } catch {}
    }
    return null;
  }, marker);
}
const STOCK = { 3: 0.4001, 4: 0.05 };
const PER_DOT = { 3: 0.00025, 4: 0.000025 };
const xrayState = (p) => rid(p, "xray").evaluate((el) => ({ dots: +el.dataset.dots, mol: +el.dataset.mol, v: +el.dataset.v, mission: +el.dataset.mission, split: el.dataset.split, dotEls: el.querySelectorAll("[data-xr-dot]").length, text: el.innerText }));

/** เปิด X-Ray จากหน้าผล/เฉลย แล้วตรวจตัวเลขกับค่าที่หน้าผลแสดง */
async function openXray(p) {
  await rid(p, "xray-entry").click();
  await p.waitForSelector('[data-testid="xray"]');
}
async function closeXray(p, how = "button") {
  if (how === "esc") await p.keyboard.press("Escape");
  else await rid(p, "xray-close").click();
  await p.waitForSelector('[data-testid="xray"]', { state: "detached" });
}
async function expectNumbers(p, mission, pip, label) {
  const mol = (pip * STOCK[mission]) / 1000;
  const dots = Math.round(mol / PER_DOT[mission]);
  const s = await xrayState(p);
  assert.equal(s.mission, mission, `${label}: ด่าน`);
  assert.ok(Math.abs(s.mol - mol) < 1e-12, `${label}: โมลใน X-Ray ${s.mol} ≠ ปิเปตต์ ${pip} mL × ${STOCK[mission]} = ${mol}`);
  assert.equal(s.dots, dots, `${label}: จำนวนจุดที่ข้อมูล`);
  assert.equal(s.dotEls, dots, `${label}: จำนวนจุดที่วาดจริง`);
  return { mol, dots, s };
}
const fmt2 = (x) => x.toPrecision(2);

if (MODE === "off") {
  // ───────── ธงปิด ─────────
  await step("ด่าน 3 จบแล้ว หน้าผล: ไม่มีปุ่ม/ข้อความ Molecular X-Ray และไม่มีโค้ด X-Ray ในเบราว์เซอร์", async () => {
    await playM3(A, "mark");
    assert.equal(await A.locator('[data-optional="xray"]').count(), 0);
    assert.equal(await rid(A, "xray-entry").count(), 0);
    assert.doesNotMatch(await bodyText(A), /X-Ray|Molecular|ภาพโมเลกุล/);
    assert.equal(await scriptsContain(A, MARKER), null, "พบโค้ด X-Ray ถูกโหลดทั้งที่ธงปิด");
    assert.equal(await A.locator('[data-testid="xray"]').count(), 0);
    await shot(A, "10-xray-flag-off-result");
    await check(A, "ผลด่าน 3 (ธงปิด)");
  });
  await step("ด่าน 4 จบแล้ว หน้าผล + เฉลยด่าน 3-4 หลังครูปิดด่าน: ไม่มีปุ่ม/แถว X-Ray", async () => {
    await dev.closeNow();
    await dev.next();
    await playM4(A, "mark");
    assert.equal(await A.locator('[data-optional="xray"]').count(), 0);
    assert.doesNotMatch(await bodyText(A), /X-Ray|Molecular|ภาพโมเลกุล/);
    await dev.closeNow();
    await rid(A, "between-answers").click();
    await A.waitForSelector('[data-testid="answers"][data-locked="0"]');
    for (const m of [3, 4]) {
      await rid(A, `answers-tab-${m}`).click();
      await A.waitForSelector(`[data-testid="answers"][data-mission="${m}"][data-locked="0"]`);
      assert.equal(await A.locator('[data-optional="xray"]').count(), 0, `เฉลยด่าน ${m}`);
      assert.doesNotMatch(await bodyText(A), /X-Ray|Molecular|ภาพโมเลกุล/, `เฉลยด่าน ${m}`);
      assert.match(await bodyText(A), /M1V1 = M2V2|M₁V₁ = M₂V₂|M1V1|V1/, `เฉลยด่าน ${m} ยังมีเนื้อหาเดิม`);
    }
    assert.equal(await scriptsContain(A, MARKER), null, "พบโค้ด X-Ray ถูกโหลดทั้งที่ธงปิด");
    await check(A, "เฉลย (ธงปิด)");
  });
  await browser.close();
  console.log(failures() === 0 ? "ผ่านทุกขั้น (ธงปิด)" : `ไม่ผ่าน ${failures()} ขั้น`);
  process.exit(failures() === 0 ? 0 : 1);
}

// ───────── ธงเปิด ─────────
let pip3a, pip3b, pip4a, pip4b;

await step("ด่าน 3 กรณี 1 (ปิเปตต์ตรงขีด 10 mL): หน้าผลมีปุ่ม 'ดูภาพโมเลกุล' ใต้คำใบ้ 3 ด้าน เหนือข้อความล็อกเฉลย; ยังไม่โหลดโค้ด X-Ray", async () => {
  await playM3(A, "mark");
  ({ pip: pip3a } = await resultFacts(A));
  assert.equal(pip3a, 10);
  const entry = rid(A, "xray-entry");
  await entry.waitFor({ timeout: 10000 }); // ปุ่มเป็น lazy chunk (ธงเปิด) รอให้ขึ้นก่อนนับ
  assert.equal(await entry.count(), 1);
  assert.equal(await A.locator('[data-optional="xray"]').count(), 1);
  assert.match(await entry.innerText(), /ดูภาพโมเลกุล \(Molecular X-Ray\)/);
  const order = await A.evaluate(() => {
    const y = (sel) => document.querySelector(sel)?.getBoundingClientRect().top ?? -1;
    return [y('[aria-label="คำใบ้ตามด้าน"]'), y('[data-testid="xray-entry"]'), y(".locked"), y('[data-testid="repeat"]')];
  });
  assert.ok(order[0] < order[1] && order[1] < order[2] && order[2] < order[3], `ลำดับบนหน้า: ${order}`);
  assert.equal(await scriptsContain(A, MARKER), null, "โค้ดหน้าต่าง X-Ray ต้องยังไม่ถูกโหลดก่อนกด");
  await shot(A, "05-m3-dilute-7-xray-entry");
  await check(A, "ผลด่าน 3 (มีปุ่ม X-Ray)");
});

await step("เปิด X-Ray จากผลด่าน 3 กรณี 1: สถานะ 3 (ถึงขีด 100 mL) 16 จุด = 0.0040 mol ความเข้มข้น 0.040; โหลดโค้ดตอนกดเท่านั้น", async () => {
  const before = await attemptsJson(A);
  await openXray(A);
  assert.equal(await A.evaluate(() => document.activeElement?.getAttribute("data-testid")), "xray-close", "เปิดแล้วโฟกัสต้องอยู่ที่ปุ่มปิดของหน้าต่าง");
  assert.ok(await scriptsContain(A, MARKER), "หลังกดเปิดต้องโหลดโค้ดหน้าต่าง X-Ray");
  const { mol, dots, s } = await expectNumbers(A, 3, pip3a, "ด่าน 3 กรณี 1");
  assert.equal(dots, 16);
  assert.equal(s.v, 100);
  const t = s.text;
  assert.match(t, /Molecular X-Ray/);
  assert.match(t, /มองเข้าไปในสารละลาย/);
  assert.match(t, /ปริมาตร 100 mL NaCl/);
  assert.match(t, new RegExp(`${dots} จุด = ${mol.toFixed(4)} mol`));
  assert.match(t, new RegExp(`ความเข้มข้นตอนนี้ \\(mol/L\\)\\s*${fmt2(mol / 0.1)}`));
  assert.match(t, /10 mL \(ก่อนเติมน้ำ\)/);
  assert.match(t, /100 mL \(ถึงขีด\)/);
  assert.match(t, /ภาพแทนความคิด: 1 จุด = 0\.00025 mol ไม่ใช่โมเลกุลจริง/);
  await shot(A, "10-xray-3");
  await check(A, "X-Ray สถานะ 3");
  assert.equal(await attemptsJson(A), before, "การเปิด X-Ray แก้ครั้งที่ทำที่เก็บ");
});

await step("สถานะ 2 (40 mL กลางทาง): จุดเท่าเดิม 16 ความเข้มข้น 0.10 กล่องเล็กลงตามพื้นที่ · สถานะ 1 (10 mL ก่อนเติมน้ำ): 0.40", async () => {
  const slider = rid(A, "xray-slider");
  await slider.fill("40");
  let s = await xrayState(A);
  assert.equal(s.v, 40);
  assert.equal(s.dots, 16);
  assert.equal(s.dotEls, 16);
  assert.match(s.text, /ปริมาตร 40 mL NaCl/);
  assert.match(s.text, /ความเข้มข้นตอนนี้ \(mol\/L\)\s*0\.10/);
  const side40 = await rid(A, "xray-box").evaluate((el) => el.getBoundingClientRect().width);
  await shot(A, "10-xray-2");
  await check(A, "X-Ray สถานะ 2");
  await slider.fill("10");
  s = await xrayState(A);
  assert.ok(Math.abs(s.v - 10) < 1e-9);
  assert.equal(s.dots, 16);
  assert.match(s.text, /ปริมาตร 10 mL NaCl/);
  assert.match(s.text, /ความเข้มข้นตอนนี้ \(mol\/L\)\s*0\.40/);
  const side10 = await rid(A, "xray-box").evaluate((el) => el.getBoundingClientRect().width);
  assert.ok(side10 < side40 && side40 < 250, `กล่องต้องโตตามปริมาตร: ${side10} < ${side40} < 250`);
  await shot(A, "10-xray-1");
  await check(A, "X-Ray สถานะ 1");
  assert.equal(await rid(A, "xray-split").count(), 0, "ด่าน 3 ไม่มีปุ่มแบ่งใช้");
  // ที่ทุกตำแหน่งแถบ โมล × 1 = ความเข้มข้น × ปริมาตร (จำนวนโมลคงที่)
  for (const v of [10, 25, 55, 100]) {
    await slider.fill(String(v));
    const st = await xrayState(A);
    const conc = Number(/ความเข้มข้นตอนนี้ \(mol\/L\)\s*([\d.]+)/.exec(st.text)?.[1]);
    assert.ok(Math.abs((conc * st.v) / 1000 - st.mol) / st.mol < 0.03, `โมลคงที่ที่ ${v} mL: ${conc} × ${st.v} mL ≠ ${st.mol}`);
    assert.equal(st.dotEls, 16);
  }
});

await step("แป้นพิมพ์: Tab ถึงแถบเลื่อน ลูกศรเปลี่ยนปริมาตร · Esc ปิด โฟกัสกลับที่ปุ่มเปิด · ระหว่างเปิดหน้าข้างล่างเป็น inert", async () => {
  const inert = await A.evaluate(() => document.querySelector('[data-testid="repeat"]').closest("[inert]") !== null);
  assert.equal(inert, true, "หน้าผลข้างล่างต้อง inert ระหว่างเปิด X-Ray");
  await rid(A, "xray-slider").fill("100");
  await rid(A, "xray-slider").focus();
  await A.keyboard.press("ArrowLeft");
  assert.equal((await xrayState(A)).v, 99);
  await A.keyboard.press("Home");
  assert.ok(Math.abs((await xrayState(A)).v - 10) < 1e-9);
  await closeXray(A, "esc");
  assert.equal(await A.evaluate(() => document.activeElement?.getAttribute("data-testid")), "xray-entry");
  assert.equal(await A.evaluate(() => document.querySelector('[data-testid="repeat"]').closest("[inert]") !== null), false, "ปิดแล้วต้องเอา inert ออก");
  await openXray(A);
  await closeXray(A, "button");
});

await step("prefers-reduced-motion: ปกติจุดขยับ (jig) · ตั้ง reduce แล้วหยุด (animation none)", async () => {
  await openXray(A);
  const anim = () => A.locator("[data-xr-dot]").first().evaluate((el) => getComputedStyle(el).animationName);
  assert.equal(await anim(), "jig");
  await A.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await anim(), "none");
  await A.emulateMedia({ reducedMotion: "no-preference" });
  await closeXray(A);
});

await step("ด่าน 3 กรณี 2 (ทำซ้ำ ปิเปตต์คลาด +1.4 mL = 11.4 mL): จำนวนจุดเปลี่ยนตามสถานะแล็บเป็น 18 จุด โมล/ความเข้มข้นตรงหน้าผล", async () => {
  await rid(A, "repeat").click();
  await playM3(A, "max");
  ({ pip: pip3b } = await resultFacts(A));
  assert.equal(pip3b, 11.4);
  const before = await attemptsJson(A);
  await openXray(A);
  const { mol, dots, s } = await expectNumbers(A, 3, pip3b, "ด่าน 3 กรณี 2");
  assert.equal(dots, 18);
  assert.notEqual(dots, 16, "ต้องไม่ใช่ค่าตายตัว 16");
  assert.match(s.text, new RegExp(`${dots} จุด = ${mol.toFixed(4)} mol`));
  assert.match(s.text, new RegExp(`ความเข้มข้นตอนนี้ \\(mol/L\\)\\s*${fmt2(mol / 0.1)}`));
  await rid(A, "xray-slider").fill("11");
  const lo = await xrayState(A);
  assert.ok(Math.abs(lo.v - 11) < 0.5, `ปลายล่าง ${lo.v}`);
  assert.match(lo.text, /11\.4 mL \(ก่อนเติมน้ำ\)/);
  await check(A, "X-Ray ด่าน 3 กรณี 2");
  await closeXray(A);
  assert.equal(await attemptsJson(A), before);
});

// ───────── ด่าน 4 ─────────
await dev.closeNow();
await dev.next(); // mission-4

await step("ด่าน 4 กรณี 1 (ปิเปตต์ 6 mL): หน้าผลมีปุ่ม · X-Ray สถานะ 4 (100 mL) 12 จุดสีม่วง = 3 × 10⁻⁴ mol ความเข้มข้น 0.0030", async () => {
  await playM4(A, "mark");
  ({ pip: pip4a } = await resultFacts(A));
  assert.equal(pip4a, 6);
  await rid(A, "xray-entry").waitFor({ timeout: 10000 });
  assert.equal(await A.locator('[data-optional="xray"]').count(), 1);
  const before = await attemptsJson(A);
  await openXray(A);
  const { dots, s } = await expectNumbers(A, 4, pip4a, "ด่าน 4 กรณี 1");
  assert.equal(dots, 12);
  assert.equal(s.v, 100);
  assert.match(s.text, /ปริมาตร 100 mL KMnO4/);
  assert.match(s.text, /12 จุด = 3 × 10[−-]4 mol/);
  assert.match(s.text, /ความเข้มข้นตอนนี้ \(mol\/L\)\s*0\.0030/);
  assert.match(s.text, /1 จุด = 2\.5 × 10[−-]5 mol/);
  assert.match(s.text, /6 mL \(ก่อนเติมน้ำ\)/);
  const color = await A.locator("[data-xr-dot]").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.equal(color, "rgb(107, 47, 134)", "จุดด่าน 4 ต้องสีม่วงตามสีสารละลาย (--perm)");
  assert.equal(await rid(A, "xray-split").count(), 1);
  await shot(A, "10-xray-4");
  await check(A, "X-Ray สถานะ 4");
  await rid(A, "xray-slider").fill("6");
  assert.match((await xrayState(A)).text, /ความเข้มข้นตอนนี้ \(mol\/L\)\s*0\.050/);
  assert.equal(await rid(A, "xray-split").count(), 0, "ก่อนถึงขีดไม่มีปุ่มแบ่งใช้");
  await rid(A, "xray-slider").fill("100");
  assert.equal(await attemptsJson(A), before);
});

await step("สถานะ 5 (แบ่งใช้ 75 mL): 9 จุดในส่วนที่แบ่งมา 3 จุดในส่วนที่เหลือ 25 mL ความเข้มข้นเท่ากัน 0.0030 · กดอีกครั้งกลับดูทั้งขวด", async () => {
  await rid(A, "xray-split").click();
  const s = await xrayState(A);
  assert.equal(s.split, "1");
  assert.match(s.text, /ปริมาตร 100 mL KMnO4 \(แบ่งใช้ 75 mL\)/);
  assert.match(s.text, /ส่วนที่แบ่งใช้ 75 mL\s*9 จุด\s*0\.0030 mol\/L/);
  assert.match(s.text, /ส่วนที่เหลือ 25 mL\s*3 จุด\s*0\.0030 mol\/L/);
  assert.match(s.text, /ดูทั้งขวด 100 mL/);
  assert.equal(s.dotEls, 12);
  // จุดแบ่งใช้อยู่ใต้เส้นแบ่ง ส่วนที่เหลืออยู่เหนือเส้นแบ่ง (วัดจากตำแหน่งจริงบนจอ)
  const geo = await A.evaluate(() => {
    const box = document.querySelector('[data-testid="xray-box"]').getBoundingClientRect();
    const line = [...document.querySelectorAll('[data-testid="xray-box"] span[aria-hidden="true"]')].find((e) => getComputedStyle(e).borderTopStyle === "dashed").getBoundingClientRect().top;
    const dots = [...document.querySelectorAll("[data-xr-dot]")].map((d) => d.getBoundingClientRect().top + d.getBoundingClientRect().height / 2);
    return { below: dots.filter((y) => y > line).length, above: dots.filter((y) => y < line).length, lineFrac: (box.bottom - line) / box.height };
  });
  assert.deepEqual([geo.below, geo.above], [9, 3]);
  assert.ok(Math.abs(geo.lineFrac - 0.75) < 0.01, `เส้นแบ่งอยู่ที่ ${geo.lineFrac}`);
  await shot(A, "10-xray-5");
  await check(A, "X-Ray สถานะ 5");
  await rid(A, "xray-slider").fill("60"); // ออกจากปลายแถบ → กลับดูทั้งขวด
  assert.equal((await xrayState(A)).split, "0");
  await rid(A, "xray-slider").fill("100");
  assert.equal((await xrayState(A)).split, "0");
});

await step("แท็บ 'ด่าน 3 NaCl' ในหน้าต่าง: สลับไปดูด่าน 3 (ครั้งล่าสุด 18 จุด) แล้วกลับด่าน 4 · ปิดแล้วอยู่หน้าผลด่าน 4 เดิม", async () => {
  await rid(A, "xray-tab-3").click();
  let s = await xrayState(A);
  assert.equal(s.mission, 3);
  assert.equal(s.dots, 18);
  assert.equal(await A.locator("[data-xr-dot].perm").count(), 0);
  await rid(A, "xray-tab-4").click();
  s = await xrayState(A);
  assert.equal(s.mission, 4);
  assert.equal(s.dots, 12);
  await closeXray(A);
  assert.equal(await rid(A, "result").count(), 1);
});

await step("ด่าน 4 กรณี 2 (ทำซ้ำ ปิเปตต์ต่ำสุด −1.3 mL = 4.7 mL): 9 จุด = 2.35 × 10⁻⁴ mol (ค่าจริงของแล็บ ไม่ใช่ 12 จุด)", async () => {
  await rid(A, "repeat").click();
  await playM4(A, "min");
  ({ pip: pip4b } = await resultFacts(A));
  assert.equal(pip4b, 4.7);
  await openXray(A);
  const { mol, dots, s } = await expectNumbers(A, 4, pip4b, "ด่าน 4 กรณี 2");
  assert.equal(dots, 9);
  assert.ok(Math.abs(mol - 2.35e-4) < 1e-12);
  assert.match(s.text, /9 จุด = 2\.[34] × 10[−-]4 mol/);
  assert.match(s.text, /ความเข้มข้นตอนนี้ \(mol\/L\)\s*0\.002[34]/);
  await rid(A, "xray-split").click();
  const t = (await xrayState(A)).text;
  assert.match(t, /ส่วนที่แบ่งใช้ 75 mL\s*7 จุด/);
  assert.match(t, /ส่วนที่เหลือ 25 mL\s*2 จุด/);
  await check(A, "X-Ray ด่าน 4 กรณี 2 แบ่งใช้");
  await closeXray(A);
});

// ───────── จากเฉลย (หลังครูปิดด่าน) ─────────
await step("เฉลย: ด่าน 3 และ 4 มีแถวเปิด X-Ray ที่แบบกำหนด (ด่าน 3 ใต้ 'ทำไมความเข้มข้นลดลง' ด่าน 4 ท้าย 'วิธีเตรียม'); ด่าน 1-2 ไม่มี; เปิดแล้วตัวเลขตรงครั้งล่าสุด", async () => {
  await dev.closeNow();
  await rid(A, "between-answers").click();
  await A.waitForSelector('[data-testid="answers"][data-locked="0"]');
  for (const m of [1, 2]) {
    await rid(A, `answers-tab-${m}`).click();
    await A.waitForSelector(`[data-testid="answers"][data-mission="${m}"]`);
    assert.equal(await A.locator('[data-optional="xray"]').count(), 0, `เฉลยด่าน ${m} ต้องไม่มี X-Ray`);
  }
  for (const [m, pip, heading] of [[3, pip3b, "ทำไมความเข้มข้นลดลง"], [4, pip4b, "วิธีเตรียม"]]) {
    await rid(A, `answers-tab-${m}`).click();
    await A.waitForSelector(`[data-testid="answers"][data-mission="${m}"][data-locked="0"]`);
    await rid(A, "xray-entry").waitFor({ timeout: 10000 });
    assert.equal(await A.locator('[data-optional="xray"]').count(), 1, `เฉลยด่าน ${m}`);
    const inSec = await A.evaluate((h) => {
      const sec = [...document.querySelectorAll(".sec")].find((s) => s.querySelector("h2")?.textContent?.includes(h));
      return !!sec?.querySelector('[data-optional="xray"]');
    }, heading);
    assert.equal(inSec, true, `แถว X-Ray ต้องอยู่ในหัวข้อ "${heading}"`);
    await check(A, `เฉลยด่าน ${m}`);
    await shot(A, `08-answers-${m}-xray-entry`);
    await openXray(A);
    const { dots } = await expectNumbers(A, m, pip, `เฉลยด่าน ${m}`);
    console.log(`      เฉลยด่าน ${m}: ปิเปตต์ ${pip} mL → ${dots} จุด`);
    await check(A, `X-Ray จากเฉลยด่าน ${m}`);
    await closeXray(A);
    assert.equal(await A.locator('[data-testid="answers"]').count(), 1);
  }
});

await step("เส้นทางเต็มไม่ถูกกระทบ: หลังเปิด/ปิด X-Ray ทั้งหมด ครั้งที่ทำของผู้เล่นเหลือ 2 ครั้งต่อด่าน (ด่าน 3-4) ทุกครั้งจบมีผล และมีเฉพาะการกระทำของแล็บ", async () => {
  const sum = await A.evaluate(() => {
    const all = Object.values(window.__chemcraftMock.mockInternals.readDb().attempts).filter((a) => a.player.studentNumber === 14 && (a.mission === 3 || a.mission === 4));
    return all.map((a) => ({ m: a.mission, no: a.attemptNo, status: a.status, types: [...new Set(a.actions.map((x) => x.type))].sort() }));
  });
  const key = (m) => sum.filter((x) => x.m === m);
  assert.equal(key(3).length, 2);
  assert.equal(key(4).length, 2);
  for (const x of sum) assert.equal(x.status, "completed");
  const allowed = new Set(["select-vessel", "measure-liquid", "swirl", "add-water", "dropper", "split-off", "finish", "select-reason", "weigh", "dissolve", "pour", "rinse"]);
  for (const x of sum) for (const t of x.types) assert.ok(allowed.has(t), `การกระทำนอกแล็บ: ${t}`);
});

await browser.close();
console.log(failures() === 0 ? "ผ่านทุกขั้น (ธงเปิด)" : `ไม่ผ่าน ${failures()} ขั้น`);
process.exit(failures() === 0 ? 0 : 1);
