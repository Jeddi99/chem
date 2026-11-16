#!/usr/bin/env node
/**
 * ตรวจว่าบันเดิลฝั่ง client ที่ build แล้ว (`.next/static` และหน้าที่เรนเดอร์ล่วงหน้าที่เสิร์ฟสู่เบราว์เซอร์) ไม่มีความลับฝั่งเซิร์ฟเวอร์รั่วออกมา
 *
 * ใช้หลัง `next build` (สคริปต์นี้ไม่ build เอง):
 *   CHECK_TEACHER_CODE='รหัสที่ใช้ตอน build' node scripts/check-client-bundle.mjs [โฟลเดอร์=.next/static]
 *
 * ENV
 *   CHECK_TEACHER_CODE   ค่า TEACHER_CODE ที่ตั้งตอน build (ถ้ามี — ค่านี้ต้องไม่ปรากฏในไฟล์ใดเลย)
 *   CHECK_SECRETS        ค่าลับอื่น ๆ ที่ต้องไม่ปรากฏ คั่นด้วย , หรือขึ้นบรรทัดใหม่ (เช่น TEACHER_SESSION_SECRET, รหัสผ่านฐานข้อมูล)
 * แฟลก
 *   --static-only        สแกนเฉพาะโฟลเดอร์ที่ระบุ (ไม่รวม .next/server/app/**.html|.rsc ที่เรนเดอร์ล่วงหน้า)
 *
 * ตรวจอะไร (พบอย่างใดอย่างหนึ่ง = exit 1)
 *   - ค่า TEACHER_CODE / CHECK_SECRETS (ตัวอักษรตรง ๆ, แบบ escape ใน JSON/JS \uXXXX, แบบ URL-encode, แบบ base64)
 *     ค่าสั้นกว่า 8 ตัวอักษรจะนับเฉพาะเมื่อโผล่เป็นสตริงลิเทอรัล ("..." '...' `...`) เพื่อกันตัวเลขสั้น ๆ ที่บังเอิญตรง
 *   - ชื่อ ENV/ตัวบ่งชี้ของโมดูลฝั่งเซิร์ฟเวอร์: SUPABASE_DB_URL, TEACHER_SESSION_SECRET, process.env.TEACHER_CODE, cc_teacher (ชื่อคุกกี้เซสชันครู),
 *     teacher.v1. (คำนำหน้าที่ HMAC เซ็นเซสชันครู), SUPABASE_SERVICE_ROLE_KEY, service_role
 *   - คีย์ Supabase ระดับ service_role: JWT ที่ถอดแล้ว role = service_role, หรือคีย์ลับแบบใหม่ sb_secret_...
 *   - connection string ฐานข้อมูลที่มีรหัสผ่าน (postgres://user:pass@host)
 * exit code: 0 = สะอาด, 1 = พบ, 2 = ตรวจไม่ได้ (ไม่มีโฟลเดอร์/ไม่มีไฟล์ให้สแกน — ยังไม่ได้ build?)
 * ข้อความรายงานปิดบังค่าลับ (แสดงเป็น «ชื่อ») ไม่พิมพ์ค่าจริงลง log
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** ชื่อ/ตัวบ่งชี้ที่ต้องไม่อยู่ในบันเดิลฝั่ง client */
export const FORBIDDEN_STRINGS = [
  { needle: "SUPABASE_DB_URL", why: "ชื่อ ENV ของ connection string ฐานข้อมูล (เซิร์ฟเวอร์เท่านั้น)" },
  { needle: "TEACHER_SESSION_SECRET", why: "ชื่อ ENV ความลับเซ็นคุกกี้ครู (เซิร์ฟเวอร์เท่านั้น)" },
  { needle: "process.env.TEACHER_CODE", why: "โค้ดที่อ่านรหัสครู (src/server/env.ts) ไม่ควรอยู่ฝั่ง client" },
  { needle: "cc_teacher", why: "ชื่อคุกกี้เซสชันครู — มีเฉพาะใน src/server/teacher-auth.ts; โผล่ฝั่ง client = โมดูลเซิร์ฟเวอร์ถูกรวมเข้าบันเดิล" },
  { needle: "teacher.v1.", why: "คำนำหน้าข้อมูลที่เซ็น HMAC ของเซสชันครู (src/server/teacher-auth.ts)" },
  { needle: "SUPABASE_SERVICE_ROLE_KEY", why: "ชื่อ ENV ของคีย์ service_role" },
  { needle: "service_role", why: "คีย์/บทบาท service_role ข้าม RLS ได้ทั้งหมด ห้ามอยู่ฝั่ง client" },
];

const BINARY_EXT = new Set([".woff", ".woff2", ".ttf", ".otf", ".eot", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico", ".mp4", ".webm", ".mp3", ".wasm", ".zip", ".gz", ".br"]);
const PRERENDERED_EXT = new Set([".html", ".rsc"]);
const MAX_FILE_BYTES = 40 * 1024 * 1024;

const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const toUnicodeEscape = (s, upper, onlyNonAscii) =>
  [...s]
    .map((ch) => {
      const cp = ch.codePointAt(0);
      const f = (n) => "\\u" + (upper ? n.toString(16).toUpperCase() : n.toString(16)).padStart(4, "0");
      if (cp > 0xffff) {
        const h = Math.floor((cp - 0x10000) / 0x400) + 0xd800;
        const l = ((cp - 0x10000) % 0x400) + 0xdc00;
        return f(h) + f(l);
      }
      if (cp < 0x80 && (onlyNonAscii || /[A-Za-z0-9]/.test(ch))) return ch;
      return f(cp);
    })
    .join("");

/** รูปแบบที่ค่าลับหนึ่งค่าอาจปรากฏในไฟล์ (ตัวจริง, escape JSON, \uXXXX, URL-encode, base64) */
export function secretVariants(value) {
  const set = new Set();
  set.add(value);
  set.add(JSON.stringify(value).slice(1, -1));
  // ตัวสร้างบันเดิลที่ใช้ charset ascii เขียนเฉพาะตัวอักษรนอก ASCII เป็น \uXXXX (ตัว ASCII คงเดิม); เผื่อแบบ escape หมดทุกตัวด้วย
  for (const upper of [false, true]) {
    set.add(toUnicodeEscape(value, upper, true));
    set.add(toUnicodeEscape(value, upper, false));
  }
  try {
    set.add(encodeURIComponent(value));
  } catch {
    /* ค่าไม่ใช่ UTF-16 ที่ถูกต้อง */
  }
  if (value.length >= 8) {
    const x = b64(value);
    set.add(x);
    set.add(x.replace(/=+$/, ""));
  }
  return [...set].filter((v) => v.length > 0);
}

function parseSecretList(raw) {
  return (raw ?? "")
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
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

const snippet = (text, index, length, masks) => {
  const start = Math.max(0, index - 40);
  let s = text.slice(start, Math.min(text.length, index + length + 40)).replace(/\s+/g, " ");
  for (const m of masks) for (const v of m.variants) if (v.length > 0) s = s.split(v).join(`«${m.label}»`);
  return s;
};

const lineCol = (text, index) => {
  let line = 1;
  let last = -1;
  for (let i = text.indexOf("\n"); i !== -1 && i < index; i = text.indexOf("\n", i + 1)) {
    line += 1;
    last = i;
  }
  return { line, col: index - last };
};

function decodeJwtRole(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    return typeof payload?.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

/**
 * สแกนไฟล์เดียว คืนรายการที่พบ
 * @param {string} text เนื้อหาไฟล์
 * @param {{ secrets: Array<{ label: string, value: string, variants: string[] }>, masks: Array<{label:string, variants:string[]}> }} ctx
 */
export function scanText(text, ctx) {
  const findings = [];
  const add = (kind, label, index, length, why) => {
    const { line, col } = lineCol(text, index);
    findings.push({ kind, label, why, line, col, context: snippet(text, index, length, ctx.masks) });
  };

  for (const f of FORBIDDEN_STRINGS) {
    let i = text.indexOf(f.needle);
    while (i !== -1) {
      add("forbidden-string", f.needle, i, f.needle.length, f.why);
      i = text.indexOf(f.needle, i + f.needle.length);
      if (findings.length > 200) return findings;
    }
  }

  for (const s of ctx.secrets) {
    const short = s.value.length < 8;
    for (const v of s.variants) {
      if (short) {
        // ค่าสั้น: นับเฉพาะเมื่อเป็นสตริงลิเทอรัลทั้งก้อน (กันตัวเลข/คำสั้นที่บังเอิญตรง)
        for (const q of ['"', "'", "`"]) {
          const needle = q + v + q;
          let i = text.indexOf(needle);
          while (i !== -1) {
            add("secret-value", s.label, i, needle.length, `ค่าของ ${s.label} (สั้น ${s.value.length} ตัวอักษร — นับเฉพาะที่เป็นสตริงลิเทอรัล)`);
            i = text.indexOf(needle, i + needle.length);
          }
        }
      } else {
        let i = text.indexOf(v);
        while (i !== -1) {
          add("secret-value", s.label, i, v.length, `ค่าของ ${s.label} ปรากฏในไฟล์`);
          i = text.indexOf(v, i + v.length);
        }
      }
    }
  }

  // JWT ของ Supabase ที่ role = service_role (คีย์ anon เป็นค่าสาธารณะ ผ่านได้)
  const jwtRe = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
  for (let m = jwtRe.exec(text); m; m = jwtRe.exec(text)) {
    const role = decodeJwtRole(m[0]);
    if (role === "service_role" || role === "supabase_admin") add("service-role-jwt", `JWT role=${role}`, m.index, m[0].length, "คีย์ JWT ระดับ service_role/admin ข้าม RLS");
  }
  const secretKeyRe = /sb_secret_[A-Za-z0-9_-]{8,}/g;
  for (let m = secretKeyRe.exec(text); m; m = secretKeyRe.exec(text)) add("service-role-key", "sb_secret_*", m.index, m[0].length, "คีย์ลับแบบใหม่ของ Supabase (แทน service_role)");

  const dbRe = /postgres(?:ql)?:\/\/[^\s"'`/@:]+:[^\s"'`@]+@[^\s"'`]+/g;
  for (let m = dbRe.exec(text); m; m = dbRe.exec(text)) add("db-connection-string", "postgres://user:pass@…", m.index, m[0].length, "connection string ฐานข้อมูลที่มีรหัสผ่าน");

  return findings;
}

/**
 * สแกนโฟลเดอร์ (และโฟลเดอร์เสริม) แล้วคืนผล
 * @returns {{ scannedFiles: number, scannedBytes: number, findings: Array<object>, roots: string[] }}
 */
export function scanDirs(roots, options = {}) {
  const teacherCode = options.teacherCode ?? "";
  const labelled = [];
  if (teacherCode) labelled.push({ label: "TEACHER_CODE", value: teacherCode });
  (options.secrets ?? []).forEach((v, i) => labelled.push({ label: `CHECK_SECRETS[${i + 1}]`, value: v }));
  const secrets = labelled.map((s) => ({ ...s, variants: secretVariants(s.value) }));
  const masks = secrets.map((s) => ({ label: s.label, variants: s.variants }));
  const ctx = { secrets, masks };

  let scannedFiles = 0;
  let scannedBytes = 0;
  const findings = [];
  for (const { dir, onlyExt } of roots) {
    if (!existsSync(dir)) continue;
    for (const file of walk(dir)) {
      const ext = path.extname(file).toLowerCase();
      if (BINARY_EXT.has(ext)) continue;
      if (onlyExt && !onlyExt.has(ext) && !file.endsWith(".segment.rsc")) continue;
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
      for (const f of scanText(text, ctx)) findings.push({ file: path.relative(options.baseDir ?? process.cwd(), file) || file, ...f });
    }
  }
  return { scannedFiles, scannedBytes, findings, roots: roots.map((r) => r.dir) };
}

export function formatReport(result) {
  const lines = [];
  lines.push(`สแกน ${result.scannedFiles} ไฟล์ (${(result.scannedBytes / 1024).toFixed(0)} KB) ใน: ${result.roots.join(", ")}`);
  if (result.findings.length === 0) {
    lines.push("ผ่าน: ไม่พบความลับฝั่งเซิร์ฟเวอร์ในบันเดิลฝั่ง client");
  } else {
    lines.push(`ไม่ผ่าน: พบ ${result.findings.length} จุด`);
    for (const f of result.findings.slice(0, 50)) lines.push(`  [${f.kind}] ${f.label} — ${f.file}:${f.line}:${f.col}\n      ${f.why}\n      …${f.context}…`);
    if (result.findings.length > 50) lines.push(`  …และอีก ${result.findings.length - 50} จุด`);
  }
  return lines.join("\n");
}

/** จุดเข้าใช้งานจากบรรทัดคำสั่ง คืน exit code */
export function main(argv, env, cwd, out = console) {
  const args = argv.filter((a) => !a.startsWith("--"));
  const staticOnly = argv.includes("--static-only");
  const dir = path.resolve(cwd, args[0] ?? ".next/static");
  const roots = [{ dir }];
  if (!staticOnly && args.length === 0) {
    // หน้าที่เรนเดอร์ล่วงหน้า (HTML/RSC) ถูกเสิร์ฟสู่เบราว์เซอร์เหมือนกัน
    roots.push({ dir: path.resolve(cwd, ".next/server/app"), onlyExt: PRERENDERED_EXT });
  }
  if (!existsSync(dir)) {
    out.error(`ตรวจไม่ได้: ไม่พบโฟลเดอร์ ${dir} (ยังไม่ได้ next build?)`);
    return 2;
  }
  const teacherCode = env.CHECK_TEACHER_CODE ?? "";
  if (!teacherCode) out.warn?.("คำเตือน: ไม่ได้ตั้ง CHECK_TEACHER_CODE — จะไม่ตรวจค่ารหัสครู (ตรวจเฉพาะชื่อ/รูปแบบความลับ)");
  const result = scanDirs(roots, { teacherCode, secrets: parseSecretList(env.CHECK_SECRETS), baseDir: cwd });
  if (result.scannedFiles === 0) {
    out.error(`ตรวจไม่ได้: ไม่มีไฟล์ให้สแกนใน ${dir}`);
    return 2;
  }
  out.log(formatReport(result));
  return result.findings.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main(process.argv.slice(2), process.env, process.cwd()));
}

// ใช้ __dirname ไม่ได้ใน ESM — ระบุไว้เพื่อให้เทสต์หาไฟล์สคริปต์ได้
export const SCRIPT_PATH = fileURLToPath(import.meta.url);
