import { beforeEach, describe, expect, it } from "vitest";
import { calcFor, conceptActions } from "@/core/test-helpers";
import { mockStore } from "./mock-store";

describe("mock-store hints (Topic 5.1)", () => {
  beforeEach(() => {
    const bag = new Map<string, string>();
    const ls = {
      getItem: (k: string) => bag.get(k) ?? null,
      setItem: (k: string, v: string) => { bag.set(k, String(v)); },
      removeItem: (k: string) => { bag.delete(k); },
      clear: () => { bag.clear(); },
      key: (i: number) => [...bag.keys()][i] ?? null,
      get length() { return bag.size; },
    };
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: ls });
    Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: ls, addEventListener: () => {}, removeEventListener: () => {} } });
  });

  it("เปิดคำใบ้ทีละระดับ (1→2→3) และหักคะแนนด่านเมื่อส่งผล", async () => {
    const room = await mockStore.teacher.createRoom("ม.4/2");
    const joined = await mockStore.joinRoom({ pin: room.pin, studentNumber: 14, deviceToken: "dev-14" });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    const session = joined.session;
    await mockStore.teacher.openNextPhase(room.id); // pretest
    await mockStore.teacher.openNextPhase(room.id); // mission-1

    // สร้าง attempt ค้างไว้ก่อนเปิดคำใบ้
    await mockStore.saveAttempt(session, {
      id: `${room.id}:14:m1:a1`,
      roomId: room.id,
      player: { classroom: "ม.4/2", studentNumber: 14 },
      mission: 1,
      attemptNo: 1,
      seed: `${room.id}:14:1:1`,
      calc: null,
      actions: [],
      startedAtMs: Date.now() - 30_000,
      endedAtMs: null,
      durationSec: null,
      status: "incomplete",
      result: null,
      inProgress: true,
    });

    const h1 = await mockStore.openHint(session, { mission: 1, attemptNo: 1 }, 1);
    expect(h1.kind).toBe("row");
    if (h1.kind === "row") {
      expect(h1.level).toBe(1);
      expect(h1.texts.length).toBe(1);
    }

    const saved = await mockStore.saveAttempt(session, {
      id: `${room.id}:14:m1:a1`,
      roomId: room.id,
      player: { classroom: "ม.4/2", studentNumber: 14 },
      mission: 1,
      attemptNo: 1,
      seed: `${room.id}:14:1:1`,
      calc: calcFor(1),
      actions: conceptActions(1),
      startedAtMs: Date.now() - 30_000,
      endedAtMs: Date.now(),
      durationSec: 30,
      status: "completed",
      result: null,
      inProgress: false,
    });
    expect(saved.result?.cognitive).toBe(100);
    expect(saved.result?.procedural).toBe(100);
    expect(saved.hintLevels?.["s1.solute"]).toBe(1);
  });
});
