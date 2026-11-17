/**
 * จอโปรเจกเตอร์ /projector?room= (การ์ด Dev 3 ขั้น 7) ในโหมด mock ด้วย Chrome จริง ที่ 1920×1080
 *   ใช้: TEACHER_CODE=chem-demo-2026 npm run dev -- -p 3100   แล้ว   node e2e/dev3-projector.mjs
 *   ตัวแปร: BASE_URL, TEACHER_CODE (ค่าเริ่มต้น chem-demo-2026), SHOTS_DIR (ตั้ง = บันทึกภาพ projector-01-lobby*.png, projector-02-progress*.png, projector-03-podium*.png)
 *
 * สถานการณ์: ห้องว่าง → lobby (เข้าแล้ว 41 คน ทั้งผู้เล่นจำลอง 23 + เลขที่ 1-18 ที่ยังไม่เล่น) → สอบก่อน → ด่าน 1-3 →
 *            progress (ส่งผลแล้ว 23 จาก 41) → ครูกดปิดด่าน (วงแหวนนับถอยหลังจริง 30 วินาที จนปิดเอง) → แท่นรางวัลรายด่าน (ตรวจจังหวะ 3→2→1)
 *            และอันดับรวม → กลับ auto → ห้องที่ 2 เต็ม 60 คน → ไม่มีคุกกี้ครู / ไม่มีห้อง / ลดการเคลื่อนไหว / ออฟไลน์
 * ตรวจ: ไม่มีสกรอลล์ที่ 1920×1080, ไม่มีชื่อ/คะแนน, แท่นรางวัลมีเลขที่ ≤ 3 อันดับและตรงกับการคำนวณอิสระจากข้อมูลดิบ, PIN ถูกต้อง, QR ชี้ลิงก์ที่หน้านักเรียนรับ
 * หมายเหตุ: ปุ่ม "เปิดแท่นรางวัล" ของครูอยู่ในหน้าควบคุมครู (เอเจนต์อื่น) — ที่นี่สั่งด้วยการเขียน room.projector ลงที่เก็บ mock ตรง ๆ (รูปแบบเดียวกับ setProjectorView)
 */
import assert from "node:assert/strict";
import { BASE, Dev, failures, launch, newContext, shot, step } from "./helpers.mjs";

const CODE = process.env.TEACHER_CODE || "chem-demo-2026";
const DB_KEY = "chemcraft:mock:v1";
const W = 1920;
const H = 1080;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bodyText = (p) => p.locator("body").innerText();

const browser = await launch();
const ctx = await newContext(browser, W, H);
const login = await ctx.request.post(`${BASE}/api/teacher/login`, { data: { code: CODE } });
assert.ok(login.ok(), `ล็อกอินครูไม่สำเร็จ (${login.status()}) — ตั้ง TEACHER_CODE ให้ตรงกับเซิร์ฟเวอร์`);

const dev = await Dev.open(ctx);
await dev.reset();

// ───────── ตัวช่วย ─────────
async function roomIdByPin(pin) {
  return dev.page.evaluate(
    ([, p]) => Object.values(window.__chemcraftMock.mockInternals.readDb().rooms).find((r) => r.pin === p)?.id,
    [DB_KEY, pin],
  );
}
async function takeNumbers(from, to) {
  for (let n = from; n <= to; n++) {
    await dev.page.fill('input[aria-label="เลขที่"]', String(n));
    await dev.page.click('[data-testid="dev-take"]');
    await dev.page.waitForSelector(`text=ทำแล้ว: จองเลขที่ ${n} ด้วยเครื่องอื่น`);
  }
}
/** ครูสั่งจอโปรเจกเตอร์ — เขียน room.projector ตรง ๆ (เหมือน setProjectorView ใน mock-store) */
async function setView(roomId, view) {
  await dev.page.evaluate(
    ([, id, v]) => {
      const db = window.__chemcraftMock.mockInternals.readDb();
      db.rooms[id].projector = v;
      window.__chemcraftMock.mockInternals.writeDb(db);
      new BroadcastChannel("chemcraft-mock").postMessage("changed");
    },
    [DB_KEY, roomId, view],
  );
}
async function openProjector(roomId, opts = {}) {
  const page = await (opts.context ?? ctx).newPage();
  if (opts.reduced) await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${BASE}/projector${roomId === null ? "" : `?room=${roomId}`}`);
  return page;
}
/** ไม่มีสกรอลล์ และเวทีเต็ม 1920×1080 พอดี */
async function assertFullScreen(page, label) {
  const m = await page.evaluate(() => {
    const r = document.querySelector(".pg-projector .stage").getBoundingClientRect();
    return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, bw: document.body.scrollWidth, bh: document.body.scrollHeight, iw: innerWidth, ih: innerHeight, stage: [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 100) / 100) };
  });
  assert.ok(m.sw <= m.iw && m.sh <= m.ih && m.bw <= m.iw && m.bh <= m.ih, `${label}: มีสกรอลล์ ${JSON.stringify(m)}`);
  assert.deepEqual(m.stage, [0, 0, W, H], `${label}: เวทีไม่พอดี ${JSON.stringify(m)}`);
}
/** ไม่มีเนื้อหาล้นกล่องของตัวเอง (กล่องหลักที่ใช้ overflow ซ่อน) */
async function assertNoClipping(page, label) {
  const bad = await page.evaluate(() => {
    const out = [];
    for (const sel of [".prj", ".joinbar", ".rackp", ".panel.stat", ".podium", ".body", ".pmain"]) {
      for (const el of document.querySelectorAll(`.pg-projector ${sel}`)) if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) out.push(`${sel} ${el.scrollWidth}×${el.scrollHeight} > ${el.clientWidth}×${el.clientHeight}`);
    }
    return out;
  });
  assert.deepEqual(bad, [], `${label}: เนื้อหาล้นกล่อง`);
}
/** จอนี้ห้ามมีชื่อ/คะแนน (R-07, R-08) */
async function assertNoNamesOrScores(page, label) {
  // R3: ป้ายหัวจอ "เรียงตามคะแนนด่าน…/เรียงตามผลรวมคะแนนด่าน เต็ม 400" และบรรทัดท้ายจอ "เสมอกันดูความแม่นยำ แล้วดูเวลา" เป็นข้อความเกณฑ์ ไม่ใช่คะแนนรายคน
  const ALLOWED = ["เรียงตามคะแนนด่าน หลังหักคำใบ้", "เรียงตามผลรวมคะแนนด่าน เต็ม 400", "เสมอกันดูความแม่นยำ แล้วดูเวลา"];
  let t = await bodyText(page);
  for (const a of ALLOWED) t = t.split(a).join("");
  for (const w of ["คะแนน", "ชื่อ", "%", "ความแม่นยำ", "เวลาที่ใช้"]) assert.ok(!t.includes(w), `${label}: พบคำต้องห้าม "${w}"`);
  assert.ok(!/\d+\s*(คะแนน|pts|points)/i.test(t), `${label}: พบรูปแบบคะแนน`);
}
const projectorStatus = (page) => page.locator("section.screen").first().getAttribute("data-status");
const tubeCounts = (page) =>
  page.evaluate(() => {
    const c = { done: 0, work: 0, skip: 0, rows: [] };
    for (const row of document.querySelectorAll('[data-testid="rack"] .rrow')) {
      c.rows.push(row.children.length);
      for (const t of row.querySelectorAll("svg.tb")) c[[...t.classList].find((x) => ["done", "work", "skip"].includes(x))]++;
    }
    return c;
  });

/** ผลจัดอันดับที่คำนวณอิสระจากข้อมูลดิบใน localStorage (คะแนนด่าน=(Cog+Proc)/2 มากก่อน เสมอ = ความแม่นยำมากก่อน แล้วเวลาน้อยก่อน; อันดับรวม = ผลรวมของครั้งที่ดีที่สุดแต่ละด่าน) — ผู้เล่นจำลองไม่เปิดคำใบ้ */
async function expectedPodium(roomId, scope) {
  return dev.page.evaluate(
    ([, id, sc]) => {
      const db = window.__chemcraftMock.mockInternals.readDb();
      const att = Object.values(db.attempts).filter((a) => a.roomId === id && a.status === "completed" && a.result && a.result.accuracyPct != null);
      const byPlayer = new Map();
      for (const a of att) {
        if (sc !== "overall" && a.mission !== sc) continue;
        const key = a.player.studentNumber;
        const per = byPlayer.get(key) ?? new Map();
        const cur = per.get(a.mission);
        const cand = { score: (a.result.cognitive + a.result.procedural) / 2, acc: a.result.accuracyPct, dur: a.durationSec };
        const better = !cur || cand.score > cur.score || (cand.score === cur.score && (cand.acc > cur.acc || (cand.acc === cur.acc && cand.dur < cur.dur)));
        if (better) per.set(a.mission, cand);
        byPlayer.set(key, per);
      }
      const sum = (per, k) => [...per.values()].reduce((s, v) => s + v[k], 0);
      const rows = [...byPlayer.entries()].map(([n, per]) => ({ n, score: sum(per, "score"), acc: sum(per, "acc"), dur: sum(per, "dur") }));
      rows.sort((a, b) => b.score - a.score || b.acc - a.acc || a.dur - b.dur || a.n - b.n);
      return rows.slice(0, 5);
    },
    [DB_KEY, roomId, scope],
  );
}
async function slotsOf(page) {
  return page.evaluate(() => {
    const out = {};
    for (const el of document.querySelectorAll('[data-testid^="slot-"]')) out[el.dataset.testid.replace("slot-", "")] = el.dataset.numbers.split(",").map(Number);
    return out;
  });
}
async function podiumSample(page) {
  return page.evaluate(() => {
    const op = (sel) => Number(getComputedStyle(document.querySelector(sel)).opacity);
    const scaleY = (sel) => {
      const tr = getComputedStyle(document.querySelector(sel)).transform;
      return tr === "none" ? 1 : Number(tr.replace(/matrix\(|\)/g, "").split(",")[3]);
    };
    const r = {};
    for (const k of [1, 2, 3]) {
      const slot = document.querySelector(`[data-testid="slot-${k}"]`);
      if (!slot) continue;
      const tag = `[data-testid="slot-${k}"] .tag`;
      const ped = `[data-testid="slot-${k}"] .ped:not(.ghost)`;
      r[k] = { tag: op(tag), ped: scaleY(ped), ghost: slot.querySelector(".ped.ghost") ? op(`[data-testid="slot-${k}"] .ped.ghost`) : null };
    }
    r.foot = op(".pg-projector .foot");
    return r;
  });
}

// ───────── สร้างห้อง A ─────────
const PIN = await dev.createRoom("ม.4/2");
const ROOM = await roomIdByPin(PIN);
assert.ok(ROOM, "หา roomId ไม่เจอ");
console.log(`จอโปรเจกเตอร์ที่ ${W}×${H} · PIN ${PIN} · ห้อง ${ROOM}`);

const P = await openProjector(ROOM);

await step("lobby ห้องว่าง: PIN ถูกต้อง 3+3, จำนวน 0, ไม่มีชิป, QR ชี้ลิงก์ที่หน้านักเรียนรับ, ไม่มีสกรอลล์", async () => {
  await P.waitForSelector('[data-testid="pin"]');
  assert.equal((await P.locator('[data-testid="pin"] .dg').allInnerTexts()).join(""), PIN);
  assert.equal(await P.locator('[data-testid="pin"]').getAttribute("aria-label"), `PIN ${PIN.split("").join(" ")}`);
  assert.equal((await P.locator('[data-testid="joined-count"]').innerText()).replace(/\s+/g, ""), "0คน");
  assert.equal(await P.locator(".chip").count(), 0);
  assert.match(await bodyText(P), /ยังไม่มีใครเข้าห้อง/);
  assert.match(await bodyText(P), /ห้อง ม\.4\/2/);
  assert.equal(await P.locator(".qrcard svg").getAttribute("data-url"), `${BASE}/?pin=${PIN}`);
  assert.ok((await P.locator(".qrcard svg path").getAttribute("d")).length > 200);
  await assertFullScreen(P, "lobby ว่าง");
  await assertNoClipping(P, "lobby ว่าง");
  await assertNoNamesOrScores(P, "lobby ว่าง");
  await shot(P, "projector-01-lobby-empty");
});

await step("lobby กำลังเข้า: ผู้เล่นจำลอง 23 + เลขที่ 1-18 = 41 คน ชิปเรียงน้อยไปมาก ไม่มีชื่อ", async () => {
  await dev.addBots(23);
  await takeNumbers(1, 18);
  await P.waitForFunction(() => document.querySelector('[data-testid="joined-count"]')?.textContent?.startsWith("41"));
  const chips = (await P.locator(".chip").allInnerTexts()).map(Number);
  const expected = [...Array(18)].map((_, i) => i + 1).concat([...Array(23)].map((_, i) => i + 21));
  assert.deepEqual(chips, expected);
  assert.equal(await P.getByText("เข้าห้องแล้ว").count(), 1);
  assert.match(await bodyText(P), /รอครูเริ่มเกม/);
  await assertFullScreen(P, "lobby 41");
  await assertNoClipping(P, "lobby 41");
  await assertNoNamesOrScores(P, "lobby 41");
  await shot(P, "projector-01-lobby");
});

await step("เลือก view อัตโนมัติตามขั้น: lobby → สอบก่อน (progress แบบสอบ ไม่มีชิป/PIN ใหญ่)", async () => {
  await dev.next();
  await dev.botsExam();
  await P.waitForFunction(() => document.querySelector('section.screen')?.getAttribute("data-status") === "exam");
  assert.equal(await P.locator('[data-testid="pin"]').count(), 0);
  assert.equal(await P.locator(".chip").count(), 0);
  assert.equal((await P.locator('[data-testid="stat-done"]').innerText()).replace(/\s+/g, ""), "23จาก41คน");
  assert.deepEqual((({ done, work, skip }) => ({ done, work, skip }))(await tubeCounts(P)), { done: 23, work: 18, skip: 0 });
  assert.match(await bodyText(P), /PIN สำหรับคนเข้าสาย\s*\n?\s*\d{3} \d{3}/);
  assert.match(await bodyText(P), new RegExp(PIN.slice(0, 3) + " " + PIN.slice(3)));
  assert.match(await bodyText(P), /กำลังสอบก่อนเรียน/);
  await assertFullScreen(P, "สอบก่อน");
  await assertNoClipping(P, "สอบก่อน");
  await assertNoNamesOrScores(P, "สอบก่อน");
  await shot(P, "projector-02-progress-exam");
});

await step("ด่าน 1-2 เปิดและผู้เล่นจำลองส่งผล (ให้มีอันดับรวม) แล้วเปิดด่าน 3", async () => {
  await dev.next(); // ด่าน 1
  await dev.botsFinish(1);
  await P.waitForFunction(() => document.querySelector("section.screen")?.getAttribute("data-status") === "playing");
  await dev.next(); // ด่าน 2
  await dev.botsFinish(2);
  await dev.next(); // ด่าน 3
  await dev.botsFinish(3);
  await P.waitForFunction(() => /ด่าน 3 เจือจาง NaCl/.test(document.body.innerText));
});

await step("progress กำลังเล่น: ส่งผลแล้ว 23 จาก 41 คน, หลอด 23 เต็ม + 18 ว่าง = 41 หลอด (14/14/13), ไม่มีเลขที่/อันดับ", async () => {
  await P.waitForFunction(() => document.querySelector('[data-testid="stat-done"]')?.textContent?.replace(/\s+/g, "") === "23จาก41คน");
  assert.equal(await projectorStatus(P), "playing");
  const c = await tubeCounts(P);
  assert.deepEqual({ done: c.done, work: c.work, skip: c.skip, rows: c.rows }, { done: 23, work: 18, skip: 0, rows: [14, 14, 13] });
  assert.equal(await P.locator(".chip").count(), 0);
  const t = await bodyText(P);
  assert.match(t, /ยังทำอยู่ 18 คน/);
  assert.match(t, /ด่านกำลังเล่น/);
  assert.match(t, /ส่งผลด่านนี้แล้ว/);
  assert.ok(!/อันดับ/.test(t), "ระหว่างด่านต้องไม่มีคำว่าอันดับ");
  // แถบขั้นตอน: สอบก่อน/ด่าน 1/ด่าน 2 ผ่านแล้ว ด่าน 3 ปัจจุบัน
  assert.deepEqual(await P.locator(".stepper li").evaluateAll((els) => els.map((e) => `${e.textContent?.trim().replace(/^\d/, "")}:${e.className || "future"}`)), ["สอบก่อน:past", "ด่าน 1:past", "ด่าน 2:past", "ด่าน 3:now", "ด่าน 4:future", "สอบหลัง:future"]);
  assert.equal(await P.locator('.stepper li[aria-current="step"]').count(), 1);
  await assertFullScreen(P, "progress");
  await assertNoClipping(P, "progress");
  await assertNoNamesOrScores(P, "progress");
  await shot(P, "projector-02-progress");
});

await step("ครูกดปิดด่าน → วงแหวนนับถอยหลังจริง (≤ 30 และลดลงตามเวลา) จนปิดเองแล้วขึ้น 'ปิดแล้ว' (ไม่เสร็จ 18)", async () => {
  await dev.startClosing();
  await P.waitForSelector('[data-testid="closing-seconds"]');
  assert.equal(await projectorStatus(P), "closing");
  const s1 = Number(await P.locator('[data-testid="closing-seconds"]').getAttribute("data-seconds"));
  assert.ok(s1 >= 27 && s1 <= 30, `วินาทีแรก ${s1}`);
  assert.match(await bodyText(P), /ครูกำลังปิดด่าน 3/);
  assert.match(await bodyText(P), /จะบันทึกว่า ไม่เสร็จ/);
  assert.equal((await P.locator(".rows2 b").allInnerTexts()).join(","), "23,18");
  // วงแหวน: ความยาวเส้นโค้งสัมพันธ์กับวินาทีที่เหลือ
  const dash = async () => Number((await P.locator(".cdring .arc").evaluate((e) => getComputedStyle(e).strokeDasharray)).split(/[ ,]+/)[0].replace("px", ""));
  await sleep(2300);
  const s2 = Number(await P.locator('[data-testid="closing-seconds"]').getAttribute("data-seconds"));
  assert.ok(s2 <= s1 - 2 && s2 >= s1 - 3, `วินาทีลดลงตามเวลา ${s1} → ${s2}`);
  const d = await dash();
  assert.ok(Math.abs(d / 942.48 - s2 / 30) < 0.06, `วงแหวนไม่ตรงวินาที: dash ${d} วินาที ${s2}`);
  assert.deepEqual((({ done, work }) => ({ done, work }))(await tubeCounts(P)), { done: 23, work: 18 });
  assert.match(await bodyText(P), /ยังทำอยู่ \(ใกล้หมดเวลา\)/);
  await assertFullScreen(P, "นับถอยหลัง");
  await assertNoClipping(P, "นับถอยหลัง");
  await assertNoNamesOrScores(P, "นับถอยหลัง");
  await shot(P, "projector-02-progress-closing");
  // รอถึงเวลา: เปลี่ยนเป็นปิดแล้วเอง
  await P.waitForFunction(() => document.querySelector("section.screen")?.getAttribute("data-status") === "closed", null, { timeout: 40000 });
  const c = await tubeCounts(P);
  assert.deepEqual({ done: c.done, work: c.work, skip: c.skip }, { done: 23, work: 0, skip: 18 });
  const t = await bodyText(P);
  assert.match(t, /ด่าน 3 ปิดแล้ว/);
  assert.match(t, /เฉลยเปิดบนมือถือแล้ว/);
  assert.match(t, /ไม่เสร็จ \(ปิดด่านแล้ว\)/);
  assert.equal((await P.locator(".rows2 b").allInnerTexts()).join(","), "23,18");
  assert.ok(!/ค่าว่าง/.test(t));
  await assertFullScreen(P, "ปิดด่านแล้ว");
  await assertNoClipping(P, "ปิดด่านแล้ว");
  await assertNoNamesOrScores(P, "ปิดด่านแล้ว");
  await shot(P, "projector-02-progress-closed");
});

// ───────── แท่นรางวัล ─────────
await step("แท่นรางวัลด่าน 3: จังหวะ 3 → 2 → 1 ตามเวลา, เลขที่ตรงกับการคำนวณอิสระ, ≤ 3 อันดับ, ไม่มีคะแนน/ชื่อ", async () => {
  const exp = await expectedPodium(ROOM, 3);
  assert.ok(exp.length >= 3, "ข้อมูลทดสอบต้องมีอย่างน้อย 3 คน");
  const t0 = Date.now();
  await setView(ROOM, { mode: "podium", scope: 3, startedAtMs: t0 });
  await P.waitForSelector('section.screen[data-scope="3"]');
  const at = async (ms) => {
    const w = t0 + ms - Date.now();
    if (w > 0) await sleep(w);
  };
  // ภาพที่ 1: เตรียมประกาศ — แท่นเส้นประ ยังไม่มีป้าย
  await at(700);
  let s = await podiumSample(P);
  assert.ok(s[1].tag === 0 && s[2].tag === 0 && s[3].tag === 0, `0.7s ยังไม่มีป้าย ${JSON.stringify(s)}`);
  assert.ok(s[1].ghost === 1 && s[2].ghost === 1 && s[3].ghost === 1, "0.7s ต้องเห็นแท่นเส้นประ 3 แท่น");
  await shot(P, "projector-03-podium-1");
  // ภาพที่ 2: ประกาศอันดับ 3
  await at(3100);
  s = await podiumSample(P);
  assert.ok(s[3].tag > 0.99 && s[3].ped > 0.99 && s[3].ghost === 0, `3.1s อันดับ 3 ขึ้นแล้ว ${JSON.stringify(s[3])}`);
  assert.ok(s[2].tag === 0 && s[1].tag === 0, `3.1s อันดับ 2,1 ต้องยังไม่ขึ้น ${JSON.stringify(s)}`);
  await shot(P, "projector-03-podium-2");
  // ภาพที่ 3: ประกาศอันดับ 2
  await at(6000);
  s = await podiumSample(P);
  assert.ok(s[2].tag > 0.99 && s[2].ped > 0.99 && s[3].tag > 0.99, `6.0s อันดับ 2 ขึ้นแล้ว ${JSON.stringify(s)}`);
  assert.ok(s[1].tag === 0 && s[1].ped < 0.01, `6.0s อันดับ 1 ต้องยังไม่ขึ้น ${JSON.stringify(s[1])}`);
  await shot(P, "projector-03-podium-3");
  // ภาพที่ 4: ประกาศอันดับ 1 (ป้ายตกเสร็จ ก่อนข้อความท้ายจอ)
  await at(9300);
  s = await podiumSample(P);
  assert.ok(s[1].tag > 0.99 && s[1].ped > 0.99 && s.foot === 0, `9.3s อันดับ 1 ขึ้นแล้ว ข้อความท้ายจอยังไม่ขึ้น ${JSON.stringify(s)}`);
  await shot(P, "projector-03-podium-4");
  // ภาพที่ 5: ครบ 3 อันดับ ค้างจบ
  await at(11200);
  s = await podiumSample(P);
  assert.ok(s.foot > 0.99, `11.2s ข้อความท้ายจอขึ้นแล้ว ${JSON.stringify(s.foot)}`);
  const gap = await P.evaluate(() => {
    const h1 = document.querySelector(".pg-projector .podium .h1p").getBoundingClientRect().bottom;
    const tags = [...document.querySelectorAll(".pg-projector .slot .tag")].filter((e) => getComputedStyle(e.closest(".slot")).visibility !== "hidden" && !e.closest(".slot.empty"));
    return Math.min(...tags.map((e) => e.getBoundingClientRect().top)) - h1;
  });
  assert.ok(gap >= 0, `ป้ายเลขที่ชนหัวเรื่อง gap=${gap}`);
  const slots = await slotsOf(P);
  const distinctRanks = Object.keys(slots);
  assert.ok(distinctRanks.length <= 3 && distinctRanks.every((r) => ["1", "2", "3"].includes(r)));
  // เทียบกับการคำนวณอิสระ (ถ้าห้าอันดับแรกไม่เสมอกัน)
  const key = (r) => `${r.score}|${r.acc}|${r.dur}`;
  const noTies = new Set(exp.slice(0, 4).map(key)).size === Math.min(4, exp.length);
  if (noTies) assert.deepEqual([slots[1], slots[2], slots[3]], [[exp[0].n], [exp[1].n], [exp[2].n]], `อันดับไม่ตรง: จอ ${JSON.stringify(slots)} คำนวณ ${JSON.stringify(exp.slice(0, 3))}`);
  else console.log("    (หมายเหตุ: มีเสมอในอันดับต้น — ข้ามการเทียบเลขที่แบบตรงตัว)", JSON.stringify(exp.slice(0, 4)));
  const t = await bodyText(P);
  assert.match(t, /แท่นรางวัล ด่าน 3 เจือจาง NaCl/);
  assert.match(t, /เรียงตามคะแนนด่าน หลังหักคำใบ้/); assert.match(t, /เสมอกันดูความแม่นยำ แล้วดูเวลา/);
  assert.match(t, /ผู้เล่นคนอื่นดูอันดับของตัวเองบนมือถือ/);
  const numbersOnScreen = (await P.locator(".tag .nums b").allInnerTexts()).map(Number);
  assert.equal(numbersOnScreen.length, Object.values(slots).flat().length);
  assert.ok(numbersOnScreen.length >= 3 && numbersOnScreen.length <= 6);
  assert.equal(await P.locator(".chip, [data-testid=rack]").count(), 0);
  await assertNoNamesOrScores(P, "แท่นรางวัลด่าน 3");
  await assertFullScreen(P, "แท่นรางวัล");
  await assertNoClipping(P, "แท่นรางวัล");
  await shot(P, "projector-03-podium");
});

await step("แท่นรางวัลอันดับรวม 4 ด่าน (ภาพจบทันทีเมื่อเล่นจบแล้ว): เลขที่ตรงกับการคำนวณอิสระ", async () => {
  const exp = await expectedPodium(ROOM, "overall");
  await setView(ROOM, { mode: "podium", scope: "overall", startedAtMs: Date.now() - 30000 });
  await P.waitForSelector('section.screen[data-scope="overall"]');
  assert.equal(await P.locator("section.screen").first().getAttribute("data-mode"), "final");
  const s = await podiumSample(P);
  assert.ok(s[1].tag === 1 && s[2].tag === 1 && s[3].tag === 1 && s.foot === 1, JSON.stringify(s));
  const slots = await slotsOf(P);
  const noTies = new Set(exp.slice(0, 4).map((r) => `${r.score}|${r.acc}|${r.dur}`)).size === Math.min(4, exp.length);
  if (noTies) assert.deepEqual([slots[1], slots[2], slots[3]], [[exp[0].n], [exp[1].n], [exp[2].n]], `อันดับรวมไม่ตรง: จอ ${JSON.stringify(slots)} คำนวณ ${JSON.stringify(exp.slice(0, 3))}`);
  assert.match(await bodyText(P), /แท่นรางวัล อันดับรวม 4 ด่าน/);
  assert.match(await bodyText(P), /เรียงตามผลรวมคะแนนด่าน เต็ม 400/);
  await assertNoNamesOrScores(P, "แท่นรางวัลรวม");
  await assertFullScreen(P, "แท่นรางวัลรวม");
  await shot(P, "projector-03-podium-overall");
});

await step("เปิดจอทีหลังตอนแอนิเมชันเล่นไปแล้ว: เห็นช่วงที่เหลือ (อันดับ 3 ขึ้นแล้วทันที) ไม่เริ่มใหม่จากศูนย์", async () => {
  await setView(ROOM, { mode: "podium", scope: 3, startedAtMs: Date.now() - 5200 });
  const late = await openProjector(ROOM);
  await late.waitForSelector('section.screen[data-scope="3"]');
  const first = await podiumSample(late);
  const mode = await late.locator("section.screen").first().getAttribute("data-mode");
  assert.equal(mode, "play");
  assert.ok(first[3].tag > 0.99, `อันดับ 3 ควรขึ้นแล้ว ${JSON.stringify(first)}`);
  await late.close();
});

await step("ลดการเคลื่อนไหว (prefers-reduced-motion): แท่นรางวัลแสดงภาพจบทันที (ไม่เล่นแอนิเมชัน)", async () => {
  await setView(ROOM, { mode: "podium", scope: 3, startedAtMs: Date.now() });
  const R = await openProjector(ROOM, { reduced: true });
  await R.waitForSelector('section.screen[data-scope="3"]');
  assert.equal(await R.locator("section.screen").first().getAttribute("data-mode"), "final");
  const s = await podiumSample(R);
  assert.ok(s[1].tag === 1 && s[2].tag === 1 && s[3].tag === 1 && s.foot === 1, `ต้องเห็นครบทันที ${JSON.stringify(s)}`);
  assert.equal(await R.locator(".ped.ghost").count(), 0);
  assert.match(await bodyText(R), /ผู้เล่นคนอื่นดูอันดับของตัวเองบนมือถือ/);
  await R.close();
});

await step("ครูกลับไป auto → จอกลับเป็นหน้าระหว่างด่านตามขั้น (ด่าน 3 ปิดแล้ว)", async () => {
  await setView(ROOM, { mode: "auto" });
  await P.waitForFunction(() => document.querySelector("section.screen")?.getAttribute("data-status") === "closed");
  assert.equal(await P.locator(".slot").count(), 0);
});

await step("ออฟไลน์: ขึ้นแถบแดง 'ขาดการเชื่อมต่อ' เนื้อหาเดิมค้าง แล้วกลับมาเองเมื่อออนไลน์", async () => {
  await ctx.setOffline(true);
  await P.waitForSelector(".offline[role=alert]", { timeout: 8000 });
  assert.match(await bodyText(P), /ขาดการเชื่อมต่อ จอกำลังเชื่อมต่อใหม่เอง/);
  assert.match(await bodyText(P), /ด่าน 3 ปิดแล้ว/);
  await shot(P, "projector-02-progress-offline");
  await ctx.setOffline(false);
  await P.waitForSelector(".offline", { state: "detached", timeout: 10000 });
});

await step("สเกลเวที: หน้าต่างเล็กกว่า 1920×1080 ย่อทั้งเวทีโดยไม่เกิดสกรอลล์", async () => {
  await P.setViewportSize({ width: 1366, height: 768 });
  await P.waitForFunction(() => Math.abs(parseFloat(getComputedStyle(document.querySelector(".pg-projector .stage")).transform.split("(")[1]) - 0.7111) < 0.001);
  const m = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, r: (() => { const b = document.querySelector(".pg-projector .stage").getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), Math.round(b.x), Math.round(b.y)]; })() }));
  assert.ok(m.sw <= 1366 && m.sh <= 768, JSON.stringify(m));
  assert.ok(Math.abs(m.r[0] - 1366) <= 2 && Math.abs(m.r[1] - 768) <= 1, `เวทีที่ย่อแล้วต้องพอดีหน้าต่าง ${JSON.stringify(m.r)}`);
  await P.setViewportSize({ width: W, height: H });
});

// ───────── ห้อง B: เต็ม 60 คน ─────────
await step("ห้องเต็ม 60 คน: lobby ชิป 4 แถว × 15 ไม่ล้น + ด่านแบบหลอด 15/แถว 4 แถวขนาดเล็ก", async () => {
  await P.close();
  await dev.reset(); // ล้างห้อง A (ปุ่มของหน้า /dev มีต่อห้อง ถ้ามี 2 ห้องจะกดไม่ได้)
  const PIN_B = await dev.createRoom("ม.5/1");
  const ROOM_B = await roomIdByPin(PIN_B);
  const B = await openProjector(ROOM_B);
  await B.waitForSelector('[data-testid="pin"]');
  assert.equal((await B.locator('[data-testid="pin"] .dg').allInnerTexts()).join(""), PIN_B);
  await dev.addBots(42);
  await takeNumbers(1, 18);
  await B.waitForFunction(() => document.querySelector('[data-testid="joined-count"]')?.textContent?.startsWith("60"));
  assert.equal(await B.locator(".chip").count(), 60);
  const rows = await B.locator(".chip").evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().y))).size);
  assert.equal(rows, 4);
  await assertFullScreen(B, "lobby 60");
  await assertNoClipping(B, "lobby 60");
  await shot(B, "projector-01-lobby-full60");
  await dev.next(); // สอบก่อน
  await dev.next(); // ด่าน 1
  await dev.botsFinish(1);
  await B.waitForFunction(() => document.querySelector("section.screen")?.getAttribute("data-status") === "playing");
  await B.waitForFunction(() => document.querySelector('[data-testid="stat-done"]')?.textContent?.replace(/\s+/g, "") === "42จาก60คน");
  const c = await tubeCounts(B);
  assert.deepEqual({ done: c.done, work: c.work, rows: c.rows }, { done: 42, work: 18, rows: [15, 15, 15, 15] });
  assert.equal(await B.locator('[data-testid="rack"] svg.tb').first().getAttribute("width"), "42");
  await assertFullScreen(B, "progress 60");
  await assertNoClipping(B, "progress 60");
  await shot(B, "projector-02-progress-full60");
  // ต่อจนจบเกม: ด่าน 2,3,4 → สอบหลัง (progress แบบสอบ ขั้นสุดท้ายของแถบ) → จบเกม (ไม่มีแท่นรางวัล = หน้าจบเกม)
  await dev.next();
  await dev.next();
  await dev.next();
  await dev.next(); // สอบหลัง
  await B.waitForFunction(() => document.querySelector("section.screen")?.getAttribute("data-status") === "exam");
  assert.match(await bodyText(B), /สอบหลังเรียน 10 ข้อ/);
  assert.match(await bodyText(B), /กำลังสอบหลังเรียน/);
  assert.deepEqual(await B.locator(".stepper li").evaluateAll((els) => els.map((e) => e.className || "future")), ["past", "past", "past", "past", "past", "now"]);
  await dev.next(); // จบเกม
  await B.waitForFunction(() => document.querySelector("section.screen")?.getAttribute("data-status") === "ended");
  assert.match(await bodyText(B), /จบเกมแล้ว/);
  assert.deepEqual(await B.locator(".stepper li").evaluateAll((els) => els.map((e) => e.className || "future")), ["past", "past", "past", "past", "past", "past"]);
  await assertNoNamesOrScores(B, "จบเกม");
  await assertNoClipping(B, "จบเกม");
  await shot(B, "projector-02-progress-ended");
  // แท่นรางวัลรวมหลังจบเกม: หัวมุมขวามี "จบเกมแล้ว" (ภาพที่ 7 ของแบบ)
  await setView(ROOM_B, { mode: "podium", scope: "overall", startedAtMs: Date.now() - 30000 });
  await B.waitForSelector('section.screen[data-scope="overall"]');
  assert.match(await bodyText(B), /เรียงตามผลรวมคะแนนด่าน เต็ม 400/);
  await B.close();
});

// ───────── ไม่มีคุกกี้ครู / ไม่มีห้อง ─────────
await step("ไม่มีคุกกี้ครู: ไม่เห็นข้อมูลห้อง ให้ไปใส่รหัสที่ /teacher (ลิงก์)", async () => {
  const anon = await newContext(browser, W, H);
  const A = await openProjector(ROOM, { context: anon });
  await A.waitForSelector("text=ต้องใส่รหัสครูก่อน");
  assert.equal(await A.locator('a[href="/teacher"]').count(), 1);
  const t = await bodyText(A);
  assert.ok(!t.includes(PIN), "ห้ามแสดง PIN เมื่อไม่มีคุกกี้ครู");
  assert.equal(await A.locator('[data-testid="pin"]').count(), 0);
  await assertFullScreen(A, "locked");
  await shot(A, "projector-locked");
  await A.locator('a[href="/teacher"]').click();
  await A.waitForURL(/\/teacher/);
  await anon.close();
});

await step("ไม่มี ?room= และรหัสห้องที่ไม่มีอยู่: ข้อความสั้น ๆ พร้อมลิงก์ไปหน้าครู", async () => {
  const N = await openProjector(null);
  await N.waitForSelector("text=ยังไม่ได้เลือกห้อง");
  await shot(N, "projector-no-room");
  assert.equal(await N.locator('a[href="/teacher"]').count(), 1);
  await N.close();
  const X = await openProjector("no-such-room");
  await X.waitForSelector("text=ไม่พบห้องเกมนี้");
  await X.close();
});

await browser.close();
console.log(failures() ? `\nไม่ผ่าน ${failures()} ขั้น` : "\nผ่านทุกขั้น");
process.exit(failures() ? 1 : 0);
