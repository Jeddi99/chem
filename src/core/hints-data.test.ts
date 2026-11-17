import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as core from "./index";
import { HINT_ROW_IDS, HINT_ROW_TOTAL, HINT_LEVEL_LIST } from "./hints";
import { HINT_TEXTS, HINTS_SOURCE } from "./hints.data";
import { hintTextOf, hintTextRowIds } from "./hints-text";
import { SCORE_TABLE } from "./scoring-config";
import { MISSION_IDS } from "./types";

const appDir = path.resolve(__dirname, "../..");
const hintsMd = path.resolve(appDir, "../docs/HINTS.md");

describe("ข้อความคำใบ้: ครบ 33 ข้อ × 3 ระดับ ตรงกับข้อให้คะแนนใน SCORE_TABLE", () => {
  it("คีย์ของไฟล์ข้อมูล = id แถวใน SCORE_TABLE ทั้ง 33 แถว (ไม่ขาด ไม่เกิน ไม่ซ้ำ)", () => {
    const tableIds = MISSION_IDS.flatMap((m) => SCORE_TABLE[m].map((r) => r.id));
    expect(tableIds).toHaveLength(33);
    expect(HINT_ROW_TOTAL).toBe(33);
    expect(Object.keys(HINT_TEXTS)).toHaveLength(33);
    expect([...Object.keys(HINT_TEXTS)].sort()).toEqual([...tableIds].sort());
    expect(hintTextRowIds().sort()).toEqual([...tableIds].sort());
  });

  it("ด่าน 1/2/3/4 มี 3/11/9/10 ข้อ และทุกข้อมีข้อความทั้ง 3 ระดับ ไม่ว่าง ไม่ใช่ข้อความอ้างอิง", () => {
    expect(MISSION_IDS.map((m) => HINT_ROW_IDS[m].filter((id) => HINT_TEXTS[id]).length)).toEqual([3, 11, 9, 10]);
    let count = 0;
    for (const m of MISSION_IDS) {
      for (const id of HINT_ROW_IDS[m]) {
        for (const level of HINT_LEVEL_LIST) {
          const t = hintTextOf(id, level);
          expect(t, `${id} ระดับ ${level}`).not.toBeNull();
          expect(t!.trim().length, `${id} ระดับ ${level}`).toBeGreaterThan(5);
          expect(t, `${id} ระดับ ${level}`).not.toMatch(/ใช้ข้อความเดียวกับ|TODO|lorem|undefined|\|/i);
          count += 1;
        }
      }
    }
    expect(count).toBe(33 * 3);
  });

  it("ระดับ 1 → 2 → 3 ของข้อเดียวกันเป็นคนละข้อความ (ระดับสูงขึ้นไม่ใช่ข้อความเดิม)", () => {
    for (const id of Object.keys(HINT_TEXTS)) {
      const [a, b, c] = HINT_TEXTS[id];
      expect(new Set([a, b, c]).size, id).toBe(3);
    }
  });

  it("ข้อของด่าน 4 ที่ HINTS.md เขียนว่า 'ใช้ข้อความเดียวกับด่าน 3' ได้ข้อความตรงกับด่าน 3 ทุกระดับ", () => {
    for (const k of ["pipette", "transfer", "swirl", "oneShot", "meniscus"]) {
      expect(HINT_TEXTS[`s4.${k}`], k).toEqual(HINT_TEXTS[`s3.${k}`]);
    }
  });

  it("ตัวอย่างข้อความจริงจาก HINTS.md (ตรวจว่าไม่ได้สลับแถว)", () => {
    expect(hintTextOf("s2.rinseBeaker", 3)).toBe("ชะบีกเกอร์ด้วยน้ำกลั่น แล้วเทน้ำชะลงขวดกำหนดปริมาตร");
    expect(hintTextOf("s1.instrument", 1)).toBe("อุปกรณ์วัดปริมาตรแต่ละชนิดละเอียดไม่เท่ากัน");
    expect(hintTextOf("s3.equipment", 3)).toBe("ใช้ปิเปตต์ตวงสารเข้มข้น และใช้ขวดกำหนดปริมาตรที่มีขนาดเท่ากับปริมาตรที่ต้องการ");
    expect(hintTextOf("s4.vessel", 2)).toContain("ดูขนาดขวดที่มีบนโต๊ะ");
    expect(hintTextOf("s4.split", 3)).toContain("แบ่งสารละลายออกมาใช้");
  });

  it("ข้อคำนวณระดับ 3 ไม่บอกตัวเลขคำตอบสุดท้าย (ADR 0003 ข้อ 3: บอกแฟกเตอร์และลำดับการคูณเท่านั้น)", () => {
    const answer = /(?<![\d.])(2\.3(?:4|38|376)?\s*g|10(?:\.0+)?\s*mL|6(?:\.0)?\s*mL|4\.5\s*mL|9\.99\d*)/;
    for (const id of ["s2.answer", "s3.answer", "s4.answer"]) {
      for (const level of HINT_LEVEL_LIST) expect(hintTextOf(id, level), `${id} ระดับ ${level}`).not.toMatch(answer);
    }
  });

  it("hintTextOf: ข้อ/ระดับที่ไม่มี → null ไม่โยน (ค่ามาจากคำขอผู้เล่น) และไม่หลุดคุณสมบัติของ Object", () => {
    expect(hintTextOf("s9.nothing", 1)).toBeNull();
    expect(hintTextOf("P-RINSE-B", 1)).toBeNull();
    expect(hintTextOf("__proto__", 1)).toBeNull();
    expect(hintTextOf("constructor", 2)).toBeNull();
    expect(hintTextOf("toString", 3)).toBeNull();
    expect(hintTextOf("s2.weigh", 4 as never)).toBeNull();
    expect(hintTextOf("s2.weigh", 0 as never)).toBeNull();
  });
});

describe("ข้อความคำใบ้มีแหล่งเดียว: ไม่รั่วไปหน้าจอ", () => {
  it("core/index ไม่ export ข้อความหรือตัวอ่านข้อความ (ไม่ให้ทุกหน้าที่นำเข้า @/core พ่วงข้อความคำใบ้)", () => {
    const c = core as Record<string, unknown>;
    for (const name of ["HINT_TEXTS", "HINTS_SOURCE", "hintTextOf", "hintTextRowIds"]) expect(c[name], name).toBeUndefined();
    expect(c.pickHintRowId).toBeUndefined(); // ตัวเลือกข้อ (ต้องรู้ว่าข้อไหนขาด/ผิดตามเฉลย) ย้ายไป core/server (Dev 8) — ฝั่ง client ขอคำใบ้ผ่าน GameStore
  });

  it("ไม่มี component/หน้าใน src/student, teacher, projector, app, ui, dev นำเข้า hints.data หรือ hints-text (ขอข้อความผ่าน GameStore เท่านั้น)", () => {
    const roots = ["student", "teacher", "projector", "app", "ui", "dev"].map((d) => path.join(appDir, "src", d)).filter((d) => existsSync(d));
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = path.join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(tsx?|mjs|css)$/.test(name) && !/\.test\./.test(name) && /hints\.data|hints-text/.test(readFileSync(p, "utf8"))) offenders.push(path.relative(appDir, p));
      }
    };
    roots.forEach(walk);
    expect(offenders).toEqual([]);
  });

  it("ไฟล์ข้อมูลระบุที่มา docs/HINTS.md และ sha256 (ไม่แก้ด้วยมือ)", () => {
    expect(HINTS_SOURCE.file).toBe("docs/HINTS.md");
    expect(HINTS_SOURCE.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(readFileSync(path.join(__dirname, "hints.data.ts"), "utf8")).toContain("ห้ามแก้ด้วยมือ");
  });

  it.skipIf(!existsSync(hintsMd))("hints.data.ts ตรงกับ docs/HINTS.md ปัจจุบัน (รัน scripts/gen-hints.mjs --check; ถ้าเจ้าของแก้ไฟล์ ต้องรันสร้างใหม่)", () => {
    const out = execFileSync(process.execPath, [path.join(appDir, "scripts/gen-hints.mjs"), "--check"], { cwd: appDir, encoding: "utf8" });
    expect(out).toContain("ตรง: 33 ข้อ × 3 ระดับ");
  });
});
