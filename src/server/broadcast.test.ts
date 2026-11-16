import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BELL_SPACING_MS, BellLimiter, flushDoorbells, makeDoorbell } from "./broadcast";

describe("BellLimiter", () => {
  it("กริ่งแรกส่งทันที กริ่งต่างห้องที่ชนกันในวินาทีเดียวถูกเลื่อนห่างกัน ≥ 1 วินาที", () => {
    const l = new BellLimiter();
    expect(l.plan("a", 10_000)).toEqual({ delayMs: 0 });
    expect(l.plan("b", 10_000)).toEqual({ delayMs: BELL_SPACING_MS });
    expect(l.plan("c", 10_050)).toEqual({ delayMs: 2 * BELL_SPACING_MS - 50 });
  });

  it("กริ่งห้องเดียวกันที่ยังรอส่ง → รวมเป็นอันเดียว; หลัง release ส่งใหม่ได้", () => {
    const l = new BellLimiter();
    l.plan("a", 0);
    expect(l.plan("b", 0)).toEqual({ delayMs: 1000 });
    expect(l.plan("b", 10)).toBe("coalesced");
    l.release("b");
    expect(l.plan("b", 5000)).toEqual({ delayMs: 0 });
  });

  it("ห่างกันเกิน 1 วินาทีไม่ถูกหน่วง (กรณีปกติ: ครูกดทีละห้อง)", () => {
    const l = new BellLimiter();
    expect(l.plan("a", 0)).toEqual({ delayMs: 0 });
    expect(l.plan("b", 1500)).toEqual({ delayMs: 0 });
    expect(l.plan("a", 3000)).toEqual({ delayMs: 0 });
  });
});

describe("makeDoorbell + ตัวจำกัด", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 1_800_000_000_000 });
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-for-test");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("สองห้องกดพร้อมกัน: ส่งห้องแรกทันที ห้องที่สองหลัง 1 วินาที; กริ่งซ้ำของห้องที่รอ = ส่งครั้งเดียวพร้อมเลขรุ่นล่าสุด; flushDoorbells รอครบ", async () => {
    const sent: Array<{ at: number; topic: string; rev: number }> = [];
    const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const m = (JSON.parse(String(init?.body)) as { messages: Array<{ topic: string; payload: { rev: number } }> }).messages[0];
      sent.push({ at: Date.now(), topic: m.topic, rev: m.payload.rev });
      return new Response("{}", { status: 202 });
    });
    const ring = makeDoorbell(fetchImpl as unknown as typeof fetch)!;
    const t0 = Date.now();
    ring("room-a", 1);
    ring("room-b", 7);
    ring("room-b", 8);
    ring("room-b", 9);
    expect(sent.map((s) => s.topic)).toEqual(["room:room-a"]);
    const flushed = flushDoorbells();
    await vi.advanceTimersByTimeAsync(BELL_SPACING_MS + 10);
    await flushed;
    expect(sent.map((s) => [s.topic, s.rev, s.at - t0])).toEqual([
      ["room:room-a", 1, 0],
      ["room:room-b", 9, BELL_SPACING_MS],
    ]);
  });
});
