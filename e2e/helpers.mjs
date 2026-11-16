/**
 * ตัวช่วยสำหรับสคริปต์ Playwright ของฝั่งนักเรียน (ใช้ Chrome จริงของเครื่อง channel: 'chrome' ไม่เพิ่ม dependency ใน package.json)
 * ต้องรัน `npm run dev -- -p 3100` ค้างไว้ก่อน (หน้า /dev มีเฉพาะโหมด dev ไม่ถูก build ใน production)
 * ตัวแปรแวดล้อม: BASE_URL (ค่าเริ่มต้น http://localhost:3100), PLAYWRIGHT_DIR (ที่ติดตั้ง playwright), SHOTS_DIR (ถ้าตั้ง = บันทึกภาพหน้าจอตามชื่อภาพในแบบ)
 */
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const PW_DIR = process.env.PLAYWRIGHT_DIR || "/Users/jeddilok/.hermes/hermes-agent/node_modules/playwright";
export const { chromium } = createRequire(import.meta.url)(PW_DIR);
export const BASE = process.env.BASE_URL || "http://localhost:3100";
export const SHOTS_DIR = process.env.SHOTS_DIR || "";

export async function launch() {
  return chromium.launch({ channel: "chrome", headless: true });
}

export async function newContext(browser, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: "th-TH" });
  await ctx.addInitScript(MOCK_HOOK_INIT);
  return ctx;
}

/**
 * ที่เก็บ mock แยกเป็นหนึ่งระเบียนต่อหนึ่งคีย์ (Dev 3 fix 1) — สคริปต์ที่ต้องอ่าน/แทรกข้อมูลตรง ๆ ต้องผ่านตัวอ่าน/เขียนของแอปเอง:
 *   window.__chemcraftMock.mockInternals.readDb() / .writeDb(db)   (เปิดด้วยธง localStorage "chemcraft:expose-mock"=1 ที่ตั้งตรงนี้)
 * ใช้ได้เฉพาะหน้าที่โหลดโมดูล store แล้ว (เช่น /dev, /, /projector, /teacher/*) — ห้าม JSON.parse(localStorage.getItem("chemcraft:mock:v1")) อีก
 */
export const MOCK_HOOK_INIT = () => {
  try {
    localStorage.setItem("chemcraft:expose-mock", "1");
  } catch {}
};

export async function shot(page, name) {
  if (!SHOTS_DIR) return;
  mkdirSync(SHOTS_DIR, { recursive: true });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SHOTS_DIR, `${name}.png`) });
}

/** หน้าครูจำลอง /dev */
export class Dev {
  constructor(page) {
    this.page = page;
  }
  static async open(ctx) {
    const page = await ctx.newPage();
    await page.goto(`${BASE}/dev`);
    await page.waitForSelector('button:has-text("สร้างห้องเกม")');
    return new Dev(page);
  }
  async reset() {
    await this.page.click('button:has-text("ล้างข้อมูลทั้งหมด")');
    await this.page.waitForSelector("text=ยังไม่มีห้องเกม");
  }
  async createRoom(classroom = "ม.4/2") {
    await this.page.fill('input[aria-label="ชื่อห้องเรียน"]', classroom);
    await this.page.click('button:has-text("สร้างห้องเกม")');
    await this.page.waitForSelector('[data-testid="dev-pin"]');
    const pin = (await this.page.locator('[data-testid="dev-pin"]').first().textContent())?.trim();
    assert.match(pin ?? "", /^\d{6}$/);
    return pin;
  }
  phaseText() {
    return this.page.locator('[data-testid="dev-phase"]').first().textContent();
  }
  async next(times = 1) {
    for (let i = 0; i < times; i++) {
      const before = await this.phaseText();
      await this.page.click('[data-testid="dev-next"]');
      await this.page.waitForFunction((b) => document.querySelector('[data-testid="dev-phase"]')?.textContent !== b, before);
    }
  }
  async unlock(n) {
    await this.page.fill('input[aria-label="เลขที่"]', String(n));
    await this.page.click('[data-testid="dev-unlock"]');
    await this.page.waitForSelector("text=ทำแล้ว: ปลดล็อกเลขที่ " + n);
  }
  /** ครูกดปิดด่านปัจจุบัน → นับถอยหลัง 30 วินาที (ไม่มีปุ่มยกเลิก) */
  async startClosing() {
    await this.page.click('[data-testid="dev-close"]');
    await this.page.waitForFunction(() => /นับถอยหลัง 30 วินาที/.test(document.querySelector('[data-testid="dev-msg"]')?.textContent ?? ""));
  }
  /** ปิดด่านปัจจุบันทันที (ใช้ทดสอบเท่านั้น) */
  async closeNow() {
    await this.page.click('[data-testid="dev-close-now"]');
    await this.page.waitForFunction(() => /ปิดด่าน \d ทันที/.test(document.querySelector('[data-testid="dev-msg"]')?.textContent ?? ""));
  }
  async addBots(n) {
    await this.page.fill('input[aria-label="จำนวนผู้เล่นจำลอง"]', String(n));
    await this.page.click('[data-testid="dev-bots"]');
    await this.page.waitForSelector(`text=ทำแล้ว: เพิ่มผู้เล่นจำลอง ${n} คน`);
  }
  /** ผู้เล่นจำลองส่งผลของด่าน m (ให้มีอันดับของด่านนั้น) */
  async botsFinish(m) {
    await this.page.click(`[data-testid="dev-bots-m${m}"]`);
    await this.page.waitForSelector(`text=ทำแล้ว: ผู้เล่นจำลองส่งผลด่าน ${m}`);
  }
  async botsExam() {
    await this.page.click('[data-testid="dev-bots-exam"]');
    await this.page.waitForSelector("text=ทำแล้ว: ผู้เล่นจำลองส่งข้อสอบ");
  }
}

/**
 * ตรวจหน้าจอปัจจุบัน: ไม่ล้นด้านข้าง และเป้าแตะ (ปุ่ม/ช่องกรอก/ตัวเลือก) สูงและกว้างไม่เล็กกว่า 44 px
 * คืนรายการปัญหา (ว่าง = ผ่าน)
 */
export async function layoutProblems(page) {
  return page.evaluate(() => {
    const out = [];
    const vw = window.innerWidth;
    if (document.documentElement.scrollWidth > vw) out.push(`หน้าล้นด้านข้าง: scrollWidth ${document.documentElement.scrollWidth} > ${vw}`);
    for (const sc of document.querySelectorAll(".screen")) if (sc.scrollWidth > sc.clientWidth + 1) out.push(`.screen ล้นด้านข้าง ${sc.scrollWidth} > ${sc.clientWidth}`);
    for (const el of document.querySelectorAll("button, input, a, [role=radio]")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const label = (el.getAttribute("aria-label") || el.textContent || el.id || el.tagName).trim().slice(0, 30);
      if (r.width < 44 || r.height < 44) out.push(`เป้าแตะเล็กกว่า 44px: "${label}" ${Math.round(r.width)}×${Math.round(r.height)}`);
      if (r.right > vw + 1 || r.left < -1) out.push(`องค์ประกอบล้นขอบ: "${label}" left ${Math.round(r.left)} right ${Math.round(r.right)}`);
    }
    return out;
  });
}

let failed = 0;
export async function step(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n      ${String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")}`);
  }
}
export const failures = () => failed;
