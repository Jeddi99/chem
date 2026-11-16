/**
 * ทดสอบ mock GameStore (localStorage) ด้วย localStorage จำลองใน node: เข้าห้อง เลขที่ซ้ำ ปลดล็อก กลับเข้าเอง สถานะสอบข้ามการรีเฟรช
 */
import { beforeEach, describe, expect, it } from "vitest";
import { mockStore as store } from "./mock-store";
import type { PlayerSession } from "./types";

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

beforeEach(() => {
  (globalThis as unknown as { window: unknown }).window = { localStorage: new MemoryStorage(), addEventListener() {}, setInterval, clearInterval };
});

async function newRoom(classroom = "ม.4/2") {
  return store.teacher.createRoom(classroom);
}

describe("เข้าห้อง", () => {
  it("ค้นห้องจาก PIN, PIN ผิด = null, เข้าด้วยเลขที่ได้ session ผูกเครื่อง", async () => {
    const room = await newRoom();
    expect(room.pin).toMatch(/^\d{6}$/);
    expect((await store.findRoomByPin(room.pin))?.classroom).toBe("ม.4/2");
    expect(await store.findRoomByPin("000000")).toBeNull();
    const r = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: "dev-a" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.resumed).toBe(false);
      expect(r.session).toMatchObject({ roomId: room.id, studentNumber: 14, classroom: "ม.4/2", deviceToken: "dev-a", joinedPhase: "lobby" });
    }
    expect((await store.getRoom(room.id))?.joinedCount).toBe(1);
  });

  it("เลขที่นอก 1-99 ถูกปฏิเสธ bad-number", async () => {
    const room = await newRoom();
    for (const n of [0, 100, 1.5, -1]) {
      const r = await store.joinRoom({ pin: room.pin, studentNumber: n, deviceToken: "dev-a" });
      expect(r).toEqual({ ok: false, reason: "bad-number" });
    }
  });

  it("เลขที่ซ้ำ: เครื่องแรกได้สิทธิ์ เครื่องอื่นถูกปฏิเสธ เครื่องเดิมกลับเข้าได้ (resumed) ครูปลดล็อกแล้วเครื่องอื่นเข้าได้ และเครื่องเดิมถูกเด้งออก", async () => {
    const room = await newRoom();
    const first = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: "dev-a" });
    expect(first.ok).toBe(true);
    expect(await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: "dev-b" })).toEqual({ ok: false, reason: "number-taken" });
    const again = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: "dev-a" });
    expect(again.ok && again.resumed).toBe(true);
    await store.teacher.unlockNumber(room.id, 14);
    const moved = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: "dev-b" });
    expect(moved.ok && moved.resumed).toBe(true);
    if (first.ok) expect(await store.validateSession(first.session)).toBe("unlocked");
    // ผู้เล่นคนอื่นเลขที่อื่นไม่กระทบ
    expect((await store.joinRoom({ pin: room.pin, studentNumber: 15, deviceToken: "dev-c" })).ok).toBe(true);
  });

  it("ห้องเต็ม 60 คน → room-full; ห้องปิดแล้ว → room-closed; ห้องถูกลบ → session ใช้ไม่ได้", async () => {
    const room = await newRoom();
    for (let n = 1; n <= 60; n++) expect((await store.joinRoom({ pin: room.pin, studentNumber: n, deviceToken: `d${n}` })).ok).toBe(true);
    expect(await store.joinRoom({ pin: room.pin, studentNumber: 61, deviceToken: "d61" })).toEqual({ ok: false, reason: "room-full" });
    expect((await store.getRoom(room.id))?.full).toBe(true);
    const s: PlayerSession = { roomId: room.id, pin: room.pin, classroom: room.classroom, studentNumber: 1, deviceToken: "d1", joinedPhase: "lobby", joinedAtMs: 0 };
    expect(await store.validateSession(s)).toBe("ok");
    await store.teacher.deleteRoom(room.id);
    expect(await store.validateSession(s)).toBe("room-gone");

    const r2 = await newRoom();
    for (let i = 0; i < 7; i++) await store.teacher.openNextPhase(r2.id);
    expect((await store.getRoom(r2.id))?.phase).toBe("closed");
    expect(await store.joinRoom({ pin: r2.pin, studentNumber: 3, deviceToken: "x" })).toEqual({ ok: false, reason: "room-closed" });
  });

  it("เข้าหลังครูเริ่มด่านแล้ว: session จำขั้นที่เข้ามา (ใช้แสดงหน้าเข้าสาย)", async () => {
    const room = await newRoom();
    for (let i = 0; i < 4; i++) await store.teacher.openNextPhase(room.id); // lobby→pretest→m1→m2→m3
    const r = await store.joinRoom({ pin: room.pin, studentNumber: 9, deviceToken: "late" });
    expect(r.ok && r.session.joinedPhase).toBe("mission-3");
  });
});

describe("สถานะข้อสอบ (รีเฟรชแล้วทำต่อได้)", () => {
  async function joined() {
    const room = await newRoom();
    const r = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: "dev-a" });
    if (!r.ok) throw new Error("join failed");
    return r.session;
  }

  it("ค่าเริ่มต้น: ยังไม่เริ่ม; กดเริ่มแล้วเวลาเริ่มไม่ถูกเขียนทับ; ร่างอยู่ครบหลังอ่านใหม่", async () => {
    const s = await joined();
    expect(await store.getExamState(s, "pre")).toMatchObject({ startedAtMs: null, answers: [], cursor: 0, submittedAtMs: null });
    await store.saveExamDraft(s, "pre", { startedAtMs: 1000, cursor: 0 });
    await store.saveExamDraft(s, "pre", { answers: [{ itemId: 3, optionId: "b" }], cursor: 2 });
    const restart = await store.saveExamDraft(s, "pre", { startedAtMs: 999_999 });
    expect(restart.startedAtMs).toBe(1000);
    expect(await store.getExamState(s, "pre")).toMatchObject({ startedAtMs: 1000, cursor: 2, answers: [{ itemId: 3, optionId: "b" }] });
    // ชุดก่อน/หลังแยกกัน
    expect((await store.getExamState(s, "post")).startedAtMs).toBeNull();
  });

  it("ส่งแล้วแก้ไม่ได้ ส่งซ้ำไม่เปลี่ยนผล (ส่งเอง/หมดเวลา)", async () => {
    const s = await joined();
    await store.saveExamDraft(s, "pre", { startedAtMs: 1000, answers: [{ itemId: 1, optionId: "c" }] });
    const sub = await store.submitExam(s, "pre", "player");
    expect(sub.submittedBy).toBe("player");
    expect(sub.submittedAtMs).not.toBeNull();
    const after = await store.saveExamDraft(s, "pre", { answers: [{ itemId: 1, optionId: "a" }] });
    expect(after.answers).toEqual([{ itemId: 1, optionId: "c" }]);
    const again = await store.submitExam(s, "pre", "timeout");
    expect(again.submittedBy).toBe("player");
    expect(again.submittedAtMs).toBe(sub.submittedAtMs);
  });

  it("แต่ละเลขที่มีสถานะสอบของตัวเอง", async () => {
    const room = await newRoom();
    const a = await store.joinRoom({ pin: room.pin, studentNumber: 1, deviceToken: "a" });
    const b = await store.joinRoom({ pin: room.pin, studentNumber: 2, deviceToken: "b" });
    if (!a.ok || !b.ok) throw new Error("join");
    await store.saveExamDraft(a.session, "pre", { startedAtMs: 5, cursor: 4 });
    expect((await store.getExamState(b.session, "pre")).startedAtMs).toBeNull();
  });
});
