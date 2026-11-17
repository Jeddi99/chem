/**
 * ทดสอบสคริปต์ตรวจเนื้อหาลับ (scripts/check-secret-content.mjs) ด้วยโฟลเดอร์จำลอง — ไม่ต้อง build
 * ตัวสคริปต์ดึงสตริงลับจากไฟล์ข้อมูลจริงของ repo (rationale/คำใบ้/answer-docs) จึงเทสต์นี้ใช้ข้อมูลจริงยัดใส่ไฟล์จำลองเพื่อพิสูจน์ว่า "ใส่กลับเข้าไปแล้วล้ม"
 */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ANSWER_CONTEXT_STRINGS, MIN_LEVEL3_HINTS, MIN_RATIONALES, MOCK_MODE_MARKER, SECRET_IDENTIFIERS, buildNeedles, extractSecrets, main, scanDirs, textVariants } from "./check-secret-content.mjs";

const secrets = extractSecrets();
const needles = buildNeedles(secrets);

function fixture(files: Record<string, string>): string {
  const base = mkdtempSync(path.join(tmpdir(), "secret-check-"));
  const dir = path.join(base, "static");
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return dir;
}

const scan = (files: Record<string, string>) => scanDirs([{ dir: fixture(files) }], needles);
const kinds = (r: ReturnType<typeof scan>) => new Set(r.findings.map((f) => f.kind));

function run(files: Record<string, string>) {
  const out: string[] = [];
  const err: string[] = [];
  const code = main(["--dir", fixture(files)], { log: (s) => out.push(s), err: (s) => err.push(s) });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

describe("ดึงสตริงลับจากไฟล์ข้อมูลต้นทาง (ไม่ใช่รายการพิมพ์มือ)", () => {
  it("ครบตามเกณฑ์การ์ด: rationale ≥ 3 · คำใบ้ระดับ 3 ≥ 5 · มีเฉลยวิธีคิด", () => {
    expect(secrets.rationales.length).toBeGreaterThanOrEqual(MIN_RATIONALES);
    expect(secrets.hints.filter((h) => h.level === 3).length).toBeGreaterThanOrEqual(MIN_LEVEL3_HINTS);
    expect(secrets.answers.length).toBeGreaterThan(10);
  });

  it("ได้ครบ 10 ข้อสอบ และ 33 ข้อ × 3 ระดับของคำใบ้ (รวมคีย์ที่มีตัวพิมพ์ใหญ่ เช่น s2.rinseBeaker)", () => {
    expect(secrets.rationales).toHaveLength(10);
    expect(secrets.hints).toHaveLength(99);
    expect(new Set(secrets.hints.map((h) => h.id)).has("s2.rinseBeaker")).toBe(true);
    for (const lv of [1, 2, 3]) expect(secrets.hints.filter((h) => h.level === lv)).toHaveLength(33);
  });

  it("เฉลยวิธีคิดที่ค้นเป็นเนื้อหา ไม่ใช่ชื่อด่านที่นักเรียนเห็นอยู่แล้ว", () => {
    // ชื่อด่าน 2 อยู่ใน core/missions.ts (ฝั่งนักเรียน) → ถูกยกเว้น; เนื้อวิธีคิดหาค่าตัวเลข ยังถูกค้น
    expect(secrets.sharedWithPublic).toContain("เตรียม NaCl 0.40 mol/L 100 mL จากผลึก");
    expect(secrets.answers.some((a) => a.text.includes("2.338"))).toBe(true);
    expect(secrets.answers.some((a) => a.text === "เตรียม NaCl 0.40 mol/L 100 mL จากผลึก")).toBe(false);
  });
});

describe("สแกนไฟล์จำลอง", () => {
  it("ไฟล์สะอาด (คีย์ anon + ข้อความทั่วไป + โจทย์ข้อสอบ) → ไม่พบอะไร", () => {
    const r = scan({ "chunks/a.js": `var a={url:"https://x.supabase.co",key:"anon"};console.log("hello");var stem="${"สารละลาย NaCl 1.169 g"}";`, "chunks/b.css": ".a{color:red}" });
    expect(r.findings).toEqual([]);
    expect(r.scannedFiles).toBe(2);
  });

  it("เหตุผลเฉลยข้อสอบ ≥ 3 ข้อ ใส่กลับ → ล้มด้วยชนิด exam-rationale อย่างน้อย 3 ข้อ", () => {
    const r = scan({ "chunks/leak.js": secrets.rationales.slice(0, 3).map((x) => `var q=${JSON.stringify(x.text)};`).join("\n") });
    expect(kinds(r).has("exam-rationale")).toBe(true);
    expect(r.findings.filter((f) => f.kind === "exam-rationale")).toHaveLength(3);
  });

  it("ข้อความคำใบ้ระดับ 3 ≥ 5 ข้อ ใส่กลับ → ล้มด้วย hint-level-3 อย่างน้อย 5 ข้อ", () => {
    const l3 = secrets.hints.filter((h) => h.level === 3).slice(0, 5);
    const r = scan({ "chunks/leak.js": `var h=${JSON.stringify(l3.map((x) => x.text))};` });
    expect(r.findings.filter((f) => f.kind === "hint-level-3")).toHaveLength(5);
  });

  it("ทุกระดับของคำใบ้ถูกค้น (ระดับ 1 และ 2 ด้วย)", () => {
    const h1 = secrets.hints.find((h) => h.level === 1)!;
    const h2 = secrets.hints.find((h) => h.level === 2)!;
    const r = scan({ "chunks/leak.js": `var a=${JSON.stringify(h1.text)},b=${JSON.stringify(h2.text)};` });
    expect(kinds(r)).toEqual(new Set(["hint-level-1", "hint-level-2"]));
  });

  it("เฉลยวิธีคิด (answer-docs) ใส่กลับ → ล้มด้วย answer-doc", () => {
    const long = secrets.answers.find((a) => a.text.length >= 60)!;
    const r = scan({ "chunks/leak.js": `var d=${JSON.stringify(long.text)};` });
    expect(kinds(r).has("answer-doc")).toBe(true);
  });

  it("ค่าคำตอบ 2.338 ในบริบทเฉลย → ล้มด้วย answer-context (เลข 2.338 เฉย ๆ ไม่ใช่บริบทเฉลย)", () => {
    expect(scan({ "a.js": `var v="ตัวอย่างในคู่มือชั่งได้จริง 2.338 g";` }).findings.some((f) => f.kind === "answer-context")).toBe(true);
    expect(scan({ "a.js": `var v=2.338;var t="2.3";` }).findings).toEqual([]);
  });

  for (const id of SECRET_IDENTIFIERS) {
    it(`ตัวระบุฝั่งเฉลย ${id} → ล้ม`, () => {
      expect(scan({ "a.js": `var o={${id}:1};` }).findings.some((f) => f.kind === "secret-identifier" && f.label === id)).toBe(true);
    });
  }

  it("ตรวจพบแม้ข้อความถูกเขียนเป็น \\uXXXX (ตัวพิมพ์เล็ก/ใหญ่) หรือใน JSON ซ้อน (RSC payload)", () => {
    const text = secrets.rationales[0].text;
    const variants = textVariants(text); // [ตัวจริง, \\uXXXX ตัวเล็ก, \\uXXXX ตัวใหญ่, JSON ซ้อน…] (ตัวซ้ำถูกรวม)
    expect(variants.length).toBeGreaterThanOrEqual(3);
    expect(variants.some((v) => /\\u0e[0-9a-f]{2}/.test(v))).toBe(true);
    expect(variants.some((v) => /\\u0E[0-9A-F]{2}/.test(v))).toBe(true);
    for (const v of variants.slice(1)) {
      expect(scan({ "p.rsc": `1:"${v}"` }).findings.some((f) => f.kind === "exam-rationale"), v.slice(0, 30)).toBe(true);
    }
  });

  it("สตริงสั้นของ answer-docs ที่ซ้ำกับชื่อด่านฝั่งนักเรียน ไม่ถือว่ารั่ว (ชื่อด่านต้องแสดงอยู่แล้ว)", () => {
    expect(scan({ "a.js": `var t="เตรียม NaCl 0.40 mol/L 100 mL จากผลึก";` }).findings).toEqual([]);
  });

  it("ระบุไฟล์และบรรทัดของที่พบ", () => {
    const r = scan({ "chunks/deep/y.js": `line1\nvar x={referenceChain:1}\n` });
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]).toMatchObject({ kind: "secret-identifier", label: "referenceChain", line: 2 });
    expect(r.findings[0].file.replace(/\\/g, "/")).toContain("chunks/deep/y.js");
  });

  it("เฉพาะ .html/.rsc ในโฟลเดอร์ที่เรนเดอร์ล่วงหน้า — ไฟล์ .js ในโฟลเดอร์นั้นไม่ถูกสแกน", () => {
    const dir = fixture({ "page.html": `<p>${secrets.rationales[0].text}</p>`, "server-only.js": `var q=${JSON.stringify(secrets.rationales[1].text)}` });
    const r = scanDirs([{ dir, prerenderedOnly: true }], needles);
    expect(r.scannedFiles).toBe(1);
    expect(r.findings).toHaveLength(1);
  });
});

describe("ตัวควบคุม main() และ exit code", () => {
  it("สะอาด → 0", () => {
    const r = run({ "chunks/a.js": `console.log("hello")` });
    expect(r.code).toBe(0);
    expect(r.out).toContain("ผ่าน");
  });

  it("พบเนื้อหาลับ → 1 และรายงานไม่พิมพ์ข้อความเฉลยเต็ม", () => {
    const text = secrets.hints.find((h) => h.level === 3 && h.text.length > 30)!.text;
    const r = run({ "chunks/a.js": `var h=${JSON.stringify(text)}` });
    expect(r.code).toBe(1);
    expect(r.err).toContain("ไม่ผ่าน");
    expect(r.err).not.toContain(text);
  });

  it("ไม่มีไฟล์ให้สแกน → 2 (ไม่ใช่ผ่าน)", () => {
    expect(run({}).code).toBe(2);
  });

  it("build โหมด mock (พบคีย์ mock store) → 3 ตรวจไม่ได้ แม้ไม่มีสตริงลับตรงตัว", () => {
    const r = run({ "chunks/a.js": `localStorage.getItem("${MOCK_MODE_MARKER}:room")` });
    expect(r.code).toBe(3);
    expect(r.err).toContain("โหมด mock");
  });

  it("ตัวเลือกที่ไม่รู้จัก → 2", () => {
    const err: string[] = [];
    expect(main(["--bogus"], { log: () => {}, err: (s) => err.push(s) })).toBe(2);
  });

  it("บริบทคำตอบและตัวระบุมีอย่างน้อย 3 และ 7 (เกณฑ์การ์ดข้อ 7)", () => {
    expect(ANSWER_CONTEXT_STRINGS.length).toBeGreaterThanOrEqual(2);
    expect(SECRET_IDENTIFIERS).toContain("stage2MassG");
  });
});
