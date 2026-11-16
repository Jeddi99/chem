/**
 * หน้าครู 2 หน้า (Dev 3) ที่ 1366×768 โหมด mock ด้วย Chrome จริง
 *   /teacher          ใส่รหัสครู (ไม่ใส่/ผิด ถูกปฏิเสธ → ถูกต้องเข้าได้) → สร้างห้อง → รายการห้อง → เปิดต่อ
 *   /teacher/control  เปิดขั้นถัดไปจนถึงด่าน 1 → เพิ่มบอท → จำนวนที่ยังไม่เสร็จ → ปิดด่าน (หน้าต่างยืนยัน) → นับถอยหลัง 30 วินาทีจริง
 *                     (ไม่มีปุ่มยกเลิก) → ปิดด่านเอง → ปลดล็อกเลขที่ → แท่นรางวัล → ไปจนจบเกม → ออฟไลน์ → ลบห้อง 3 ชั้น
 *   ใช้: TEACHER_CODE=chem-demo-2026 npm run dev -- -p 3100   แล้ว   node e2e/dev3-teacher.mjs
 *   ตั้ง SHOTS_DIR=<โฟลเดอร์> เพื่อบันทึกภาพ (teacher-01-login-create-1..6, teacher-02-control-1..10)
 *   ตั้ง TEACHER_CODE=<รหัส> ให้ตรงกับเซิร์ฟเวอร์ (ค่าเริ่มต้น chem-demo-2026) — รหัสนี้ใช้ในสคริปต์เทสต์เท่านั้น ไม่อยู่ในโค้ดแอป
 *   ใช้เวลา ~1.5 นาที เพราะนับถอยหลัง 30 วินาทีจริงหนึ่งครั้ง (ด่าน 2-4 ใช้ closeNow ของ /dev เร่ง)
 */
import assert from "node:assert/strict";
import { BASE, Dev, failures, launch, newContext, shot, step } from "./helpers.mjs";

const CODE = process.env.TEACHER_CODE || "chem-demo-2026";
const W = 1366;
const H = 768;
const browser = await launch();
const ctx = await newContext(browser, W, H);
const dev = await Dev.open(ctx);
await dev.reset();

const teacher = await ctx.newPage();
// เก็บข้อผิดพลาดของหน้า (hydration/JS) — ข้อผิดพลาดเครือข่ายตอนจำลองออฟไลน์ไม่นับ
const pageProblems = [];
teacher.on("pageerror", (e) => pageProblems.push(`pageerror: ${e.message}`));
teacher.on("console", (m) => {
  if (m.type() !== "error") return;
  const t = m.text();
  if (/ERR_INTERNET_DISCONNECTED|Failed to fetch|Failed to load resource|net::ERR/.test(t)) return;
  pageProblems.push(`console.error: ${t.slice(0, 300)}`);
});
const body = (p) => p.locator("body").innerText();
const tid = (p, id) => p.locator(`[data-testid="${id}"]`);
const msg = (ms) => new Promise((r) => setTimeout(r, ms));

async function noHScroll(page, label) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: window.innerWidth, sh: document.documentElement.scrollHeight, ch: window.innerHeight }));
  assert.ok(m.sw <= m.cw, `${label}: สกรอลล์แนวนอน scrollWidth ${m.sw} > ${m.cw}`);
  return m;
}
async function noNames(page, label) {
  assert.ok(!/นาย|นางสาว|ชื่อ-สกุล|ชื่อ-นามสกุล/.test(await body(page)), `${label}: พบข้อความคล้ายชื่อนักเรียน`);
}
/** อ่านฐาน mock ของเบราว์เซอร์ (localStorage คีย์เดียวกันทุกแท็บใน context) */
async function db() {
  return teacher.evaluate(() => JSON.parse(localStorage.getItem("chemcraft:mock:v1") || "{}"));
}
async function theRoom() {
  const d = await db();
  const rooms = Object.values(d.rooms || {});
  assert.equal(rooms.length, 1, `ต้องมีห้องเดียว แต่มี ${rooms.length}`);
  return rooms[0];
}
async function player(roomId, n) {
  const d = await db();
  return Object.values(d.players || {}).find((p) => p.roomId === roomId && p.studentNumber === n);
}
async function devFresh() {
  await dev.page.reload();
  await dev.page.waitForSelector('[data-testid="dev-phase"]');
}
async function setDevNum(n) {
  await dev.page.fill('input[aria-label="เลขที่"]', String(n));
}
const sessionAuthed = async () => (await (await ctx.request.post(`${BASE}/api/teacher/session`)).json()).authed;

console.log(`หน้าครู ที่ ${W}×${H} · mock · ${BASE}`);

// ═════════════════ /teacher ═════════════════
console.log("— /teacher: ใส่รหัสครู");
await step("ยังไม่มีคุกกี้: เรียกคำสั่งครูตรง ๆ ถูกปฏิเสธ 401 และไม่แตะข้อมูล", async () => {
  const r = await ctx.request.post(`${BASE}/api/teacher/op`, { data: { op: "listRooms", args: [] } });
  assert.equal(r.status(), 401);
  assert.equal(await sessionAuthed(), false);
});
await step("เข้า /teacher/control ตรง ๆ โดยไม่มีคุกกี้ → ถูกพากลับ /teacher (หน้าใส่รหัส)", async () => {
  await teacher.goto(`${BASE}/teacher/control?room=room-xyz`);
  await teacher.waitForURL(/\/teacher$/, { timeout: 15000 });
  await teacher.waitForSelector("#teacher-code");
});
await step("หน้าใส่รหัส: ข้อความตามแบบ ช่องรหัสซ่อนตัวอักษร ไม่มีแถบเมนูครู", async () => {
  const t = await body(teacher);
  for (const s of ["เข้าหน้าครู", "ใส่รหัสครูเพื่อสร้างหรือเปิดห้องเกม นักเรียนไม่เห็นหน้านี้", "รหัสครู", "รหัสเดียวที่ครูได้รับ ระบบตรวจฝั่งเซิร์ฟเวอร์", "เข้าสู่ระบบ"]) assert.ok(t.includes(s), `ไม่พบ "${s}"`);
  assert.equal(await teacher.locator("#teacher-code").getAttribute("type"), "password");
  await noHScroll(teacher, "login-1");
  await shot(teacher, "teacher-01-login-create-1");
});
await step("ไม่ใส่รหัสแล้วกดเข้าสู่ระบบ → ถูกปฏิเสธ (ข้อความใต้ช่อง) และยังไม่มีคุกกี้", async () => {
  await teacher.click('button:has-text("เข้าสู่ระบบ")');
  await teacher.waitForSelector('.err:has-text("ต้องพิมพ์รหัสครูก่อนเข้าสู่ระบบ")');
  assert.equal(await sessionAuthed(), false);
});
await step("รหัสผิด → ข้อความ 'รหัสครูไม่ถูกต้อง ลองพิมพ์อีกครั้ง' ช่องเป็นสีแดง ค่าที่พิมพ์คงอยู่ ยังไม่มีคุกกี้", async () => {
  await teacher.fill("#teacher-code", "รหัสผิดแน่นอน");
  await teacher.click('button:has-text("เข้าสู่ระบบ")');
  await teacher.waitForSelector('.err:has-text("รหัสครูไม่ถูกต้อง ลองพิมพ์อีกครั้ง")');
  assert.equal(await teacher.locator("#teacher-code").inputValue(), "รหัสผิดแน่นอน");
  assert.equal(await teacher.locator("#teacher-code").getAttribute("aria-invalid"), "true");
  assert.equal(await sessionAuthed(), false);
  await shot(teacher, "teacher-01-login-create-2");
});
await step("รหัสถูก → เข้าได้ (ได้คุกกี้) → หน้าสร้างห้องเกม ยังไม่มีห้องเดิม", async () => {
  await teacher.fill("#teacher-code", CODE);
  await teacher.click('button:has-text("เข้าสู่ระบบ")');
  await teacher.waitForSelector("h1:has-text('สร้างห้องเกม')");
  assert.equal(await sessionAuthed(), true);
  assert.equal(await teacher.locator('[data-testid="room-list"]').count(), 0);
  const t = await body(teacher);
  for (const s of ["ชื่อห้องเรียน", "เช่น ม.4/2 ชื่อนี้แสดงในหน้าครูและจอโปรเจกเตอร์ ไม่ต้องใส่ชื่อนักเรียน", "1 ห้องเกม = 1 ห้องเรียน ผู้เล่นเข้าด้วย PIN หรือ QR แล้วกรอกเลขที่เท่านั้น ระบบไม่เก็บชื่อ"]) assert.ok(t.includes(s), `ไม่พบ "${s}"`);
  await noHScroll(teacher, "create-3");
  await shot(teacher, "teacher-01-login-create-3");
});
await step("รหัสครูไม่อยู่ในสคริปต์ JS ที่ส่งให้เบราว์เซอร์", async () => {
  const srcs = await teacher.evaluate(() => [...document.scripts].map((s) => s.src).filter(Boolean));
  assert.ok(srcs.length > 0);
  for (const s of srcs) {
    const txt = await (await ctx.request.get(s)).text();
    assert.ok(!txt.includes(CODE), `พบรหัสครูใน ${s}`);
  }
});
await step("ไม่พิมพ์ชื่อห้องแล้วกดสร้าง → ข้อความตรงช่อง", async () => {
  await teacher.click('button:has-text("สร้างห้องเกม")');
  await teacher.waitForSelector('.err:has-text("ต้องพิมพ์ชื่อห้องเรียนก่อนสร้างห้องเกม")');
  assert.equal((await db()).rooms ? Object.keys((await db()).rooms).length : 0, 0, "ห้ามสร้างห้องเมื่อไม่ใส่ชื่อ");
  await shot(teacher, "teacher-01-login-create-4");
});
await step("พิมพ์ชื่อห้อง ม.4/2 → สร้างห้อง → PIN 6 หลัก + QR + ปุ่มไปแผงควบคุม/เปิดจอโปรเจกเตอร์", async () => {
  await teacher.fill("#classroom-name", "ม.4/2");
  await teacher.click('button:has-text("สร้างห้องเกม")');
  await teacher.waitForSelector('[data-testid="created"]');
  const t = await body(teacher);
  for (const s of ["สร้างห้องเกมแล้ว", "ห้อง ม.4/2 พร้อมให้นักเรียนเข้า", "PIN ห้องเกม", "ฉายจอโปรเจกเตอร์ให้นักเรียนสแกน QR หรือพิมพ์ PIN แล้วกรอกเลขที่", "ไปแผงควบคุม", "เปิดจอโปรเจกเตอร์"]) assert.ok(t.includes(s), `ไม่พบ "${s}"`);
  const pin = (await tid(teacher, "created-pin").innerText()).trim();
  assert.match(pin, /^\d{3} \d{3}$/);
  const room = await theRoom();
  assert.equal(room.pin, pin.replace(" ", ""));
  assert.equal(room.classroom, "ม.4/2");
  assert.equal(await teacher.locator('[data-testid="created"] svg[role="img"]').count(), 1, "ต้องมี QR");
  const href = await teacher.locator('a:has-text("เปิดจอโปรเจกเตอร์")').getAttribute("href");
  assert.equal(href, `/projector?room=${room.id}`);
  assert.equal(await teacher.locator('a:has-text("เปิดจอโปรเจกเตอร์")').getAttribute("target"), "_blank");
  assert.equal(await teacher.locator('a:has-text("ไปแผงควบคุม")').getAttribute("href"), `/teacher/control?room=${room.id}`);
  await noHScroll(teacher, "created-6");
  await shot(teacher, "teacher-01-login-create-6");
});
await step("กลับมาที่ /teacher (มีคุกกี้แล้ว) → ข้ามหน้ารหัส เห็นสร้างห้อง + รายการห้องเดิม (เปิดต่อ/ดูผลวิจัย/ลบ)", async () => {
  await teacher.goto(`${BASE}/teacher`);
  await teacher.waitForSelector('[data-testid="room-list"]');
  assert.equal(await teacher.locator("#teacher-code").count(), 0, "ต้องไม่ถามรหัสซ้ำ");
  const item = teacher.locator('[data-testid="room-item"]').first();
  const t = await item.innerText();
  assert.ok(t.includes("ม.4/2") && t.includes("ผู้เล่น 0 คน") && t.includes("ยังไม่เริ่ม") && /สร้างเมื่อ \d{1,2} \S+ 25\d\d/.test(t), t);
  for (const label of ["เปิดต่อ", "ดูผลวิจัย"]) assert.ok(await item.locator(`a:has-text("${label}")`).count(), `ไม่มีปุ่ม ${label}`);
  assert.ok(await item.locator('button[aria-label="ลบห้อง ม.4/2"]').count(), "ไม่มีปุ่มลบ");
  const body2 = await body(teacher);
  assert.ok(body2.includes("ห้องเกมที่มีอยู่") && body2.includes("หรือสร้างห้องใหม่"));
  await noHScroll(teacher, "list-5");
  await shot(teacher, "teacher-01-login-create-5");
});
await step("ลบห้องจากรายการ: ต้องพิมพ์ชื่อห้องให้ตรง (ยกเลิกแล้วห้องยังอยู่)", async () => {
  await teacher.click('button[aria-label="ลบห้อง ม.4/2"]');
  await teacher.waitForSelector('[role="alertdialog"]');
  assert.equal(await tid(teacher, "delete-confirm").isDisabled(), true);
  await teacher.keyboard.press("Escape");
  await teacher.waitForSelector('[role="alertdialog"]', { state: "detached" });
  assert.equal(Object.keys((await db()).rooms).length, 1);
});

// ═════════════════ /teacher/control ═════════════════
console.log("— /teacher/control");
let room;
await step("'เปิดต่อ' → แผงควบคุมของห้อง (ขั้นรอผู้เล่น)", async () => {
  await teacher.click('a:has-text("เปิดต่อ")');
  await teacher.waitForURL(/\/teacher\/control\?room=/);
  await teacher.waitForSelector('[data-testid="cta"]');
  room = await theRoom();
  const t = await body(teacher);
  for (const s of ["หน้าครู", `ห้อง ม.4/2 · PIN`, "แผงควบคุม", "ผลวิจัย", "เปิดจอโปรเจกเตอร์", "ออกจากระบบ", "สอบก่อนเรียน", "ด่าน 1 เลือกอุปกรณ์ตวง", "ด่าน 2 เตรียม NaCl", "ด่าน 3 เจือจาง NaCl", "ด่าน 4 เตรียม KMnO₄", "สอบหลังเรียน", "รอผู้เล่นเข้าห้อง", "เข้าห้องแล้ว (คนเข้าสายเข้าได้ตลอด)", "เปิดสอบก่อนเรียน", "นักเรียนเห็นข้อสอบทันที มีเวลา 10 นาที ไม่เฉลยหลังสอบ", "Export Excel", "ลบห้องเกม", "เลขที่ในห้อง (0 คน)", "กดเลขที่เพื่อปลดล็อกเมื่อเพื่อนเปลี่ยนเครื่อง"]) assert.ok(t.includes(s), `ไม่พบ "${s}"`);
  assert.equal((await tid(teacher, "cta").innerText()).trim(), "เปิดสอบก่อนเรียน");
  assert.equal(await teacher.locator(".strip .pill:has-text('ยังไม่เปิด')").count(), 6);
  assert.equal(await teacher.locator('a[href^="/projector?room="]:visible').getAttribute("target"), "_blank");
  assert.equal(await teacher.locator(`a[href="/teacher/results?room=${room.id}"]:visible`).count(), 1, "ไม่มีลิงก์แดชบอร์ด");
  assert.equal(await teacher.locator(`a[href="/projector?room=${room.id}"]:visible`).count(), 1, "ไม่มีลิงก์จอโปรเจกเตอร์");
  const m = await noHScroll(teacher, "control-lobby");
  assert.ok(m.sh <= m.ch + 1, `หน้าสูงเกินจอ ${m.sh} > ${m.ch}`);
  await noNames(teacher, "control-lobby");
});
await step("เพิ่มบอท 8 คน (เลขที่ 21-28) → รายการเลขที่และจำนวนเข้าห้องอัปเดตเอง", async () => {
  await devFresh();
  await dev.addBots(8);
  await teacher.waitForFunction(() => document.querySelectorAll('[data-testid="chips"] .nchip').length === 8, null, { timeout: 15000 });
  assert.equal((await tid(teacher, "joined-count").innerText()).trim(), "8");
  assert.ok((await body(teacher)).includes("เลขที่ในห้อง (8 คน)"));
  await shot(teacher, "teacher-02-control-1");
});
await step("กด 'เปิดสอบก่อนเรียน' → สอบก่อนเรียน (ยังไม่ส่ง 8) → บอทส่งข้อสอบ → ปุ่มเปลี่ยนเป็น 'ปิดสอบ และเปิดด่าน 1'", async () => {
  await tid(teacher, "cta").click();
  await teacher.waitForSelector('h2:has-text("สอบก่อนเรียน")');
  assert.equal((await tid(teacher, "remaining-n").innerText()).trim(), "8");
  assert.equal((await tid(teacher, "cta").innerText()).trim(), "ปิดสอบ และเปิดด่าน 1");
  assert.ok((await body(teacher)).includes("ข้อที่ยังไม่ตอบนับเป็นผิด ไม่แสดงเฉลย"));
  assert.equal((await teacher.locator(".strip .sc.now .pill").innerText()).trim(), "กำลังสอบ");
  await devFresh();
  await dev.botsExam();
  await teacher.waitForFunction(() => document.querySelector('[data-testid="remaining-n"]')?.textContent === "0", null, { timeout: 15000 });
  await shot(teacher, "teacher-02-control-2");
});
await step("ปุ่มหลักปุ่มเดียว: 'ปิดสอบ และเปิดด่าน 1' → ด่าน 1 กำลังเล่น (ปิดสอบเป็น 'ปิดแล้ว')", async () => {
  await tid(teacher, "cta").click();
  await teacher.waitForSelector('h2:has-text("ด่าน 1 เลือกอุปกรณ์ตวง")');
  assert.equal((await tid(teacher, "cta").innerText()).trim(), "ปิดด่าน 1 และเปิดเฉลย");
  const pills = await teacher.locator(".strip .pill").allInnerTexts();
  assert.deepEqual(pills.map((s) => s.trim()), ["ปิดแล้ว", "กำลังเล่น", "ยังไม่เปิด", "ยังไม่เปิด", "ยังไม่เปิด", "ยังไม่เปิด"]);
  assert.equal(await teacher.locator("button.cta").count(), 1, "ต้องมีปุ่มหลักปุ่มเดียว");
  assert.ok((await body(teacher)).includes("มีนับถอยหลัง 30 วินาที ครั้งที่ค้างบันทึกเป็น ไม่เสร็จ จากนั้นกดเปิดด่าน 2 เองอีกครั้ง"));
});
await step("บอท 8 คนส่งผลด่าน 1 แล้วเพิ่มบอทอีก 4 คน (29-32) → ยังไม่เสร็จ 4 คน (remainingForCurrent)", async () => {
  await devFresh();
  await dev.botsFinish(1);
  await dev.addBots(4);
  await teacher.waitForFunction(() => document.querySelector('[data-testid="remaining-n"]')?.textContent === "4", null, { timeout: 15000 });
  const t = await body(teacher);
  assert.ok(t.includes("ยังไม่เสร็จ ก่อนกดปิดด่าน ดูตรงนี้") && t.includes("ส่งผลด่านนี้แล้ว"));
  assert.ok(t.includes("8") && t.includes("จาก 12"), "ต้องเห็น 8 จาก 12");
  assert.equal(await teacher.locator('[data-testid="chips"] .nchip.done').count(), 8);
  await shot(teacher, "teacher-02-control-3");
});
await step("กดปิดด่าน → หน้าต่างยืนยันแสดงจำนวนและเลขที่ที่ยังไม่เสร็จ; 'รอก่อน'/Esc ปิดโดยไม่เริ่มนับ", async () => {
  await tid(teacher, "cta").click();
  const dlg = teacher.locator('[role="alertdialog"]');
  await dlg.waitFor();
  const t = await dlg.innerText();
  for (const s of ["ปิดด่าน 1 ตอนนี้ใช่ไหม", "คนยังไม่เสร็จ", "เลขที่ที่ยังทำอยู่ (ดูเฉพาะครู)", "เริ่มนับถอยหลัง 30 วินาที ผู้เล่นเห็นเวลาบนมือถือและจอโปรเจกเตอร์", "บันทึกเป็น ไม่เสร็จ", "เฉลยวิธีคิดด่าน 1 เปิดบนมือถือ", "รอก่อน", "ปิดด่าน 1 (เริ่มนับถอยหลัง)"]) assert.ok(t.includes(s), `ไม่พบ "${s}"`);
  assert.equal((await tid(teacher, "confirm-remaining").innerText()).trim(), "4");
  assert.deepEqual((await dlg.locator(".mini span").allInnerTexts()).map((s) => s.trim()), ["29", "30", "31", "32"]);
  assert.equal(await teacher.evaluate(() => document.activeElement?.textContent?.trim()), "รอก่อน", "โฟกัสเริ่มที่ปุ่มปลอดภัย");
  await shot(teacher, "teacher-02-control-4");
  await dlg.locator('button:has-text("รอก่อน")').click();
  await dlg.waitFor({ state: "detached" });
  assert.equal((await theRoom()).closing ?? null, null, "รอก่อน ต้องไม่เริ่มนับถอยหลัง");
  await tid(teacher, "cta").click();
  await dlg.waitFor();
  await teacher.keyboard.press("Escape");
  await dlg.waitFor({ state: "detached" });
  assert.equal((await theRoom()).closing ?? null, null);
});
let countdownStartedAt = 0;
await step("ยืนยันปิดด่าน → นับถอยหลัง 30 วินาที (ไม่มีปุ่มยกเลิก ปุ่มหลักปิดใช้งาน) และตัวเลขลดลงจริง", async () => {
  await tid(teacher, "cta").click();
  await teacher.locator('[role="alertdialog"] [data-testid="close-confirm"]').click();
  await tid(teacher, "countdown").waitFor();
  countdownStartedAt = Date.now();
  const first = Number((await tid(teacher, "countdown-seconds").innerText()).trim());
  assert.ok(first >= 27 && first <= 30, `วินาทีแรก ${first}`);
  const r = await theRoom();
  assert.ok(r.closing && r.closing.mission === 1, "ห้องต้องอยู่ในสถานะ closing ของด่าน 1");
  assert.equal(r.closing.endsAtMs - Date.now() > 25000, true);
  const t = await body(teacher);
  assert.ok(t.includes("วินาทีก่อนปิดด่าน 1") && t.includes("กำลังปิดด่าน") && t.includes("ยังทำอยู่ จะบันทึกเป็น ไม่เสร็จ"));
  assert.ok(!t.includes("ยกเลิก"), "ห้ามมีปุ่ม/ข้อความยกเลิกระหว่างนับถอยหลัง");
  assert.equal(await teacher.locator("button", { hasText: /ยกเลิก|ยกเลิกการปิด/ }).count(), 0);
  const cta = tid(teacher, "cta");
  assert.equal((await cta.innerText()).trim(), "กำลังนับถอยหลัง");
  assert.equal(await cta.isDisabled(), true);
  assert.equal((await teacher.locator(".strip .sc.now .pill").innerText()).trim(), "กำลังปิด");
  await msg(3200);
  const later = Number((await tid(teacher, "countdown-seconds").innerText()).trim());
  assert.ok(later <= first - 2 && later >= first - 5, `วินาทีต้องลดลง ${first} → ${later}`);
  await noHScroll(teacher, "countdown");
  await shot(teacher, "teacher-02-control-5");
});
await step("รีเฟรชระหว่างนับถอยหลัง → นับต่อจากเวลาจริงของห้อง (ไม่เริ่มใหม่ ไม่ย้อนเวลา)", async () => {
  const before = Number((await tid(teacher, "countdown-seconds").innerText()).trim());
  await teacher.reload();
  await tid(teacher, "countdown").waitFor();
  const after = Number((await tid(teacher, "countdown-seconds").innerText()).trim());
  assert.ok(after <= before, `หลังรีเฟรชต้องไม่ย้อนเวลา ${before} → ${after}`);
});
await step("ครบ 30 วินาที → หน้าเรียก finalizeClosing เอง → 'ด่าน 1 ปิดแล้ว' (นับถอยหลังจริง ไม่ใช่ closeNow)", async () => {
  await teacher.waitForSelector('h2:has-text("ด่าน 1 ปิดแล้ว")', { timeout: 45000 });
  const elapsed = Date.now() - countdownStartedAt;
  assert.ok(elapsed >= 22000, `ปิดเร็วเกินไป ${elapsed} ms`);
  const r = await theRoom();
  assert.equal(r.closing ?? null, null);
  assert.deepEqual(r.closedMissions, [1]);
  console.log(`      (ปิดด่านหลัง ${Math.round(elapsed / 1000)} วินาทีนับจากกดยืนยัน)`);
});
await step("ด่านปิดแล้ว: ส่งผล 8 / ไม่เสร็จ 4 · ปุ่มหลัก 'เปิดด่าน 2' · เลขที่ 29-32 ติดธง ไม่เสร็จ · ข้อความตามแบบ", async () => {
  const t = await body(teacher);
  for (const s of ["เฉลยเปิดบนมือถือแล้ว", "ส่งผลแล้ว", "ไม่เสร็จ", "แสดงแท่นรางวัลด่าน 1 บนจอโปรเจกเตอร์", "ด่าน 2: NaCl 0.40 mol/L 100 mL จากผลึก ผู้เล่นเริ่มเมื่อครูกดเปิด"]) assert.ok(t.includes(s), `ไม่พบ "${s}"`);
  assert.equal((await tid(teacher, "cta").innerText()).trim(), "เปิดด่าน 2");
  assert.equal(await teacher.locator('[data-testid="chips"] .nchip.skip').count(), 4);
  assert.deepEqual(await teacher.locator('[data-testid="chips"] .nchip.skip b').allInnerTexts(), ["29", "30", "31", "32"]);
  assert.equal((await teacher.locator(".strip .sc.now").count()), 0);
  await shot(teacher, "teacher-02-control-6");
});
await step("แท่นรางวัลด่าน 1: กดแล้วห้องมี projector = podium ด่าน 1; กดอีกครั้งกลับ auto", async () => {
  await tid(teacher, "podium-btn").click();
  await teacher.waitForFunction(() => /กลับไปจอปกติบนโปรเจกเตอร์/.test(document.querySelector('[data-testid="podium-btn"]')?.textContent ?? ""));
  let r = await theRoom();
  assert.equal(r.projector?.mode, "podium");
  assert.equal(r.projector?.scope, 1);
  assert.ok(typeof r.projector?.startedAtMs === "number");
  await tid(teacher, "podium-btn").click();
  await teacher.waitForFunction(() => /แสดงแท่นรางวัลด่าน 1/.test(document.querySelector('[data-testid="podium-btn"]')?.textContent ?? ""));
  r = await theRoom();
  assert.equal(r.projector?.mode, "auto");
});
await step("ปลดล็อกเลขที่: เครื่องอื่นจองเลขที่ 22 → คลิกเลขที่ 22 → หน้าต่างยืนยัน → ยกเลิกไม่เปลี่ยน → ยืนยันแล้วปลดล็อก (คะแนนเดิมอยู่)", async () => {
  await devFresh();
  await setDevNum(22);
  await dev.page.click('[data-testid="dev-take"]');
  await dev.page.waitForSelector("text=ทำแล้ว: จองเลขที่ 22 ด้วยเครื่องอื่น");
  assert.equal((await player(room.id, 22)).token, "other-device-22");
  const attemptsBefore = Object.values((await db()).attempts || {}).filter((a) => a.player?.studentNumber === 22 || a.studentNumber === 22).length;
  await teacher.click('[data-testid="chips"] button[data-n="22"]');
  const dlg = teacher.locator('[role="dialog"]');
  await dlg.waitFor();
  const t = await dlg.innerText();
  for (const s of ["ปลดล็อกเลขที่ 22", "ใช้เมื่อเจ้าของเลขที่ 22 เปลี่ยนเครื่อง หลังปลดล็อก เครื่องใหม่เข้าห้องด้วยเลขที่ 22 ได้", "คะแนนและผลเดิมของเลขที่ 22 ยังอยู่ครบ", "เครื่องเดิมที่ใช้เลขที่ 22 อยู่จะหลุดจากห้อง", "ไม่ต้องรอ ทำได้ระหว่างด่านกำลังเล่น", "ยกเลิก"]) assert.ok(t.includes(s), `ไม่พบ "${s}"`);
  await shot(teacher, "teacher-02-control-7");
  await dlg.locator('button:has-text("ยกเลิก")').click();
  await dlg.waitFor({ state: "detached" });
  assert.equal((await player(room.id, 22)).token, "other-device-22", "ยกเลิกต้องไม่ปลดล็อก");
  await teacher.click('[data-testid="chips"] button[data-n="22"]');
  await dlg.waitFor();
  await dlg.locator('[data-testid="unlock-confirm"]').click();
  await dlg.waitFor({ state: "detached" });
  await teacher.waitForSelector('.pill.ok[role="status"]:has-text("ปลดล็อกเลขที่ 22 แล้ว")');
  assert.equal((await player(room.id, 22)).token, "", "ต้องปลดล็อกจริง");
  await teacher.waitForSelector('[data-testid="chips"] button[data-n="22"].unl');
  const attemptsAfter = Object.values((await db()).attempts || {}).filter((a) => a.player?.studentNumber === 22 || a.studentNumber === 22).length;
  assert.equal(attemptsAfter, attemptsBefore, "คะแนนเดิมต้องอยู่ครบ");
});

await step("ด่าน 2: เปิด → บอทส่งผลครบ → ปิดด่าน (ยืนยัน 0 คน) → เร่งด้วย closeNow ของ /dev → หน้าตามทัน", async () => {
  await tid(teacher, "cta").click();
  await teacher.waitForSelector('h2:has-text("ด่าน 2 เตรียม NaCl")');
  await devFresh();
  await dev.botsFinish(2);
  await teacher.waitForFunction(() => document.querySelector('[data-testid="remaining-n"]')?.textContent === "0", null, { timeout: 15000 });
  await tid(teacher, "cta").click();
  const dlg = teacher.locator('[role="alertdialog"]');
  await dlg.waitFor();
  assert.equal((await tid(teacher, "confirm-remaining").innerText()).trim(), "0");
  assert.ok((await dlg.innerText()).includes("ทุกคนที่เข้าห้องทันด่านนี้ส่งผลแล้ว"));
  await dlg.locator('[data-testid="close-confirm"]').click();
  await tid(teacher, "countdown").waitFor();
  await devFresh();
  await dev.closeNow();
  await teacher.waitForSelector('h2:has-text("ด่าน 2 ปิดแล้ว")', { timeout: 15000 });
});
await step("ด่าน 3-4: เปิด → บอทส่งผล → closeNow → เปิดสอบหลังเรียน (ข้อความตามแบบ)", async () => {
  for (const m of [3, 4]) {
    await tid(teacher, "cta").click();
    await teacher.waitForSelector(`h2:has-text("ด่าน ${m} ")`);
    await devFresh();
    await dev.botsFinish(m);
    await dev.closeNow();
    await teacher.waitForSelector(`h2:has-text("ด่าน ${m} ปิดแล้ว")`, { timeout: 15000 });
  }
  assert.equal((await tid(teacher, "cta").innerText()).trim(), "เปิดสอบหลังเรียน");
  assert.ok((await body(teacher)).includes("นักเรียนเห็นข้อสอบทันที มีเวลา 10 นาที ไม่เฉลยหลังสอบ"));
  await tid(teacher, "cta").click();
  await teacher.waitForSelector('h2:has-text("สอบหลังเรียน")');
  assert.equal((await tid(teacher, "cta").innerText()).trim(), "ปิดสอบ และจบเกม");
  await devFresh();
  await dev.botsExam();
  await teacher.waitForFunction(() => document.querySelector('[data-testid="remaining-n"]')?.textContent === "0", null, { timeout: 15000 });
});
await step("จบเกม: ปิดสอบ → 'จบเกมแล้ว' ส่งสอบหลังเรียน/ทำครบ 4 ด่าน · ปุ่มแท่นรางวัลอันดับรวม · ดูผลวิจัย · Export Excel", async () => {
  await tid(teacher, "cta").click();
  await teacher.waitForSelector('h2:has-text("จบเกมแล้ว")');
  const t = await body(teacher);
  for (const s of ["ปิดสอบหลังเรียนแล้ว", "ส่งสอบหลังเรียน", "ทำครบ 4 ด่าน", "แสดงแท่นรางวัลอันดับรวม 4 ด่าน บนจอโปรเจกเตอร์", "ดูผลวิจัย", "Export Excel"]) assert.ok(t.includes(s), `ไม่พบ "${s}"`);
  assert.equal(await teacher.locator(".strip .pill:has-text('ปิดแล้ว')").count(), 6);
  await noHScroll(teacher, "finished");
  await shot(teacher, "teacher-02-control-9");
  await tid(teacher, "cta").click();
  await teacher.waitForFunction(() => /กลับไปจอปกติ/.test(document.querySelector('[data-testid="cta"]')?.textContent ?? ""));
  const r = await theRoom();
  assert.equal(r.projector?.mode, "podium");
  assert.equal(r.projector?.scope, "overall");
  await tid(teacher, "cta").click();
  await teacher.waitForFunction(() => /แสดงแท่นรางวัลอันดับรวม/.test(document.querySelector('[data-testid="cta"]')?.textContent ?? ""));
  assert.equal((await theRoom()).projector?.mode, "auto");
  const [download] = await Promise.all([teacher.waitForEvent("download", { timeout: 15000 }), teacher.click('button:has-text("Export Excel") >> nth=0')]);
  assert.match(download.suggestedFilename(), /^chemcraft-.*\.xlsx$/);
});
await step("ขาดการเชื่อมต่อ: แถบแดง ปุ่มควบคุมและเลขที่ปิดใช้งานทั้งหมด → ต่อกลับแล้วใช้ได้", async () => {
  await ctx.setOffline(true);
  await teacher.waitForSelector('[data-testid="offline-banner"]', { timeout: 15000 });
  assert.ok((await body(teacher)).includes("ขาดการเชื่อมต่อ เครื่องของครูกำลังต่อใหม่เอง ปุ่มควบคุมใช้ไม่ได้ชั่วคราว ตัวเลขอาจไม่เป็นปัจจุบัน"));
  assert.equal(await tid(teacher, "cta").isDisabled(), true);
  assert.equal(await tid(teacher, "delete-open").isDisabled(), true);
  assert.equal(await teacher.locator('[data-testid="chips"] .nchip:not([disabled])').count(), 0);
  await shot(teacher, "teacher-02-control-10");
  await ctx.setOffline(false);
  await teacher.waitForSelector('[data-testid="offline-banner"]', { state: "detached", timeout: 20000 });
  assert.equal(await tid(teacher, "cta").isDisabled(), false);
});
await step("ลบห้อง 3 ชั้น: ปุ่มลบ → หน้าต่างบอกสิ่งที่จะหาย → พิมพ์ชื่อห้องให้ตรงจึงกดลบได้ (พิมพ์ผิดยังกดไม่ได้)", async () => {
  await tid(teacher, "delete-open").click();
  const dlg = teacher.locator('[role="alertdialog"]');
  await dlg.waitFor();
  const t = await dlg.innerText();
  for (const s of ["ลบห้องเกม ม.4/2 ถาวร", "ข้อมูลทั้งหมดของห้องนี้จะหายและกู้คืนไม่ได้", "ผู้เล่น 12 คน ผลทุกครั้งที่ทำ 4 ด่าน คะแนนสอบก่อน/หลัง", "จอโปรเจกเตอร์และมือถือของนักเรียนจะออกจากห้อง", "Export Excel ก่อนลบ", "พิมพ์ชื่อห้อง ม.4/2 เพื่อยืนยัน", "ยกเลิก"]) assert.ok(t.includes(s), `ไม่พบ "${s}"`);
  const del = tid(teacher, "delete-confirm");
  assert.equal(await del.isDisabled(), true);
  await shot(teacher, "teacher-02-control-8");
  await tid(teacher, "delete-name").fill("ม.4/");
  assert.equal(await del.isDisabled(), true, "พิมพ์ไม่ครบต้องยังกดไม่ได้");
  await tid(teacher, "delete-name").fill("ม.4/3");
  assert.equal(await del.isDisabled(), true, "พิมพ์ผิดต้องยังกดไม่ได้");
  await tid(teacher, "delete-name").fill("ม.4/2");
  assert.equal(await del.isDisabled(), false);
  await shot(teacher, "teacher-02-control-8b");
  await teacher.keyboard.press("Escape");
  await dlg.waitFor({ state: "detached" });
  assert.equal(Object.keys((await db()).rooms).length, 1, "ยกเลิกต้องไม่ลบ");
  await tid(teacher, "delete-open").click();
  await dlg.waitFor();
  assert.equal(await tid(teacher, "delete-confirm").isDisabled(), true, "เปิดใหม่ต้องเริ่มจากยังไม่ได้พิมพ์");
  await tid(teacher, "delete-name").fill("ม.4/2");
  await tid(teacher, "delete-confirm").click();
  await teacher.waitForURL(/\/teacher$/, { timeout: 15000 });
  await teacher.waitForSelector("h1:has-text('สร้างห้องเกม')");
  assert.equal(Object.keys((await db()).rooms || {}).length, 0, "ห้องต้องถูกลบ");
  assert.equal(await teacher.locator('[data-testid="room-list"]').count(), 0);
  assert.equal(Object.values((await db()).players || {}).filter((p) => p.roomId === room.id).length, 0, "ผู้เล่นของห้องต้องถูกลบ");
});
await step("ห้องที่ไม่มี/ไม่ระบุห้อง: ข้อความชัดเจน พร้อมทางกลับหน้าเลือกห้อง", async () => {
  await teacher.goto(`${BASE}/teacher/control?room=${room.id}`);
  await teacher.waitForSelector('h2:has-text("ไม่พบห้องเกมนี้")', { timeout: 15000 });
  assert.ok(await teacher.locator('a[href="/teacher"]:visible').count());
  await teacher.goto(`${BASE}/teacher/control`);
  await teacher.waitForSelector('h2:has-text("ไม่ได้ระบุห้องเกม")', { timeout: 15000 });
});
let room2;
await step("คุกกี้ครูหมดอายุกลางคัน: กดปุ่มหลักแล้วถูกพากลับหน้าใส่รหัส และคำสั่งไม่แตะข้อมูลห้อง", async () => {
  await teacher.goto(`${BASE}/teacher`);
  await teacher.waitForSelector("h1:has-text('สร้างห้องเกม')");
  await teacher.fill("#classroom-name", "ม.5/1");
  await teacher.click('button:has-text("สร้างห้องเกม")');
  await teacher.waitForSelector('[data-testid="created"]');
  await teacher.click('a:has-text("ไปแผงควบคุม")');
  await teacher.waitForSelector('[data-testid="cta"]');
  room2 = await theRoom();
  assert.equal(room2.phase, "lobby");
  await ctx.clearCookies();
  await tid(teacher, "cta").click();
  await teacher.waitForURL(/\/teacher$/, { timeout: 15000 });
  await teacher.waitForSelector("#teacher-code");
  assert.equal((await theRoom()).phase, "lobby", "คำสั่งที่ไม่มีคุกกี้ต้องไม่เปลี่ยนห้อง");
});
await step("ออกจากระบบ: ล้างคุกกี้ → เข้าแผงควบคุมไม่ได้อีก", async () => {
  await teacher.fill("#teacher-code", CODE);
  await teacher.click('button:has-text("เข้าสู่ระบบ")');
  await teacher.waitForSelector('[data-testid="room-list"]');
  await teacher.click('a:has-text("เปิดต่อ")');
  await teacher.waitForSelector('[data-testid="cta"]');
  await teacher.click('button[aria-label="ออกจากระบบ"]');
  await teacher.waitForURL(/\/teacher$/, { timeout: 15000 });
  await teacher.waitForSelector("#teacher-code");
  assert.equal(await sessionAuthed(), false);
  const r = await ctx.request.post(`${BASE}/api/teacher/op`, { data: { op: "listRooms", args: [] } });
  assert.equal(r.status(), 401);
  await teacher.goto(`${BASE}/teacher/control?room=${room2.id}`);
  await teacher.waitForURL(/\/teacher$/, { timeout: 15000 });
});

await step("ไม่มีข้อผิดพลาด JS/hydration ในคอนโซลตลอดการเดิน", async () => {
  assert.deepEqual(pageProblems, []);
});

await browser.close();
if (failures()) {
  console.log(`\nไม่ผ่าน ${failures()} ข้อ`);
  process.exit(1);
}
console.log("\nผ่านทั้งหมด");
