/**
 * ทดสอบส่วนคำนวณอัตรา (bucket ต่อวินาที ค่าพีค เฉลี่ย p99 กลุ่มประเภท การเชื่อมต่อ) และนาฬิกาเวลาจำลอง
 */
import { describe, expect, it } from "vitest";
import { CATEGORIES, ConnectionCounter, GROUPS, LIMITS, Meter, verdict } from "./rate";
import { VirtualClock, makeRng } from "./vclock";

const T0 = 1_000_000;

describe("Meter: bucket ต่อวินาที", () => {
  it("ขอบ bucket: 0-999 ms = วินาทีที่ 0, 1000 ms = วินาทีที่ 1; ก่อนเวลาเริ่มเป็นวินาทีติดลบ (ไม่ปนกับวินาทีที่ 0)", () => {
    const m = new Meter(T0);
    m.add("read-http", T0, 1);
    m.add("read-http", T0 + 999, 1);
    m.add("read-http", T0 + 1000, 1);
    m.add("read-http", T0 - 1, 1);
    expect(m.bucketAt(0)["read-http"]).toBe(2);
    expect(m.bucketAt(1)["read-http"]).toBe(1);
    expect(m.bucketAt(-1)["read-http"]).toBe(1);
    expect(m.firstSec).toBe(-1);
    expect(m.lastSec).toBe(1);
  });

  it("add หลายประเภทในวินาทีเดียวรวมกันตามกลุ่ม; ค่าไม่ถูกต้อง (NaN/ติดลบ/ศูนย์) ถูกเมิน", () => {
    const m = new Meter(T0);
    m.add("doorbell-send", T0 + 10, 2);
    m.add("doorbell-fanout", T0 + 20, 104);
    m.add("progress-http", T0 + 30, 7);
    m.add("progress-http", Number.NaN, 5);
    m.add("progress-http", T0, Number.NaN);
    m.add("progress-http", T0, -3);
    m.add("progress-http", T0, 0);
    expect(m.sumAt(0, GROUPS.realtime)).toBe(106);
    expect(m.sumAt(0, GROUPS.taskModel)).toBe(113);
    expect(m.sumAt(0, GROUPS.allHttp)).toBe(7);
    expect(m.sumAt(0, GROUPS.everything)).toBe(113);
    expect(m.totals()).toMatchObject({ "doorbell-send": 2, "doorbell-fanout": 104, "progress-http": 7, "read-http": 0 });
  });

  it("ว่าง: ทุกค่าเป็น 0 ไม่โยน", () => {
    const m = new Meter(T0);
    const s = m.stats(GROUPS.everything, 100, 100);
    expect(s).toEqual({ total: 0, avgPerSec: 0, peakPerSec: 0, peakAtSec: 0, p99PerSec: 0, secondsAtOrOverLimit: 0 });
    expect(m.lastSec).toBe(-1);
    expect(m.topSeconds(GROUPS.everything)).toEqual([]);
  });
});

describe("Meter.stats: พีค เฉลี่ย รวม p99", () => {
  it("พีคต่อวินาที/วินาทีที่พีค (วินาทีแรกที่ถึง)/รวม/เฉลี่ยหารด้วยความยาวการวัดทั้งหมด (รวมวินาทีเงียบ)", () => {
    const m = new Meter(T0);
    // วินาทีที่ 3: 10, วินาทีที่ 7: 25, วินาทีที่ 9: 25 (เท่ากับพีค — ต้องรายงานวินาทีที่ 7), วินาทีที่ 12: 5
    for (const [sec, n] of [[3, 10], [7, 25], [9, 25], [12, 5]] as const) m.add("read-http", T0 + sec * 1000 + 500, n);
    const s = m.stats(["read-http"], 20);
    expect(s.total).toBe(65);
    expect(s.peakPerSec).toBe(25);
    expect(s.peakAtSec).toBe(7);
    expect(s.avgPerSec).toBeCloseTo(65 / 20, 10);
  });

  it("ไม่ระบุความยาว = ถึงวินาทีสุดท้ายที่มีข้อมูล (นับจากวินาทีที่ 0)", () => {
    const m = new Meter(T0);
    m.add("read-http", T0 + 9_500, 10);
    expect(m.stats(["read-http"]).avgPerSec).toBeCloseTo(10 / 10, 10);
  });

  it("ค่ารวมกลุ่มคำนวณก่อนหาพีค (พีคของผลรวม ไม่ใช่ผลรวมของพีคแต่ละประเภท)", () => {
    const m = new Meter(T0);
    m.add("progress-http", T0 + 1000, 60); // วินาทีที่ 1
    m.add("doorbell-fanout", T0 + 5000, 104); // วินาทีที่ 5
    m.add("progress-http", T0 + 5000, 3);
    const s = m.stats(GROUPS.taskModel, 10, LIMITS.messagesPerSec);
    expect(s.peakPerSec).toBe(107); // ไม่ใช่ 60 + 104 = 164
    expect(s.peakAtSec).toBe(5);
    expect(s.secondsAtOrOverLimit).toBe(1);
    expect(m.stats(["progress-http"], 10).peakPerSec).toBe(60);
  });

  it("p99 นับวินาทีที่เป็น 0 ด้วย: 100 วินาทีที่มี 1 วินาทีสูง = p99 เป็นค่าของวินาทีที่สูง; 1000 วินาที = 0", () => {
    const a = new Meter(T0);
    for (let s = 0; s < 98; s++) a.add("read-http", T0 + s * 1000, 1);
    a.add("read-http", T0 + 98 * 1000, 50);
    // 100 วินาที: 98 วินาทีที่มี 1, 1 วินาทีที่ 50, 1 วินาทีว่าง → p99 (ลำดับที่ 99 จาก 100) = 1
    expect(a.stats(["read-http"], 100).p99PerSec).toBe(1);
    const b = new Meter(T0);
    b.add("read-http", T0, 50);
    expect(b.stats(["read-http"], 1000).p99PerSec).toBe(0);
    expect(b.stats(["read-http"], 1).p99PerSec).toBe(50);
  });

  it("secondsAtOrOverLimit นับเฉพาะวินาทีที่ ≥ เพดาน (เท่ากับเพดานก็นับ)", () => {
    const m = new Meter(T0);
    m.add("doorbell-fanout", T0, 100);
    m.add("doorbell-fanout", T0 + 1000, 99);
    m.add("doorbell-fanout", T0 + 2000, 101);
    expect(m.stats(["doorbell-fanout"], 10, 100).secondsAtOrOverLimit).toBe(2);
    expect(m.stats(["doorbell-fanout"], 10).secondsAtOrOverLimit).toBeNull();
  });

  it("topSeconds: เรียงจากมากไปน้อย เสมอกันวินาทีก่อนมาก่อน พร้อมสัดส่วนแยกประเภท", () => {
    const m = new Meter(T0);
    m.add("read-http", T0 + 2000, 30);
    m.add("progress-http", T0 + 2000, 20);
    m.add("read-http", T0 + 4000, 50);
    m.add("read-http", T0 + 1000, 50);
    m.add("read-http", T0 + 9000, 1);
    const top = m.topSeconds(GROUPS.everything, 3);
    expect(top.map((t) => [t.sec, t.total])).toEqual([[1, 50], [2, 50], [4, 50]]);
    expect(top[1].bucket).toMatchObject({ "read-http": 30, "progress-http": 20 });
  });

  it("byLabel นับตามป้ายโดยไม่ผูกกับเวลา", () => {
    const m = new Meter(T0);
    m.add("progress-http", T0, 1, "http:saveAttempt");
    m.add("progress-http", T0 + 5000, 2, "http:saveAttempt");
    m.add("read-http", T0, 1, "http:getRoom");
    expect(m.byLabel.get("http:saveAttempt")).toBe(3);
    expect(m.byLabel.get("http:getRoom")).toBe(1);
  });

  it("ประเภทครบตามที่รายงาน (progress-http, doorbell-fanout, presence ฯลฯ) และ Presence เป็น 0 ถ้าไม่ add", () => {
    expect(CATEGORIES).toEqual(expect.arrayContaining(["progress-http", "doorbell-fanout", "presence"]));
    const m = new Meter(T0);
    m.add("doorbell-fanout", T0, 5);
    expect(m.stats(["presence"], 10).peakPerSec).toBe(0);
    expect(LIMITS).toEqual({ messagesPerSec: 100, presencePerSec: 20, connections: 200 });
  });
});

describe("ConnectionCounter / verdict", () => {
  it("นับการเชื่อมต่อพร้อมกันสูงสุด ปิดซ้ำไม่ลดซ้ำ", () => {
    const c = new ConnectionCounter();
    const closers = Array.from({ length: 5 }, (_, i) => c.open(i));
    expect(c.current).toBe(5);
    closers[0]();
    closers[0](); // ปิดซ้ำ ไม่ลดอีก
    expect(c.current).toBe(4);
    c.open(10);
    expect(c.max).toBe(5);
    c.open(11);
    expect(c.max).toBe(6);
    expect(c.maxAt).toBe(11);
  });

  it("verdict: ผ่านเมื่อ < เพดาน (เท่ากับเพดาน = ไม่ผ่าน ตามเกณฑ์ peak < 100)", () => {
    expect(verdict("x", 99, 100, "msg").pass).toBe(true);
    expect(verdict("x", 100, 100, "msg").pass).toBe(false);
    expect(verdict("x", 104, 100, "msg").detail).toContain("ไม่ผ่าน");
  });
});

describe("VirtualClock", () => {
  it("เหตุการณ์รันตามลำดับเวลา (เวลาเท่ากันตามลำดับที่ตั้ง) และเวลาเดินข้ามไปทันทีโดยไม่รอจริง", async () => {
    const c = new VirtualClock(1000);
    const log: string[] = [];
    c.setTimeout(() => log.push(`b@${c.now()}`), 500);
    c.setTimeout(() => log.push(`a@${c.now()}`), 200);
    c.setTimeout(() => log.push(`c@${c.now()}`), 500);
    const wall = Date.now();
    await c.runUntil(() => log.length === 3);
    expect(log).toEqual(["a@1200", "b@1500", "c@1500"]);
    expect(Date.now() - wall).toBeLessThan(1000);
  });

  it("setInterval ทำซ้ำตามช่วง และ clear หยุดได้; sleep ผูกกับเวลาจำลอง", async () => {
    const c = new VirtualClock(0);
    let n = 0;
    const id = c.setInterval(() => (n += 1), 3000);
    let woke = -1;
    void c.sleep(10_000).then(() => (woke = c.now()));
    await c.runUntil(() => woke >= 0);
    expect(woke).toBe(10_000);
    expect(n).toBe(3); // 3000, 6000, 9000
    c.clear(id);
    const before = n;
    c.setTimeout(() => undefined, 60_000);
    await c.runUntil(() => c.now() >= 60_000);
    expect(n).toBe(before);
  });

  it("clear ก่อนถึงเวลา = ไม่รัน; callback ที่ตั้งตัวตั้งเวลาใหม่ใน callback ทำงานต่อเนื่อง", async () => {
    const c = new VirtualClock(0);
    const ran: string[] = [];
    const id = c.setTimeout(() => ran.push("cancelled"), 100);
    c.clear(id);
    c.setTimeout(() => {
      ran.push("first");
      c.setTimeout(() => ran.push("second"), 50);
    }, 100);
    await c.runUntil(() => ran.includes("second"));
    expect(ran).toEqual(["first", "second"]);
    expect(c.now()).toBe(150);
  });

  it("promise chain ที่ค้างทั้งหมดเสร็จก่อนเดินเวลาต่อ (await ต่อเนื่องในเหตุการณ์เดียวไม่ถูกแทรกด้วยเหตุการณ์เวลาถัดไป)", async () => {
    const c = new VirtualClock(0);
    const order: string[] = [];
    c.setTimeout(() => {
      void (async () => {
        order.push("start");
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        order.push("end-of-chain");
      })();
    }, 10);
    c.setTimeout(() => order.push("later"), 11);
    await c.runUntil(() => order.includes("later"));
    expect(order).toEqual(["start", "end-of-chain", "later"]);
  });

  it("runUntil: ไม่มีเหตุการณ์เหลือแต่ยังไม่จบ = โยนข้อผิดพลาด; เกินเวลาจำลองสูงสุด = โยน", async () => {
    await expect(new VirtualClock(0).runUntil(() => false)).rejects.toThrow(/deadlock/);
    const c = new VirtualClock(0);
    c.setInterval(() => undefined, 1000);
    await expect(c.runUntil(() => false, 5000)).rejects.toThrow(/เกิน/);
  });

  it("install แทน setTimeout/Date.now/Math.random ชั่วคราวและคืนค่าเดิมเมื่อถอด; Math.random ทำซ้ำได้ด้วย seed", async () => {
    const realSetTimeout = globalThis.setTimeout;
    const realNow = Date.now;
    const realRandom = Math.random;
    const c = new VirtualClock(5_000_000);
    const restore = c.install(42);
    try {
      expect(Date.now()).toBe(5_000_000);
      let fired = -1;
      globalThis.setTimeout(() => (fired = Date.now()), 2500);
      await c.runUntil(() => fired >= 0);
      expect(fired).toBe(5_002_500);
      const a = [Math.random(), Math.random(), Math.random()];
      const r2 = makeRng(42);
      expect(a).toEqual([r2(), r2(), r2()]);
    } finally {
      restore();
    }
    expect(globalThis.setTimeout).toBe(realSetTimeout);
    expect(Date.now).toBe(realNow);
    expect(Math.random).toBe(realRandom);
  });

  it("makeRng: ช่วง [0,1) ทำซ้ำได้ และ seed ต่างกันให้ลำดับต่างกัน", () => {
    const a = makeRng(7);
    const b = makeRng(7);
    const c = makeRng(8);
    const xs = Array.from({ length: 1000 }, () => a());
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(xs).toEqual(Array.from({ length: 1000 }, () => b()));
    expect(xs.slice(0, 5)).not.toEqual(Array.from({ length: 5 }, () => c()));
    expect(xs.reduce((s, x) => s + x, 0) / xs.length).toBeGreaterThan(0.45);
    expect(xs.reduce((s, x) => s + x, 0) / xs.length).toBeLessThan(0.55);
  });
});
