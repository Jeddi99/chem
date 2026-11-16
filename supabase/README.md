# Supabase — ฐานข้อมูล, ความปลอดภัย และงบข้อความ realtime ของ ChemCraft Lab

> **สถานะ: ยังไม่ได้ทดสอบกับ Supabase จริง** (ยังไม่มีบัญชี/โครงการ) — migration และโค้ดฝั่งเซิร์ฟเวอร์ทดสอบกับ **PostgreSQL 18 ในเครื่อง** (จำลองบทบาท `anon`/`authenticated`/`service_role` ด้วย `tests/00-emulate-supabase-roles.sql`) ดูรายการที่ต้องตรวจหลังมีบัญชีที่หัวข้อ [ยังไม่ได้ทดสอบกับ Supabase จริง](#ยังไม่ได้ทดสอบกับ-supabase-จริง)

## ภาพรวมสถาปัตยกรรม

```
เบราว์เซอร์ผู้เล่น ──POST /api/play──────────┐
เบราว์เซอร์ครู   ──POST /api/teacher/op ─────┤  route handler (Next.js บน Vercel)
   (คุกกี้ httpOnly cc_teacher)               │  src/server/http.ts → dispatch.ts → pg-store.ts
                                              ├─ SQL ผ่าน SUPABASE_DB_URL (pg, pooler) ──► PostgreSQL ของ Supabase
เบราว์เซอร์ทุกคน ◄── Realtime Broadcast ◄─────┘  REST POST /realtime/v1/api/broadcast (กริ่งหลังครูเปลี่ยนสถานะ)
   (supabase-js ใช้ anon key แค่ subscribe ช่อง room:<id>)
```

- **เบราว์เซอร์ไม่แตะตารางเลย**: ทุกตาราง (`rooms`, `players`, `attempts`, `exams`) เปิด RLS โดย **ไม่มี policy** (= ปฏิเสธทั้งหมด) และ migration `revoke all` จาก `anon`/`authenticated` ซ้ำอีกชั้น (Supabase ให้สิทธิ์เหล่านี้โดยปริยายกับตารางใหม่ใน `public`) ถ้าใครเรียก PostgREST ด้วย anon key จะได้ permission denied
- **ทุกอ่าน/เขียนผ่าน route handler** ที่เชื่อมฐานด้วย `SUPABASE_DB_URL` (เซิร์ฟเวอร์เท่านั้น ไม่ขึ้นต้น `NEXT_PUBLIC_`; บทบาทของ connection string นี้ข้าม RLS ได้) เซิร์ฟเวอร์เป็นผู้ตัดสินทุกอย่าง:
  - ผู้เล่นไม่มีบัญชี (ADR 0001): ตัวตน = ห้อง + เลขที่ + token ของเครื่อง (เก็บเป็น sha256 ในฐานข้อมูล) เลขที่ซ้ำ → เครื่องที่สองถูกปฏิเสธจนกว่าครูจะปลดล็อก
  - **คะแนนคำนวณซ้ำบนเซิร์ฟเวอร์** จากบันทึกการกระทำ (`actions`) ด้วย `core` เดียวกับฝั่ง client — ค่า `result/status/seed/duration` ที่ client ส่งมาไม่มีผล
  - คำสั่งครู (`/api/teacher/op`) ตรวจคุกกี้เซสชันครู (HMAC, httpOnly, SameSite=Strict, อายุ 12 ชั่วโมง) ก่อนอ่านเนื้อหาคำขอ/แตะฐานข้อมูล; ล็อกอินผิดซ้ำ → 429; คำขอข้ามเว็บ (Origin ไม่ตรง) → 403; `/api/play` รับเฉพาะ `PLAYER_OPS`
  - ไม่มีชื่อนักเรียนในฐานข้อมูล (ห้องเรียนอยู่ที่ `rooms.classroom` + เลขที่)
- **Broadcast เป็นแค่ "กริ่ง"**: เซิร์ฟเวอร์ส่งเลขรุ่น (`rev`) ไปที่ช่อง `room:<roomId>` หลังครูเปลี่ยนสถานะห้อง ผู้รับ (ผู้เล่น/หน้าครู/จอโปรเจกเตอร์) ต้องไปอ่านสถานะจริงจากเซิร์ฟเวอร์เสมอ ดังนั้นปลอมกริ่งได้ก็แค่ทำให้เครื่องอื่นอ่านซ้ำ ไม่ได้ข้อมูลใด ๆ และมี polling สำรองทุก ~12 วินาทีถ้ากริ่งหาย
- **ไม่ใช้ Presence** และไม่ใช้ `postgres_changes` (ตารางห้ามอยู่ใน publication `supabase_realtime`)
- จอโปรเจกเตอร์ไม่มีชื่อ/คะแนนรายคน (`getProjectorState` คืนเฉพาะรวมและโพเดียม ≤ 3 อันดับ) และผู้เล่นเห็นเฉพาะอันดับของตัวเอง — ตรวจด้วยเทสต์ `src/server/pg-store.integration.test.ts`

## ขั้นตอนตั้งค่า

1. **สร้างโครงการ Supabase** (แผนฟรีพอ) — ภูมิภาคใกล้ผู้ใช้ (เช่น Singapore) และจดรหัสผ่านฐานข้อมูล
2. **รัน migration** `supabase/migrations/0001_chemcraft_init.sql` อย่างใดอย่างหนึ่ง
   - SQL editor ใน dashboard: วางทั้งไฟล์แล้ว Run (รันซ้ำได้ — ใช้ `if not exists`) หรือ
   - Supabase CLI: `supabase link --project-ref <ref>` แล้ว `supabase db push`
3. **ตรวจว่า RLS/สิทธิ์ถูกต้อง** (SQL editor): `select tablename, rowsecurity from pg_tables where schemaname='public';` ต้องเป็น `true` ทุกตาราง และ `select grantee, table_name, privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated');` ต้องไม่มีแถว
4. **เปิด Realtime Broadcast**: Realtime ใช้ได้โดยปริยาย; ช่อง `room:<id>` เป็นช่อง **สาธารณะ** (ไม่ใช่ private channel) ที่ไม่ต้องตั้ง policy ใน `realtime.messages` — ตรวจในหน้า Realtime Settings ของ dashboard ว่าไม่ได้บังคับให้ใช้เฉพาะ private channel (ชื่อตัวเลือกในแต่ละเวอร์ชันของ dashboard อาจต่างกัน — ยังไม่ได้ตรวจกับของจริง) ถ้าบังคับไว้ กริ่งจะส่งไม่สำเร็จ (แอปยังทำงานด้วย polling)
5. **ตั้ง ENV บน Vercel** (Project → Settings → Environment Variables; เลือก Production และ Preview ที่ต้องใช้) ตามตารางด้านล่าง
   - `SUPABASE_DB_URL`: ใช้ connection string ของ **pooler แบบ transaction (พอร์ต 6543)** ใน Project → Connect (ฟังก์ชัน serverless เปิดการเชื่อมต่อใหม่บ่อย) — โค้ดใช้ `pg` ธรรมดา ไม่ใช้ prepared statement ที่ตั้งชื่อ จึงเข้ากับโหมด transaction ได้
6. **Deploy** แล้ว **ทดสอบ**
   - เปิดหน้าครู → ใส่ `TEACHER_CODE` → สร้างห้อง → ได้ PIN 6 หลัก; เปิดหน้านักเรียนอีกเครื่อง → ใส่ PIN + เลขที่ → เข้าห้อง
   - ครูกด "เปิดขั้นถัดไป" → เครื่องนักเรียนเปลี่ยนขั้นภายใน ~0-4 วินาที (กริ่ง + jitter สุ่ม 0-3 วินาทีก่อนอ่านซ้ำ) ถ้าช้าเป็น ~12 วินาที แปลว่ากริ่งไม่ถึง ให้ดูหัวข้อ "ยังไม่ได้ทดสอบ…" ข้อ 2
   - รันหลัง build ก่อน deploy ทุกครั้ง: `CHECK_TEACHER_CODE='<รหัสครู>' npm run check:client-bundle` (ตรวจว่าไม่มีความลับรั่วใน `.next/static`)
   - ทดสอบกับฐานข้อมูลในเครื่อง: `TEST_DATABASE_URL=postgres://… npx vitest run src/server` (สร้างฐานชื่อสุ่มและรัน migration เอง)

### ตาราง ENV

| ตัวแปร | ฝั่ง | จำเป็น | ความหมาย |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | ใช่ (โหมด Supabase) | URL โครงการ `https://<ref>.supabase.co` — ใช้สำหรับ Realtime เท่านั้น (ค่าสาธารณะโดยออกแบบ) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server | ใช่ | anon key — สิทธิ์เท่ากับ subscribe/ส่ง Broadcast บนช่องสาธารณะ, **ไม่มีสิทธิ์ตาราง** (RLS ปฏิเสธ) ห้ามใช้ service_role key ที่นี่ |
| `SUPABASE_DB_URL` | **server เท่านั้น** | ใช่ | connection string PostgreSQL (pooler transaction พอร์ต 6543) |
| `TEACHER_CODE` | **server เท่านั้น** | ใช่ | รหัสครู ไม่มีค่าเริ่มต้น; ไม่ตั้ง = ล็อกอินครูไม่ได้ (503) |
| `TEACHER_SESSION_SECRET` | **server เท่านั้น** | แนะนำ | ความลับเซ็นคุกกี้ครู (อย่างน้อย 16 ตัวอักษร) ไม่ตั้ง = ใช้ `TEACHER_CODE` เซ็น (เปลี่ยนรหัส = เซสชันเก่าใช้ไม่ได้) |
| `SUPABASE_DB_SSL` | server เท่านั้น | ไม่ | `disable` \| `require` \| `no-verify` (ค่าเริ่มต้น `no-verify` เมื่อ host ไม่ใช่ localhost, `disable` เมื่อเป็น localhost) |

ไม่ตั้ง `NEXT_PUBLIC_SUPABASE_*` หรือ `SUPABASE_DB_URL` = **โหมด mock** (ข้อมูลอยู่ใน localStorage ของเบราว์เซอร์ครู ใช้ทดลองได้โดยไม่ต้องมี Supabase) — ต้องตั้งครบสองฝั่งจึงเป็นโหมด Supabase

## การคำนวณงบข้อความ realtime

เพดานแผนฟรีของ Supabase Realtime: **การเชื่อมต่อพร้อมกัน 200, ข้อความ 100/วินาที, Presence 20/วินาที** ออกแบบให้พอสำหรับ 1 ห้อง ~30-35 คน (ห้องจุสูงสุด 60; ทดสอบเผื่อ 100 คน = 2 ห้อง × 50)

| ทราฟฟิก | ช่องทาง | ปริมาณตามการออกแบบ | นับเป็นข้อความ Realtime? |
|---|---|---|---|
| ผู้เล่นส่งความคืบหน้า (`saveAttempt`, `saveExamDraft`, `submitExam`) | **HTTP** ไป `/api/play` | ≤ 1 คำขอ/5 วินาที/คน (throttle ใน `RemoteStore`; ครั้งที่จบส่งทันที, ครั้งใหม่หน่วงสุ่ม 0-6 วินาที) → 100 คน ≤ **20 req/วินาที** | **ไม่** (HTTP ไป route handler ไม่ผ่าน Realtime) |
| สถานะขั้นห้อง (เปิดขั้น/ปิดด่าน/โพเดียม) | **Broadcast** จากเซิร์ฟเวอร์ | 1 กริ่งต่อการเปลี่ยนสถานะ × ผู้รับ (ผู้เล่น + หน้าครู + จอโปรเจกเตอร์ ≈ 62 ต่อห้องเต็ม) | ใช่: 1 เข้า + N ถึงผู้รับ |
| จอโปรเจกเตอร์ / หน้าครู | polling (`getProjectorState`/`getSnapshot`) | รวมผลเป็นช่วง ๆ ไม่ใช้ Presence รายคน | ไม่ |
| Presence | — | **ไม่ใช้เลย** = 0 | — |
| การเชื่อมต่อ | WebSocket Realtime | ผู้เล่น + 2 ต่อห้อง (หน้าครู, จอโปรเจกเตอร์) | — |

กริ่งหนึ่งครั้งถึงผู้รับ ~62 ข้อความ (ห้องเต็ม 60 + ครู + โปรเจกเตอร์) แต่ **คำสั่งที่ไม่เปลี่ยนสถานะไม่ส่งกริ่งและไม่เพิ่มรุ่น** (เช่น เริ่มนับถอยหลังซ้ำ, กดเปิดขั้นที่ขั้นสุดท้าย — ทดสอบแล้ว) และผู้เล่นไม่ใช้ Realtime ส่งอะไรเลย (ฝั่ง client ใช้ Realtime แค่ subscribe)
ในแต่ละคาบมีกริ่งเพียง ~16 ครั้งต่อห้อง (เปิดสอบก่อน → ด่าน 1-4 พร้อมนับถอยหลังปิด → สอบหลัง → ปิดห้อง + โพเดียม)

### ตัวเลขจริงจาก load-sim (`scripts/load-sim`, mock + `RemoteStore` ตัวจริง, เวลาจำลอง — ดู `scripts/load-sim/README.md`)

วัดเมื่อ 2026-11-17 บนเครื่องพัฒนา **รันใหม่ทุกฉากบนโค้ดที่ HEAD ของงานนี้** (ไม่ได้คัดค่าจากรอบก่อน; ไฟล์ผลดิบ `scripts/load-sim/last-run*.json`) — ตัวเลขชุดเก่า (106 / 207 / 110 / 103) เป็นของโค้ดก่อนมี jitter 3 วินาที/หน่วงครั้งใหม่/แคช `validateSession`/ตัวจำกัดกริ่ง จึงถูกแทนที่ทั้งหมด:

| ฉาก | ผู้เล่น | progress-http พีค/วินาที (เฉลี่ย) | Broadcast ถึงผู้รับ พีค/วินาที | Realtime รวม (ส่ง+ถึงผู้รับ) พีค | progress+Realtime พีค (เกณฑ์โจทย์ < 100) | การเชื่อมต่อสูงสุด | Presence |
|---|---|---|---|---|---|---|---|
| 2 ห้อง × 50 ครูกดพร้อมกันในวินาทีเดียว (กริ่งผ่านตัวจำกัดตัวเดียว = ค่าเริ่มต้น) | 100 | 32 (4.16) | 52 | 53 ✓ | 82 ✓ | 104 | 0 |
| 2 ห้อง × 50 ครูกดพร้อมกัน **ไม่มีตัวจำกัดร่วม** (`--bell-spacing-ms 0` = สองห้องตกคนละอินสแตนซ์ serverless, กรณีแย่สุด) | 100 | 40 (4.15) | 104 | **106** (เกิน 100 ✗) | **146 ✗** | 104 | 0 |
| 2 ห้อง × 50 กดเหลื่อม 5 วินาที | 100 | 23 (4.10) | 52 | 53 ✓ | 73 ✓ | 104 | 0 |
| 1 ห้อง × 50 | 50 | 18 (2.10) | 52 | 53 ✓ | 70 ✓ | 52 | 0 |
| 1 ห้อง × 32 | 32 | 12 (1.34) | 34 | 35 ✓ | 47 ✓ | 34 | 0 |

- ตัวเลข "progress-http" เฉลี่ย ~4/วินาที ที่ 100 คน (รวมทั้งคาบ 49 นาทีจำลอง 12,276 คำขอ) — **ต่ำกว่าเพดานทางทฤษฎี 20/วินาที มาก** เพราะผู้เล่นคิดระหว่างการกระทำ; พีคเกิดช่วงที่ครูเปิดขั้นแล้วทุกคนเริ่มครั้งใหม่ แต่ตอนนี้ถูกกระจายด้วยการหน่วงสุ่ม 0-6 วินาที (พีค 12-40 แทนที่จะเป็นหลักร้อย)
- **การเชื่อมต่อ ≤ 200 ✓ (104 ที่ 100 คน), Presence = 0 ✓ ทุกฉาก**
- **เกณฑ์ "พีค < 100 ข้อความ/วินาที" เมื่อนับ progress-http + Realtime รวมกัน: ผ่านใน 4 จาก 5 ฉาก** (82 / 73 / 70 / 47) **ไม่ผ่านเฉพาะ "2 ห้องกดพร้อมกันในวินาทีเดียวโดยกริ่งไม่ถูกเว้นระยะ"** (Realtime 106, รวม 146) — ฉากนี้เกิดเมื่อคำสั่งครูสองห้องตกคนละอินสแตนซ์ของเซิร์ฟเวอร์ เพราะตัวจำกัดกริ่ง (`BellLimiter`, เว้น ≥ 1 วินาที/กริ่ง) อยู่ในหน่วยความจำของอินสแตนซ์เดียว ฉากค่าเริ่มต้นสมมติว่าทั้งสองห้องไปลงอินสแตนซ์เดียวกัน (ได้ 53) **ยังไม่ได้วัดว่า Vercel จริงเป็นแบบไหน**
- ตัวเลขทั้งหมดมาจาก mock-store (เซิร์ฟเวอร์หน่วงเป็นศูนย์) และเวลาคิดของนักเรียนที่เป็นข้อสมมติ — **ยังไม่ได้เทียบกับตัวนับของ Supabase จริง** (ตัวนับกริ่งในตัวจำลองคือ "1 ข้อความเข้า + 1 ข้อความต่อผู้รับ" ซึ่งอาจไม่ตรงกับวิธีนับของ Supabase)

มาตรการลดที่อยู่ในโค้ดแล้ว (ตัวเลขข้างบนรวมผลไว้แล้ว): jitter หลังกริ่ง `BELL_JITTER_MS` = 3 วินาที · ครั้งใหม่ที่ยังไม่เคยส่งหน่วงสุ่ม 0-6 วินาที (`NEW_ATTEMPT_JITTER_MS`) · แคช `validateSession` 10 วินาที (`VALIDATE_TTL_MS`) · `BellLimiter` กริ่งต่างห้องห่าง ≥ 1 วินาที (`BELL_SPACING_MS`) — ทั้งหมดใน `src/store/remote-store.ts` และ `src/server/broadcast.ts`
ทางลดที่ยังไม่ได้ทำ (ตัดสินใจภายหลัง): ให้หน้าครู/จอโปรเจกเตอร์ใช้ polling แทนต่อ Realtime · จำกัด ≤ ~45 คน/ห้อง · ให้ครูเปิดขั้นของแต่ละห้องห่างกัน ≥ 2 วินาที · ให้ตัวจำกัดกริ่งใช้ที่เก็บร่วมข้ามอินสแตนซ์

นอกโควตา Realtime แต่ควรรู้: คำขอ HTTP ทั้งหมดที่ 100 คน = 76,728 ครั้ง/คาบ (เฉลี่ย 26/วินาที พีค 212/วินาที) แยกเป็น `getRoom` 35%, `validateSession` 31% (หลังมีแคช 10 วินาที; ที่ 32 คนคำขอ HTTP ทั้งหมด 25,276 ครั้ง/คาบ) — กินโควตาเรียกฟังก์ชันของ Vercel และต่อฐานข้อมูลทุกครั้ง

## ยังไม่ได้ทดสอบกับ Supabase จริง

ทุกอย่างข้างบนทดสอบกับ PostgreSQL ในเครื่องและ mock เท่านั้น เมื่อมีบัญชี Supabase ให้ตรวจตามนี้ก่อนใช้ในห้องเรียน:

1. **SSL ของ pooler**: ค่าเริ่มต้น `SUPABASE_DB_SSL=no-verify` (เข้ารหัสแต่ไม่ตรวจใบรับรอง) — ยืนยันว่าเชื่อมได้จริงกับ pooler (พอร์ต 6543 / 5432) และพิจารณา `require` พร้อมใบรับรอง CA ของ Supabase ถ้าต้องการตรวจใบรับรอง
2. **REST broadcast ด้วย anon key บนช่องสาธารณะ**: `src/server/broadcast.ts` ส่ง `POST {URL}/realtime/v1/api/broadcast` ด้วย `apikey`/`Authorization: Bearer <anon>` และ `private: false` — ตรวจว่าได้ 202 และ `supabase-js` ฝั่งผู้เล่น (`channel("room:<id>")` event `rev`) ได้รับจริง; ถ้าโครงการบังคับ private channel จะส่งไม่ถึง (แอปตกไปใช้ polling ~12 วินาที)
3. **จำนวนข้อความจริงเทียบ load-sim**: ดูรายงานการใช้งาน Realtime ใน dashboard ระหว่างคาบทดลอง เทียบกับตารางด้านบน (โดยเฉพาะวิธีนับข้อความ "ถึงผู้รับ" ของ Supabase) และรัน `npm run load-sim -- --env supabase` (ยังไม่เคยรัน)
4. **PostgREST มองไม่เห็นตาราง**: `curl "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/rooms?select=*" -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY"` ต้องได้ 401/403 (permission denied) ไม่ใช่รายการแถว (และ `[]` ก็ยังไม่ควรเป็นผลที่ยอมรับ — ต้องเป็นข้อผิดพลาดสิทธิ์) ทุกตาราง; และตรวจว่าตารางไม่อยู่ใน publication `supabase_realtime`
5. **ค่า max connections ของ pooler**: `getPgStore()` เปิด pool ละ 5 การเชื่อมต่อต่ออินสแตนซ์ฟังก์ชัน — คำนวณจำนวนอินสแตนซ์ Vercel พร้อมกันช่วงพีค × 5 เทียบกับโควตาของ pooler ในแผนที่ใช้ และดู error `too many connections`/`remaining connection slots` ระหว่างทดสอบ
6. ความหน่วงจริงของคำขอ (ภูมิภาค Vercel ↔ Supabase), การทำงานของ advisory lock ผ่าน pooler โหมด transaction (ล็อกแบบ `pg_advisory_xact_lock` ผูกกับธุรกรรม ควรใช้ได้ แต่ยังไม่ยืนยัน), และ cold start ของฟังก์ชันตอนเด็กทั้งห้องเข้าพร้อมกัน

## ไฟล์ในโฟลเดอร์นี้

- `migrations/0001_chemcraft_init.sql` — ตาราง + RLS + revoke (รันซ้ำได้)
- `tests/00-emulate-supabase-roles.sql` — จำลองบทบาท Supabase ใน PostgreSQL ธรรมดา (ใช้เฉพาะทดสอบ ห้ามรันบน Supabase จริง)
