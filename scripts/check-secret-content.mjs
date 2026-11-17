#!/usr/bin/env node
/**
 * ตรวจว่า "เนื้อหาลับของเกม" ไม่อยู่ในบันเดิลฝั่ง client ของ build โหมด Supabase (Dev 8 ส่วน A)
 *
 * เนื้อหาลับ = เหตุผลเฉลยข้อสอบ (rationale), ข้อความคำใบ้ทุกระดับ, เฉลยวิธีคิดรายด่าน (answer-docs) และตัวระบุฝั่งเฉลย
 * สตริงที่ค้นดึงอัตโนมัติจากไฟล์ข้อมูลต้นทางด้วย regex ทุกครั้งที่รัน (ไม่ใช่รายการที่พิมพ์มือ) ดังนั้นแก้ข้อมูลแล้วสคริปต์ตามเอง:
 *   src/core/test-items.data.ts  → rationale ทุกข้อ (เกณฑ์ ≥ 3 ข้อ; ตรวจครบทั้ง 10 ข้อ)
 *   src/core/hints.data.ts       → ข้อความคำใบ้ทุกระดับ (เกณฑ์ระดับ 3 ≥ 5 ข้อ; ตรวจครบ 33 ข้อ × 3 ระดับ)
 *   src/core/answer-docs.ts      → ข้อความเฉลยวิธีคิด (สตริงยาว ≥ 24 ตัวอักษร) + ค่า 2.338 / 2.3376 ในบริบทเฉลย
 *   ตัวระบุฝั่งเฉลย: stage2MassG, referenceChain, solutionNoteTh, calcSteps, correctIndex, ACCEPTED_ANSWERS, STAGE1_CORRECT_REASON_ID
 * ไม่นับ: โจทย์ข้อสอบ (stem) และตัวเลือกเหตุผลด่าน 1 — เป็นข้อความที่ต้องแสดงให้นักเรียนอยู่แล้ว ไม่ใช่เฉลย
 *        และสตริงสั้น (< 60 ตัวอักษร) ใน answer-docs.ts ที่ซ้ำตรง ๆ กับไฟล์ฝั่งนักเรียน (ชื่อด่าน/ชื่อขั้นที่แสดงในเกมอยู่แล้ว: core/missions.ts,
 *        score-row-names.ts, scoring-config.ts, test-items.public.ts, content/**, student/**) — สตริงยาว (เนื้อวิธีคิด) ไม่ถูกยกเว้นไม่ว่ากรณีใด
 *
 * ใช้:
 *   node scripts/check-secret-content.mjs            build โหมด Supabase (ENV หลอก) ก่อน แล้วสแกน .next/static + หน้าที่เรนเดอร์ล่วงหน้า
 *   node scripts/check-secret-content.mjs --no-build สแกน .next ที่มีอยู่ (ต้องเป็น build โหมด Supabase)
 *   node scripts/check-secret-content.mjs --dir <โฟลเดอร์> [--dir ...]  สแกนโฟลเดอร์ที่ระบุแทน (ใช้ในเทสต์/ทดลอง)
 * exit code: 0 = สะอาด · 1 = พบเนื้อหาลับ · 2 = ตรวจไม่ได้ (ไม่มีไฟล์ให้สแกน/ดึงสตริงจากไฟล์ข้อมูลได้น้อยกว่าเกณฑ์/build ล้ม)
 *            3 = ตรวจไม่ได้เพราะเป็น build โหมด mock (พบคีย์ localStorage ของ mock store — mock มีเนื้อหาครบใน bundle โดยออกแบบ ใช้ในเครื่องเท่านั้น)
 * ข้อความรายงานบอกชนิด/ไฟล์/บรรทัดและเลขข้อ ไม่พิมพ์ข้อความเฉลยเต็ม (แสดงเฉพาะหัว 12 ตัวอักษร)
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SCRIPT_PATH = fileURLToPath(import.meta.url);
const APP_DIR = path.resolve(path.dirname(SCRIPT_PATH), "..");

/** ค่าขั้นต่ำของเกณฑ์การ์ด (ส่วน A ข้อ 7) — ถ้าดึงจากไฟล์ข้อมูลได้น้อยกว่านี้ ถือว่าตรวจไม่ได้ (exit 2) ไม่ใช่ผ่าน */
export const MIN_RATIONALES = 3;
export const MIN_LEVEL3_HINTS = 5;
/** ธงโหมด mock: คีย์ localStorage ของ mock store (src/store/mock-store.ts MOCK_KEY_PREFIX) */
export const MOCK_MODE_MARKER = "chemcraft:mock:v2";
/** ตัวระบุฝั่งเฉลยที่ต้องไม่อยู่ในบันเดิล (ชื่อ property ของ object คงอยู่หลังย่อโค้ด; ชื่อค่าคงที่อาจถูกย่อชื่อ แต่ตรวจไว้เผื่อ) */
export const SECRET_IDENTIFIERS = ["stage2MassG", "referenceChain", "solutionNoteTh", "calcSteps", "correctIndex", "ACCEPTED_ANSWERS", "STAGE1_CORRECT_REASON_ID"];
/** ค่าคำตอบ 2.338 ในบริบทเฉลย (เป็นข้อความเฉพาะฝั่งเฉลย: answer-docs.ts) */
export const ANSWER_CONTEXT_STRINGS = ["ชั่งได้จริง 2.338", "ยังไม่ปัดคือ 2.3376", "2.3376 g"];

const BINARY_EXT = new Set([".woff", ".woff2", ".ttf", ".otf", ".eot", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico", ".mp4", ".webm", ".mp3", ".wasm", ".zip", ".gz", ".br"]);
const PRERENDERED_EXT = new Set([".html", ".rsc"]);
const MAX_FILE_BYTES = 40 * 1024 * 1024;
const MIN_ANSWER_STRING = 24;
/** สตริงใน answer-docs ที่สั้นกว่านี้และซ้ำกับไฟล์ฝั่งนักเรียนถือเป็นข้อความสาธารณะ (ชื่อด่าน/ชื่อขั้น) */
const SHARED_MAX_LEN = 60;
/** ไฟล์/โฟลเดอร์ฝั่งนักเรียนที่ใช้ตัดสินว่าสตริงสั้นเป็นข้อความสาธารณะ (ไม่รวมเทสต์) */
const PUBLIC_SOURCES = ["src/core/missions.ts", "src/core/score-row-names.ts", "src/core/scoring-config.ts", "src/core/test-items.public.ts", "src/content", "src/student"];

const STRING_RE = /"((?:[^"\\\n]|\\.)*)"/g;

/** ถอดสตริงลิเทอรัลแบบ "…" ของ TS/JS (escape เหมือน JSON) — null ถ้าถอดไม่ได้ */
function unquote(body) {
  try {
    return JSON.parse(`"${body}"`);
  } catch {
    return null;
  }
}

function readSource(rel, root) {
  const file = path.join(root, rel);
  if (!existsSync(file)) throw new Error(`ไม่พบไฟล์ข้อมูลต้นทาง ${rel}`);
  return readFileSync(file, "utf8");
}

/** ตัดคอมเมนต์บล็อก/บรรทัดออกก่อนดึงสตริง (ไม่ให้ตัวอย่างในคอมเมนต์ถูกนับ) — ระวัง // ในสตริง (เช่น URL) จึงตัดเฉพาะบรรทัดที่ขึ้นต้นด้วย // */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/**
 * ดึงเนื้อหาลับจากไฟล์ข้อมูลต้นทาง
 * @returns {{ rationales: Array<{ id: string, text: string }>, hints: Array<{ id: string, level: number, text: string }>, answers: Array<{ id: string, text: string }>, contexts: string[], identifiers: string[] }}
 */
export function extractSecrets(root = APP_DIR) {
  const items = stripComments(readSource("src/core/test-items.data.ts", root));
  const rationales = [];
  for (const m of items.matchAll(/rationale:\s*"((?:[^"\\\n]|\\.)*)"/g)) {
    const text = unquote(m[1]);
    if (text) rationales.push({ id: `ข้อสอบ #${rationales.length + 1}`, text });
  }

  const hintSrc = stripComments(readSource("src/core/hints.data.ts", root));
  const hints = [];
  const rowRe = /"([A-Za-z0-9][A-Za-z0-9.\-_]*)"\s*:\s*\[\s*("(?:[^"\\\n]|\\.)*")\s*,\s*("(?:[^"\\\n]|\\.)*")\s*,\s*("(?:[^"\\\n]|\\.)*")\s*,?\s*\]/g;
  for (const m of hintSrc.matchAll(rowRe)) {
    for (let level = 1; level <= 3; level++) {
      const text = unquote(m[level + 1].slice(1, -1));
      if (text) hints.push({ id: m[1], level, text });
    }
  }

  const docSrc = stripComments(readSource("src/core/answer-docs.ts", root));
  const publicText = readPublicSources(root);
  const answers = [];
  const sharedWithPublic = [];
  const seen = new Set();
  for (const m of docSrc.matchAll(STRING_RE)) {
    const text = unquote(m[1]);
    if (!text || text.length < MIN_ANSWER_STRING || !/[ก-๛]/.test(text) || seen.has(text)) continue;
    seen.add(text);
    if (text.length < SHARED_MAX_LEN && publicText.includes(text)) {
      sharedWithPublic.push(text);
      continue;
    }
    answers.push({ id: `เฉลยวิธีคิด #${answers.length + 1}`, text });
  }

  return { rationales, hints, answers, sharedWithPublic, contexts: [...ANSWER_CONTEXT_STRINGS], identifiers: [...SECRET_IDENTIFIERS] };
}

/** รวมข้อความของไฟล์ฝั่งนักเรียน (ไม่รวมเทสต์) ไว้เทียบว่าสตริงสั้นของ answer-docs เป็นข้อความสาธารณะหรือไม่ */
function readPublicSources(root) {
  const parts = [];
  for (const rel of PUBLIC_SOURCES) {
    const full = path.join(root, rel);
    if (!existsSync(full)) continue;
    const files = statSync(full).isDirectory() ? [...walk(full)] : [full];
    for (const f of files) {
      if (!/\.(ts|tsx)$/.test(f) || /\.(test|spec)\.tsx?$/.test(f)) continue;
      parts.push(readFileSync(f, "utf8"));
    }
  }
  return parts.join("\n");
}

const toUnicodeEscape = (s, upper) =>
  [...s]
    .map((ch) => {
      const cp = ch.codePointAt(0);
      if (cp < 0x80) return ch;
      const f = (n) => "\\u" + (upper ? n.toString(16).toUpperCase() : n.toString(16)).padStart(4, "0");
      if (cp > 0xffff) {
        const h = Math.floor((cp - 0x10000) / 0x400) + 0xd800;
        const l = ((cp - 0x10000) % 0x400) + 0xdc00;
        return f(h) + f(l);
      }
      return f(cp);
    })
    .join("");

/** รูปแบบที่สตริงหนึ่งอาจอยู่ในไฟล์: ตัวจริง, escape แบบ JSON (\" \n), \uXXXX (ตัวเล็ก/ใหญ่), ใน RSC payload (JSON ซ้อน JSON) */
export function textVariants(text) {
  const set = new Set([text, JSON.stringify(text).slice(1, -1), toUnicodeEscape(text, false), toUnicodeEscape(text, true)]);
  const doubleEscaped = JSON.stringify(JSON.stringify(text).slice(1, -1)).slice(1, -1);
  set.add(doubleEscaped);
  return [...set].filter((v) => v.length > 0);
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) yield* walk(full);
    else if (st.isFile()) yield full;
  }
}

const lineOf = (text, index) => {
  let line = 1;
  for (let i = text.indexOf("\n"); i !== -1 && i < index; i = text.indexOf("\n", i + 1)) line += 1;
  return line;
};

/** ทำรายการ needle ที่ต้องค้น: { kind, id, label, variants[] } (label ไม่ใช่ข้อความเต็ม) — ค้นข้อความเต็มทั้งสตริง (ไม่ใช่ท่อนสั้น กันชนข้อความสาธารณะที่ใช้วลีเดียวกัน) */
export function buildNeedles(secrets) {
  const head = (t) => `«${[...t].slice(0, 12).join("")}…»`;
  const needles = [];
  for (const r of secrets.rationales) needles.push({ kind: "exam-rationale", id: r.id, label: head(r.text), variants: textVariants(r.text) });
  for (const h of secrets.hints) needles.push({ kind: `hint-level-${h.level}`, id: h.id, label: head(h.text), variants: textVariants(h.text) });
  for (const a of secrets.answers) needles.push({ kind: "answer-doc", id: a.id, label: head(a.text), variants: textVariants(a.text) });
  for (const c of secrets.contexts) needles.push({ kind: "answer-context", id: c, label: c, variants: textVariants(c) });
  for (const i of secrets.identifiers) needles.push({ kind: "secret-identifier", id: i, label: i, variants: [i] });
  return needles;
}

/** สแกนข้อความหนึ่งก้อน คืนรายการที่พบ (ไม่ซ้ำ needle ต่อไฟล์) */
export function scanText(text, needles) {
  const findings = [];
  for (const n of needles) {
    for (const v of n.variants) {
      const i = text.indexOf(v);
      if (i !== -1) {
        findings.push({ kind: n.kind, id: n.id, label: n.label, line: lineOf(text, i) });
        break;
      }
    }
  }
  return findings;
}

/**
 * สแกนโฟลเดอร์ทั้งหมดที่ส่งมา
 * @param {Array<{dir: string, prerenderedOnly?: boolean}>} roots
 * @returns {{ scannedFiles: number, scannedBytes: number, findings: Array<object>, mockMode: string[] }}
 */
export function scanDirs(roots, needles) {
  let scannedFiles = 0;
  let scannedBytes = 0;
  const findings = [];
  const mockMode = [];
  for (const root of roots) {
    if (!existsSync(root.dir)) continue;
    for (const file of walk(root.dir)) {
      const ext = path.extname(file).toLowerCase();
      if (BINARY_EXT.has(ext)) continue;
      if (root.prerenderedOnly && !PRERENDERED_EXT.has(ext)) continue;
      let st;
      try {
        st = statSync(file);
      } catch {
        continue;
      }
      if (st.size > MAX_FILE_BYTES) continue;
      const text = readFileSync(file, "utf8");
      scannedFiles += 1;
      scannedBytes += st.size;
      if (text.includes(MOCK_MODE_MARKER)) mockMode.push(file);
      for (const f of scanText(text, needles)) findings.push({ ...f, file });
    }
  }
  return { scannedFiles, scannedBytes, findings, mockMode };
}

/** ENV หลอกของ Supabase สำหรับ build โหมดจริง (ไม่ต้องมีโครงการ Supabase จริงเพราะ build ไม่เชื่อมต่อ) */
export const BUILD_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: "https://secrets-check.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-secrets-check",
  TEACHER_CODE: "secrets-check-teacher-code",
};

function runBuild(appDir) {
  console.log("build โหมด Supabase (ENV หลอก) …");
  const r = spawnSync("npx", ["next", "build"], { cwd: appDir, env: { ...process.env, ...BUILD_ENV }, stdio: "inherit" });
  return r.status === 0;
}

const KIND_LABEL = {
  "exam-rationale": "เหตุผลเฉลยข้อสอบ",
  "hint-level-1": "ข้อความคำใบ้ระดับ 1",
  "hint-level-2": "ข้อความคำใบ้ระดับ 2",
  "hint-level-3": "ข้อความคำใบ้ระดับ 3",
  "answer-doc": "เฉลยวิธีคิด (answer-docs)",
  "answer-context": "ค่าคำตอบในบริบทเฉลย",
  "secret-identifier": "ตัวระบุฝั่งเฉลย",
};

/**
 * ตัวควบคุมหลัก (แยกจากการเรียกจาก CLI เพื่อให้เทสต์เรียกได้)
 * @returns {number} exit code
 */
export function main(argv = process.argv.slice(2), io = { log: console.log, err: console.error }, appDir = APP_DIR) {
  const dirs = [];
  let build = true;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--no-build") build = false;
    else if (argv[i] === "--dir" && argv[i + 1]) {
      dirs.push({ dir: path.resolve(argv[++i]) });
      build = false;
    } else {
      io.err(`ไม่รู้จักตัวเลือก: ${argv[i]}`);
      return 2;
    }
  }

  let secrets;
  try {
    secrets = extractSecrets(appDir);
  } catch (e) {
    io.err(`ตรวจไม่ได้: ${e.message}`);
    return 2;
  }
  const level3 = secrets.hints.filter((h) => h.level === 3).length;
  if (secrets.rationales.length < MIN_RATIONALES || level3 < MIN_LEVEL3_HINTS || secrets.answers.length === 0) {
    io.err(`ตรวจไม่ได้: ดึงสตริงลับจากไฟล์ข้อมูลได้น้อยเกินไป (rationale ${secrets.rationales.length}, คำใบ้ระดับ 3 ${level3}, เฉลยวิธีคิด ${secrets.answers.length}) — รูปแบบไฟล์ข้อมูลเปลี่ยน?`);
    return 2;
  }

  if (build && !runBuild(appDir)) {
    io.err("ตรวจไม่ได้: next build ล้มเหลว");
    return 2;
  }
  const roots = dirs.length > 0 ? dirs : [{ dir: path.join(appDir, ".next", "static") }, { dir: path.join(appDir, ".next", "server", "app"), prerenderedOnly: true }];

  const needles = buildNeedles(secrets);
  const r = scanDirs(roots, needles);
  io.log(`ค้นสตริงลับ: เหตุผลเฉลยข้อสอบ ${secrets.rationales.length} ข้อ · คำใบ้ ${secrets.hints.length} ข้อความ (ระดับ 3 = ${level3}) · เฉลยวิธีคิด ${secrets.answers.length} ข้อความ (ไม่นับ ${secrets.sharedWithPublic.length} สตริงสั้นที่ซ้ำกับข้อความฝั่งนักเรียน = ชื่อด่าน/ชื่อขั้น) · บริบทคำตอบ ${secrets.contexts.length} · ตัวระบุ ${secrets.identifiers.length}`);
  io.log(`สแกน ${r.scannedFiles} ไฟล์ (${Math.round(r.scannedBytes / 1024)} KB) ใน: ${roots.map((x) => x.dir).join(", ")}`);
  if (r.scannedFiles === 0) {
    io.err("ตรวจไม่ได้: ไม่มีไฟล์ให้สแกน (ยังไม่ได้ build?)");
    return 2;
  }
  if (r.mockMode.length > 0) {
    io.err(`ตรวจไม่ได้: พบคีย์ mock store "${MOCK_MODE_MARKER}" ใน ${r.mockMode.length} ไฟล์ — เป็น build โหมด mock (ไม่มี NEXT_PUBLIC_SUPABASE_URL/ANON_KEY ตอน build) ซึ่งมีเนื้อหาครบในบันเดิลโดยออกแบบ หรือ mock store ถูกรวมเข้าบันเดิลโหมด Supabase`);
    for (const f of r.mockMode.slice(0, 5)) io.err(`  ${path.relative(appDir, f)}`);
    io.err(`  (ข้อมูลประกอบ: สตริงลับที่พบในบันเดิลนี้ ${r.findings.length} รายการ — โหมด mock ใช้พัฒนา/สาธิตในเครื่องเท่านั้น ห้ามใช้กับนักเรียนจริง)`);
    return 3;
  }
  if (r.findings.length > 0) {
    io.err(`ไม่ผ่าน: พบเนื้อหาลับในบันเดิลฝั่ง client ${r.findings.length} รายการ`);
    const byKind = new Map();
    for (const f of r.findings) byKind.set(f.kind, (byKind.get(f.kind) ?? 0) + 1);
    for (const [k, n] of byKind) io.err(`  ${KIND_LABEL[k] ?? k}: ${n}`);
    for (const f of r.findings.slice(0, 40)) io.err(`  [${KIND_LABEL[f.kind] ?? f.kind}] ${f.id} ${f.label} — ${path.relative(appDir, f.file)}:${f.line}`);
    if (r.findings.length > 40) io.err(`  … และอีก ${r.findings.length - 40} รายการ`);
    return 1;
  }
  io.log("ผ่าน: ไม่พบเหตุผลเฉลยข้อสอบ ข้อความคำใบ้ เฉลยวิธีคิด หรือตัวระบุฝั่งเฉลยในบันเดิลฝั่ง client");
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main());
}
