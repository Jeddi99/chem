/**
 * ตัวนับ "ข้อความ" ต่อวินาที (bucket ต่อวินาทีตามเวลาจำลอง) และสรุปค่าสูงสุด/เฉลี่ย/รวมต่อประเภท
 * ไม่ขึ้นกับ React/Next/Supabase — ใช้ได้ทั้งโหมดเวลาจำลอง (mock) และเวลาจริง (supabase)
 */

/** ประเภทข้อความที่นับ (ชื่อตรงกับรายงาน/README) */
export const CATEGORIES = ["progress-http", "read-http", "teacher-http", "doorbell-send", "doorbell-fanout", "presence"] as const;
export type Category = (typeof CATEGORIES)[number];

/** เพดานแผนฟรีของ Supabase Realtime (ข้อความต่อวินาที / Presence ต่อวินาที / การเชื่อมต่อพร้อมกัน) */
export const LIMITS = { messagesPerSec: 100, presencePerSec: 20, connections: 200 } as const;

export type Bucket = Record<Category, number>;
const emptyBucket = (): Bucket => ({ "progress-http": 0, "read-http": 0, "teacher-http": 0, "doorbell-send": 0, "doorbell-fanout": 0, presence: 0 });

/** กลุ่มที่นำไปเทียบเพดาน */
export const GROUPS = {
  /** ข้อความ Realtime จริง (นับตามที่ Supabase นับ): กริ่งที่เซิร์ฟเวอร์ส่งเข้า + กริ่งที่ส่งถึงผู้รับแต่ละคน + Presence */
  realtime: ["doorbell-send", "doorbell-fanout", "presence"],
  /** โมเดลงบตามโจทย์ (เข้มกว่า): ความคืบหน้าผู้เล่นที่เป็น HTTP นับเป็นข้อความด้วย + Realtime ทั้งหมด */
  taskModel: ["progress-http", "doorbell-send", "doorbell-fanout", "presence"],
  /** คำขอ HTTP ทั้งหมดจากเบราว์เซอร์ไปเซิร์ฟเวอร์ (ผู้เล่น + หน้าครู/จอโปรเจกเตอร์) */
  allHttp: ["progress-http", "read-http", "teacher-http"],
  /** ทุกอย่างรวมกัน */
  everything: [...CATEGORIES],
} as const satisfies Record<string, readonly Category[]>;
export type GroupName = keyof typeof GROUPS;

export interface SeriesStats {
  /** จำนวนรวมตลอดการวัด */
  total: number;
  /** ค่าเฉลี่ยต่อวินาที (หารด้วยความยาวการวัดทั้งหมด รวมวินาทีที่เงียบ) */
  avgPerSec: number;
  /** ค่าสูงสุดใน 1 วินาที */
  peakPerSec: number;
  /** วินาทีที่เท่าไรของการวัด (เริ่มนับ 0) ที่ถึงค่าสูงสุด (วินาทีแรกที่ถึง) */
  peakAtSec: number;
  /** เปอร์เซนไทล์ที่ 99 ของค่ารายวินาที (รวมวินาทีที่เป็น 0) */
  p99PerSec: number;
  /** จำนวนวินาทีที่ค่า ≥ เพดาน (ถ้าระบุ) */
  secondsAtOrOverLimit: number | null;
}

export class Meter {
  private readonly buckets = new Map<number, Bucket>();
  private minSec = Number.POSITIVE_INFINITY;
  private maxSec = Number.NEGATIVE_INFINITY;
  /** จำนวนครั้งต่อประเภทย่อย (เช่น ชื่อ op) ไม่ผูกกับเวลา */
  readonly byLabel = new Map<string, number>();

  /** @param startMs เวลาเริ่มการวัด (วินาทีที่ 0 = startMs..startMs+999) */
  constructor(readonly startMs: number) {}

  /** เพิ่ม n ข้อความของประเภท category ณ เวลา tMs (เวลาจำลองหรือเวลาจริง) */
  add(category: Category, tMs: number, n = 1, label?: string): void {
    if (!Number.isFinite(tMs) || !Number.isFinite(n) || n <= 0) return;
    const sec = Math.floor((tMs - this.startMs) / 1000);
    let b = this.buckets.get(sec);
    if (!b) {
      b = emptyBucket();
      this.buckets.set(sec, b);
    }
    b[category] += n;
    if (sec < this.minSec) this.minSec = sec;
    if (sec > this.maxSec) this.maxSec = sec;
    if (label) this.byLabel.set(label, (this.byLabel.get(label) ?? 0) + n);
  }

  /** วินาทีสุดท้ายที่มีข้อมูล (นับจาก 0) หรือ -1 ถ้าไม่มีข้อมูล */
  get lastSec(): number {
    return this.buckets.size === 0 ? -1 : this.maxSec;
  }
  get firstSec(): number {
    return this.buckets.size === 0 ? -1 : this.minSec;
  }

  bucketAt(sec: number): Bucket {
    return { ...(this.buckets.get(sec) ?? emptyBucket()) };
  }

  private valueAt(sec: number, cats: readonly Category[]): number {
    const b = this.buckets.get(sec);
    if (!b) return 0;
    let s = 0;
    for (const c of cats) s += b[c];
    return s;
  }

  /** ผลรวมของกลุ่มประเภทใน 1 วินาที */
  sumAt(sec: number, cats: readonly Category[]): number {
    return this.valueAt(sec, cats);
  }

  /**
   * สถิติของกลุ่มประเภท
   * @param durationSec ความยาวการวัดทั้งหมด (วินาที) ใช้หารค่าเฉลี่ย; ไม่ระบุ = ตั้งแต่วินาทีแรกสุดที่เริ่มวัด (0) ถึงวินาทีสุดท้ายที่มีข้อมูล
   * @param limit เพดานต่อวินาที (นับจำนวนวินาทีที่ถึงเพดาน)
   */
  stats(cats: readonly Category[], durationSec?: number, limit?: number): SeriesStats {
    const dur = Math.max(1, durationSec ?? this.maxSec + 1);
    let total = 0;
    let peak = 0;
    let peakAt = 0;
    let over = 0;
    const values: number[] = [];
    const secs = new Set<number>();
    for (const [sec, b] of this.buckets) {
      let v = 0;
      for (const c of cats) v += b[c];
      if (v === 0) continue;
      secs.add(sec);
      values.push(v);
      total += v;
      if (v > peak || (v === peak && sec < peakAt)) {
        peak = v;
        peakAt = sec;
      }
      if (limit !== undefined && v >= limit) over += 1;
    }
    // p99 ของค่ารายวินาที รวมวินาทีที่เป็น 0 ในช่วง [0, dur)
    const zeros = Math.max(0, Math.ceil(dur) - values.length);
    const all = values.sort((a, b) => a - b);
    const n = zeros + all.length;
    let p99 = 0;
    if (n > 0 && all.length > 0) {
      const idx = Math.min(n - 1, Math.ceil(0.99 * n) - 1);
      p99 = idx < zeros ? 0 : all[idx - zeros];
    }
    return { total, avgPerSec: total / dur, peakPerSec: peak, peakAtSec: peak === 0 ? 0 : peakAt, p99PerSec: p99, secondsAtOrOverLimit: limit === undefined ? null : over };
  }

  /** N วินาทีที่มีค่ารวมสูงสุดของกลุ่ม พร้อมสัดส่วนแยกประเภท */
  topSeconds(cats: readonly Category[], n = 5): Array<{ sec: number; total: number; bucket: Bucket }> {
    const rows: Array<{ sec: number; total: number; bucket: Bucket }> = [];
    for (const [sec] of this.buckets) {
      const total = this.valueAt(sec, cats);
      if (total > 0) rows.push({ sec, total, bucket: this.bucketAt(sec) });
    }
    rows.sort((a, b) => b.total - a.total || a.sec - b.sec);
    return rows.slice(0, n);
  }

  /** จำนวนรวมทุกประเภท */
  totals(): Bucket {
    const t = emptyBucket();
    for (const b of this.buckets.values()) for (const c of CATEGORIES) t[c] += b[c];
    return t;
  }
}

/** ตัวนับการเชื่อมต่อ Realtime พร้อมกัน (เพิ่ม/ลด แล้วจำค่าสูงสุด) */
export class ConnectionCounter {
  current = 0;
  max = 0;
  /** (เวลา, จำนวน) ทุกครั้งที่ค่าสูงสุดเพิ่มขึ้น — ไว้ดูว่าถึงตอนไหน */
  maxAt: number | null = null;
  open(tMs?: number): () => void {
    this.current += 1;
    if (this.current > this.max) {
      this.max = this.current;
      this.maxAt = tMs ?? null;
    }
    let closed = false;
    return () => {
      if (closed) return;
      closed = true;
      this.current -= 1;
    };
  }
}

export interface Verdict {
  name: string;
  pass: boolean;
  measured: number;
  limit: number;
  /** ข้อความอธิบายหนึ่งบรรทัด */
  detail: string;
}

/** เทียบกับเพดาน: ผ่านเมื่อค่าที่วัดได้ < เพดาน (เกณฑ์ของโจทย์: peak < 100 ข้อความ/วินาที) */
export function verdict(name: string, measured: number, limit: number, unit: string): Verdict {
  const pass = measured < limit;
  return { name, pass, measured, limit, detail: `${name}: ${measured} ${unit} (เพดาน ${limit}) → ${pass ? "ผ่าน" : "ไม่ผ่าน"}` };
}
