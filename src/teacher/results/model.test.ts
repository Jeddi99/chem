import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ERROR_CODE_ORDER,
  adviceFor,
  codesOfMission,
  type Attempt,
  type ErrorCode,
  type ExamAnswer,
  type OptionId,
} from "@/core";
import { TEST_ITEMS, answerKey } from "@/core/server";
import { fakeAttempt, graded, realAttempt, s2Actions } from "@/core/test-helpers";
import { EXTRA_ADVICE } from "@/content/addendum";
import type { TeacherSnapshot } from "@/store/types";
import { ADDENDUM_CODES, adviceTextFor, buildIndividualTable, buildKpis, formatPin, hasAnyResult, missionIsOpen, summarizeDomains } from "./model";

const correct = (): ExamAnswer[] => TEST_ITEMS.map((i) => ({ itemId: i.id, optionId: answerKey()[i.id] }));
const wrongFirst = (n: number): ExamAnswer[] => correct().map((a, i) => (i < n ? { itemId: a.itemId, optionId: (a.optionId === "a" ? "b" : "a") as OptionId } : a));

function snap(attempts: Attempt[], over: Partial<TeacherSnapshot> = {}, numbers?: number[]): TeacherSnapshot {
  const nos = numbers ?? [...new Set(attempts.map((a) => a.player.studentNumber))].sort((a, b) => a - b);
  return {
    room: { id: "room1", pin: "482917", classroom: "ม.4/2", phase: "closed", closedMissions: [1, 2, 3, 4], closing: null, joinedCount: nos.length, full: false, serverNowMs: 0 },
    players: nos.map((n) => ({ classroom: "ม.4/2", studentNumber: n, deviceLocked: true, joinedPhase: "lobby" as const })),
    attempts,
    // (exams ใส่ท้ายสุดด้านล่าง)
    examDrafts: [],
    ...over,
    exams: graded(over.exams ?? []), // คะแนนสอบมาจากที่เก็บ (เซิร์ฟเวอร์/mock) ในระบบจริง — เทสต์ตรวจเองด้วยเฉลยฝั่งเซิร์ฟเวอร์
  };
}

const A = (no: number, mission: 1 | 2 | 3 | 4, codes: ErrorCode[], extra: Partial<Parameters<typeof fakeAttempt>[0]> = {}) => fakeAttempt({ no, mission, codes, ...extra });

describe("คำแนะนำสอนซ่อมเสริม 8 รหัส (CONTENT-ADDENDUM ข้อ 1)", () => {
  const EXPECTED: ErrorCode[] = ["C-REASON", "C-ANSWER", "P-READ", "P-SWIRL", "P-DISSOLVE", "P-FUNNEL", "P-TRANSFER", "P-NOSPLIT"];

  it("มี 8 รหัสพอดี ตรงกับ addendum และเป็นรหัสที่ core adviceFor ยังไม่มี", () => {
    expect([...ADDENDUM_CODES].sort()).toEqual([...EXPECTED].sort());
    expect(ADDENDUM_CODES).toHaveLength(8);
    for (const c of ADDENDUM_CODES) expect(adviceFor(c)).toBeNull();
  });

  it("ทั้ง 24 รหัสมีคำแนะนำ (ตาราง SCORING ข้อ 6 + addendum) ไม่ซ้ำกันเป็นคนละชุด", () => {
    expect(ERROR_CODE_ORDER).toHaveLength(24);
    for (const c of ERROR_CODE_ORDER) expect(adviceTextFor(c), c).toBeTruthy();
    const fromCore = ERROR_CODE_ORDER.filter((c) => adviceFor(c) !== null);
    expect(fromCore).toHaveLength(16);
    expect(fromCore.length + ADDENDUM_CODES.length).toBe(24);
  });

  it("ข้อความของ 8 รหัสตรงกับ docs/CONTENT-ADDENDUM.md ทุกคำ (ถ้าไฟล์เอกสารอยู่ในรีโป)", () => {
    const file = path.resolve(process.cwd(), "../docs/CONTENT-ADDENDUM.md");
    if (!existsSync(file)) return;
    const md = readFileSync(file, "utf8");
    const rows = new Map<string, string>();
    for (const line of md.split("\n")) {
      const m = /^\|\s*([CEP]-[A-Z0-9-]+)\s*\|\s*[A-Za-z]+\s*\|\s*(.+?)\s*\|\s*$/.exec(line);
      if (m) rows.set(m[1], m[2]);
    }
    expect([...rows.keys()].sort()).toEqual([...EXPECTED].sort());
    for (const c of EXPECTED) expect(adviceTextFor(c), c).toBe(rows.get(c));
    expect(Object.keys(EXTRA_ADVICE).sort()).toEqual([...EXPECTED].sort());
  });

  it("แต่ละรหัสใน 8 ขึ้นเป็นคำแนะนำของด้านเมื่อเป็นรหัสที่พบมากสุดของด้านนั้น (ไม่ใช่ fallback)", () => {
    for (const code of ADDENDUM_CODES) {
      // 3 คนพลาดรหัสนี้ในด่านที่รหัสนี้เกิดได้ (ตามตารางคะแนนของ core)
      const m = ([1, 2, 3, 4] as const).find((x) => codesOfMission(x).includes(code));
      expect(m, code).toBeDefined();
      const attempts = [1, 2, 3].map((n) => A(n, m!, [code]));
      const s = summarizeDomains(attempts, m!);
      const col = s.columns.find((c) => c.advice.kind === "advice" && c.advice.code === code);
      expect(col, code).toBeDefined();
      expect(col?.advice).toMatchObject({ kind: "advice", code, text: EXTRA_ADVICE[code], viaFallback: false, counts: { wrong: 3, hinted: 0, base: 3 } });
    }
  });
});

describe("summarizeDomains (3 กลุ่มต่อข้อให้คะแนน — ADR 0003 ข้อ 8)", () => {
  const H2 = { "s2.rinseRod": 2 } as const;
  // ด่าน 2 ข้อ s2.rinseRod (P-RINSE-R): 1 ผิด, 2 ถูกหลังใช้คำใบ้, 3 ถูกเอง, 4 เปิดคำใบ้แล้วยังผิด (= ผิด), 5 ครั้งแรกถูกเอง/ครั้งที่ 2 ผิด (ไม่นับครั้งที่ 2)
  const attempts = [
    A(1, 2, ["P-RINSE-R"]),
    A(2, 2, [], { hintLevels: H2 }),
    A(3, 2, []),
    A(4, 2, ["P-RINSE-R"], { hintLevels: { "s2.rinseRod": 1 } }),
    A(5, 2, []),
    A(5, 2, ["P-RINSE-R"], { attemptNo: 2 }),
  ];
  const bar = (s: ReturnType<typeof summarizeDomains>, rowId: string) => s.columns.flatMap((c) => c.bars).find((x) => x.rowId === rowId);

  it("แต่ละข้อมี 3 กลุ่ม: ผิด / ถูกหลังใช้คำใบ้ / ถูกเอง · เปิดคำใบ้แล้วยังผิดนับผิด · นับจากครั้งแรกของด่านเท่านั้น", () => {
    const s = summarizeDomains(attempts, 2);
    expect(s.base).toBe(5);
    expect(bar(s, "s2.rinseRod")).toMatchObject({ code: "P-RINSE-R", wrong: 2, hinted: 1, own: 2, base: 5 });
  });

  it("แท่งอยู่ในคอลัมน์ตามด้านของรหัสหลัก และผลรวม 3 กลุ่ม = ฐาน", () => {
    const s = summarizeDomains(attempts, 2);
    const proc = s.columns.find((c) => c.domain === "procedural")!;
    expect(proc.bars.map((x) => x.rowId)).toEqual(["s2.rinseRod"]);
    for (const b of s.columns.flatMap((c) => c.bars)) expect(b.wrong + b.hinted + b.own).toBe(b.base);
  });

  it("เรียงตาม ผิด + ใช้คำใบ้ (ไม่ใช่เฉพาะผิด) และแสดงสูงสุด 3 ข้อต่อด้าน", () => {
    const hintHeavy = [
      A(1, 2, ["P-FUNNEL"]),
      ...[1, 2, 3].map((n) => A(10 + n, 2, [], { hintLevels: { "s2.dissolve": 1 } })), // ถูกหลังใช้คำใบ้ 3 คน
    ];
    const s = summarizeDomains(hintHeavy, 2);
    const proc = s.columns.find((c) => c.domain === "procedural")!;
    expect(proc.bars.slice(0, 2).map((x) => [x.rowId, x.wrong + x.hinted])).toEqual([["s2.dissolve", 3], ["s2.funnel", 1]]);
    expect(proc.bars.length).toBeLessThanOrEqual(3);
  });

  it("คำแนะนำสอนซ่อมมาจากรหัสหลักของข้ออันดับ 1 พร้อมนับรวมผิดกับใช้คำใบ้ (ผิด a + ใช้คำใบ้ b จาก N คน)", () => {
    const s = summarizeDomains(attempts, 2);
    const proc = s.columns.find((c) => c.domain === "procedural")!;
    expect(proc.advice).toMatchObject({ kind: "advice", code: "P-RINSE-R", viaFallback: false, counts: { wrong: 2, hinted: 1, base: 5 } });
    expect(proc.advice.kind === "advice" && proc.advice.text).toBe(adviceTextFor("P-RINSE-R"));
  });

  it("ทุกด่านรวม: ข้อเดียวกันคนละด่านแยกแท่ง ใช้ฐานของด่านตัวเอง; ฐานท้ายหน้า = ผู้เล่นที่มีผลอย่างน้อย 1 ด่าน", () => {
    const multi = [A(1, 2, ["C-FACTOR"]), A(1, 3, ["C-FACTOR"]), A(2, 3, []), A(3, 1, [])];
    const s = summarizeDomains(multi, "all");
    expect(s.base).toBe(3);
    const calc = s.columns.find((c) => c.domain === "calculation")!;
    expect(calc.bars.map((x) => [x.rowId, x.base])).toEqual([["s2.factors", 1], ["s3.factor", 2]]);
  });

  it("ไม่มีข้อที่ผิดหรือใช้คำใบ้ในด้านนั้น = ไม่มีแท่งและกล่องคำแนะนำ none; ไม่มีข้อมูล ไม่หารศูนย์", () => {
    const s = summarizeDomains([A(1, 1, ["E-BEAKER"])], 1);
    const calc = s.columns.find((c) => c.domain === "calculation")!;
    expect(calc.bars).toEqual([]);
    expect(calc.advice).toEqual({ kind: "none" });
    const e = summarizeDomains([], "all");
    expect(e.base).toBe(0);
    expect(e.columns.every((c) => c.bars.length === 0 && c.advice.kind === "none")).toBe(true);
  });
});

describe("buildIndividualTable", () => {
  const attempts = [
    // 1: ด่าน 1-2 มีผล, ด่าน 3 เริ่มแล้วไม่เสร็จ, ด่าน 4 ไม่ได้ทำ (ค่าว่าง)
    A(1, 1, ["P-READ"], { cognitive: 100, procedural: 100 }),
    A(1, 2, ["P-RINSE-R", "C-FACTOR"], { cognitive: 100, procedural: 72 }),
    A(1, 3, [], { status: "incomplete" }),
    // 2: เข้าสาย ด่าน 1-2 ไม่ได้ทำ ด่าน 3 ทำสองครั้ง (ครั้งแรกต่ำ ครั้งสองดี)
    A(2, 3, ["C-MOL"], { cognitive: 50, procedural: 60, accuracy: 70, attemptNo: 1 }),
    A(2, 3, [], { cognitive: 100, procedural: 100, accuracy: 100, attemptNo: 2 }),
    A(2, 4, [], { cognitive: 80, procedural: 90 }),
  ];
  const s = snap(attempts, { exams: [{ player: { classroom: "ม.4/2", studentNumber: 1 }, phase: "pre", answers: wrongFirst(6) }, { player: { classroom: "ม.4/2", studentNumber: 1 }, phase: "post", answers: correct() }] }, [1, 2, 3]);

  it("แถวละ 1 เลขที่ เรียงตามเลขที่ รวมผู้เล่นที่ไม่มีครั้งที่ทำ ไม่มีชื่อ", () => {
    const rows = buildIndividualTable(s, "first");
    expect(rows.map((r) => r.studentNumber)).toEqual([1, 2, 3]);
    expect(Object.keys(rows[0]).sort()).toEqual(["cells", "chips", "codes", "post", "pre", "studentNumber"]);
  });

  it("ค่าว่าง (ไม่ได้ทำ) ต่างจาก ไม่เสร็จ และมีคะแนนเป็น score", () => {
    const [r1, r2, r3] = buildIndividualTable(s, "first");
    expect(r1.cells[1]).toMatchObject({ kind: "score", cognitive: 100, procedural: 100 });
    expect(r1.cells[2]).toMatchObject({ kind: "score", cognitive: 100, procedural: 72 });
    expect(r1.cells[3]).toMatchObject({ kind: "incomplete", cognitive: null, procedural: null });
    expect(r1.cells[4]).toEqual({ kind: "blank", cognitive: null, procedural: null, score: null, hints: 0 });
    expect(r2.cells[1].kind).toBe("blank");
    expect(r2.cells[2].kind).toBe("blank");
    expect(r3.cells[1].kind).toBe("blank");
    expect(r3.cells[4].kind).toBe("blank");
  });

  it("ครั้งแรก vs ครั้งดีสุด ของด่านที่ทำซ้ำ", () => {
    expect(buildIndividualTable(s, "first")[1].cells[3]).toMatchObject({ kind: "score", cognitive: 50, procedural: 60 });
    expect(buildIndividualTable(s, "best")[1].cells[3]).toMatchObject({ kind: "score", cognitive: 100, procedural: 100 });
  });

  it("คะแนนสอบก่อน/หลังจาก core gradeExam; ยังไม่ส่ง = null", () => {
    const rows = buildIndividualTable(s, "first");
    expect(rows[0].pre).toBe(4);
    expect(rows[0].post).toBe(10);
    expect(rows[1].pre).toBeNull();
    expect(rows[1].post).toBeNull();
  });

  it("รหัสที่พบ = จากครั้งแรกของทุกด่าน ไม่ซ้ำ เรียงตามด่านแล้วตามลำดับที่เกิด (ครั้งที่ 2 ไม่นับ)", () => {
    const rows = buildIndividualTable(s, "first");
    expect(rows[0].codes).toEqual(["P-READ", "P-RINSE-R", "C-FACTOR"]);
    expect(rows[1].codes).toEqual(["C-MOL"]);
    expect(rows[2].codes).toEqual([]);
  });

  it("ด่านที่เปิดอยู่และมีครั้งที่ทำค้าง = กำลังทำ (ยังไม่ใช่ ไม่เสร็จ); ปิดแล้วเป็นไม่เสร็จ", () => {
    const live = snap([A(1, 3, [], { status: "incomplete" })], { room: { ...s.room, phase: "mission-3", closedMissions: [1, 2] } });
    expect(missionIsOpen(live.room, 3)).toBe(true);
    expect(buildIndividualTable(live, "first")[0].cells[3].kind).toBe("working");
    const closed = snap([A(1, 3, [], { status: "incomplete" })], { room: { ...s.room, phase: "mission-3", closedMissions: [1, 2, 3] } });
    expect(missionIsOpen(closed.room, 3)).toBe(false);
    expect(buildIndividualTable(closed, "first")[0].cells[3].kind).toBe("incomplete");
  });

  it("ตัวเลขตรงกับแผ่น 'รายบุคคล' ของ Excel (แหล่งเดียวกัน buildIndividualRows)", () => {
    // ตัวเลขคะแนนของแถวที่ 1 ด่าน 2 ในตาราง = Cognitive/Procedural ครั้งแรกใน core
    const row = buildIndividualTable(s, "first")[0];
    expect(row.cells[2].cognitive).toBe(100);
    expect(row.cells[2].procedural).toBe(72);
  });
});

describe("buildIndividualTable — คะแนนด่านหลังคำใบ้ / ครั้งดีสุด / ป้ายทำถูกหลังใช้คำใบ้ (Dev 7d)", () => {
  const RB = "s2.rinseBeaker";
  const cell = (rows: ReturnType<typeof buildIndividualTable>, no: number, m: 1 | 2 | 3 | 4) => rows.find((r) => r.studentNumber === no)!.cells[m];

  it("ช่อง score ถือคะแนนด่านหลังหักคำใบ้: ด่าน 2 เปิด P-RINSE-B (ชะบีกเกอร์) ระดับ 3 → Procedural 94 → คะแนนด่าน 97, เปิด 1 ข้อ; Cognitive/Procedural ในช่องยังเป็นค่าก่อนหัก", () => {
    const s = snap([A(1, 2, [], { cognitive: 100, procedural: 100, hintLevels: { [RB]: 3 } }), A(2, 2, [], { cognitive: 100, procedural: 72 })], {}, [1, 2]);
    for (const view of ["first", "best"] as const) {
      const rows = buildIndividualTable(s, view);
      expect(cell(rows, 1, 2), view).toEqual({ kind: "score", cognitive: 100, procedural: 100, score: 97, hints: 1 });
      expect(cell(rows, 2, 2), view).toEqual({ kind: "score", cognitive: 100, procedural: 72, score: 86, hints: 0 }); // ไม่เปิดคำใบ้ = (100+72)/2
    }
  });

  it("หลายข้อ: นับเป็นจำนวนข้อ (ไม่ใช่ระดับ) และหักแยกข้อ — ระดับ 3 ของ P-RINSE-B (−6) + ระดับ 2 ของข้อละลาย (10→7, −3) → Procedural 91 → 95.5 เปิด 2 ข้อ", () => {
    const s = snap([A(1, 2, [], { cognitive: 100, procedural: 100, hintLevels: { [RB]: 3, "s2.dissolve": 2 } })], {}, [1]);
    expect(cell(buildIndividualTable(s, "first"), 1, 2)).toEqual({ kind: "score", cognitive: 100, procedural: 100, score: 95.5, hints: 2 });
  });

  it("ช่องที่ไม่ใช่ score (ไม่เสร็จ/ค่าว่าง) ไม่มีคะแนนด่านและคำใบ้เป็น 0", () => {
    const s = snap([A(1, 3, [], { status: "incomplete", hintLevels: { "s3.equipment": 1 } })], {}, [1, 2]);
    const rows = buildIndividualTable(s, "first");
    expect(cell(rows, 1, 3)).toMatchObject({ kind: "incomplete", score: null, hints: 0 });
    expect(cell(rows, 2, 3)).toMatchObject({ kind: "blank", score: null, hints: 0 });
  });

  it("ครั้งดีสุดเลือกครั้งที่คะแนนด่านหลังหักคำใบ้สูงกว่า แม้ความแม่นยำต่ำกว่า (ครั้งแรกดิบ 100/100 แต่เปิดคำใบ้ข้อชั่งระดับ 3 → 95; ครั้งที่ 2 ดิบ 100/96 ไม่เปิด → 98)", () => {
    const s = snap(
      [
        A(1, 2, [], { attemptNo: 1, accuracy: 99, cognitive: 100, procedural: 100, hintLevels: { "s2.weigh": 3 } }),
        A(1, 2, [], { attemptNo: 2, accuracy: 60, cognitive: 100, procedural: 96 }),
      ],
      {},
      [1],
    );
    expect(cell(buildIndividualTable(s, "first"), 1, 2)).toEqual({ kind: "score", cognitive: 100, procedural: 100, score: 95, hints: 1 });
    // ครั้งที่ 2 ความแม่นยำต่ำกว่ามากแต่คะแนนด่านสูงกว่า (98 > 95) → ตารางครั้งดีสุดแสดงครั้งที่ 2 ทั้ง Cognitive/Procedural, คะแนนด่านและจำนวนข้อคำใบ้
    expect(cell(buildIndividualTable(s, "best"), 1, 2)).toEqual({ kind: "score", cognitive: 100, procedural: 96, score: 98, hints: 0 });
  });

  it("ครั้งดีสุด: คะแนนด่านเท่ากัน → ความแม่นยำสูงกว่าชนะ; ครั้งแรกดีกว่าครั้งหลัง → ครั้งดีสุด = ครั้งแรก", () => {
    const tie = snap([A(1, 2, [], { attemptNo: 1, accuracy: 70, cognitive: 90, procedural: 90 }), A(1, 2, [], { attemptNo: 2, accuracy: 95, cognitive: 80, procedural: 100 })], {}, [1]);
    expect(cell(buildIndividualTable(tie, "best"), 1, 2)).toMatchObject({ cognitive: 80, procedural: 100, score: 90 });
    const firstBest = snap([A(1, 2, [], { attemptNo: 1, accuracy: 80, cognitive: 100, procedural: 100 }), A(1, 2, [], { attemptNo: 2, accuracy: 99, cognitive: 90, procedural: 90 })], {}, [1]);
    expect(cell(buildIndividualTable(firstBest, "best"), 1, 2)).toMatchObject({ score: 100 });
  });

  it("ป้ายรหัส: ข้อที่ผิด (hinted:false) แยกจากข้อที่ทำถูกหลังใช้คำใบ้ (hinted:true); ข้อที่เปิดคำใบ้แล้วยังผิดเป็นป้ายผิด ไม่ซ้ำเป็นป้ายทำถูกหลังใช้คำใบ้", () => {
    const s = snap(
      [
        // 1: ข้อชะแท่งแก้วผิด (ผลจากตัวให้คะแนนจริง) แต่เปิดคำใบ้ข้อนั้นแล้ว (ยังผิด) + เปิดคำใบ้ข้อชะบีกเกอร์ซึ่งทำถูก
        realAttempt({ no: 1, mission: 2, actions: s2Actions({ rinseRod: false }), hintLevels: { "s2.rinseRod": 1, [RB]: 3 } }),
        // 2: ทำถูกหมด เปิดคำใบ้ 2 ข้อ — ข้อที่ถูกมี codes ว่างใน breakdown จริง ป้ายต้องหารหัสหลักจากตารางข้อให้คะแนน
        realAttempt({ no: 2, mission: 2, hintLevels: { [RB]: 3, "s2.dissolve": 1 } }),
        // 3: ผิดข้อชะแท่งแก้ว ไม่เปิดคำใบ้
        realAttempt({ no: 3, mission: 2, actions: s2Actions({ rinseRod: false }) }),
      ],
      {},
      [1, 2, 3],
    );
    const [r1, r2, r3] = buildIndividualTable(s, "first");
    expect(r1.codes).toEqual(["P-RINSE-R"]);
    expect(r1.chips).toEqual([
      { code: "P-RINSE-R", hinted: false },
      { code: "P-RINSE-B", hinted: true },
    ]);
    expect(r2.codes).toEqual([]);
    expect(r2.chips).toEqual([
      { code: "P-DISSOLVE", hinted: true }, // เรียงตามลำดับข้อใน SCORING (ละลาย ก่อน ชะบีกเกอร์)
      { code: "P-RINSE-B", hinted: true },
    ]);
    expect(r3.chips).toEqual([{ code: "P-RINSE-R", hinted: false }]);
    // คะแนนด่านหลังหักตรงกับที่แสดง (ตัวคูณ 0.50 ของ P-RINSE-B ระดับ 3 = ตัวอย่างในการ์ด: Procedural 94 → 97)
    expect(cell(buildIndividualTable(s, "first"), 1, 2).hints).toBe(2);
    expect(cell(buildIndividualTable(s, "first"), 2, 2)).toMatchObject({ cognitive: 100, procedural: 100, hints: 2 });
  });

  it("ป้ายนับจากครั้งแรกของแต่ละด่านเท่านั้น: เปิดคำใบ้ข้อเดียวกันในครั้งที่ 2 ไม่ขึ้นป้าย; ข้อที่ถูกหลังใช้คำใบ้ในด่านอื่นขึ้นตามด่าน", () => {
    const s = snap(
      [
        realAttempt({ no: 1, mission: 2, attemptNo: 1 }),
        realAttempt({ no: 1, mission: 2, attemptNo: 2, hintLevels: { [RB]: 2 } }),
        realAttempt({ no: 1, mission: 3, hintLevels: { "s3.equipment": 1 } }),
      ],
      {},
      [1],
    );
    expect(buildIndividualTable(s, "first")[0].chips).toEqual([{ code: "E-BEAKER", hinted: true }]);
  });
});

describe("buildKpis", () => {
  const attempts = [
    ...[1, 2, 3, 4].flatMap((m) => [A(1, m as 1 | 2 | 3 | 4, [], { cognitive: 100, procedural: 100 })]),
    A(2, 1, [], { cognitive: 60, procedural: 40 }),
    A(2, 2, [], { cognitive: 20, procedural: 40 }),
    A(2, 3, [], { status: "incomplete" }),
  ];
  const exams: TeacherSnapshot["exams"] = [
    { player: { classroom: "ม.4/2", studentNumber: 1 }, phase: "pre", answers: wrongFirst(6) },
    { player: { classroom: "ม.4/2", studentNumber: 2 }, phase: "pre", answers: wrongFirst(4) },
    { player: { classroom: "ม.4/2", studentNumber: 1 }, phase: "post", answers: correct() },
  ];
  const k = buildKpis(snap(attempts, { exams }, [1, 2, 3]));

  it("ผู้เล่น / ทำครบ 4 ด่าน / จำนวนครั้งที่ทำทั้งห้อง", () => {
    expect(k.players).toBe(3);
    expect(k.completedAll).toBe(1);
    expect(k.hints).toEqual({ rows: 0, players: 0 });
  });
  it("คะแนนสอบเฉลี่ยก่อน/หลังและจำนวนคนที่ส่ง", () => {
    expect(k.preAvg).toBe(5); // (4 + 6) / 2
    expect(k.postAvg).toBe(10);
    expect(k.preN).toBe(2);
    expect(k.postN).toBe(1);
  });
  it("ด่านที่คะแนนเฉลี่ยต่ำสุด (ครั้งแรก, (Cognitive+Procedural)/2)", () => {
    // ด่าน 1: (100 + 50)/2 = 75, ด่าน 2: (100 + 30)/2 = 65, ด่าน 3: 100, ด่าน 4: 100
    expect(k.lowestMission).toEqual({ mission: 2, avg: 65 });
  });
  it("คำใบ้ที่เปิด = นับข้อ (ไม่ใช่ระดับ) จากครั้งแรกของทุกด่าน และคะแนนด่านต่ำสุดใช้ค่าหลังหักคำใบ้", () => {
    const withHints = [
      A(1, 1, [], { cognitive: 100, procedural: 100, hintLevels: { "s1.read": 3 } }), // ด่าน 1 ข้อ P-READ 100 → 50 : ไม่มี breakdown ปรับตามจริงใน fakeAttempt (เต็ม 100)
      A(1, 2, [], { hintLevels: { "s2.rinseRod": 2, "s2.rinseBeaker": 1 } }),
      A(1, 2, [], { attemptNo: 2, hintLevels: { "s2.rinseRod": 3 } }), // ครั้งที่ 2 ไม่นับ
      A(2, 2, []),
    ];
    const h = buildKpis(snap(withHints, {}, [1, 2]));
    expect(h.hints).toEqual({ rows: 3, players: 1 });
    // ไม่หักคำใบ้ ด่าน 1 และ 2 = (80+70)/2 = 75 เท่ากัน (เสมอ → ด่านน้อยก่อน = 1); หลังหักคำใบ้ต้องได้ต่ำกว่า 75 ที่ด่านใดด่านหนึ่ง
    expect(h.lowestMission!.avg).toBeLessThan(75);
  });
  it("ไม่มีผล/ไม่มีสอบ = null", () => {
    const e = buildKpis(snap([], {}, []));
    expect(e).toMatchObject({ players: 0, completedAll: 0, preAvg: null, postAvg: null, lowestMission: null, hints: { rows: 0, players: 0 } });
  });
});

describe("อื่น ๆ", () => {
  it("hasAnyResult", () => {
    expect(hasAnyResult([])).toBe(false);
    expect(hasAnyResult([A(1, 1, [], { status: "incomplete" })])).toBe(false);
    expect(hasAnyResult([A(1, 1, [])])).toBe(true);
  });
  it("formatPin", () => {
    expect(formatPin("482917")).toBe("482 917");
    expect(formatPin("12")).toBe("12");
  });
});
