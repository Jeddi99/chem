/**
 * ทดสอบ mock-store หลาย "แท็บ" (QA Dev 3 H1: ครั้งที่ทำ/คำตอบที่ส่งแล้วหายเมื่อหลายแท็บเขียนพร้อมกัน)
 * จำลองพฤติกรรมที่ทำให้เกิดบั๊กจริงใน Chrome: localStorage ของแต่ละแท็บเป็นแคชของตัวเอง — เห็นผลเขียนของตัวเองทันที
 * แต่เห็นผลเขียนของแท็บอื่น "ช้ากว่า" (ต้องรอ sync) → อ่าน-แก้-เขียนก้อนเดียวจึงทับกัน ต่อให้มีล็อก (วัดจริงในเบราว์เซอร์แล้ว:
 * ล็อกอย่างเดียว เขียนหาย 187/600) ระเบียนแยกคีย์ต้องไม่หายต่อให้ทุกแท็บอ่านค่าเก่า
 * probe จริงบน Chrome: e2e/probe-mock-multitab.mjs
 */
import { beforeEach, describe, expect, it } from "vitest";
import { MOCK_DB_KEY, MOCK_KEY_PREFIX, mockInternals, mockStore as store } from "./mock-store";
import { withMockLock } from "./mock-lock";
import type { PlayerSession, StoredAttempt } from "./types";

/** พื้นหลังร่วม + แท็บละหนึ่งแคช: เขียนแล้วลงแคชตัวเอง+พื้นหลัง, อ่านจากแคชตัวเอง, sync() = รับผลของแท็บอื่น */
class Backend {
  data = new Map<string, string>();
}
class TabStorage {
  private cache: Map<string, string>;
  setItemCalls = 0;
  constructor(private back: Backend) {
    this.cache = new Map(back.data);
  }
  sync() {
    // ผลเขียนของแท็บอื่นมาถึงแคชนี้ (คีย์ที่ลบแล้วหายด้วย)
    this.cache = new Map(this.back.data);
  }
  get length() {
    return this.cache.size;
  }
  key(i: number) {
    return [...this.cache.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.cache.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.setItemCalls++;
    this.cache.set(k, String(v));
    this.back.data.set(k, String(v));
  }
  removeItem(k: string) {
    this.cache.delete(k);
    this.back.data.delete(k);
  }
}

let back: Backend;
let tabs: TabStorage[];
const switchTab = (i: number) => {
  (globalThis as unknown as { window: unknown }).window = { localStorage: tabs[i], addEventListener() {}, setInterval, clearInterval };
};

beforeEach(() => {
  back = new Backend();
  tabs = [new TabStorage(back), new TabStorage(back), new TabStorage(back)];
  switchTab(0);
});

const att = (s: PlayerSession, id: string, extra: Partial<StoredAttempt> = {}) =>
  ({
    id,
    roomId: s.roomId,
    player: { classroom: s.classroom, studentNumber: s.studentNumber },
    mission: 1,
    attemptNo: 1,
    inProgress: true,
    status: "incomplete",
    result: null,
    startedAtMs: 1,
    endedAtMs: null,
    durationSec: null,
    actions: [],
    ...extra,
  }) as unknown as StoredAttempt;

describe("หลายแท็บเขียนพร้อมกัน — แต่ละแท็บอ่านค่าเก่าของอีกแท็บ (ไม่ sync เลยระหว่างทาง) แล้วไม่มีระเบียนหาย", () => {
  it("3 แท็บ × 200 รอบ = 600 ครั้งที่ทำ + ร่างข้อสอบล่าสุดครบ + เข้าห้องพร้อมกัน", async () => {
    const room = await store.teacher.createRoom("ม.4/2");
    for (const t of tabs) t.sync();
    // ผู้เล่นเข้าห้องจากคนละแท็บ โดยไม่มีใคร sync (แต่ละแท็บเห็นห้องแต่ไม่เห็นผู้เล่นของแท็บอื่น)
    const sessions: PlayerSession[] = [];
    for (let k = 0; k < 3; k++) {
      switchTab(k);
      const r = await store.joinRoom({ pin: room.pin, studentNumber: k + 1, deviceToken: `dev-${k}` });
      expect(r.ok).toBe(true);
      if (r.ok) sessions.push(r.session);
    }
    const N = 200;
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 3; k++) {
        switchTab(k); // แท็บ k ไม่เคย sync หลังเข้าห้อง → อ่านฐานเก่ามาก
        await store.saveAttempt(sessions[k], att(sessions[k], `a-${k}-${i}`));
        await store.saveExamDraft(sessions[k], "pre", { startedAtMs: 1, cursor: i, answers: [{ itemId: i, optionId: "a" }] });
      }
    }
    for (const t of tabs) t.sync();
    switchTab(0);
    const db = mockInternals.readDb();
    expect(Object.keys(db.attempts)).toHaveLength(600);
    for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) expect(db.attempts[`a-${k}-${i}`], `a-${k}-${i}`).toBeDefined();
    for (let k = 0; k < 3; k++) {
      const e = db.exams[mockInternals.ek(room.id, k + 1, "pre")];
      expect(e.cursor).toBe(N - 1);
    }
    expect(Object.keys(db.players)).toHaveLength(3);
    expect((await store.getRoom(room.id))?.joinedCount).toBe(3);
  });

  it("ตัวเทียบ: เก็บก้อนเดียวคีย์เดียวแบบเดิมภายใต้แคชเก่าแบบเดียวกัน → หายจริง (ยืนยันว่าชุดทดสอบนี้จับบั๊กได้)", () => {
    const KEY = "blob";
    for (let i = 0; i < 20; i++) {
      for (let k = 0; k < 3; k++) {
        const ls = tabs[k];
        const db = JSON.parse(ls.getItem(KEY) ?? "{}") as Record<string, number>;
        db[`a-${k}-${i}`] = 1;
        ls.setItem(KEY, JSON.stringify(db));
        // ไม่มี sync → แท็บ k เห็นแต่ของตัวเอง
      }
    }
    const final = JSON.parse(back.data.get(KEY) ?? "{}") as Record<string, number>;
    expect(Object.keys(final).length).toBeLessThan(60);
  });

  it("ครั้งที่ทำของแท็บหนึ่งไม่ถูกลบ/ทับเมื่ออีกแท็บ (ที่ไม่เห็นมัน) บันทึกของตัวเอง", async () => {
    const room = await store.teacher.createRoom("ม.4/2");
    for (const t of tabs) t.sync();
    const [s0, s1] = await Promise.all(
      [0, 1].map(async (k) => {
        switchTab(k);
        const r = await store.joinRoom({ pin: room.pin, studentNumber: k + 1, deviceToken: `d${k}` });
        if (!r.ok) throw new Error("join");
        return r.session;
      }),
    );
    switchTab(0);
    await store.saveAttempt(s0, att(s0, "only-a", { inProgress: false, status: "completed" } as Partial<StoredAttempt>));
    switchTab(1); // ยังไม่ sync: ไม่เห็น only-a และไม่เห็นผู้เล่น 1
    await store.saveAttempt(s1, att(s1, "only-b"));
    for (const t of tabs) t.sync();
    switchTab(2);
    const db = mockInternals.readDb();
    expect(Object.keys(db.attempts).sort()).toEqual(["only-a", "only-b"]);
    expect(db.attempts["only-a"].inProgress).toBe(false); // ที่เก็บให้คะแนนเอง (Dev 8) — ครั้งที่ปิดแล้วต้องไม่หาย
  });
});

describe("ระเบียนเจ้าของเดียว (ครั้งที่ทำ/ร่างสอบ) เขียนแบบ synchronous ไม่ผ่านคิวล็อก (Dev 3 fix 1b)", () => {
  const rawOf = (kind: string, key: string) => back.data.get(`${MOCK_KEY_PREFIX}${kind}:${key}`);

  async function player() {
    const room = await store.teacher.createRoom("ม.4/2");
    const r = await store.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: "d14" });
    if (!r.ok) throw new Error("join");
    return { room, s: r.session };
  }

  it("เรียกแล้วไม่ await: ค่าลงที่เก็บในจังหวะเรียกเลย และอ่านต่อทันทีเห็นค่าใหม่ (read-your-writes)", async () => {
    const { room, s } = await player();
    const key = mockInternals.ek(room.id, 14, "pre");
    void store.saveExamDraft(s, "pre", { startedAtMs: 5, cursor: 3, answers: [{ itemId: 1, optionId: "b" }] });
    expect(JSON.parse(rawOf("exam", key) ?? "null")).toMatchObject({ startedAtMs: 5, cursor: 3 }); // ยังไม่มี await เลย
    expect(await store.getExamState(s, "pre")).toMatchObject({ cursor: 3, answers: [{ itemId: 1, optionId: "b" }] });
    void store.saveExamDraft(s, "pre", { cursor: 4 });
    expect((await store.getExamState(s, "pre")).cursor).toBe(4);
    void store.saveAttempt(s, att(s, "a1"));
    expect(rawOf("attempt", "a1")).toBeDefined();
    expect((await store.listMyAttempts(s)).map((a) => a.id)).toEqual(["a1"]);
    void store.submitExam(s, "pre", "player");
    expect(JSON.parse(rawOf("exam", key) ?? "null").submittedAtMs).toEqual(expect.any(Number));
    expect((await store.getExamState(s, "pre")).submittedBy).toBe("player");
  });

  it("รีเฟรช/ปิดแท็บทันทีหลังกด (ไม่รอ promise): แท็บใหม่เห็นค่าที่เพิ่งกด", async () => {
    const { room, s } = await player();
    void store.saveExamDraft(s, "pre", { startedAtMs: 9, cursor: 7 });
    void store.saveAttempt(s, att(s, "a-last"));
    // แท็บถูกปิดตรงนี้ — ไม่มี await/ไมโครทาสก์ใดเหลือค้าง; แท็บใหม่เริ่มจากที่เก็บร่วม
    const fresh = new TabStorage(back);
    expect(JSON.parse(fresh.getItem(`${MOCK_KEY_PREFIX}exam:${mockInternals.ek(room.id, 14, "pre")}`) ?? "null")).toMatchObject({ startedAtMs: 9, cursor: 7 });
    expect(fresh.getItem(`${MOCK_KEY_PREFIX}attempt:a-last`)).not.toBeNull();
  });

  it("ระหว่างที่ล็อกถูกถืออยู่ (การเขียนของใช้ร่วมต้องรอ) ระเบียนเจ้าของเดียวยังเขียนได้ทันที", async () => {
    const { s } = await player();
    let release!: () => void;
    const held = withMockLock(() => new Promise<void>((r) => (release = r)));
    await new Promise((r) => setTimeout(r, 30)); // ให้ผู้ถือล็อกได้ล็อกก่อน
    let created = false;
    const shared = store.teacher.createRoom("ม.4/9").then(() => (created = true)); // ใช้ร่วม → ต้องต่อคิว
    try {
      void store.saveExamDraft(s, "post", { startedAtMs: 1, cursor: 2 });
      void store.saveAttempt(s, att(s, "while-locked"));
      expect(rawOf("attempt", "while-locked")).toBeDefined();
      expect((await store.getExamState(s, "post")).cursor).toBe(2);
      expect(created).toBe(false); // การเขียนที่ใช้ร่วมยังไม่ผ่านล็อก
    } finally {
      release(); // ปล่อยล็อกเสมอ แม้ assert พลาด ไม่ให้เทสต์ถัดไปค้าง
    }
    await held;
    await shared;
    expect(created).toBe(true);
  });
});

describe("รูปแบบที่เก็บ: หนึ่งระเบียนต่อหนึ่งคีย์ เขียนเฉพาะที่เปลี่ยน", () => {
  it("บันทึกครั้งที่ทำ 1 ครั้ง = เขียน 1 คีย์; คำสั่งที่ถูกปฏิเสธ = ไม่เขียนอะไร", async () => {
    const room = await store.teacher.createRoom("ม.4/2");
    const r = await store.joinRoom({ pin: room.pin, studentNumber: 5, deviceToken: "d5" });
    if (!r.ok) throw new Error("join");
    const t = tabs[0];
    const before = t.setItemCalls;
    await store.saveAttempt(r.session, att(r.session, "x1"));
    expect(t.setItemCalls - before).toBe(1);
    expect(back.data.has(`${MOCK_KEY_PREFIX}attempt:x1`)).toBe(true);
    const before2 = t.setItemCalls;
    await store.saveAttempt({ ...r.session, deviceToken: "wrong" }, att(r.session, "x2")); // token ผิด → ปฏิเสธ
    expect(t.setItemCalls - before2).toBe(0);
    expect(back.data.has(`${MOCK_KEY_PREFIX}attempt:x2`)).toBe(false);
    const before3 = t.setItemCalls;
    await store.saveAttempt(r.session, att(r.session, "x1")); // ค่าเดิมซ้ำ → ไม่เขียน
    expect(t.setItemCalls - before3).toBe(0);
  });

  it("mutate ที่ throw ไม่เขียนอะไรและไม่ค้างล็อก", async () => {
    await expect(store.teacher.openNextPhase("no-such-room")).rejects.toThrow("ไม่พบห้องเกม");
    expect(back.data.size).toBe(0);
    const room = await store.teacher.createRoom("ม.4/2");
    expect(room.pin).toMatch(/^\d{6}$/);
  });

  it("ลบห้อง = ลบทุกระเบียนของห้อง (ห้อง/ผู้เล่น/ครั้งที่ทำ/ข้อสอบ) และไม่แตะห้องอื่น", async () => {
    const a = await store.teacher.createRoom("ม.4/1");
    const b = await store.teacher.createRoom("ม.4/2");
    for (const room of [a, b]) {
      const r = await store.joinRoom({ pin: room.pin, studentNumber: 1, deviceToken: `d-${room.id}` });
      if (!r.ok) throw new Error("join");
      await store.saveAttempt(r.session, att(r.session, `att-${room.id}`));
      await store.saveExamDraft(r.session, "pre", { startedAtMs: 1 });
    }
    await store.teacher.deleteRoom(a.id);
    const keys = [...back.data.keys()].filter((k) => k !== `${MOCK_KEY_PREFIX}meta`);
    expect(keys.filter((k) => k.includes(a.id))).toEqual([]);
    expect(keys.filter((k) => k.includes(b.id)).length).toBe(4); // room + player + attempt + exam
  });

  it("ก้อน v1 เดิมใน localStorage ถูกย้ายเป็นระเบียน v2 ตอนเขียนครั้งแรก (ข้อมูลครบ ก้อนเดิมถูกลบ)", async () => {
    const legacy = {
      v: 1,
      seq: 3,
      rooms: { "room-3-x": { id: "room-3-x", pin: "123456", classroom: "ม.4/2", phase: "lobby", closedMissions: [], closing: null, createdAtMs: 1 } },
      players: { "room-3-x|7": { roomId: "room-3-x", classroom: "ม.4/2", studentNumber: 7, token: "old-dev", joinedPhase: "lobby", joinedAtMs: 1, bot: false } },
      attempts: {},
      exams: {},
    };
    back.data.set(MOCK_DB_KEY, JSON.stringify(legacy));
    tabs[0].sync();
    // อ่านได้ทันทีโดยยังไม่เขียน
    expect((await store.findRoomByPin("123456"))?.classroom).toBe("ม.4/2");
    const session = { roomId: "room-3-x", pin: "123456", classroom: "ม.4/2", studentNumber: 7, deviceToken: "old-dev", joinedPhase: "lobby", joinedAtMs: 1 } as PlayerSession;
    await store.saveAttempt(session, att(session, "migrated-1"));
    expect(back.data.has(MOCK_DB_KEY)).toBe(false);
    expect(back.data.has(`${MOCK_KEY_PREFIX}room:room-3-x`)).toBe(true);
    expect(back.data.has(`${MOCK_KEY_PREFIX}player:room-3-x|7`)).toBe(true);
    expect(back.data.has(`${MOCK_KEY_PREFIX}attempt:migrated-1`)).toBe(true);
    expect(JSON.parse(back.data.get(`${MOCK_KEY_PREFIX}meta`) ?? "{}").seq).toBe(3);
    expect(await store.validateSession(session)).toBe("ok");
    expect((await store.teacher.createRoom("ม.4/3")).id).toMatch(/^room-4-/); // seq ต่อจากของเดิม
  });

  it("ระเบียนเสียหาย (JSON พัง) ไม่ทำให้อ่านทั้งฐานพัง", async () => {
    const room = await store.teacher.createRoom("ม.4/2");
    back.data.set(`${MOCK_KEY_PREFIX}attempt:broken`, "{not json");
    tabs[0].sync();
    expect((await store.getRoom(room.id))?.id).toBe(room.id);
    expect(await store.teacher.listRooms()).toHaveLength(1);
  });
});
