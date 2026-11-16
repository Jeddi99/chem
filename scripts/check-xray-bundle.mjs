// ตรวจว่า build (.next/static) มี/ไม่มีโค้ด Molecular X-Ray ตามสถานะธง
//   node scripts/check-xray-bundle.mjs off   → ต้องไม่พบข้อความ X-Ray สักตัว (ธงปิด = ตัดโค้ดออกทั้งหมดรวม chunk ที่ lazy-load)
//   node scripts/check-xray-bundle.mjs on    → ต้องพบครบ (ธงเปิด = มีทั้งปุ่มและหน้าต่าง)
// รันหลัง `next build` (ธงปิด: ไม่ตั้ง NEXT_PUBLIC_FEATURE_XRAY · ธงเปิด: NEXT_PUBLIC_FEATURE_XRAY=1)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const mode = process.argv[2];
if (mode !== "on" && mode !== "off") {
  console.error("ใช้: node scripts/check-xray-bundle.mjs on|off");
  process.exit(2);
}

// ข้อความที่มีเฉพาะในโค้ด X-Ray (ปุ่มเปิด + ตัวหน้าต่าง) ไม่มีในส่วนอื่นของแอป
const MARKERS = ["ดูภาพโมเลกุล", "Molecular X-Ray", "xray-entry", "กล่องโตตามปริมาตร"];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (p.endsWith(".js") || p.endsWith(".css") || p.endsWith(".html")) yield p;
  }
}

const root = ".next/static";
const found = Object.fromEntries(MARKERS.map((m) => [m, []]));
let files = 0;
for (const f of walk(root)) {
  files++;
  const text = readFileSync(f, "utf8");
  for (const m of MARKERS) if (text.includes(m)) found[m].push(f);
}
let ok = true;
for (const m of MARKERS) {
  const n = found[m].length;
  const pass = mode === "on" ? n > 0 : n === 0;
  if (!pass) ok = false;
  console.log(`${pass ? "✓" : "✗"} ${JSON.stringify(m)}: พบใน ${n} ไฟล์${n ? " (" + found[m].join(", ") + ")" : ""}`);
}
console.log(`สแกน ${files} ไฟล์ใน ${root} · โหมด ${mode} → ${ok ? "ผ่าน" : "ไม่ผ่าน"}`);
process.exit(ok ? 0 : 1);
