/**
 * ทดสอบไฟล์ .xlsx ที่เขียนจริง: เขียนด้วย workbookBytes → อ่านกลับด้วย XLSX.read (ตรวจ "ไฟล์" ไม่ใช่แค่ตัวสร้างแถวใน core)
 * ตาม docs/SCORING.md ข้อ 7: 4 แผ่น หัวตารางครบ ครั้งแรก/ครั้งดีสุดแยกกัน ด่านที่ขาดเป็นเซลล์ว่าง ตัวเลขเป็นตัวเลข ไม่มีชื่อคน
 */
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { SCORE_ROW_NAMES } from "@/core/score-row-names";
import { ATTEMPT_COLUMNS, ERROR_COLUMNS, EXAM_COLUMNS, INDIVIDUAL_COLUMNS, SHEET_NAMES, summarizeErrors } from "@/core";
import { TEST_ITEMS, answerKey, gradeExam } from "@/core/server";
import type { Attempt, ExamAnswer, OptionId } from "@/core";
import type { ExamSubmission, ExportInput } from "@/core/excel-rows";
import { fakeAttempt, graded } from "@/core/test-helpers";
import type { TeacherSnapshot } from "@/store/types";
import { buildWorkbook, exportFileName, snapshotToExportInput, workbookBytes } from "./xlsx";

const CLASS = "ม.4/2";
const P = (n: number) => ({ classroom: CLASS, studentNumber: n });

// ───────── หัวตารางตามข้อ 7 เขียนเป็นข้อความตรง ๆ (ไม่อ้างอิงค่าคงที่ที่ใช้ในตัวเขียนไฟล์) ─────────
const STAGE = (m: number) => [
  `ด่าน ${m} Cognitive ครั้งแรก`,
  `ด่าน ${m} Procedural ครั้งแรก`,
  `ด่าน ${m} ความแม่นยำครั้งแรก`,
  `ด่าน ${m} คะแนนด่านครั้งแรก`,
  `ด่าน ${m} จำนวนข้อที่เปิดคำใบ้ครั้งแรก`,
  `ด่าน ${m} Cognitive ครั้งดีสุด`,
  `ด่าน ${m} Procedural ครั้งดีสุด`,
  `ด่าน ${m} ความแม่นยำครั้งดีสุด`,
  `ด่าน ${m} คะแนนด่านครั้งดีสุด`,
  `ด่าน ${m} จำนวนข้อที่เปิดคำใบ้ครั้งดีสุด`,
  `ด่าน ${m} จำนวนครั้งที่ทำ`,
  `ด่าน ${m} เวลาครั้งแรก (วินาที)`,
  `ด่าน ${m} สถานะ`,
];
const SPEC_INDIVIDUAL = ["ห้องเรียน", "เลขที่", "คะแนนสอบก่อน", "คะแนนสอบหลัง", ...[1, 2, 3, 4].flatMap(STAGE)];
const SPEC_ATTEMPTS = ["เลขที่", "ด่าน", "ครั้งที่", "ค่าที่คำนวณ", "ค่าที่ชั่ง/ตวงจริง", "ความเข้มข้นที่ได้", "Cognitive", "Procedural", "คะแนนด่าน", "ความแม่นยำ", "รหัสข้อผิดพลาด", "เวลา (วินาที)", "สถานะ", "จำนวนข้อที่เปิดคำใบ้", "ระดับคำใบ้รายข้อ"];
const SPEC_EXAM = ["เลขที่", ...Array.from({ length: 10 }, (_, i) => `ก่อน ข้อ ${i + 1}`), ...Array.from({ length: 10 }, (_, i) => `หลัง ข้อ ${i + 1}`)];
const SPEC_ERRORS = ["ด่าน", "รหัส", "ด้าน", "จำนวนผู้เล่นที่พบ", "คำอธิบาย", "ข้อให้คะแนน", "ทำถูกเอง", "ทำถูกหลังใช้คำใบ้", "ทำผิด"];

// ───────── ข้อมูลทดสอบ: ผู้เล่น 5 คน ─────────
const key = answerKey();
const correctAll = (): ExamAnswer[] => TEST_ITEMS.map((i) => ({ itemId: i.id, optionId: key[i.id] }));
const wrongOf = (o: OptionId): OptionId => (o === "a" ? "b" : "a");
/** ถูกข้อ 1..k ผิดที่เหลือ */
const firstCorrect = (k: number): ExamAnswer[] => TEST_ITEMS.map((i, idx) => ({ itemId: i.id, optionId: idx < k ? key[i.id] : wrongOf(key[i.id]) }));

function scenario(): ExportInput {
  const attempts: Attempt[] = [
    // เลขที่ 1: เล่นครบ 4 ด่าน; ด่าน 2 ทำสองครั้ง ครั้งแรกแย่ (70) ครั้งสองดี (95) → ครั้งแรก ≠ ครั้งดีสุด
    fakeAttempt({ no: 1, mission: 1, accuracy: 88.123456, cognitive: 100, procedural: 90, durationSec: 61, ownCalcValue: null, measuredValue: 10.0004, concentrationMolL: null }),
    fakeAttempt({ no: 1, mission: 2, attemptNo: 1, accuracy: 70, cognitive: 60, procedural: 80, durationSec: 200, codes: ["P-FUNNEL", "E-SIZE"], ownCalcValue: 2.3, measuredValue: 2.338, concentrationMolL: 0.39912 }),
    fakeAttempt({ no: 1, mission: 2, attemptNo: 2, accuracy: 95, cognitive: 100, procedural: 90, durationSec: 150, codes: [] }),
    fakeAttempt({ no: 1, mission: 3, accuracy: 99.5, cognitive: 100, procedural: 100, durationSec: 120 }),
    fakeAttempt({ no: 1, mission: 4, accuracy: 100, cognitive: 100, procedural: 100, durationSec: 140 }),
    // เลขที่ 2: ผ่านด่าน 1-2 พลาดด่าน 3-4 (ไม่ได้ทำเลย)
    fakeAttempt({ no: 2, mission: 1, accuracy: 60, cognitive: 40, procedural: 70, durationSec: 90 }),
    fakeAttempt({ no: 2, mission: 2, accuracy: 55, cognitive: 50, procedural: 60, durationSec: 300, codes: ["C-FACTOR"] }),
    // เลขที่ 3: เล่นด่านเดียวหลายครั้ง: ครั้งที่ 1 เกินขีด (ทำใหม่) ครั้งที่ 2 = 80 ครั้งที่ 3 = 100
    fakeAttempt({ no: 3, mission: 1, attemptNo: 1, status: "redo", cognitive: 50, procedural: 20, durationSec: 40, codes: ["P-OVER"] }),
    fakeAttempt({ no: 3, mission: 1, attemptNo: 2, accuracy: 80, cognitive: 80, procedural: 80, durationSec: 55 }),
    fakeAttempt({ no: 3, mission: 1, attemptNo: 3, accuracy: 100, cognitive: 100, procedural: 100, durationSec: 30 }),
    // เลขที่ 4: เริ่มด่าน 3 แต่ไม่จบ (ไม่เสร็จ)
    fakeAttempt({ no: 4, mission: 3, status: "incomplete", durationSec: null }),
  ];
  const exams: ExamSubmission[] = [
    { player: P(1), phase: "pre", answers: firstCorrect(6) }, // 6/10
    { player: P(1), phase: "post", answers: correctAll() }, // 10/10
    { player: P(2), phase: "pre", answers: firstCorrect(3) }, // 3/10, ไม่มีสอบหลัง
    { player: P(3), phase: "post", answers: [{ itemId: 1, optionId: key[1] }, { itemId: 2, optionId: null }] }, // ตอบ 1 ข้อถูก ข้อ 2 ไม่ตอบ, ไม่มีสอบก่อน
  ];
  // เลขที่ 5 เข้าห้องแต่ไม่ได้ทำอะไรเลย (ไม่มีครั้งที่ทำ ไม่มีข้อสอบ) — อยู่ใน players
  return { players: [P(5), P(4), P(3), P(2), P(1)], attempts, exams: graded(exams) };
}

// ───────── ตัวช่วยอ่านไฟล์ ─────────
function load(input: ExportInput): XLSX.WorkBook {
  return XLSX.read(workbookBytes(input), { type: "array" });
}
const headerOf = (ws: XLSX.WorkSheet): string[] => (XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, blankrows: false })[0] as string[]) ?? [];
function rowsOf(ws: XLSX.WorkSheet): Array<Record<string, XLSX.CellObject | undefined>> {
  const header = headerOf(ws);
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1:A1");
  const out: Array<Record<string, XLSX.CellObject | undefined>> = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const row: Record<string, XLSX.CellObject | undefined> = {};
    header.forEach((h, c) => {
      row[h] = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
    });
    out.push(row);
  }
  return out;
}
/** เซลล์ "ว่างจริง" = ไม่มีเซลล์ในไฟล์ (หรือเป็น stub ว่าง) ไม่ใช่ 0 ไม่ใช่ข้อความ ไม่ใช่สตริงว่าง */
const isBlank = (c: XLSX.CellObject | undefined) => c === undefined || c.t === "z";
const num = (c: XLSX.CellObject | undefined): number => {
  expect(c, "ต้องมีเซลล์").toBeDefined();
  expect(c!.t, `ชนิดเซลล์ ${JSON.stringify(c)}`).toBe("n");
  expect(typeof c!.v).toBe("number");
  return c!.v as number;
};
const text = (c: XLSX.CellObject | undefined): string => {
  expect(c, "ต้องมีเซลล์").toBeDefined();
  expect(c!.t).toBe("s");
  return String(c!.v);
};

describe("ไฟล์ .xlsx: โครงสร้าง", () => {
  const wb = load(scenario());

  it("เป็นไฟล์ xlsx จริง (ZIP: PK) และมี 4 แผ่นตามชื่อและลำดับใน SHEET_NAMES", () => {
    const bytes = workbookBytes(scenario());
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(1000);
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
    expect(wb.SheetNames).toEqual([SHEET_NAMES.individual, SHEET_NAMES.attempts, SHEET_NAMES.exam, SHEET_NAMES.errors]);
    // และตรงกับชื่อตาม SCORING.md ข้อ 7 ที่เขียนตรง ๆ
    expect(wb.SheetNames).toEqual(["รายบุคคล", "ทุกครั้งที่ทำ", "ข้อสอบ", "สรุปข้อผิดพลาด"]);
  });

  it("แถวหัวตารางครบทุกคอลัมน์ตรงตามข้อ 7 (เทียบทั้งข้อความที่เขียนตรง ๆ และค่าคงที่ของ core)", () => {
    expect(headerOf(wb.Sheets["รายบุคคล"])).toEqual(SPEC_INDIVIDUAL);
    expect(headerOf(wb.Sheets["ทุกครั้งที่ทำ"])).toEqual(SPEC_ATTEMPTS);
    expect(headerOf(wb.Sheets["ข้อสอบ"])).toEqual(SPEC_EXAM);
    expect(headerOf(wb.Sheets["สรุปข้อผิดพลาด"])).toEqual(SPEC_ERRORS);
    expect(SPEC_INDIVIDUAL).toEqual(INDIVIDUAL_COLUMNS);
    expect(SPEC_ATTEMPTS).toEqual(ATTEMPT_COLUMNS);
    expect(SPEC_EXAM).toEqual(EXAM_COLUMNS);
    expect(SPEC_ERRORS).toEqual(ERROR_COLUMNS);
    expect(SPEC_INDIVIDUAL).toHaveLength(56);
    expect(SPEC_EXAM).toHaveLength(21);
  });

  it("ข้อมูลว่าง (ไม่มีผู้เล่น/ครั้ง/ข้อสอบ): ยังมี 4 แผ่นและหัวตารางครบ แผ่นรายบุคคล/ข้อสอบ/ทุกครั้งไม่มีแถวข้อมูล", () => {
    const empty = load({ players: [], attempts: [], exams: [] });
    expect(empty.SheetNames).toHaveLength(4);
    expect(headerOf(empty.Sheets["รายบุคคล"])).toEqual(SPEC_INDIVIDUAL);
    expect(headerOf(empty.Sheets["ทุกครั้งที่ทำ"])).toEqual(SPEC_ATTEMPTS);
    expect(headerOf(empty.Sheets["ข้อสอบ"])).toEqual(SPEC_EXAM);
    expect(headerOf(empty.Sheets["สรุปข้อผิดพลาด"])).toEqual(SPEC_ERRORS);
    expect(rowsOf(empty.Sheets["รายบุคคล"])).toHaveLength(0);
    expect(rowsOf(empty.Sheets["ทุกครั้งที่ทำ"])).toHaveLength(0);
    expect(rowsOf(empty.Sheets["ข้อสอบ"])).toHaveLength(0);
  });

  it("buildWorkbook ให้ผลเดียวกับไฟล์ที่เขียน", () => {
    expect(buildWorkbook(scenario()).SheetNames).toEqual(wb.SheetNames);
  });
});

describe("แผ่น 'รายบุคคล'", () => {
  const wb = load(scenario());
  const rows = rowsOf(wb.Sheets["รายบุคคล"]);
  const byNo = (n: number) => rows.find((r) => r["เลขที่"]?.v === n)!;

  it("หนึ่งแถวต่อผู้เล่นในห้อง (รวมคนที่ไม่ได้ทำอะไร) เรียงตามเลขที่ น้อย → มาก", () => {
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => num(r["เลขที่"]))).toEqual([1, 2, 3, 4, 5]);
    for (const r of rows) expect(text(r["ห้องเรียน"])).toBe(CLASS);
  });

  it("ครั้งแรกและครั้งดีสุดแยกกันจริง: เลขที่ 1 ด่าน 2 ครั้งแรก 70/60/80 ต่างจากครั้งดีสุด 95/100/90", () => {
    const r = byNo(1);
    expect(num(r["ด่าน 2 Cognitive ครั้งแรก"])).toBe(60);
    expect(num(r["ด่าน 2 Procedural ครั้งแรก"])).toBe(80);
    expect(num(r["ด่าน 2 ความแม่นยำครั้งแรก"])).toBe(70);
    expect(num(r["ด่าน 2 Cognitive ครั้งดีสุด"])).toBe(100);
    expect(num(r["ด่าน 2 Procedural ครั้งดีสุด"])).toBe(90);
    expect(num(r["ด่าน 2 ความแม่นยำครั้งดีสุด"])).toBe(95);
    expect(num(r["ด่าน 2 จำนวนครั้งที่ทำ"])).toBe(2);
    expect(num(r["ด่าน 2 เวลาครั้งแรก (วินาที)"])).toBe(200); // เวลาของครั้งแรก ไม่ใช่ครั้งดีสุด (150)
    expect(text(r["ด่าน 2 สถานะ"])).toBe("เสร็จ");
    // ด่านที่ทำครั้งเดียว ครั้งแรก = ครั้งดีสุด
    expect(num(r["ด่าน 1 ความแม่นยำครั้งแรก"])).toBe(num(r["ด่าน 1 ความแม่นยำครั้งดีสุด"]));
  });

  it("เลขที่ 3 ด่าน 1: ครั้งแรกเกินขีด (ความแม่นยำว่าง) แต่ครั้งดีสุดคือครั้งที่ 3 (100) จำนวนครั้ง 3 เวลาเป็นของครั้งแรก", () => {
    const r = byNo(3);
    expect(num(r["ด่าน 1 Cognitive ครั้งแรก"])).toBe(50);
    expect(num(r["ด่าน 1 Procedural ครั้งแรก"])).toBe(20);
    expect(isBlank(r["ด่าน 1 ความแม่นยำครั้งแรก"])).toBe(true); // เกินขีด = ไม่มีความแม่นยำ ไม่ใช่ 0
    expect(num(r["ด่าน 1 ความแม่นยำครั้งดีสุด"])).toBe(100);
    expect(num(r["ด่าน 1 Cognitive ครั้งดีสุด"])).toBe(100);
    expect(num(r["ด่าน 1 จำนวนครั้งที่ทำ"])).toBe(3);
    expect(num(r["ด่าน 1 เวลาครั้งแรก (วินาที)"])).toBe(40);
    expect(text(r["ด่าน 1 สถานะ"])).toBe("เสร็จ");
  });

  it("ด่านที่ขาด/ไม่เสร็จ: ค่าคะแนนและเวลาเป็นเซลล์ว่าง (ไม่ใช่ 0 หรือข้อความ) สถานะ 'ไม่ได้ทำ'/'ไม่เสร็จ'", () => {
    const scoreCols = (m: number) => [`ด่าน ${m} Cognitive ครั้งแรก`, `ด่าน ${m} Procedural ครั้งแรก`, `ด่าน ${m} ความแม่นยำครั้งแรก`, `ด่าน ${m} Cognitive ครั้งดีสุด`, `ด่าน ${m} Procedural ครั้งดีสุด`, `ด่าน ${m} ความแม่นยำครั้งดีสุด`, `ด่าน ${m} เวลาครั้งแรก (วินาที)`];
    // เลขที่ 2 พลาดด่าน 3-4
    for (const m of [3, 4]) {
      for (const c of scoreCols(m)) expect(isBlank(byNo(2)[c]), `เลขที่ 2 ${c}`).toBe(true);
      expect(text(byNo(2)[`ด่าน ${m} สถานะ`])).toBe("ไม่ได้ทำ");
      expect(num(byNo(2)[`ด่าน ${m} จำนวนครั้งที่ทำ`])).toBe(0);
    }
    // เลขที่ 4 เริ่มด่าน 3 แต่ไม่จบ
    for (const c of scoreCols(3)) expect(isBlank(byNo(4)[c]), `เลขที่ 4 ${c}`).toBe(true);
    expect(text(byNo(4)["ด่าน 3 สถานะ"])).toBe("ไม่เสร็จ");
    expect(num(byNo(4)["ด่าน 3 จำนวนครั้งที่ทำ"])).toBe(1);
    // เลขที่ 5 ไม่ได้ทำอะไรเลย: ทุกด่านว่าง
    for (const m of [1, 2, 3, 4]) {
      for (const c of scoreCols(m)) expect(isBlank(byNo(5)[c]), `เลขที่ 5 ${c}`).toBe(true);
      expect(text(byNo(5)[`ด่าน ${m} สถานะ`])).toBe("ไม่ได้ทำ");
    }
    // ไม่มีเซลล์ใดในแผ่นที่เป็นข้อความว่าง ศูนย์ปลอม หรือคำว่า null/undefined/NaN
    const range = XLSX.utils.decode_range(wb.Sheets["รายบุคคล"]["!ref"]!);
    for (let r = range.s.r; r <= range.e.r; r++) {
      for (let c = range.s.c; c <= range.e.c; c++) {
        const cell = wb.Sheets["รายบุคคล"][XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
        if (cell?.t === "s") expect(String(cell.v)).not.toMatch(/^(null|undefined|NaN|-|N\/A)?$/i);
      }
    }
  });

  it("คะแนนสอบก่อน/หลัง: ตัวเลขตรงกับคะแนนจริง ไม่มีสอบ = ว่าง", () => {
    expect(num(byNo(1)["คะแนนสอบก่อน"])).toBe(6);
    expect(num(byNo(1)["คะแนนสอบหลัง"])).toBe(10);
    expect(num(byNo(2)["คะแนนสอบก่อน"])).toBe(3);
    expect(isBlank(byNo(2)["คะแนนสอบหลัง"])).toBe(true);
    expect(isBlank(byNo(3)["คะแนนสอบก่อน"])).toBe(true);
    expect(num(byNo(3)["คะแนนสอบหลัง"])).toBe(1);
    expect(isBlank(byNo(5)["คะแนนสอบก่อน"])).toBe(true);
    expect(isBlank(byNo(5)["คะแนนสอบหลัง"])).toBe(true);
  });

  it("ตัวเลขเป็นชนิดตัวเลข (t = 'n') ทุกคอลัมน์ตัวเลข ส่วนข้อความเป็นข้อความ", () => {
    const numeric = /Cognitive|Procedural|ความแม่นยำ|จำนวนครั้งที่ทำ|เวลา|คะแนนสอบ|^เลขที่$/;
    const textual = /สถานะ|^ห้องเรียน$/;
    let numericCells = 0;
    for (const r of rows) {
      for (const [h, cell] of Object.entries(r)) {
        if (isBlank(cell)) continue;
        if (textual.test(h)) expect(cell!.t, `${h} ต้องเป็นข้อความ`).toBe("s");
        else if (numeric.test(h)) {
          expect(cell!.t, `${h} = ${JSON.stringify(cell!.v)} ต้องเป็นตัวเลข`).toBe("n");
          expect(Number.isFinite(cell!.v as number)).toBe(true);
          numericCells += 1;
        }
      }
    }
    expect(numericCells).toBeGreaterThan(60);
  });
});

describe("แผ่น 'ทุกครั้งที่ทำ'", () => {
  const wb = load(scenario());
  const rows = rowsOf(wb.Sheets["ทุกครั้งที่ทำ"]);

  it("หนึ่งแถวต่อหนึ่งครั้ง เรียงตามเลขที่ → ด่าน → ครั้งที่", () => {
    expect(rows).toHaveLength(scenario().attempts.length); // 11
    const keys = rows.map((r) => [num(r["เลขที่"]), num(r["ด่าน"]), num(r["ครั้งที่"])]);
    const sorted = [...keys].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    expect(keys).toEqual(sorted);
    expect(keys.filter((k) => k[0] === 1 && k[1] === 2)).toEqual([
      [1, 2, 1],
      [1, 2, 2],
    ]);
  });

  it("ค่าที่คำนวณ/ชั่งจริง/ความเข้มข้น/คะแนน 3 ค่า/รหัสข้อผิดพลาด/เวลา/สถานะ ตรงกับข้อมูล (ตัวเลขเป็นตัวเลข)", () => {
    const find = (n: number, m: number, no: number) => rows.find((r) => r["เลขที่"]?.v === n && r["ด่าน"]?.v === m && r["ครั้งที่"]?.v === no)!;
    const a = find(1, 2, 1);
    expect(num(a["ค่าที่คำนวณ"])).toBe(2.3);
    expect(num(a["ค่าที่ชั่ง/ตวงจริง"])).toBe(2.338);
    expect(num(a["ความเข้มข้นที่ได้"])).toBeCloseTo(0.39912, 5);
    expect(num(a["Cognitive"])).toBe(60);
    expect(num(a["Procedural"])).toBe(80);
    expect(num(a["ความแม่นยำ"])).toBe(70);
    expect(text(a["รหัสข้อผิดพลาด"])).toBe("P-FUNNEL, E-SIZE");
    expect(num(a["เวลา (วินาที)"])).toBe(200);
    expect(text(a["สถานะ"])).toBe("เสร็จ");
    // ความแม่นยำปัดตามที่กำหนด (ไม่ส่งเลขทศนิยมยาวลงไฟล์)
    const b = find(1, 1, 1);
    expect(num(b["ความแม่นยำ"])).toBeCloseTo(88.12, 2);
    expect(String(b["ความแม่นยำ"]?.v).length).toBeLessThanOrEqual(8);
    // ไม่มีค่าที่คำนวณเอง = ช่องว่าง (ไม่ใช่ 0)
    expect(isBlank(b["ค่าที่คำนวณ"])).toBe(true);
    expect(isBlank(b["ความเข้มข้นที่ได้"])).toBe(true);
    // ครั้งเกินขีด: ความแม่นยำว่าง แต่คะแนน Cognitive/Procedural มี และสถานะ 'ทำใหม่'
    const redo = find(3, 1, 1);
    expect(isBlank(redo["ความแม่นยำ"])).toBe(true);
    expect(num(redo["Cognitive"])).toBe(50);
    expect(text(redo["สถานะ"])).toBe("ทำใหม่ (เกินขีด)");
    expect(text(redo["รหัสข้อผิดพลาด"])).toBe("P-OVER");
    // ครั้งที่ไม่เสร็จ: ไม่มีผลเลย ทุกค่าตัวเลขว่าง
    const inc = find(4, 3, 1);
    for (const c of ["ค่าที่คำนวณ", "ค่าที่ชั่ง/ตวงจริง", "ความเข้มข้นที่ได้", "Cognitive", "Procedural", "ความแม่นยำ", "เวลา (วินาที)"]) expect(isBlank(inc[c]), c).toBe(true);
    expect(text(inc["สถานะ"])).toBe("ไม่เสร็จ");
  });

  it("ไม่มีคอลัมน์ห้องเรียนหรือชื่อในแผ่นนี้ (ใช้เลขที่ล้วน ๆ)", () => {
    expect(headerOf(wb.Sheets["ทุกครั้งที่ทำ"])).not.toContain("ห้องเรียน");
  });
});

describe("แผ่น 'ข้อสอบ'", () => {
  const wb = load(scenario());
  const rows = rowsOf(wb.Sheets["ข้อสอบ"]);
  const byNo = (n: number) => rows.find((r) => r["เลขที่"]?.v === n)!;
  const LABEL: Record<OptionId, string> = { a: "ก", b: "ข", c: "ค", d: "ง" };

  it("หนึ่งแถวต่อผู้เล่น; คำตอบรายข้อเป็นตัวเลือกเดิม ก/ข/ค/ง (ไม่ใช่ตำแหน่งที่สลับ) ข้อที่ไม่ตอบ/ไม่ได้สอบ = ว่าง", () => {
    expect(rows).toHaveLength(5);
    const one = byNo(1);
    for (const it of TEST_ITEMS) {
      const idx = it.id;
      const expectedPre = idx <= 6 ? key[it.id] : wrongOf(key[it.id]);
      expect(text(one[`ก่อน ข้อ ${idx}`])).toBe(LABEL[expectedPre]);
      expect(text(one[`หลัง ข้อ ${idx}`])).toBe(LABEL[key[it.id]]);
    }
    // เลขที่ 3: สอบหลังตอบข้อ 1 ถูก ข้อ 2 ไม่ตอบ ข้อที่เหลือไม่มี; ไม่มีสอบก่อน
    const three = byNo(3);
    expect(text(three["หลัง ข้อ 1"])).toBe(LABEL[key[1]]);
    expect(isBlank(three["หลัง ข้อ 2"])).toBe(true);
    for (let i = 1; i <= 10; i++) expect(isBlank(three[`ก่อน ข้อ ${i}`]), `ก่อน ข้อ ${i}`).toBe(true);
    // เลขที่ 5 ไม่ได้สอบเลย
    for (const h of SPEC_EXAM.slice(1)) expect(isBlank(byNo(5)[h]), h).toBe(true);
  });

  it("คะแนนที่ตรวจจากคำตอบในแผ่นนี้ตรงกับคะแนนในแผ่นรายบุคคล", () => {
    const individual = rowsOf(wb.Sheets["รายบุคคล"]);
    for (const n of [1, 2, 3]) {
      const r = byNo(n);
      const grade = (prefix: string): number | null => {
        const answers: ExamAnswer[] = TEST_ITEMS.flatMap((it) => {
          const c = r[`${prefix} ข้อ ${it.id}`];
          if (isBlank(c)) return [];
          const optionId = (Object.entries(LABEL).find(([, v]) => v === c!.v)?.[0] ?? null) as OptionId | null;
          return [{ itemId: it.id, optionId }];
        });
        return answers.length === 0 ? null : gradeExam(answers).score;
      };
      const ind = individual.find((x) => x["เลขที่"]?.v === n)!;
      const pre = grade("ก่อน");
      const post = grade("หลัง");
      if (pre === null) expect(isBlank(ind["คะแนนสอบก่อน"])).toBe(true);
      else expect(num(ind["คะแนนสอบก่อน"])).toBe(pre);
      if (post === null) expect(isBlank(ind["คะแนนสอบหลัง"])).toBe(true);
      else expect(num(ind["คะแนนสอบหลัง"])).toBe(post);
    }
  });
});

describe("แผ่น 'สรุปข้อผิดพลาด'", () => {
  it("แถวต่อ (ด่าน, รหัส) นับจำนวนผู้เล่นที่พบจากครั้งแรกของแต่ละคน ตรงกับ summarizeErrors; ตัวเลขเป็นตัวเลข", () => {
    const input = scenario();
    const rows = rowsOf(load(input).Sheets["สรุปข้อผิดพลาด"]);
    const summary = summarizeErrors(input.attempts);
    expect(rows).toHaveLength(summary.rows.length);
    expect(rows.length).toBeGreaterThan(8);
    rows.forEach((r, i) => {
      expect(num(r["ด่าน"])).toBe(summary.rows[i].mission);
      expect(text(r["รหัส"])).toBe(summary.rows[i].code);
      expect(num(r["จำนวนผู้เล่นที่พบ"])).toBe(summary.rows[i].playerCount);
      expect(["Calculation", "Equipment", "Procedural"]).toContain(text(r["ด้าน"]));
      expect(text(r["คำอธิบาย"]).length).toBeGreaterThan(3);
    });
    const find = (m: number, code: string) => rows.find((r) => r["ด่าน"]?.v === m && r["รหัส"]?.v === code)!;
    // เลขที่ 1 ด่าน 2 ครั้งแรกพบ P-FUNNEL และ E-SIZE; เลขที่ 2 ด่าน 2 พบ C-FACTOR
    expect(num(find(2, "P-FUNNEL")["จำนวนผู้เล่นที่พบ"])).toBe(1);
    expect(num(find(2, "E-SIZE")["จำนวนผู้เล่นที่พบ"])).toBe(1);
    expect(num(find(2, "C-FACTOR")["จำนวนผู้เล่นที่พบ"])).toBe(1);
  });
});

describe("ไม่มีชื่อคน (ADR 0001)", () => {
  const NAME_LIKE = /ชื่อ|นามสกุล|ชื่อเล่น|รหัสนักเรียน|name|nick|surname|student[\s_-]?id|email|อีเมล|เบอร์|โทร/i;

  it("ไม่มีหัวคอลัมน์ใดเป็นชื่อ/นามสกุล/ชื่อเล่น/รหัสนักเรียน ในทั้ง 4 แผ่น", () => {
    const wb = load(scenario());
    for (const name of wb.SheetNames) for (const h of headerOf(wb.Sheets[name])) expect(h, `${name}: ${h}`).not.toMatch(NAME_LIKE);
  });

  it("แม้ข้อมูลต้นทางมีฟิลด์ชื่อแฝงมา (ผู้เล่น/ครั้งที่ทำ/ข้อสอบ) ไฟล์ก็ไม่มีข้อความนั้นเลย (เขียนเฉพาะคอลัมน์ตามข้อ 7)", () => {
    const traps = ["สมชาย-ใจดี-TRAP", "somsri_nick_TRAP", "STUDENTID-6401234-TRAP", "DEVICE-TOKEN-TRAP"];
    const base = scenario();
    const polluted: ExportInput = {
      players: base.players!.map((p, i) => ({ ...p, name: traps[0], nickname: traps[1], studentId: traps[2], deviceToken: traps[3], i }) as never),
      attempts: base.attempts.map((a) => ({ ...a, player: { ...a.player, name: traps[0], nickname: traps[1] }, deviceToken: traps[3], note: traps[0] }) as never),
      exams: base.exams!.map((e) => ({ ...e, player: { ...e.player, name: traps[0], studentId: traps[2] }, name: traps[0] }) as never),
    };
    const wb = load(polluted);
    const all: string[] = [];
    for (const name of wb.SheetNames) {
      for (const row of XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1 })) for (const v of row) all.push(String(v));
    }
    const joined = all.join("\n");
    for (const t of traps) expect(joined).not.toContain(t);
    // และผลเหมือนกับข้อมูลที่ไม่ปน
    const clean = load(base);
    for (const name of wb.SheetNames) expect(XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1 })).toEqual(XLSX.utils.sheet_to_json(clean.Sheets[name], { header: 1 }));
  });

  it("ข้อความทั้งหมดในไฟล์มาจากชุดคำที่รู้จักเท่านั้น (ห้องเรียน/สถานะ/รหัสข้อผิดพลาด/ตัวเลือก/คำอธิบายรหัส/ด้าน) ไม่มีสตริงอื่นที่ดูเป็นชื่อคน", () => {
    const wb = load(scenario());
    const header = new Set(wb.SheetNames.flatMap((n) => headerOf(wb.Sheets[n])));
    const known = new Set<string>(["", CLASS, "เสร็จ", "ไม่เสร็จ", "ไม่ได้ทำ", "ทำใหม่ (เกินขีด)", "ก", "ข", "ค", "ง", "Calculation", "Equipment", "Procedural", "P-FUNNEL, E-SIZE", "P-OVER"]); // "" = ไม่มีรหัสข้อผิดพลาด
    const errorCode = /^[A-Z]-[A-Z0-9-]+$/;
    const rowNames = new Set<string>(Object.values(SCORE_ROW_NAMES));
    for (const name of wb.SheetNames) {
      const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1 });
      aoa.slice(1).forEach((row) => {
        row.forEach((v, c) => {
          if (typeof v !== "string") return;
          const col = (aoa[0] as string[])[c];
          if (col === "คำอธิบาย") return; // คำอธิบายรหัสข้อผิดพลาดจาก core (ข้อความคงที่)
          // 7d: ชื่อข้อให้คะแนน (ข้อความคงที่ 33 ข้อ) และ "ชื่อข้อ: ระดับ N; ..." ต้องประกอบจากชื่อข้อที่รู้จักเท่านั้น
          if (col === "ข้อให้คะแนน" || col === "ระดับคำใบ้รายข้อ") {
            if (v === "") return;
            const parts = v.split("; ").map((x) => x.replace(/: ระดับ [123]$/, ""));
            expect(parts.every((x) => rowNames.has(x)), `${name}/${col}: ${JSON.stringify(v)}`).toBe(true);
            return;
          }
          expect(known.has(v) || errorCode.test(v) || header.has(v), `${name}/${col}: ${JSON.stringify(v)}`).toBe(true);
        });
      });
    }
  });

  it("snapshotToExportInput: ตัดฟิลด์ที่ไม่ใช่ข้อมูลวิจัย (deviceLocked, joinedPhase) ออก; ไฟล์ไม่มีคอลัมน์เหล่านั้น", () => {
    const base = scenario();
    const snap = {
      players: base.players!.map((p) => ({ ...p, deviceLocked: true, joinedPhase: "lobby" as const })),
      attempts: base.attempts,
      exams: base.exams!.map((e) => ({ player: e.player, phase: e.phase, answers: e.answers })),
    } as Pick<TeacherSnapshot, "players" | "attempts" | "exams">;
    const input = snapshotToExportInput(snap);
    for (const p of input.players!) expect(Object.keys(p).sort()).toEqual(["classroom", "studentNumber"]);
    const wb = load(input);
    for (const name of wb.SheetNames) for (const h of headerOf(wb.Sheets[name])) expect(h).not.toMatch(/deviceLocked|joinedPhase|ล็อก|อุปกรณ์/);
  });
});

describe("exportFileName", () => {
  it("ชื่อไฟล์ปลอดภัย (ไม่มี / \\ : * ? \" < > | ช่องว่าง) มีวันที่และ .xlsx; ชื่อห้องว่างใช้ room", () => {
    const d = new Date(2026, 10, 17, 9, 30);
    expect(exportFileName("ม.4/2", d)).toBe("chemcraft-ม.4-2-20261117.xlsx");
    expect(exportFileName('ม.4 / "2": ห้อง*พิเศษ?', d)).toBe("chemcraft-ม.4-2-ห้อง-พิเศษ-20261117.xlsx");
    expect(exportFileName("   ", d)).toBe("chemcraft-room-20261117.xlsx");
    expect(exportFileName("///", d)).toBe("chemcraft-room-20261117.xlsx");
    expect(exportFileName("ม.4/2", new Date(2027, 0, 5))).toBe("chemcraft-ม.4-2-20270105.xlsx");
  });
});
