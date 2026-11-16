/**
 * นาฬิกาเวลาจำลอง (discrete-event): แทน setTimeout/setInterval/Date.now/Math.random ทั้งโปรเซสชั่วคราว
 * เพื่อให้โค้ดจริง (RemoteStore: throttle 5 วินาที, polling 12±3 วินาที, jitter กริ่ง) ทำงานตามเวลาจำลองโดยไม่ต้องรอเวลาจริง
 *  - เวลาจำลองเดินข้ามไปเหตุการณ์ถัดไปทันที (ไม่หลับ) → คาบ 50 นาทีรันจบในไม่กี่สิบวินาทีของเครื่อง
 *  - หลังรันแต่ละเหตุการณ์ รอให้ promise ที่ค้างทั้งหมดเสร็จ (setImmediate จริงของ Node) ก่อนเดินเวลาต่อ
 *    → ใช้ได้เมื่อไม่มี I/O จริงในเส้นทางที่จำลอง (mock: ทุกอย่างอยู่ในหน่วยความจำ)
 *  - ความหน่วงเครือข่าย/เซิร์ฟเวอร์ = 0 (ข้อจำกัด: ในความเป็นจริงคำขอที่ตามหลังกันจะกระจายตัวกว่านี้เล็กน้อย)
 */
export interface Task {
  at: number;
  seq: number;
  fn: () => void;
  id: number;
  /** ช่วงทำซ้ำ (setInterval) */
  every?: number;
}

/** ตัวสุ่มทำซ้ำได้ (mulberry32) */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const flush = (): Promise<void> => new Promise((r) => setImmediate(r));

export class VirtualClock {
  private t: number;
  private seq = 0;
  private nextId = 1;
  private heap: Task[] = [];
  private cancelled = new Set<number>();
  /** จำนวนเหตุการณ์ที่รันไปทั้งหมด */
  events = 0;

  constructor(readonly startMs: number) {
    this.t = startMs;
  }

  now(): number {
    return this.t;
  }

  /** วินาทีเสมือนนับจากเริ่ม */
  elapsedSec(): number {
    return (this.t - this.startMs) / 1000;
  }

  private less(a: Task, b: Task): boolean {
    return a.at < b.at || (a.at === b.at && a.seq < b.seq);
  }
  private push(task: Task): void {
    const h = this.heap;
    h.push(task);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(h[i], h[p])) break;
      [h[i], h[p]] = [h[p], h[i]];
      i = p;
    }
  }
  private pop(): Task | undefined {
    const h = this.heap;
    if (h.length === 0) return undefined;
    const top = h[0];
    const last = h.pop()!;
    if (h.length > 0) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < h.length && this.less(h[l], h[m])) m = l;
        if (r < h.length && this.less(h[r], h[m])) m = r;
        if (m === i) break;
        [h[i], h[m]] = [h[m], h[i]];
        i = m;
      }
    }
    return top;
  }

  setTimeout(fn: () => void, ms = 0): number {
    const id = this.nextId++;
    this.push({ at: this.t + Math.max(0, Number(ms) || 0), seq: this.seq++, fn, id });
    return id;
  }
  setInterval(fn: () => void, ms = 0): number {
    const id = this.nextId++;
    const every = Math.max(1, Number(ms) || 1);
    this.push({ at: this.t + every, seq: this.seq++, fn, id, every });
    return id;
  }
  clear(id: unknown): void {
    if (typeof id === "number") this.cancelled.add(id);
  }
  sleep(ms: number): Promise<void> {
    return new Promise((resolve) => void this.setTimeout(resolve, ms));
  }

  /** มีเหตุการณ์ค้างที่ยังไม่ถูกยกเลิกอยู่หรือไม่ */
  hasPending(): boolean {
    return this.heap.some((x) => !this.cancelled.has(x.id));
  }

  /** รันเหตุการณ์ถัดไป 1 รายการ (เดินเวลาไปที่เหตุการณ์นั้น) คืน false ถ้าไม่มีอะไรเหลือ */
  async step(): Promise<boolean> {
    for (;;) {
      const task = this.pop();
      if (!task) return false;
      if (this.cancelled.has(task.id)) {
        if (task.every === undefined) this.cancelled.delete(task.id);
        continue;
      }
      if (task.at > this.t) this.t = task.at;
      if (task.every !== undefined) this.push({ ...task, at: task.at + task.every, seq: this.seq++ });
      this.events += 1;
      try {
        task.fn();
      } catch (e) {
        console.error("[vclock] เหตุการณ์โยนข้อผิดพลาด:", e);
      }
      await flush();
      return true;
    }
  }

  /** รันจนกว่า done() เป็นจริง (หรือเหตุการณ์หมด/เกินเวลาจำลองสูงสุด) */
  async runUntil(done: () => boolean, maxVirtualMs = 6 * 3600 * 1000): Promise<void> {
    const limit = this.startMs + maxVirtualMs;
    await flush();
    while (!done()) {
      if (this.t > limit) throw new Error(`เวลาจำลองเกิน ${(maxVirtualMs / 60000).toFixed(0)} นาทีแต่ยังไม่จบ (เหตุการณ์ ${this.events})`);
      if (!(await this.step())) throw new Error("ไม่มีเหตุการณ์เหลือแต่สถานการณ์ยังไม่จบ (deadlock ในตัวจำลอง)");
    }
  }

  /**
   * ติดตั้งนาฬิกานี้แทน setTimeout/clearTimeout/setInterval/clearInterval/Date.now ของโปรเซส (+ Math.random แบบ seed) คืนฟังก์ชันคืนค่าเดิม
   * ระวัง: ระหว่างติดตั้ง ห้ามมีโค้ดอื่นที่พึ่งตัวตั้งเวลาจริง (เช่น เครือข่ายจริง)
   */
  install(randomSeed?: number): () => void {
    const g = globalThis as unknown as Record<string, unknown>;
    const saved = { setTimeout: g.setTimeout, clearTimeout: g.clearTimeout, setInterval: g.setInterval, clearInterval: g.clearInterval };
    const realNow = Date.now;
    const realRandom = Math.random;
    g.setTimeout = ((fn: () => void, ms?: number) => this.setTimeout(fn, ms)) as unknown;
    g.clearTimeout = ((id: unknown) => this.clear(id)) as unknown;
    g.setInterval = ((fn: () => void, ms?: number) => this.setInterval(fn, ms)) as unknown;
    g.clearInterval = ((id: unknown) => this.clear(id)) as unknown;
    Date.now = () => this.t;
    if (randomSeed !== undefined) Math.random = makeRng(randomSeed);
    return () => {
      g.setTimeout = saved.setTimeout;
      g.clearTimeout = saved.clearTimeout;
      g.setInterval = saved.setInterval;
      g.clearInterval = saved.clearInterval;
      Date.now = realNow;
      Math.random = realRandom;
    };
  }
}
