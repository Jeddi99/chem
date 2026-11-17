// สร้าง src/core/test-items.data.ts จาก ../docs/TEST-ITEMS.md (ใช้ครั้งเดียวตอนนำข้อมูลเข้า ไม่ได้รันตอน build)
// วิธีใช้: node scripts/gen-test-items.mjs   (อ่านไฟล์นอกโฟลเดอร์ app แบบอ่านอย่างเดียว)
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "../../docs/TEST-ITEMS.md");
const out = path.resolve(here, "../src/core/test-items.data.ts");
const md = readFileSync(src, "utf8");
const sha = createHash("sha256").update(md).digest("hex");

const examBlock = md.split("## ข้อสอบ")[1].split("## เฉลยและเหตุผล")[0];
const answerBlock = md.split("## เฉลยและเหตุผล")[1].split("## สิ่งที่เจ้าของต้องตัดสิน")[0];

const letters = ["ก", "ข", "ค", "ง"];
const area = (n) => ([1, 2, 10].includes(n) ? "equipment" : [3, 4, 5, 6].includes(n) ? "calculation" : "principle");
const objective = (n) => ([2, 3, 4, 5, 8, 9].includes(n) ? "pure-solution" : "dilution");

const items = [];
const lines = examBlock.split("\n");
for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(/^\*\*(\d+)\.\*\*\s+(.+)$/);
  if (!m) continue;
  const id = Number(m[1]);
  const options = [];
  for (let k = 0; k < 4; k++) {
    const om = lines[i + 1 + k].match(new RegExp(`^- ${letters[k]}\\.\\s+(.+)$`));
    if (!om) throw new Error(`ข้อ ${id}: ไม่พบตัวเลือก ${letters[k]}`);
    options.push(om[1].trim());
  }
  items.push({ id, stem: m[2].trim(), options });
}

const key = new Map();
for (const line of answerBlock.split("\n")) {
  const m = line.match(/^\|\s*(\d+)\s*\|\s*([กขคง])\s*\|\s*(.+?)\s*\|\s*$/);
  if (m) key.set(Number(m[1]), { letter: m[2], rationale: m[3] });
}
if (items.length !== 10 || key.size !== 10) throw new Error(`คาดว่ามี 10 ข้อ แต่พบ ${items.length} ข้อ เฉลย ${key.size}`);

const body = items
  .map((it) => {
    const k = key.get(it.id);
    return `  {
    id: ${it.id},
    area: ${JSON.stringify(area(it.id))},
    objective: ${JSON.stringify(objective(it.id))},
    stem: ${JSON.stringify(it.stem)},
    options: [
${it.options.map((o) => `      ${JSON.stringify(o)},`).join("\n")}
    ],
    correctIndex: ${letters.indexOf(k.letter)}, // ${k.letter}
    rationale: ${JSON.stringify(k.rationale)},
  }`;
  })
  .join(",\n");

const ts = `/**
 * ข้อสอบก่อน-หลังเรียน 10 ข้อ (ปรนัย 4 ตัวเลือก ข้อละ 1 คะแนน)
 * สร้างจาก docs/TEST-ITEMS.md (sha256 ${sha.slice(0, 16)}...) ด้วย scripts/gen-test-items.mjs — ห้ามแก้ด้วยมือ
 * ตัวเลือกเรียงตามลำดับเดิมในเอกสาร (ก ข ค ง = index 0-3) ตัวสลับลำดับอยู่ใน exam.ts
 * สถานะเนื้อหา: เจ้าของอนุมัติให้ใช้ตามร่าง แต่ยังไม่ผ่านการตรวจความตรงโดยผู้เชี่ยวชาญ (ดู docs/TEST-ITEMS.md บรรทัดสถานะ)
 * หมายเหตุ: rationale อ้างตัวเลือกด้วยอักษร ก-ง ตามลำดับเดิม — ถ้าแสดงหลังสลับลำดับ ให้แสดงข้อความตัวเลือกแทนอักษร
 */

export type TestItemArea = "equipment" | "calculation" | "principle";
export type TestItemObjective = "pure-solution" | "dilution";

export interface TestItem {
  /** เลขข้อเดิมในเอกสาร 1-10 */
  id: number;
  /** ด้านของข้อสอบ: การเลือกอุปกรณ์ / การคำนวณ / หลักการและขั้นตอนปฏิบัติ */
  area: TestItemArea;
  /** จุดประสงค์การเรียนรู้: เตรียมจากสารบริสุทธิ์ / เจือจาง */
  objective: TestItemObjective;
  stem: string;
  /** ตัวเลือกตามลำดับเดิม ก ข ค ง */
  options: readonly [string, string, string, string];
  /** index ของตัวเลือกที่ถูก (0 = ก, 1 = ข, 2 = ค, 3 = ง) */
  correctIndex: 0 | 1 | 2 | 3;
  rationale: string;
}

export const TEST_ITEMS: readonly TestItem[] = [
${body},
];
`;
writeFileSync(out, ts);
console.log(`เขียน ${out} (${items.length} ข้อ) sha256(TEST-ITEMS.md)=${sha}`);

// ───────── ฉบับสาธารณะ: โจทย์ + ตัวเลือกเท่านั้น (ไม่มีเฉลย ไม่มีเหตุผล) — ไฟล์เดียวที่โค้ดฝั่งนักเรียนนำเข้าได้ (Dev 8) ─────────
// ไฟล์เต็มด้านบน (test-items.data.ts) ถือเป็นเนื้อหาลับ: นำเข้าได้เฉพาะโค้ดฝั่งเซิร์ฟเวอร์/mock ผ่าน src/core/exam-key.ts
const outPublic = path.resolve(here, "../src/core/test-items.public.ts");
const pubBody = items
  .map(
    (it) => `  {
    id: ${it.id},
    area: ${JSON.stringify(area(it.id))},
    objective: ${JSON.stringify(objective(it.id))},
    stem: ${JSON.stringify(it.stem)},
    options: [
${it.options.map((o) => `      ${JSON.stringify(o)},`).join("\n")}
    ],
  }`,
  )
  .join(",\n");
const tsPublic = `/**
 * ข้อสอบก่อน-หลังเรียน ฉบับสาธารณะ — โจทย์และตัวเลือกเท่านั้น (ไม่มีเฉลย ไม่มีเหตุผล)
 * สร้างจาก docs/TEST-ITEMS.md (sha256 ${sha.slice(0, 16)}...) ด้วย scripts/gen-test-items.mjs พร้อมกับ test-items.data.ts — ห้ามแก้ด้วยมือ
 * ไฟล์นี้ปลอดภัยที่จะอยู่ในบันเดิลฝั่งนักเรียน; เฉลยอยู่ที่ test-items.data.ts (เซิร์ฟเวอร์/mock เท่านั้น ดู exam-key.ts)
 */

export type TestItemArea = "equipment" | "calculation" | "principle";
export type TestItemObjective = "pure-solution" | "dilution";

export interface PublicTestItem {
  /** เลขข้อเดิมในเอกสาร 1-10 */
  id: number;
  area: TestItemArea;
  objective: TestItemObjective;
  stem: string;
  /** ตัวเลือกตามลำดับเดิม ก ข ค ง */
  options: readonly [string, string, string, string];
}

export const PUBLIC_TEST_ITEMS: readonly PublicTestItem[] = [
${pubBody},
];
`;
writeFileSync(outPublic, tsPublic);
console.log(`เขียน ${outPublic} (${items.length} ข้อ ไม่มีเฉลย)`);
