/**
 * นาฬิกาสอบรวมทั้งห้อง (การ์ด Dev 8b) — ฟังก์ชันบริสุทธิ์ + mock store (กติกาเดียวกับ PgStore; ฝั่ง PostgreSQL ดู src/server/exam-clock.integration.test.ts)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_ITEMS, correctOptionId } from "@/core/server";
import { examAcceptsAt, examClockForRoom, examClockOf, examRemainingMs, finalizeExamAtDeadline } from "./exam-clock";
import { mockStore as store } from "./mock-store";
import { EXAM_DURATION_MS, EXAM_GRACE_MS } from "./types";
import type { ExamState, PlayerSession, RoomState } from "./types";

describe("ฟังก์ชันนาฬิกาสอบ", () => {
  it("examClockOf: หมดเวลา = เวลาเปิด + 10 นาที", () => {
    expect(examClockOf("pre", 1_000)).toEqual({ phase: "pre", startedAtMs: 1_000, endsAtMs: 1_000 + 10 * 60_000 });
    expect(EXAM_DURATION_MS).toBe(600_000);
    expect(EXAM_GRACE_MS).toBe(3000);
  });

  it("examAcceptsAt: รับจนถึงจุดสิ้นสุด + 3 วินาที พอดี เลยแล้วปฏิเสธ", () => {
    const ends = 1_000_000;
    expect(examAcceptsAt(ends, ends - 5000)).toBe(true);
    expect(examAcceptsAt(ends, ends)).toBe(true);
    expect(examAcceptsAt(ends, ends + EXAM_GRACE_MS)).toBe(true);
    expect(examAcceptsAt(ends, ends + EXAM_GRACE_MS + 1)).toBe(false);
  });

  it("examRemainingMs: ไม่ขึ้นกับนาฬิกาเครื่อง (เร็ว/ช้า/ผิดปี) และไม่ติดลบ", () => {
    const serverNow = 5_000_000;
    const ends = serverNow + 4 * 60_000; // เหลือ 4 นาทีตามเซิร์ฟเวอร์
    for (const skew of [0, 3_600_000, -3_600_000, 400 * 86_400_000, -400 * 86_400_000]) {
      const clientAtRead = 123_456_789 + skew;
      expect(examRemainingMs(ends, serverNow, clientAtRead, clientAtRead)).toBe(4 * 60_000);
      expect(examRemainingMs(ends, serverNow, clientAtRead, clientAtRead + 90_000)).toBe(4 * 60_000 - 90_000);
      expect(examRemainingMs(ends, serverNow, clientAtRead, clientAtRead + 9_999_999)).toBe(0);
    }
  });

  it("examClockForRoom: เฉพาะชุดที่ห้องอยู่", () => {
    const room = { phase: "pretest", examClock: examClockOf("pre", 10) } as Pick<RoomState, "phase" | "examClock">;
    expect(examClockForRoom(room, "pre")).toEqual(room.examClock);
    expect(examClockForRoom(room, "post")).toBeNull();
    expect(examClockForRoom({ phase: "lobby" }, "pre")).toBeNull();
  });

  it("finalizeExamAtDeadline: ส่งตามที่เลือกไว้ ณ จุดสิ้นสุด (timeout) ไม่แตะคำตอบ; ส่งแล้วคืนเดิม", () => {
    const draft: ExamState = { phase: "pre", startedAtMs: 5, answers: [{ itemId: 2, optionId: "b" }], cursor: 3, submittedAtMs: null, submittedBy: null };
    expect(finalizeExamAtDeadline(draft, 999)).toEqual({ ...draft, submittedAtMs: 999, submittedBy: "timeout" });
    const done: ExamState = { ...draft, submittedAtMs: 7, submittedBy: "player" };
    expect(finalizeExamAtDeadline(done, 999)).toBe(done);
  });
});

class MemoryStorage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

describe("mock store: นาฬิกาสอบรวมทั้งห้อง (เวลา = Date.now() ปรับด้วยนาฬิกาจำลอง)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-17T10:00:00Z"));
    (globalThis as unknown as { window: unknown }).window = { localStorage: new MemoryStorage(), addEventListener() {}, setInterval, clearInterval };
  });
  afterEach(() => vi.useRealTimers());

  const advance = (ms: number) => vi.setSystemTime(Date.now() + ms);
  async function openPretest() {
    const room = await store.teacher.createRoom("ม.4/2");
    expect(room.examClock).toBeUndefined();
    const opened = await store.teacher.openNextPhase(room.id);
    return { room, opened };
  }
  async function join(room: RoomState, n: number): Promise<PlayerSession> {
    const r = await store.joinRoom({ pin: room.pin, studentNumber: n, deviceToken: `dev-${n}` });
    if (!r.ok) throw new Error("join");
    return r.session;
  }

  it("เปิดขั้นสอบ = เริ่มนับ: examClock มีจุดเริ่ม/จุดสิ้นสุด 10 นาที · เลยขั้นสอบแล้วไม่มี · สอบหลังมีจุดเริ่มใหม่", async () => {
    const { room, opened } = await openPretest();
    expect(opened.examClock).toEqual({ phase: "pre", startedAtMs: Date.now(), endsAtMs: Date.now() + EXAM_DURATION_MS });
    advance(4 * 60_000);
    const m1 = await store.teacher.openNextPhase(room.id);
    expect(m1.examClock).toBeUndefined();
    for (let i = 0; i < 4; i++) await store.teacher.openNextPhase(room.id); // → mission-2,3,4, posttest
    const post = (await store.getRoom(room.id))!;
    expect(post.phase).toBe("posttest");
    expect(post.examClock).toEqual({ phase: "post", startedAtMs: Date.now(), endsAtMs: Date.now() + EXAM_DURATION_MS });
  });

  it("เข้าสาย/รีเฟรช: จุดสิ้นสุดเดิม ไม่เริ่มใหม่ (กด 'เริ่มสอบ' เองก็ไม่ขยับ)", async () => {
    const { room, opened } = await openPretest();
    const early = await join(room, 1);
    advance(6 * 60_000);
    const late = await join(room, 2);
    const rLate = (await store.getRoom(late.roomId))!;
    expect(rLate.examClock).toEqual(opened.examClock);
    expect(rLate.examClock!.endsAtMs - rLate.serverNowMs).toBe(4 * 60_000);
    await store.saveExamDraft(late, "pre", { startedAtMs: Date.now(), cursor: 0 });
    advance(30_000);
    const rAfter = (await store.getRoom(late.roomId))!;
    expect(rAfter.examClock).toEqual(opened.examClock);
    expect(rAfter.examClock!.endsAtMs - rAfter.serverNowMs).toBe(4 * 60_000 - 30_000);
    expect((await store.getRoom(early.roomId))!.examClock).toEqual(opened.examClock); // สองเครื่อง จุดสิ้นสุดเดียวกัน
  });

  it("ครูปิดสอบก่อนหมดเวลา (เหมือน PgStore, QA H1): ร่างที่ค้างถูกปิดเป็น timeout ทันที เขียน/ส่งเพิ่มไม่ได้ แม้เฉลยออกแล้วก็คัดลอกมาส่งไม่ได้", async () => {
    const { room } = await openPretest();
    const a = await join(room, 1);
    const b = await join(room, 2);
    // ไปสอบหลังเรียน: A ส่งครบ B ค้าง
    for (let i = 0; i < 5; i++) await store.teacher.openNextPhase(room.id); // pretest → mission-1..4 → posttest
    expect((await store.getRoom(room.id))!.phase).toBe("posttest");
    const right = TEST_ITEMS.map((it) => ({ itemId: it.id, optionId: correctOptionId(it) }));
    await store.saveExamDraft(a, "post", { startedAtMs: 1, answers: right });
    await store.submitExam(a, "post", "player");
    await store.saveExamDraft(b, "post", { startedAtMs: 1, answers: right.slice(0, 3) });
    advance(3 * 60_000); // ผ่านไป 3 นาที ครูปิด
    await store.teacher.openNextPhase(room.id);
    const resA = await store.getExamResult(a, "post");
    expect(resA.kind).toBe("full");
    const copied = resA.kind === "full" ? resA.items.map((i) => ({ itemId: i.itemId, optionId: i.correctOptionId })) : [];
    await expect(store.saveExamDraft(b, "post", { answers: copied })).rejects.toThrow("หมดเวลา");
    await expect(store.submitExam(b, "post", "player")).rejects.toThrow("หมดเวลา");
    expect(await store.getExamState(b, "post")).toMatchObject({ submittedBy: "timeout", answers: right.slice(0, 3) });
    expect(await store.getExamResult(b, "post")).toMatchObject({ kind: "full", score: 3 });
    // ครูอ่านภาพรวม: ไม่มีร่างค้างของสอบหลัง (นับเป็นส่งแล้วโดยหมดเวลา)
    const snap = (await store.teacher.getSnapshot(room.id))!;
    expect(snap.examDrafts.filter((d) => d.phase === "post")).toEqual([]);
  });

  it("หลังหมดเวลา + 3 วินาที: ส่ง/บันทึกร่างถูกปฏิเสธ ร่างที่ค้างถูกส่งให้ตามที่เลือกไว้ (timeout) ณ จุดสิ้นสุด; ภายใน 3 วินาทียังรับ", async () => {
    const { room, opened } = await openPretest();
    const a = await join(room, 1);
    const b = await join(room, 2);
    await store.saveExamDraft(a, "pre", { startedAtMs: 1, answers: [{ itemId: 1, optionId: "c" }] });
    await store.saveExamDraft(b, "pre", { startedAtMs: 1, answers: [{ itemId: 4, optionId: "a" }] });
    advance(EXAM_DURATION_MS + 2000); // ในช่วงเผื่อ
    await expect(store.saveExamDraft(a, "pre", { cursor: 5 })).resolves.toMatchObject({ cursor: 5 });
    await expect(store.submitExam(a, "pre", "timeout")).resolves.toMatchObject({ submittedBy: "timeout" });
    advance(2000); // +10:04
    await expect(store.submitExam(b, "pre", "timeout")).rejects.toThrow("หมดเวลา");
    await expect(store.saveExamDraft(b, "pre", { answers: [{ itemId: 4, optionId: "d" }, { itemId: 5, optionId: "d" }] })).rejects.toThrow("หมดเวลา");
    const sb = await store.getExamState(b, "pre");
    expect(sb).toMatchObject({ submittedBy: "timeout", submittedAtMs: opened.examClock!.endsAtMs, answers: [{ itemId: 4, optionId: "a" }] });
  });

  it("ห้องเก่า (ไม่มีจุดเริ่มนาฬิกา): ไม่มี examClock ไม่บังคับเวลา", async () => {
    const { room } = await openPretest();
    const s = await join(room, 1);
    const w = (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window.localStorage;
    const key = [...Array(w.length).keys()].map((i) => w.key(i)!).find((k) => k.includes("room:"))!;
    const rec = JSON.parse(w.getItem(key)!);
    const target = rec.v ?? rec;
    delete target.examOpenedAtMs;
    w.setItem(key, JSON.stringify(rec));
    expect((await store.getRoom(room.id))!.examClock).toBeUndefined();
    advance(3 * EXAM_DURATION_MS);
    await expect(store.saveExamDraft(s, "pre", { startedAtMs: 1, answers: [{ itemId: 1, optionId: "a" }] })).resolves.toMatchObject({ phase: "pre" });
  });

  it("snapshot ของครู: ข้อสอบที่ส่งแล้วมี score ที่ mock ตรวจให้ (หน้าผล/Excel ใช้ ไม่ใช่ช่องว่าง) — ร่างที่ยังไม่ส่งไม่มีใน exams", async () => {
    const { room } = await openPretest();
    const a = await join(room, 1);
    const b = await join(room, 2);
    const right = TEST_ITEMS.slice(0, 4).map((it) => ({ itemId: it.id, optionId: correctOptionId(it) }));
    await store.saveExamDraft(a, "pre", { startedAtMs: Date.now(), answers: right });
    await store.submitExam(a, "pre", "player");
    await store.saveExamDraft(b, "pre", { startedAtMs: Date.now(), answers: right });
    const snap = (await store.teacher.getSnapshot(room.id))!;
    expect(snap.exams).toHaveLength(1);
    expect(snap.exams[0]).toMatchObject({ player: { studentNumber: 1 }, phase: "pre", score: 4 });
    expect(snap.examDrafts).toEqual([{ studentNumber: 2, phase: "pre" }]);
  });
});
