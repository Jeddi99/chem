/**
 * ทดสอบสคริปต์ตรวจบันเดิลฝั่ง client (scripts/check-client-bundle.mjs) ด้วยโฟลเดอร์จำลอง — ไม่ต้อง build
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FORBIDDEN_STRINGS, SCRIPT_PATH, main, scanDirs, scanText, secretVariants } from "./check-client-bundle.mjs";

const b64url = (o: unknown) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const jwt = (role: string) => `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ iss: "supabase", ref: "abcdefghij", role, iat: 1700000000, exp: 2000000000 })}.${"s".repeat(43)}`;

function fixture(files: Record<string, string | Buffer>): { base: string; dir: string } {
  const base = mkdtempSync(path.join(tmpdir(), "bundle-check-"));
  const dir = path.join(base, ".next", "static");
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return { base, dir };
}

const scan = (files: Record<string, string | Buffer>, opts: { teacherCode?: string; secrets?: string[] } = {}) => {
  const { dir, base } = fixture(files);
  return scanDirs([{ dir }], { ...opts, baseDir: base });
};

const CLEAN_JS = `!function(){var a={url:"https://abc.supabase.co",key:"${jwt("anon")}"};console.log("hello",a)}();`;

describe("ไฟล์สะอาด", () => {
  it("บันเดิลปกติ (คีย์ anon สาธารณะ ข้อความทั่วไป) = ไม่พบอะไร", () => {
    const r = scan({ "chunks/a.js": CLEAN_JS, "chunks/b.css": ".a{color:red}", "media/f.woff2": Buffer.from([0, 1, 2, 255]) }, { teacherCode: "รหัสลับของครู-2026" });
    expect(r.findings).toEqual([]);
    expect(r.scannedFiles).toBe(2); // ฟอนต์ไบนารีถูกข้าม
  });
});

describe("ชื่อ/ตัวบ่งชี้ฝั่งเซิร์ฟเวอร์", () => {
  for (const f of FORBIDDEN_STRINGS) {
    it(`พบ ${f.needle} → ไม่ผ่าน`, () => {
      const r = scan({ "chunks/x.js": `var a=1;var b="${f.needle}";` });
      expect(r.findings.some((x: { kind: string; label: string }) => x.kind === "forbidden-string" && x.label === f.needle)).toBe(true);
    });
  }

  it("ระบุไฟล์ บรรทัด และบริบทของที่พบ", () => {
    const r = scan({ "chunks/deep/y.js": `line1\nline2 cc_teacher=x\n` });
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]).toMatchObject({ kind: "forbidden-string", label: "cc_teacher", line: 2 });
    expect(String(r.findings[0].file).replace(/\\/g, "/")).toContain("chunks/deep/y.js");
    expect(r.findings[0].context).toContain("cc_teacher");
  });

  it("ชื่อ ENV สาธารณะ (NEXT_PUBLIC_SUPABASE_URL/ANON_KEY) ไม่ใช่ความลับ ผ่านได้", () => {
    expect(scan({ "a.js": `var u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;` }).findings).toEqual([]);
  });
});

describe("ค่า TEACHER_CODE ที่ตั้งตอน build", () => {
  const code = "รหัสครู-ทดสอบ-9X!q";

  it("พบค่าตรง ๆ → ไม่ผ่าน และรายงานไม่พิมพ์ค่าจริง", () => {
    const r = scan({ "chunks/a.js": `var c="${code}";` }, { teacherCode: code });
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]).toMatchObject({ kind: "secret-value", label: "TEACHER_CODE" });
    expect(JSON.stringify(r.findings)).not.toContain(code);
    expect(r.findings[0].context).toContain("«TEACHER_CODE»");
  });

  it("พบในรูป escape JSON / \\uXXXX (พิมพ์เล็ก/ใหญ่) / URL-encode / base64 → ไม่ผ่านทุกแบบ", () => {
    const variants = secretVariants(code);
    expect(variants.length).toBeGreaterThanOrEqual(5);
    const upper = [...code].map((ch) => (ch.charCodeAt(0) > 127 ? "\\u" + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0") : ch)).join("");
    const lower = [...code].map((ch) => (ch.charCodeAt(0) > 127 ? "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0") : ch)).join("");
    for (const [name, text] of Object.entries({
      "json-escape": JSON.stringify({ code }),
      "unicode-upper": `var c="${upper}";`,
      "unicode-lower": `var c="${lower}";`,
      "url-encode": `/login?code=${encodeURIComponent(code)}`,
      base64: `atob("${Buffer.from(code).toString("base64")}")`,
    })) {
      const r = scan({ "x.js": text }, { teacherCode: code });
      expect(r.findings.length, name).toBeGreaterThan(0);
    }
  });

  it("รหัสสั้น (< 8 ตัวอักษร): นับเฉพาะเมื่อเป็นสตริงลิเทอรัล ตัวเลขที่บังเอิญตรงไม่นับ", () => {
    expect(scan({ "x.js": `var n=1234;var a=[1,2,3,4];var s="x1234y";` }, { teacherCode: "1234" }).findings).toEqual([]);
    expect(scan({ "x.js": `var s="1234";` }, { teacherCode: "1234" }).findings.length).toBeGreaterThan(0);
    expect(scan({ "x.js": `var s='1234';` }, { teacherCode: "1234" }).findings.length).toBeGreaterThan(0);
    expect(scan({ "x.js": "var s=`1234`;" }, { teacherCode: "1234" }).findings.length).toBeGreaterThan(0);
  });

  it("ไม่ตั้ง CHECK_TEACHER_CODE → ไม่ตรวจค่า (ตรวจแค่ชื่อ/รูปแบบ)", () => {
    expect(scan({ "x.js": `var c="รหัสครู-ทดสอบ-9X!q";` }, {}).findings).toEqual([]);
  });

  it("ค่าลับเพิ่มเติม (CHECK_SECRETS) ตรวจแบบเดียวกัน", () => {
    const r = scan({ "x.js": `var s="super-session-secret-0123456789";` }, { secrets: ["super-session-secret-0123456789"] });
    expect(r.findings[0]).toMatchObject({ kind: "secret-value", label: "CHECK_SECRETS[1]" });
  });
});

describe("คีย์และ connection string", () => {
  it("JWT ที่ role = service_role ไม่ผ่าน; role = anon ผ่าน; JWT ที่ถอดไม่ได้ ไม่ทำให้สคริปต์ล้ม", () => {
    expect(scan({ "x.js": `var k="${jwt("service_role")}";` }).findings.map((f: { kind: string }) => f.kind)).toContain("service-role-jwt");
    expect(scan({ "x.js": `var k="${jwt("anon")}";` }).findings).toEqual([]);
    expect(scan({ "x.js": `var k="eyJhbGciOiJIUzI1NiJ9.eyJ!!!!!!!!!!!!.${"a".repeat(20)}";` }).findings).toEqual([]);
  });

  it("คีย์ลับแบบใหม่ sb_secret_... ไม่ผ่าน", () => {
    expect(scan({ "x.js": `var k="sb_secret_AbCdEf0123456789";` }).findings.map((f: { kind: string }) => f.kind)).toContain("service-role-key");
  });

  it("connection string ฐานข้อมูลที่มีรหัสผ่านไม่ผ่าน; URL ทั่วไป/ไม่มีรหัสผ่านผ่าน", () => {
    const bad = scan({ "x.js": `var u="postgresql://postgres.abc:p4ss%40word@aws-0-ap.pooler.supabase.com:6543/postgres";` });
    expect(bad.findings.map((f: { kind: string }) => f.kind)).toContain("db-connection-string");
    expect(JSON.stringify(bad.findings)).toContain("postgres://user:pass@");
    expect(scan({ "x.js": `var u="https://abc.supabase.co/realtime/v1";var v="postgres://localhost/db";` }).findings).toEqual([]);
  });
});

describe("การเดินโฟลเดอร์", () => {
  it("สแกนโฟลเดอร์ย่อยลึก ๆ และไฟล์ .map/.json/.html; ข้ามไฟล์ไบนารี", () => {
    const r = scan({
      "chunks/a/b/c/d.js": "ok",
      "chunks/m.js.map": `{"sourcesContent":["const k = 'SUPABASE_DB_URL'"]}`,
      "data.json": `{"a":"TEACHER_SESSION_SECRET"}`,
      "page.html": `<script>self.x="cc_teacher"</script>`,
      "media/img.png": Buffer.from("SUPABASE_DB_URL"),
    });
    const files = new Set(r.findings.map((f: { file: string }) => path.basename(f.file)));
    expect(files).toEqual(new Set(["m.js.map", "data.json", "page.html"]));
    expect(r.scannedFiles).toBe(4);
  });

  it("เนื้อหาเดียวกันหลายจุดในไฟล์เดียวนับทุกจุด", () => {
    const r = scan({ "x.js": "SUPABASE_DB_URL SUPABASE_DB_URL SUPABASE_DB_URL" });
    expect(r.findings).toHaveLength(3);
  });
});

describe("บรรทัดคำสั่ง (exit code)", () => {
  const run = (args: string[], env: Record<string, string>, cwd: string) =>
    spawnSync(process.execPath, [SCRIPT_PATH, ...args], { cwd, env: { PATH: process.env.PATH ?? "", ...env } as unknown as NodeJS.ProcessEnv, encoding: "utf8" });

  it("สะอาด → exit 0 และมีข้อความผ่าน", () => {
    const { base, dir } = fixture({ "chunks/a.js": CLEAN_JS });
    const r = run([dir], { CHECK_TEACHER_CODE: "รหัสครู-ทดสอบ-9X!q" }, base);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("ผ่าน");
  });

  it("พบ TEACHER_CODE → exit 1 และ stdout/stderr ไม่มีค่ารหัสจริง", () => {
    const code = "รหัสครู-ทดสอบ-9X!q";
    const { base, dir } = fixture({ "chunks/a.js": `var c="${code}";` });
    const r = run([dir], { CHECK_TEACHER_CODE: code }, base);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("ไม่ผ่าน");
    expect(r.stdout + r.stderr).not.toContain(code);
  });

  it("พบชื่อความลับ → exit 1", () => {
    const { base, dir } = fixture({ "chunks/a.js": `x="TEACHER_SESSION_SECRET"` });
    expect(run([dir], {}, base).status).toBe(1);
  });

  it("ไม่มีโฟลเดอร์ (ยังไม่ build) หรือโฟลเดอร์ว่าง → exit 2 (ตรวจไม่ได้ ไม่ใช่ผ่าน)", () => {
    const base = mkdtempSync(path.join(tmpdir(), "bundle-check-empty-"));
    expect(run([path.join(base, ".next", "static")], {}, base).status).toBe(2);
    mkdirSync(path.join(base, ".next", "static"), { recursive: true });
    expect(run([path.join(base, ".next", "static")], {}, base).status).toBe(2);
  });

  it("ไม่ระบุโฟลเดอร์ = ใช้ .next/static ของ cwd และรวมหน้าที่เรนเดอร์ล่วงหน้า (.next/server/app/*.html) ด้วย", () => {
    const { base } = fixture({ "chunks/a.js": CLEAN_JS });
    const html = path.join(base, ".next", "server", "app");
    mkdirSync(html, { recursive: true });
    writeFileSync(path.join(html, "index.html"), `<html><script>x="cc_teacher"</script></html>`);
    writeFileSync(path.join(html, "page.js"), `// โค้ดเซิร์ฟเวอร์ มี cc_teacher ได้\nvar c="cc_teacher"`); // ไม่ใช่ไฟล์ที่เสิร์ฟ ไม่ถูกสแกน
    const r = run([], {}, base);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("index.html");
    expect(r.stdout).not.toContain("page.js");
    expect(run(["--static-only"], {}, base).status).toBe(0);
  });

  it("main() ที่เรียกตรง ๆ: คืน exit code ตามผล และเตือนเมื่อไม่ได้ตั้ง CHECK_TEACHER_CODE", () => {
    const { base, dir } = fixture({ "a.js": "ok" });
    const logs: string[] = [];
    const out = { log: (s: string) => logs.push(s), error: (s: string) => logs.push(s), warn: (s: string) => logs.push("WARN " + s) };
    expect(main([dir], {}, base, out)).toBe(0);
    expect(logs.some((l) => l.startsWith("WARN"))).toBe(true);
  });
});

describe("scanText", () => {
  it("ข้อความว่าง = ไม่พบ; ไม่ล้มเมื่อไฟล์ใหญ่มากบรรทัดเดียว", () => {
    expect(scanText("", { secrets: [], masks: [] })).toEqual([]);
    const big = "a".repeat(5_000_000) + "cc_teacher";
    const f = scanText(big, { secrets: [], masks: [] });
    expect(f).toHaveLength(1);
    expect(f[0].line).toBe(1);
  });
});
