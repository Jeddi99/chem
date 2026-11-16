/**
 * ทดสอบล็อกของ mock-store (QA Dev 3 H1) — ทั้งทางหลัก Web Locks และทางสำรองเมื่อไม่มี Web Locks
 * ทางสำรองทดสอบด้วย "แท็บ" 2 ตัว = โมดูลสองสำเนา (vi.resetModules) ที่ใช้ localStorage จำลองก้อนเดียวกัน
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class MemoryStorage {
  m = new Map<string, string>();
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
}

type LockModule = typeof import("./mock-lock");
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  (globalThis as unknown as { window: unknown }).window = { localStorage: storage };
});
afterEach(() => {
  vi.resetModules();
});

/** โมดูลสำเนาใหม่ = แท็บใหม่ (มีรหัสผู้ถือล็อกของตัวเอง) */
async function newTab(mode: "web-locks" | "fallback"): Promise<LockModule> {
  vi.resetModules();
  const m = (await import("./mock-lock")) as LockModule;
  m.__forceMockLockMode(mode);
  return m;
}

describe.each(["web-locks", "fallback"] as const)("withMockLock (%s)", (mode) => {
  it("ใช้โหมดที่ตั้ง และคืนค่าของ fn", async () => {
    const lock = await newTab(mode);
    if (mode === "fallback") expect(lock.mockLockMode()).toBe("fallback");
    expect(await lock.withMockLock(() => 42)).toBe(42);
    expect(await lock.withMockLock(async () => "x")).toBe("x");
  });

  it("fn throw → reject และปล่อยล็อก (คำขอถัดไปไม่ค้าง)", async () => {
    const lock = await newTab(mode);
    await expect(
      lock.withMockLock(() => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    await expect(lock.withMockLock(async () => Promise.reject(new Error("boom2")))).rejects.toThrow("boom2");
    expect(await lock.withMockLock(() => 7)).toBe(7);
    // ทางสำรอง: ไม่เหลือกุญแจเช่าค้างหลังจบ
    expect(storage.getItem("chemcraft:mock:lease")).toBeNull();
  });

  it("คำขอในแท็บเดียวกันเข้าทีละคนตามลำดับ (ส่วนวิกฤตที่ await ไม่ซ้อนกัน)", async () => {
    const lock = await newTab(mode);
    let inside = 0;
    let maxInside = 0;
    const order: number[] = [];
    await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        lock.withMockLock(async () => {
          inside++;
          maxInside = Math.max(maxInside, inside);
          await sleep(3);
          order.push(i);
          inside--;
        }),
      ),
    );
    expect(maxInside).toBe(1);
    expect(order).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe("ทางสำรอง (ไม่มี Web Locks): กุญแจเช่าใน localStorage ข้าม \"แท็บ\"", () => {
  it("สองแท็บแข่งกัน ส่วนวิกฤตไม่ซ้อนกัน", async () => {
    const a = await newTab("fallback");
    const b = await newTab("fallback");
    let inside = 0;
    let maxInside = 0;
    let done = 0;
    const section = (tag: string) => async () => {
      inside++;
      maxInside = Math.max(maxInside, inside);
      await sleep(4);
      inside--;
      done++;
      void tag;
    };
    await Promise.all([
      ...Array.from({ length: 5 }, () => a.withMockLock(section("a"))),
      ...Array.from({ length: 5 }, () => b.withMockLock(section("b"))),
    ]);
    expect(done).toBe(10);
    expect(maxInside).toBe(1);
    expect(storage.getItem("chemcraft:mock:lease")).toBeNull();
  });

  it("กุญแจเช่าที่หมดอายุ (แท็บที่ปิดไปกลางคัน) ไม่ขวาง", async () => {
    const a = await newTab("fallback");
    storage.setItem("chemcraft:mock:lease", JSON.stringify({ t: "dead-tab#1", exp: Date.now() - 1 }));
    const t0 = Date.now();
    expect(await a.withMockLock(() => "ok")).toBe("ok");
    expect(Date.now() - t0).toBeLessThan(500);
    expect(storage.getItem("chemcraft:mock:lease")).toBeNull();
  });

  it("ค่ากุญแจเสีย ไม่ทำให้ค้าง/พัง", async () => {
    const a = await newTab("fallback");
    storage.setItem("chemcraft:mock:lease", "{not json");
    expect(await a.withMockLock(() => "ok")).toBe("ok");
  });

  it("ไม่มี localStorage → ทำต่อได้ ไม่ค้าง", async () => {
    const a = await newTab("fallback");
    (globalThis as unknown as { window: unknown }).window = {};
    expect(await a.withMockLock(() => "ok")).toBe("ok");
  });
});
