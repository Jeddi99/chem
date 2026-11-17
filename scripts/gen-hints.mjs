// สร้าง src/core/hints.data.ts จาก ../docs/HINTS.md (ข้อความคำใบ้ 33 ข้อ × 3 ระดับ — แหล่งเดียวของข้อความ)
// วิธีใช้:  node scripts/gen-hints.mjs            เขียนไฟล์ (อ่าน docs/HINTS.md แบบอ่านอย่างเดียว)
//           node scripts/gen-hints.mjs --check    ไม่เขียน ตรวจว่าไฟล์ที่มีอยู่ตรงกับ docs/HINTS.md ปัจจุบัน (exit 1 ถ้าไม่ตรง)
// เจ้าของแก้ docs/HINTS.md แล้วรันสคริปต์นี้ใหม่ ไม่ต้องแก้โค้ดหน้าจอ
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "../../docs/HINTS.md");
const out = path.resolve(here, "../src/core/hints.data.ts");
const check = process.argv.includes("--check");

/**
 * รหัสแรกของป้ายแถวใน HINTS.md → id ข้อให้คะแนน (แถวใน src/core/scoring-config.ts SCORE_TABLE)
 * ป้าย "E-BEAKER / E-VESSEL (อุปกรณ์)" ของด่าน 3 ใช้รหัสแรก E-BEAKER — ข้อให้คะแนนเดียว (s3.equipment)
 */
const ROW_BY_FIRST_CODE = {
  1: { "E-BEAKER": "s1.instrument", "C-REASON": "s1.reason", "P-READ": "s1.read" },
  2: {
    "C-FACTOR": "s2.factors",
    "C-ANSWER": "s2.answer",
    "E-VESSEL": "s2.vessel",
    "P-WEIGH": "s2.weigh",
    "P-DISSOLVE": "s2.dissolve",
    "P-FUNNEL": "s2.funnel",
    "P-RINSE-B": "s2.rinseBeaker",
    "P-RINSE-R": "s2.rinseRod",
    "P-SWIRL": "s2.swirl",
    "P-ONESHOT": "s2.oneShot",
    "P-UNDER": "s2.meniscus",
  },
  3: {
    "C-MOL": "s3.moles",
    "C-FACTOR": "s3.factor",
    "C-ANSWER": "s3.answer",
    "E-BEAKER": "s3.equipment",
    "P-PIPETTE": "s3.pipette",
    "P-TRANSFER": "s3.transfer",
    "P-SWIRL": "s3.swirl",
    "P-ONESHOT": "s3.oneShot",
    "P-UNDER": "s3.meniscus",
  },
  4: {
    "E-NO75": "s4.vessel",
    "C-MOL": "s4.moles",
    "C-ANSWER": "s4.answer",
    "E-BEAKER": "s4.pipetteChoice",
    "P-NOSPLIT": "s4.split",
    "P-PIPETTE": "s4.pipette",
    "P-TRANSFER": "s4.transfer",
    "P-SWIRL": "s4.swirl",
    "P-ONESHOT": "s4.oneShot",
    "P-UNDER": "s4.meniscus",
  },
};
const EXPECTED_ROWS = { 1: 3, 2: 11, 3: 9, 4: 10 };
const SAME_AS_MISSION_3 = "ใช้ข้อความเดียวกับด่าน 3";
const CODE = /[CEP]-[A-Z0-9]+(?:-[A-Z])?/g;

if (!existsSync(src)) {
  if (check) {
    console.log(`ข้าม: ไม่พบ ${src} (ตรวจได้เมื่อมีโฟลเดอร์ docs ข้าง app)`);
    process.exit(0);
  }
  throw new Error(`ไม่พบ ${src}`);
}
const md = readFileSync(src, "utf8");
const sha = createHash("sha256").update(md).digest("hex");

// ── แยกตารางต่อด่าน ──
const rowsByMission = { 1: [], 2: [], 3: [], 4: [] };
let cur = null;
for (const line of md.split("\n")) {
  const h = line.match(/^##\s+ด่าน\s+(\d)/);
  if (h) {
    cur = Number(h[1]);
    continue;
  }
  if (line.startsWith("## ")) {
    cur = null;
    continue;
  }
  if (!cur || !line.startsWith("|") || line.startsWith("|---") || line.startsWith("| รหัสข้อ")) continue;
  const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  if (cells.length !== 4) throw new Error(`ด่าน ${cur}: แถวมี ${cells.length} ช่อง (ต้อง 4): ${line.slice(0, 60)}`);
  rowsByMission[cur].push({ label: cells[0], codes: cells[0].match(CODE) ?? [], texts: cells.slice(1) });
}
if (!rowsByMission[1].length) throw new Error("ไม่พบตารางด่าน 1 ใน HINTS.md");

// ── ด่าน 4: แถว "ใช้ข้อความเดียวกับด่าน 3" → คัดจากด่าน 3 ตามรหัส ──
const resolved = { 1: [], 2: [], 3: [], 4: [] };
for (const m of [1, 2, 3, 4]) {
  for (const row of rowsByMission[m]) {
    if (row.texts.every((t) => t === SAME_AS_MISSION_3)) {
      if (m !== 4) throw new Error(`ด่าน ${m}: "${SAME_AS_MISSION_3}" ใช้ได้เฉพาะด่าน 4`);
      for (const code of row.codes) {
        const from = rowsByMission[3].find((r) => r.codes[0] === code);
        if (!from) throw new Error(`ด่าน 4: ไม่พบรหัส ${code} ในด่าน 3`);
        resolved[4].push({ firstCode: code, texts: from.texts });
      }
    } else {
      if (row.texts.some((t) => t === "" || t === SAME_AS_MISSION_3)) throw new Error(`ด่าน ${m} ${row.label}: ข้อความระดับไม่ครบ`);
      if (!row.codes.length) throw new Error(`ด่าน ${m}: แถว "${row.label}" ไม่มีรหัสข้อ`);
      resolved[m].push({ firstCode: row.codes[0], texts: row.texts });
    }
  }
}

// ── จับคู่ id ข้อให้คะแนน และตรวจจำนวน ──
const entries = [];
const seen = new Set();
for (const m of [1, 2, 3, 4]) {
  if (resolved[m].length !== EXPECTED_ROWS[m]) throw new Error(`ด่าน ${m}: คาด ${EXPECTED_ROWS[m]} ข้อ พบ ${resolved[m].length}`);
  for (const r of resolved[m]) {
    const rowId = ROW_BY_FIRST_CODE[m][r.firstCode];
    if (!rowId) throw new Error(`ด่าน ${m}: รหัส ${r.firstCode} ไม่มีใน ROW_BY_FIRST_CODE`);
    if (seen.has(rowId)) throw new Error(`id ซ้ำ ${rowId}`);
    seen.add(rowId);
    entries.push({ mission: m, rowId, texts: r.texts });
  }
}
if (entries.length !== 33) throw new Error(`คาด 33 ข้อ พบ ${entries.length}`);

const body = entries
  .map((e, i) => {
    const head = i === 0 || entries[i - 1].mission !== e.mission ? `  // ด่าน ${e.mission}\n` : "";
    return `${head}  ${JSON.stringify(e.rowId)}: [\n${e.texts.map((t) => `    ${JSON.stringify(t)},`).join("\n")}\n  ],`;
  })
  .join("\n");

const ts = `/**
 * ข้อความคำใบ้ 33 ข้อ × 3 ระดับ (ระดับ 1 ทวนหลักการ · 2 ชี้ส่วนที่ควรดู · 3 บอกเกือบครบ)
 * สร้างจาก docs/HINTS.md (sha256 ${sha.slice(0, 16)}...) ด้วย scripts/gen-hints.mjs — ห้ามแก้ด้วยมือ
 * สถานะเนื้อหา: ร่าง v1 เจ้าของยังไม่ได้ตรวจ ห้ามใช้กับนักเรียนจริงก่อนเจ้าของตรวจ (handoffs/OWNER_UX_R3_APPROVAL.md)
 * คีย์ = id แถวใน SCORE_TABLE (src/core/scoring-config.ts) ข้อของด่าน 4 ที่ HINTS.md เขียนว่า "ใช้ข้อความเดียวกับด่าน 3" ถูกคัดข้อความมาตรง ๆ
 * ห้าม import ไฟล์นี้จาก component — ขอข้อความผ่าน method ของ GameStore เท่านั้น (ย้ายไปเซิร์ฟเวอร์ภายหลังได้โดยไม่แก้หน้าจอ)
 * ไม่ถูก export ผ่าน src/core/index.ts โดยตั้งใจ (ไม่ให้ทุกหน้าที่นำเข้า @/core พ่วงข้อความคำใบ้)
 */

export const HINTS_SOURCE = {
  file: "docs/HINTS.md",
  sha256: ${JSON.stringify(sha)},
} as const;

export const HINT_TEXTS: Readonly<Record<string, readonly [string, string, string]>> = {
${body}
};
`;

if (check) {
  const have = existsSync(out) ? readFileSync(out, "utf8") : "";
  if (have !== ts) {
    console.error("src/core/hints.data.ts ไม่ตรงกับ docs/HINTS.md ปัจจุบัน — รัน: node scripts/gen-hints.mjs");
    process.exit(1);
  }
  console.log(`ตรง: ${entries.length} ข้อ × 3 ระดับ (sha256 ${sha.slice(0, 16)}...)`);
} else {
  writeFileSync(out, ts);
  console.log(`เขียน ${path.relative(process.cwd(), out)}: ${entries.length} ข้อ × 3 ระดับ (sha256 ${sha.slice(0, 16)}...)`);
}
