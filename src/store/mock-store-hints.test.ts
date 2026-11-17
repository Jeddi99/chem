/**
 * ทดสอบการขอคำใบ้แลกคะแนนบน mock GameStore (การ์ด Dev 7b; ADR 0003) ด้วย localStorage จำลองใน node
 * ครอบคลุม: ที่เก็บเลือกข้อเอง · เปิดทีละระดับ · อ่านซ้ำไม่เสียเพิ่ม · สะสมข้ามครั้งที่ทำ · ติด hintLevels ลงครั้งที่ทำโดยที่เก็บเอง (ปลอมจากผู้เล่นไม่ได้)
 * · ไม่มีคำใบ้ = ไม่บันทึก · ด่านปิด/เครื่องอื่น/ครั้งที่จบแล้ว = ขอไม่ได้ · แยกผู้เล่น/ด่าน · ลบห้องลบบันทึกคำใบ้
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hintLevelsAt } from "@/core";
import type { HintLevel, LabAction } from "@/core";
import { hintTextOf } from "@/core/hints-text";
import { calc2, perfectRun, s2Actions } from "@/core/test-helpers";
import { createAttempt } from "@/student/attempts";
import { MOCK_KEY_PREFIX, mockStore as store } from "./mock-store";
import type { PlayerSession, StoredAttempt } from "./types";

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
let ls: MemoryStorage;
beforeEach(() => {
  ls = new MemoryStorage();
  (globalThis as unknown as { window: unknown }).window = { localStorage: ls, addEventListener() {}, setInterval, clearInterval };
});

async function join(number = 14, device = "dev-a"): Promise<{ session: PlayerSession; roomId: string }> {
  const room = await store.teacher.createRoom("ม.4/2");
  return { session: await joinTo(room.pin, number, device), roomId: room.id };
}
async function joinTo(pin: string, number: number, device: string): Promise<PlayerSession> {
  const r = await store.joinRoom({ pin, studentNumber: number, deviceToken: device });
  if (!r.ok) throw new Error("เข้าห้องไม่สำเร็จ");
  return r.session;
}

/** ด่าน 2 ที่ผู้เล่นต่อสูตรถูกแล้วแต่ยังไม่ได้ใช้กรวย ไม่ได้ชะบีกเกอร์ → ข้อที่ขาดข้อแรกคือ s2.funnel (ดู core/hints.test.ts) */
const LACKING_FUNNEL: LabAction[] = s2Actions({ funnel: false, rinseBeaker: false, finish: false });
const ROW = "s2.funnel";

async function putAttempt(session: PlayerSession, mission: 1 | 2 | 3 | 4, no: number, o: { calc?: StoredAttempt["calc"]; actions?: LabAction[]; inProgress?: boolean } = {}): Promise<StoredAttempt> {
  const a: StoredAttempt = { ...createAttempt(session, mission, no, Date.now(), { calc: o.calc ?? null }), actions: o.actions ?? [] };
  if (o.inProgress === false) a.inProgress = false;
  await store.saveAttempt(session, a);
  return a;
}

const text = (level: HintLevel) => hintTextOf(ROW, level) as string;

describe("ขอคำใบ้ (peekHint / openHint)", () => {
  it("peek: ที่เก็บเลือกข้อเองจากครั้งที่ทำที่บันทึกไว้ ยังไม่เปิด = ระดับ 0 ไม่มีข้อความ ไม่บันทึกอะไร", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    expect(await store.peekHint(session, { mission: 2, attemptNo: 1 })).toEqual({ kind: "row", level: 0, texts: [], firstAttemptNo: null });
    expect(await store.listMyHintOpens(session)).toEqual([]);
  });

  it("คำตอบไม่มีชื่อข้อ/รหัสข้อ (ผู้เล่นไม่เห็นว่าระบบเลือกข้อไหน)", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    const r = await store.openHint(session, { mission: 2, attemptNo: 1 }, 1);
    expect(JSON.stringify(r)).not.toContain(ROW);
    expect(Object.keys(r).sort()).toEqual(["firstAttemptNo", "kind", "level", "texts"]);
  });

  it("เปิดทีละระดับ 1→2→3: ได้ข้อความจากไฟล์ข้อมูล ระดับก่อนหน้ายังอ่านซ้ำได้ บันทึกหนึ่งรายการต่อระดับ", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    const ref = { mission: 2 as const, attemptNo: 1 };
    expect(await store.openHint(session, ref, 1)).toEqual({ kind: "row", level: 1, texts: [text(1)], firstAttemptNo: 1 });
    expect(await store.openHint(session, ref, 2)).toEqual({ kind: "row", level: 2, texts: [text(1), text(2)], firstAttemptNo: 1 });
    expect(await store.openHint(session, ref, 3)).toEqual({ kind: "row", level: 3, texts: [text(1), text(2), text(3)], firstAttemptNo: 1 });
    const opens = await store.listMyHintOpens(session);
    expect(opens.map((o) => [o.mission, o.rowId, o.level, o.attemptNo]).sort()).toEqual([[2, ROW, 1, 1], [2, ROW, 2, 1], [2, ROW, 3, 1]]);
    expect(text(1)).not.toBe(text(3)); // ข้อความต่างระดับกัน (กันเทสต์ผ่านเพราะข้อความว่าง)
  });

  it("ข้ามระดับไม่ได้ (refused ไม่บันทึก ไม่หักคะแนน) · ระดับที่ไม่ใช่ 1-3 = refused", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    const ref = { mission: 2 as const, attemptNo: 1 };
    expect(await store.openHint(session, ref, 3)).toEqual({ kind: "refused" });
    expect(await store.openHint(session, ref, 2)).toEqual({ kind: "refused" });
    for (const bad of [0, 4, -1, 1.5, "1", null]) expect(await store.openHint(session, ref, bad as never)).toEqual({ kind: "refused" });
    expect(await store.listMyHintOpens(session)).toEqual([]);
    await store.openHint(session, ref, 1);
    expect(await store.openHint(session, ref, 3)).toEqual({ kind: "refused" }); // เปิด 1 แล้วก็ยังข้ามไป 3 ไม่ได้
    expect((await store.listMyHintOpens(session)).length).toBe(1);
  });

  it("อ่านซ้ำระดับที่เปิดแล้วไม่เสียเพิ่ม: ไม่เพิ่มบันทึก ไม่เปลี่ยนระดับ", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    const ref = { mission: 2 as const, attemptNo: 1 };
    await store.openHint(session, ref, 1);
    await store.openHint(session, ref, 2);
    const again = await store.openHint(session, ref, 1);
    expect(again).toEqual({ kind: "row", level: 2, texts: [text(1), text(2)], firstAttemptNo: 1 });
    expect(await store.openHint(session, ref, 2)).toEqual(again);
    expect((await store.listMyHintOpens(session)).length).toBe(2);
  });

  it("อ่านซ้ำระดับที่เปิดอยู่ ไม่เขียนบันทึกทับ (เวลาเปิดครั้งแรกคงเดิม ใช้ตัดสินว่าเปิดในครั้งที่เท่าไร)", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    const ref = { mission: 2 as const, attemptNo: 1 };
    await store.openHint(session, ref, 1);
    await store.openHint(session, ref, 2);
    const before = await store.listMyHintOpens(session);
    const now = vi.spyOn(Date, "now").mockReturnValue(Math.max(...before.map((o) => o.atMs)) + 60_000);
    try {
      await store.openHint(session, ref, 2); // ระดับปัจจุบันพอดี
      await store.openHint(session, ref, 1);
    } finally {
      now.mockRestore();
    }
    expect(await store.listMyHintOpens(session)).toEqual(before);
  });

  it("กดสองครั้งติด (ระดับเดียวกัน) เปิดครั้งเดียว ไม่ข้ามไประดับถัดไป", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    const ref = { mission: 2 as const, attemptNo: 1 };
    await Promise.all([store.openHint(session, ref, 1), store.openHint(session, ref, 1)]);
    expect((await store.peekHint(session, ref))).toMatchObject({ kind: "row", level: 1 });
    expect((await store.listMyHintOpens(session)).map((o) => o.level)).toEqual([1]);
  });

  it("ไม่มีข้อที่ขาดหรือผิด → none ไม่บันทึก ไม่หักคะแนน (กดขอระดับไหนก็ไม่หัก)", async () => {
    const { session } = await join();
    const run = perfectRun(2, { finish: false });
    await putAttempt(session, 2, 1, { calc: run.calc, actions: run.actions });
    const ref = { mission: 2 as const, attemptNo: 1 };
    expect(await store.peekHint(session, ref)).toEqual({ kind: "none" });
    for (const l of [1, 2, 3] as const) expect(await store.openHint(session, ref, l)).toEqual({ kind: "none" });
    expect(await store.listMyHintOpens(session)).toEqual([]);
    expect((await store.listMyAttempts(session))[0].hintLevels).toBeUndefined();
  });

  it("เลือกข้อตามสถานะปัจจุบัน: ทำข้อแรกถูกแล้ว ข้อที่เลือกขยับไปข้อถัดไป (ระดับของข้อใหม่เริ่ม 0 ข้อเดิมยังติดอยู่)", async () => {
    const { session } = await join();
    const ref = { mission: 2 as const, attemptNo: 1 };
    const a = await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await store.openHint(session, ref, 1);
    // ผู้เล่นแก้ข้อกรวย (เทผ่านกรวย) → ข้อถัดไปที่ขาดคือ s2.rinseBeaker
    await store.saveAttempt(session, { ...a, actions: s2Actions({ rinseBeaker: false, finish: false }) });
    expect(await store.peekHint(session, ref)).toEqual({ kind: "row", level: 0, texts: [], firstAttemptNo: null });
    await store.openHint(session, ref, 1);
    const opens = (await store.listMyHintOpens(session)).map((o) => o.rowId).sort();
    expect(opens).toEqual(["s2.funnel", "s2.rinseBeaker"]);
    expect((await store.listMyAttempts(session))[0].hintLevels).toEqual({ "s2.funnel": 1, "s2.rinseBeaker": 1 });
  });
});

describe("ติดระดับคำใบ้ลงครั้งที่ทำ (hintLevels) — ที่เก็บเขียนเอง", () => {
  it("เปิดคำใบ้แล้วครั้งที่ทำที่เก็บไว้มี hintLevels ทันที (รีเฟรชแล้วไม่หาย) และ saveAttempt ครั้งถัดไปไม่ทำให้หาย", async () => {
    const { session } = await join();
    const a = await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await store.openHint(session, { mission: 2, attemptNo: 1 }, 1);
    expect((await store.listMyAttempts(session))[0].hintLevels).toEqual({ [ROW]: 1 });
    // หน้าจอยังถือสำเนาเก่า (ไม่มี hintLevels) แล้วบันทึกทุกการกระทำต่อ → ระดับต้องไม่หาย
    await store.saveAttempt(session, { ...a, actions: [...a.actions, { type: "swirl" }] });
    const stored = (await store.listMyAttempts(session))[0];
    expect(stored.hintLevels).toEqual({ [ROW]: 1 });
    expect(stored.actions.length).toBe(a.actions.length + 1);
  });

  it("ผู้เล่นส่ง hintLevels ปลอมมาเองไม่มีผล (ลดระดับ ลบ หรือเพิ่มข้ออื่น) — ที่เก็บคำนวณจากบันทึกการเปิดเอง", async () => {
    const { session } = await join();
    const a = await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await store.openHint(session, { mission: 2, attemptNo: 1 }, 1);
    await store.openHint(session, { mission: 2, attemptNo: 1 }, 2);
    const forgedList: Array<Record<string, HintLevel> | undefined> = [{}, { [ROW]: 1 }, { [ROW]: 3 }, { "s2.weigh": 3 }, undefined];
    for (const forged of forgedList) {
      await store.saveAttempt(session, { ...a, hintLevels: forged });
      expect((await store.listMyAttempts(session))[0].hintLevels).toEqual({ [ROW]: 2 });
    }
    // ไม่เคยเปิดคำใบ้เลยแต่ส่งมาว่าเปิด → ไม่ติด
    const { session: s2 } = await join(15, "dev-b");
    await putAttempt(s2, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    const b = (await store.listMyAttempts(s2))[0];
    await store.saveAttempt(s2, { ...b, hintLevels: { [ROW]: 3 } });
    expect((await store.listMyAttempts(s2))[0].hintLevels).toBeUndefined();
  });

  it("สะสมข้ามครั้งที่ทำ: ครั้งที่ 2 เห็นระดับที่เปิดในครั้งที่ 1 (ติดมา) เปิดระดับถัดไปเสียเพิ่มตามระดับสูงสุด; ครั้งที่ 1 ไม่ถูกหักย้อนหลัง", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await store.openHint(session, { mission: 2, attemptNo: 1 }, 1);
    await store.openHint(session, { mission: 2, attemptNo: 1 }, 2);
    // ครั้งที่ 1 จบแล้ว (เททิ้งทำใหม่) แล้วเริ่มครั้งที่ 2 ที่ทำพลาดข้อเดิม
    const a1 = (await store.listMyAttempts(session))[0];
    await store.saveAttempt(session, { ...a1, inProgress: false, status: "incomplete" });
    await putAttempt(session, 2, 2, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    expect(await store.peekHint(session, { mission: 2, attemptNo: 2 })).toEqual({ kind: "row", level: 2, texts: [text(1), text(2)], firstAttemptNo: 1 });
    expect(await store.openHint(session, { mission: 2, attemptNo: 2 }, 3)).toMatchObject({ kind: "row", level: 3, firstAttemptNo: 1 });
    const list = await store.listMyAttempts(session);
    expect(list.find((x) => x.attemptNo === 2)?.hintLevels).toEqual({ [ROW]: 3 });
    // ครั้งที่ 1 บันทึกซ้ำภายหลัง: ติดเฉพาะระดับที่เปิดในครั้งที่ ≤ 1 (ระดับ 3 ที่เปิดในครั้งที่ 2 ไม่หักย้อนหลัง)
    await store.saveAttempt(session, { ...a1, inProgress: false, status: "incomplete" });
    expect((await store.listMyAttempts(session)).find((x) => x.attemptNo === 1)?.hintLevels).toEqual({ [ROW]: 2 });
    const opens = await store.listMyHintOpens(session);
    expect(hintLevelsAt(opens, 2)).toEqual({ [ROW]: 3 });
    expect(hintLevelsAt(opens, 2, 1)).toEqual({ [ROW]: 2 });
  });

  it("ครั้งที่จบเป็น 'ทำใหม่' (หยดเกินขีด) ก็ยังสะสมคำใบ้ที่เปิดในครั้งนั้นไปครั้งถัดไป", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await store.openHint(session, { mission: 2, attemptNo: 1 }, 1);
    const a1 = (await store.listMyAttempts(session))[0];
    await store.saveAttempt(session, { ...a1, inProgress: false, status: "redo" });
    await putAttempt(session, 2, 2, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    expect(await store.peekHint(session, { mission: 2, attemptNo: 2 })).toMatchObject({ kind: "row", level: 1, firstAttemptNo: 1 });
  });
});

describe("ขอไม่ได้ / แยกขอบเขต", () => {
  it("ครั้งที่จบแล้ว · ไม่มีครั้งที่ทำนี้ · ครูปิดด่านแล้ว · เครื่องอื่นที่ไม่ใช่เจ้าของเลขที่ → unavailable ไม่บันทึก", async () => {
    const { session, roomId } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL, inProgress: false });
    await putAttempt(session, 2, 2, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    expect(await store.peekHint(session, { mission: 2, attemptNo: 1 })).toEqual({ kind: "unavailable" });
    expect(await store.openHint(session, { mission: 2, attemptNo: 1 }, 1)).toEqual({ kind: "unavailable" });
    expect(await store.openHint(session, { mission: 2, attemptNo: 9 }, 1)).toEqual({ kind: "unavailable" });
    expect(await store.openHint(session, { mission: 3, attemptNo: 2 }, 1)).toEqual({ kind: "unavailable" });
    expect(await store.openHint({ ...session, deviceToken: "dev-other" }, { mission: 2, attemptNo: 2 }, 1)).toEqual({ kind: "unavailable" });
    expect(await store.listMyHintOpens(session)).toEqual([]);
    await store.teacher.closeNow(roomId, 2);
    expect(await store.openHint(session, { mission: 2, attemptNo: 2 }, 1)).toEqual({ kind: "unavailable" });
    expect(await store.listMyHintOpens(session)).toEqual([]);
  });

  it("แยกผู้เล่น: คำใบ้ของเลขที่ 14 ไม่ไปอยู่กับเลขที่ 15 · แยกด่าน: เปิดด่าน 2 ไม่กระทบด่าน 1 (แต่ละด่านเริ่มใหม่)", async () => {
    const room = await store.teacher.createRoom("ม.4/2");
    const s14 = await joinTo(room.pin, 14, "dev-a");
    const s15 = await joinTo(room.pin, 15, "dev-b");
    await putAttempt(s14, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await putAttempt(s15, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await putAttempt(s14, 1, 1);
    await store.openHint(s14, { mission: 2, attemptNo: 1 }, 1);
    expect(await store.listMyHintOpens(s15)).toEqual([]);
    expect(await store.peekHint(s15, { mission: 2, attemptNo: 1 })).toMatchObject({ kind: "row", level: 0 });
    // ด่าน 1: ข้อที่ระบบเลือกคือ s1.instrument ระดับ 0 (ไม่ติดจากด่าน 2)
    expect(await store.peekHint(s14, { mission: 1, attemptNo: 1 })).toEqual({ kind: "row", level: 0, texts: [], firstAttemptNo: null });
    await store.openHint(s14, { mission: 1, attemptNo: 1 }, 1);
    const l14 = (await store.listMyHintOpens(s14)).map((o) => `${o.mission}:${o.rowId}:${o.level}`).sort();
    expect(l14).toEqual(["1:s1.instrument:1", "2:s2.funnel:1"]);
  });

  it("ลบห้อง = ลบบันทึกคำใบ้ของห้องนั้น (ไม่ทิ้งข้อมูลค้าง)", async () => {
    const { session, roomId } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await store.openHint(session, { mission: 2, attemptNo: 1 }, 1);
    const keys = () => Array.from({ length: ls.length }, (_, i) => ls.key(i)).filter((k) => k?.startsWith(`${MOCK_KEY_PREFIX}hint:`));
    expect(keys().length).toBe(1);
    await store.teacher.deleteRoom(roomId);
    expect(keys()).toEqual([]);
  });
});

describe("ลำดับครั้งที่ทำที่ผู้เล่นเลือกเองเลี่ยงการหักคำใบ้ไม่ได้ (QA 7d H1 — mock ใช้กติกาเดียวกับเซิร์ฟเวอร์)", () => {
  const ref = (attemptNo: number) => ({ mission: 2 as const, attemptNo });

  it("A: ครั้งที่ 1 และ 2 ค้าง → เปิดคำใบ้ผ่านครั้งที่ 2 → ปิดครั้งที่ 1 ด้วยคำตอบถูก → ครั้งที่ 1 ติดระดับคำใบ้ (คะแนนด่านต่ำกว่า 100)", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await putAttempt(session, 2, 2, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    for (const l of [1, 2, 3] as const) expect((await store.openHint(session, ref(2), l)).kind).toBe("row");
    // ผู้เล่นปลอมเลขครั้งในคำขอเปิดซ้ำผ่านครั้งที่ 1 ก็เห็นระดับที่เปิดแล้ว ไม่เสียเพิ่ม ไม่ข้ามระดับ
    expect(await store.openHint(session, ref(1), 3)).toMatchObject({ kind: "row", level: 3 });
    expect((await store.listMyHintOpens(session)).length).toBe(3);
    const perfect = perfectRun(2);
    await putAttempt(session, 2, 1, { calc: perfect.calc, actions: perfect.actions, inProgress: false });
    const mine = await store.listMyAttempts(session);
    const a1 = mine.find((a) => a.attemptNo === 1)!;
    expect(a1.inProgress).toBe(false);
    expect(Object.keys(a1.hintLevels ?? {}).length).toBe(1);
    expect(Object.values(a1.hintLevels ?? {})).toEqual([3]);
  });

  it("B: เริ่มที่ครั้งที่ 50 เปิดคำใบ้ แล้วส่งครั้งที่ 1 ที่ถูกทั้งหมดทีเดียว → ถูกหัก", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 50, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await store.openHint(session, ref(50), 1);
    const perfect = perfectRun(2);
    await putAttempt(session, 2, 1, { calc: perfect.calc, actions: perfect.actions, inProgress: false });
    const a1 = (await store.listMyAttempts(session)).find((a) => a.attemptNo === 1)!;
    expect(Object.values(a1.hintLevels ?? {})).toEqual([1]);
  });

  it("ปกติไม่เปลี่ยน: ครั้งที่ปิดแล้วไม่ถูกหักย้อนหลังจากคำใบ้ที่เปิดในครั้งหลัง แม้บันทึกซ้ำ (เช่น สถานะหน้าจอ)", async () => {
    const { session } = await join();
    await putAttempt(session, 2, 1, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    const perfect = perfectRun(2);
    await putAttempt(session, 2, 1, { calc: perfect.calc, actions: perfect.actions, inProgress: false });
    await putAttempt(session, 2, 2, { calc: calc2(2.3), actions: LACKING_FUNNEL });
    await store.openHint(session, ref(2), 1);
    await putAttempt(session, 2, 1, { calc: perfect.calc, actions: perfect.actions, inProgress: false }); // บันทึกครั้งที่ 1 ซ้ำหลังเปิดคำใบ้ในครั้งที่ 2
    const mine = await store.listMyAttempts(session);
    expect(mine.find((a) => a.attemptNo === 1)?.hintLevels).toBeUndefined();
    expect(Object.values(mine.find((a) => a.attemptNo === 2)?.hintLevels ?? {})).toEqual([1]);
  });
});
