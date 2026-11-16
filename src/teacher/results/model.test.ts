import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ERROR_CODE_ORDER,
  TEST_ITEMS,
  adviceFor,
  answerKey,
  codesOfMission,
  recommendByDomain,
  summarizeErrors,
  type Attempt,
  type ErrorCode,
  type ExamAnswer,
  type OptionId,
} from "@/core";
import { fakeAttempt } from "@/core/test-helpers";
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
    exams: [],
    examDrafts: [],
    ...over,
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
      expect(col?.advice).toEqual({ kind: "advice", code, text: EXTRA_ADVICE[code], viaFallback: false });
    }
  });
});

describe("summarizeDomains", () => {
  const attempts = [
    A(1, 1, ["E-BEAKER", "C-REASON"]),
    A(2, 1, ["E-BEAKER"]),
    A(3, 1, ["P-READ"]),
    A(4, 1, []),
    A(1, 2, ["P-RINSE-R", "C-FACTOR"]),
    A(2, 2, ["P-RINSE-R"]),
    A(3, 2, ["C-FACTOR", "C-FACTOR"]),
    // ครั้งที่ 2 ไม่นับ (นับจากครั้งแรก)
    A(3, 2, ["E-SIZE"], { attemptNo: 2 }),
  ];

  it("ด่านเดียว: ตรงกับ recommendByDomain(summarizeErrors) ของ core ทุกด้าน และฐาน = playersByMission", () => {
    const summary = summarizeErrors(attempts);
    for (const m of [1, 2] as const) {
      const s = summarizeDomains(attempts, m);
      const recs = recommendByDomain(summary, m);
      expect(s.base).toBe(summary.playersByMission[m]);
      expect(s.columns.map((c) => c.domain)).toEqual(["calculation", "equipment", "procedural"]);
      s.columns.forEach((col, i) => {
        expect(col.bars.map((b) => [b.code, b.playerCount])).toEqual(recs[i].ranking.slice(0, 3).map((r) => [r.code, r.playerCount]));
      });
    }
  });

  it("ร้อยละ = จำนวน/ฐาน ปัดจำนวนเต็ม และไม่เกิน 100", () => {
    const s = summarizeDomains(attempts, 1);
    expect(s.base).toBe(4);
    const equip = s.columns.find((c) => c.domain === "equipment")!;
    expect(equip.bars[0]).toMatchObject({ code: "E-BEAKER", playerCount: 2, pct: 50 });
    for (const sc of ["all", 1, 2, 3, 4] as const) for (const c of summarizeDomains(attempts, sc).columns) for (const b of c.bars) expect(b.pct).toBeLessThanOrEqual(100);
  });

  it("ทุกด่านรวม: ผู้เล่นพลาดรหัสเดียวกันหลายด่านนับ 1 คน และฐาน = ผู้เล่นที่มีผลอย่างน้อย 1 ด่าน", () => {
    const multi = [A(1, 2, ["C-FACTOR"]), A(1, 3, ["C-FACTOR"]), A(2, 3, ["C-FACTOR"]), A(3, 1, [])];
    const s = summarizeDomains(multi, "all");
    expect(s.base).toBe(3);
    const calc = s.columns.find((c) => c.domain === "calculation")!;
    expect(calc.bars[0]).toMatchObject({ code: "C-FACTOR", playerCount: 2, pct: 67 });
    // core แบบไม่ระบุด่านนับ "ผู้เล่น-ด่าน" = 3 (ฐาน 3 → 100%) จึงไม่ใช้กับฐานจำนวนคน
    expect(recommendByDomain(summarizeErrors(multi))[0].playerCount).toBe(3);
  });

  it("ทุกด่านรวมของข้อมูลด่านเดียวเท่ากับมุมมองด่านนั้น", () => {
    const one = attempts.filter((a) => a.mission === 2 && a.attemptNo === 1);
    const all = summarizeDomains(one, "all");
    const m2 = summarizeDomains(one, 2);
    expect(all.base).toBe(m2.base);
    expect(all.columns).toEqual(m2.columns);
  });

  it("ด้านที่ไม่มีใครพลาด = ไม่มีแท่งและกล่องคำแนะนำ 'none'", () => {
    const s = summarizeDomains([A(1, 1, ["E-BEAKER"])], 1);
    const calc = s.columns.find((c) => c.domain === "calculation")!;
    expect(calc.bars).toEqual([]);
    expect(calc.advice).toEqual({ kind: "none" });
  });

  it("คำแนะนำของด้านมาจากรหัสอันดับ 1 (SCORING ข้อ 6) เช่น C-FACTOR", () => {
    const s = summarizeDomains(attempts, 2);
    const calc = s.columns.find((c) => c.domain === "calculation")!;
    expect(calc.advice).toMatchObject({ kind: "advice", code: "C-FACTOR", viaFallback: false });
    expect(calc.advice.kind === "advice" && calc.advice.text).toBe(adviceFor("C-FACTOR"));
  });

  it("ไม่มีข้อมูล: ฐาน 0 ไม่มีแท่ง ไม่หารศูนย์", () => {
    const s = summarizeDomains([], "all");
    expect(s.base).toBe(0);
    expect(s.columns.every((c) => c.bars.length === 0 && c.advice.kind === "none")).toBe(true);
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
    expect(Object.keys(rows[0]).sort()).toEqual(["cells", "codes", "post", "pre", "studentNumber"]);
  });

  it("ค่าว่าง (ไม่ได้ทำ) ต่างจาก ไม่เสร็จ และมีคะแนนเป็น score", () => {
    const [r1, r2, r3] = buildIndividualTable(s, "first");
    expect(r1.cells[1]).toEqual({ kind: "score", cognitive: 100, procedural: 100 });
    expect(r1.cells[2]).toEqual({ kind: "score", cognitive: 100, procedural: 72 });
    expect(r1.cells[3]).toEqual({ kind: "incomplete", cognitive: null, procedural: null });
    expect(r1.cells[4]).toEqual({ kind: "blank", cognitive: null, procedural: null });
    expect(r2.cells[1].kind).toBe("blank");
    expect(r2.cells[2].kind).toBe("blank");
    expect(r3.cells[1].kind).toBe("blank");
    expect(r3.cells[4].kind).toBe("blank");
  });

  it("ครั้งแรก vs ครั้งดีสุด ของด่านที่ทำซ้ำ", () => {
    expect(buildIndividualTable(s, "first")[1].cells[3]).toEqual({ kind: "score", cognitive: 50, procedural: 60 });
    expect(buildIndividualTable(s, "best")[1].cells[3]).toEqual({ kind: "score", cognitive: 100, procedural: 100 });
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
    expect(k.attemptsTotal).toBe(attempts.length);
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
  it("ไม่มีผล/ไม่มีสอบ = null", () => {
    const e = buildKpis(snap([], {}, []));
    expect(e).toMatchObject({ players: 0, completedAll: 0, preAvg: null, postAvg: null, lowestMission: null, attemptsTotal: 0 });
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
