/** ตัวสุ่มแบบกำหนด seed ได้ (ใช้ในแล็บและการสลับข้อสอบ) — ผลเดิมเสมอเมื่อ seed เดิม */

/** แฮชข้อความ/ตัวเลขเป็นจำนวนเต็ม 32 บิต (xmur3) */
export function hashSeed(seed: string | number): number {
  const str = String(seed);
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/** mulberry32 — คืนเลขสุ่ม [0, 1) */
export function createRng(seed: string | number): () => number {
  let a = hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** สลับอาร์เรย์ด้วย Fisher-Yates ตาม rng ที่ให้ (ไม่แก้อาร์เรย์เดิม) */
export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
