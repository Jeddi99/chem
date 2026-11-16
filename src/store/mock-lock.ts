/**
 * ล็อกสำหรับ mock-store: ทำให้ "อ่าน → แก้ → เขียน" ของฐาน mock ใน localStorage คีย์เดียว
 * ไม่ทับกันข้ามแท็บ (QA Dev 3 H1: 3 แท็บ เขียนหาย ~34%)
 *
 * ทางหลัก  : Web Locks API — `navigator.locks.request(...)` ล็อกชื่อเดียวกันข้ามแท็บ/หน้าต่างของ origin เดียวกัน
 *            เข้าล็อกทีละคนเรียงตามลำดับคำขอ (รวมถึงคำขอจากแท็บเดียวกัน)
 * ทางสำรอง : เบราว์เซอร์ไม่มี Web Locks (หรือโหมดที่ใช้ไม่ได้) → คิวในแท็บ + กุญแจเช่า (lease) ใน localStorage
 *            แบบเขียนชื่อตัวเอง → รอให้คู่แข่งเขียนมาถึง → อ่านกลับ ถ้ายังเป็นชื่อเราจึงถือว่าได้ล็อก
 *            เป็น best-effort (ไม่เข้มเท่า Web Locks แต่ลดการทับกันได้มาก) และมีเวลาหมดอายุกันแท็บที่ปิดไปกลางคัน
 *            ไม่มีทางทำให้เกมค้าง: รอเกินเวลา → ทำต่อโดยไม่มีล็อก (ดีกว่าให้ผู้เล่นกดไม่ติด)
 */

export const MOCK_LOCK_NAME = "chemcraft:mock-db";
const LEASE_KEY = "chemcraft:mock:lease";
/** กุญแจเช่าหมดอายุเองหลังเวลานี้ (กันแท็บที่ปิดไประหว่างถือล็อก) */
const LEASE_TTL_MS = 2000;
/** รอล็อกสำรองนานสุดเท่านี้ แล้วทำต่อโดยไม่มีล็อก */
const LEASE_WAIT_MAX_MS = 4000;
/** หลังเขียนกุญแจ รอให้การเขียนของแท็บอื่นที่แข่งกันมาถึงก่อนอ่านกลับ */
const LEASE_SETTLE_MS = 12;

type LockManagerLike = {
  request<T>(name: string, callback: () => Promise<T> | T): Promise<T>;
};

export type MockLockMode = "web-locks" | "fallback";

let forcedMode: MockLockMode | null = null;
/** เฉพาะเทสต์/probe: บังคับโหมดล็อก (null = เลือกอัตโนมัติ) */
export function __forceMockLockMode(mode: MockLockMode | null): void {
  forcedMode = mode;
}

function webLocks(): LockManagerLike | null {
  if (forcedMode === "fallback") return null;
  if (typeof navigator === "undefined") return null;
  const l = (navigator as unknown as { locks?: LockManagerLike }).locks;
  return l && typeof l.request === "function" ? l : null;
}

/** โหมดที่จะใช้ตอนนี้ (ใช้แสดงใน log ของ probe/เทสต์) */
export function mockLockMode(): MockLockMode {
  return webLocks() ? "web-locks" : "fallback";
}

const hasStorage = () => typeof window !== "undefined" && typeof window.localStorage !== "undefined";
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const ME = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
let seq = 0;

// คิวในแท็บเดียวกันสำหรับทางสำรอง (ทางหลักให้ Web Locks จัดคิวเอง)
let tail: Promise<unknown> = Promise.resolve();

async function acquireLease(): Promise<string | null> {
  if (!hasStorage()) return null;
  const ls = window.localStorage;
  const token = `${ME}#${++seq}`;
  const giveUpAt = Date.now() + LEASE_WAIT_MAX_MS;
  while (Date.now() < giveUpAt) {
    let held = false;
    try {
      const raw = ls.getItem(LEASE_KEY);
      if (raw) {
        const cur = JSON.parse(raw) as { t: string; exp: number };
        held = cur.exp > Date.now();
      }
    } catch {
      held = false; // ค่าเสีย = ถือว่าว่าง
    }
    if (held) {
      await sleep(4 + Math.random() * 8);
      continue;
    }
    try {
      ls.setItem(LEASE_KEY, JSON.stringify({ t: token, exp: Date.now() + LEASE_TTL_MS }));
    } catch {
      return null; // เขียนไม่ได้ (โควตาเต็ม/โหมดส่วนตัวบางแบบ) → ทำต่อโดยไม่มีล็อก
    }
    await sleep(LEASE_SETTLE_MS);
    try {
      const back = JSON.parse(ls.getItem(LEASE_KEY) ?? "null") as { t: string } | null;
      if (back?.t === token) return token;
    } catch {
      /* ลองใหม่ */
    }
    await sleep(Math.random() * 10);
  }
  return null;
}

function releaseLease(token: string | null): void {
  if (!token || !hasStorage()) return;
  try {
    const back = JSON.parse(window.localStorage.getItem(LEASE_KEY) ?? "null") as { t: string } | null;
    if (back?.t === token) window.localStorage.removeItem(LEASE_KEY);
  } catch {
    /* หมดอายุเองอยู่แล้ว */
  }
}

/**
 * รัน fn แบบผูกขาด: ไม่มีแท็บ/การเรียกอื่นรัน fn ของล็อกเดียวกันพร้อมกัน
 * fn ต้องอ่านค่าล่าสุดเองภายในล็อก (readDb → แก้ → writeDb) — ห้ามอ่านไว้ก่อนเข้าล็อก
 */
export function withMockLock<T>(fn: () => T | Promise<T>): Promise<T> {
  const locks = webLocks();
  if (locks) return locks.request(MOCK_LOCK_NAME, async () => fn()); // async: fn ที่ throw แบบซิงก์ต้องกลายเป็น rejection และปล่อยล็อก (Node 26 ค้างถ้า callback throw ตรง ๆ)
  const run = tail.then(async () => {
    const lease = await acquireLease();
    try {
      return await fn();
    } finally {
      releaseLease(lease);
    }
  });
  tail = run.catch(() => undefined);
  return run;
}
