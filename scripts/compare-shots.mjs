/**
 * ทำภาพเทียบ "แบบที่อนุมัติ | แอปจริง" วางคู่กัน (ใช้ Chrome จริงผ่าน Playwright ตัวเดียวกับ e2e)
 *   node scripts/compare-shots.mjs <โฟลเดอร์ภาพแอป> <โฟลเดอร์ผลลัพธ์> [ชื่อภาพ ...]
 *   ชื่อภาพ = ชื่อไฟล์ไม่มี .png เช่น 07-between-2 (ไม่ใส่ = ทุกภาพที่มีในโฟลเดอร์แอป)
 * ภาพในแบบอ่านจาก ../design/r2-full/shots/student (ห้ามแก้ไฟล์ในนั้น)
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PW_DIR = process.env.PLAYWRIGHT_DIR || "/Users/jeddilok/.hermes/hermes-agent/node_modules/playwright";
const { chromium } = createRequire(import.meta.url)(PW_DIR);
const here = path.dirname(fileURLToPath(import.meta.url));
const DESIGN = path.resolve(here, "../../design/r2-full/shots/student");
const [appDir, outDir, ...names] = process.argv.slice(2);
if (!appDir || !outDir) {
  console.error("ใช้: node scripts/compare-shots.mjs <โฟลเดอร์ภาพแอป> <โฟลเดอร์ผลลัพธ์> [ชื่อภาพ ...]");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const list = names.length
  ? names
  : readdirSync(appDir)
      .filter((f) => f.endsWith(".png"))
      .map((f) => f.replace(/\.png$/, ""));
const b64 = (f) => `data:image/png;base64,${readFileSync(f).toString("base64")}`;
const browser = await chromium.launch({ channel: "chrome", headless: true });
let n = 0;
for (const name of list) {
  const d = path.join(DESIGN, `${name}.png`);
  const a = path.join(appDir, `${name}.png`);
  if (!existsSync(a)) {
    console.log(`ข้าม ${name}: ไม่มีภาพแอป`);
    continue;
  }
  const page = await browser.newPage({ viewport: { width: 800, height: 900 } });
  const left = existsSync(d) ? `<img src="${b64(d)}">` : `<div class="none">ไม่มีภาพในแบบ</div>`;
  await page.setContent(
    `<style>body{margin:0;background:#fff;font:14px sans-serif}.row{display:inline-flex;gap:16px;padding:12px;align-items:flex-start}figure{margin:0}figcaption{margin:0 0 6px;font-weight:600}img{display:block;max-width:none;border:1px solid #999}.none{width:360px;height:200px;border:1px dashed #999;display:grid;place-items:center}</style><div class="row"><figure><figcaption>${name} — แบบที่อนุมัติ</figcaption>${left}</figure><figure><figcaption>${name} — แอปจริง</figcaption><img src="${b64(a)}"></figure></div>`,
  );
  await page.locator(".row").screenshot({ path: path.join(outDir, `${name}.png`) });
  await page.close();
  n++;
}
await browser.close();
console.log(`สร้างภาพเทียบ ${n} ภาพที่ ${outDir}`);
