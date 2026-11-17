# ChemCraft Lab — app

สื่อการสอนการเตรียมสารละลาย (สสวท. เคมี เล่ม 2 หัวข้อ 5.2) สำหรับ ม.4 — เอกสารโปรเจกต์อยู่ที่โฟลเดอร์แม่ (`../REQUIREMENTS.md`, `../docs/`)

สถานะ: **ยังไม่มีหน้าจอ** (หน้าแรกเป็นหน้าว่าง) มีเฉพาะแกนคำนวณใน `src/core/` ซึ่งไม่ขึ้นกับ React / Supabase

## คำสั่ง
```
npm install
npm test            # Vitest (src/**/*.test.ts)
npm run typecheck   # tsc --noEmit
npm run lint
npm run build       # Next.js build (หน้าแรกว่าง)
```

## แกนคำนวณ `src/core/`
| ไฟล์ | หน้าที่ |
|---|---|
| `types.ts` | โมเดลข้อมูลตาม GLOSSARY.md (ห้องเกม ผู้เล่น ด่าน ครั้งที่ทำ การกระทำในแล็บ รหัสข้อผิดพลาด) |
| `scoring-config.ts` | **ค่าคงที่ทั้งหมด** ของการให้คะแนน พร้อมอ้างข้อใน docs/SCORING.md |
| `error-codes.ts` | 24 รหัสข้อผิดพลาด → ด้าน (C/E/P) + คำอธิบาย |
| `factor-label.ts` | บล็อกแฟกเตอร์ ตัดหน่วย หน่วยเหลือ ผลคูณปัจจุบัน ตรวจ chain |
| `missions.ts` | นิยามด่าน 1-4 ข้อมูลเคมีจากคู่มือ chain เฉลย |
| `lab-sim.ts` | ตัวจำลองแล็บ (state machine, pure) ลำดับใดก็ได้ |
| `scoring.ts` | `scoreAttempt` → Cognitive / Procedural / ความแม่นยำ % / รหัสข้อผิดพลาด |
| `ranking.ts` | ครั้งที่ดีที่สุดต่อด่าน อันดับรายด่านและอันดับรวม |
| `error-summary.ts` | สรุปข้อผิดพลาดหน้าครู + คำแนะนำสอนซ่อมเสริม |
| `exam.ts`, `test-items.data.ts` | ข้อสอบ 10 ข้อ สลับตาม seed ตรวจคะแนน (ข้อมูลสร้างจาก docs/TEST-ITEMS.md ด้วย `scripts/gen-test-items.mjs`) |
| `excel-rows.ts` | แถวข้อมูล Excel 4 แผ่น (ยังไม่เขียน .xlsx) |
| `index.ts` | barrel |

ตัวอย่างใช้งาน:
```ts
import { scoreAttempt } from "@/core";
const { status, result } = scoreAttempt({ mission: 2, calc, actions, seed: "R1:14:2:1" });
// result.cognitive, result.procedural, result.accuracyPct, result.errors (พร้อมด้าน), result.breakdown (รายแถวตามตาราง)
```

ไฟล์ติดตามงาน: `PROGRESS.md` (ความคืบหน้า), `OPEN-QUESTIONS.md` (จุดที่ SCORING.md กำกวม + การตีความที่ใช้), `RESULT.md` (ผลส่งมอบ), `QA-REPORT.md` (ผลตรวจ QA)

## ความลับของเกม (Dev 8a)
เฉลยข้อสอบ ค่าคำตอบของด่าน เฉลยวิธีคิด และข้อความคำใบ้อยู่ฝั่งเซิร์ฟเวอร์ (`src/core/*-key.ts`, `answer-docs.ts`, `hints.data.ts`, ส่งผ่าน `GameStore.getExamResult / getMissionAnswer / openHint`). **production ต้อง build โดยตั้ง `NEXT_PUBLIC_SUPABASE_URL` และ `NEXT_PUBLIC_SUPABASE_ANON_KEY`** — build ที่ไม่ตั้ง ENV คือโหมด mock ซึ่งมีเนื้อหาครบใน bundle โดยออกแบบ (ใช้พัฒนาในเครื่องเท่านั้น). ตรวจซ้ำได้ด้วย `npm run check:secrets` (build โหมด Supabase ด้วย ENV หลอกแล้วค้น `.next/static`; exit 0 = สะอาด, 1 = พบ, 2/3 = ตรวจไม่ได้) หรือ `npm run check:secrets:scan` (ไม่ build ใหม่)

## นาฬิกาสอบรวมทั้งห้อง (Dev 8b)
ขั้นสอบก่อน/หลังเรียนมีเวลา 10 นาที **นับตั้งแต่ครูเปิดขั้นนั้น** (เวลาเซิร์ฟเวอร์ เก็บใน `rooms.pretest_opened_at` / `posttest_opened_at`, migration `0004_exam_clock.sql`) ทุกเครื่องหมดพร้อมกัน; ไคลเอนต์อ่านจุดหมดเวลาจาก `RoomState.examClock {startedAtMs, endsAtMs}` และคำนวณเวลาที่เหลือด้วย `examRemainingMs` (ชดเชยความคลาดเคลื่อนนาฬิกาเครื่องด้วยเวลาเซิร์ฟเวอร์ที่ได้มาพร้อมการอ่านห้อง (`serverNowMs`)) — เวลาเครื่องนักเรียนที่ผิดไม่มีผล. `PgStore.saveExamDraft/submitExam` ปฏิเสธ (403) เมื่อเลยจุดหมดเวลา + 3 วินาที (`EXAM_GRACE_MS`) และปิดร่างที่ค้างเป็น `timeout` (ส่งคำตอบที่เลือกไว้ ข้อว่าง = ค่าว่าง). **ครูเลยขั้นสอบก่อนหมดเวลา = ชุดนั้นปิดรับทันที** (ปิดร่างเป็น `timeout` + ปฏิเสธการเขียน) เพื่อไม่ให้มีช่วงที่เฉลยรายข้อออกขณะยังรับคำตอบชุดเดียวกัน (QA Dev 8 H1; เทสต์ `exam-clock.integration.test.ts` หัวข้อ H). ห้องที่ไม่มีนาฬิกา (สร้างก่อน migration 0004) ไม่ถูกบังคับเวลา. เทสต์: `src/server/exam-clock.integration.test.ts` (PG) · `src/store/exam-clock.test.ts` · `e2e/dev8b-exam-clock.mjs`.
