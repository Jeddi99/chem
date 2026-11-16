# PROGRESS — Dev 1 แกนคำนวณเคมีและคะแนน (การ์ด t_b534d336)

อัปเดตหลังทุกขั้น ดูรายละเอียดผลรันใน RESULT.md เมื่อส่งงาน

| ขั้น | งาน | สถานะ | commit |
|---|---|---|---|
| 0 | scaffold Next.js (App Router) + TypeScript + Tailwind + Vitest, หน้าแรกว่าง, `npm run build` ผ่าน | เสร็จ | (ดู git log) |
| 1 | types.ts, error-codes.ts, scoring-config.ts (+ config.test.ts) | เสร็จ | (ดู git log) |
| 2 | factor-label.ts + missions.ts (นิยามด่าน/chain เฉลย) + rng.ts (+ factor-label.test.ts) | เสร็จ | (ดู git log) |
| 3 | ตัวจำลองแล็บ lab-sim.ts (+ lab-sim.test.ts, fuzz) | เสร็จ | (ดู git log) |
| 4 | ตัวให้คะแนน scoring.ts (+ scoring.test.ts ครบทุกแถวตาราง/ทุกรหัส) | เสร็จ | (ดู git log) |
| 5 | ranking.ts + error-summary.ts (+ tests) | เสร็จ | (ดู git log) |
| 6 | exam.ts + test-items.data.ts (สร้างจาก docs/TEST-ITEMS.md ด้วย scripts/gen-test-items.mjs) (+ exam.test.ts) | เสร็จ | (ดู git log) |
| 7 | excel-rows.ts (+ test), index.ts, integration.test.ts | เสร็จ | (ดู git log) |
| 8 | ทนข้อมูลเสีย + RESULT.md + ส่ง QA | เสร็จ (รอ QA) | e9eb040 (โค้ด) |

หมายเหตุขั้น 0: แทนที่ฟอนต์ `next/font/google` (ดึงจากอินเทอร์เน็ตตอน build) ด้วยฟอนต์ระบบ เพื่อไม่ใช้บริการภายนอก
