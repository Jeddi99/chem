-- ChemCraft Lab — migration 0003 (การ์ด Dev 8): คะแนนสอบที่เซิร์ฟเวอร์ตรวจ + เวลาเปิดขั้นของห้อง (นาฬิกาสอบรวมทั้งห้อง)
-- รันซ้ำได้ (if not exists) ต่อจาก 0001/0002 — ทดสอบกับ PostgreSQL ในเครื่อง ยังไม่ได้รันกับโครงการ Supabase จริง
--
-- หลักความปลอดภัย (เหมือน 0001 ข้อ 1-3)
--   1. ไม่เพิ่มตารางใหม่ — เพิ่มเฉพาะคอลัมน์ในตารางที่ RLS เปิดอยู่และไม่มี policy (anon/authenticated อ่านไม่ได้ ทั้งตารางและคอลัมน์ใหม่) revoke ใน 0001 ครอบคลุมทั้งตาราง
--   2. exams.score/total: เซิร์ฟเวอร์ตรวจด้วยเฉลยในโค้ดฝั่งเซิร์ฟเวอร์ตอนส่ง แล้วเก็บไว้ที่นี่ (ไม่มีเฉลยหรือข้อความคำใบ้ในฐานข้อมูลเลย — เนื้อหาลับอยู่ในไฟล์โค้ดฝั่งเซิร์ฟเวอร์เท่านั้น)
--      คะแนนส่งถึงนักเรียนผ่าน PgStore.getExamResult หลังครูปิดขั้นสอบนั้นเท่านั้น
--   3. rooms.phase_opened_at: เวลาของเซิร์ฟเวอร์เมื่อครูเปิดขั้นปัจจุบัน — จุดเริ่มนาฬิกาสอบ 10 นาทีของทั้งห้อง (ผู้เล่นปลอมเวลาไม่ได้)

alter table public.exams add column if not exists score smallint check (score is null or score between 0 and 10);
alter table public.exams add column if not exists total smallint check (total is null or total between 0 and 10);
alter table public.rooms add column if not exists phase_opened_at timestamptz;

comment on column public.exams.score is 'คะแนนสอบที่เซิร์ฟเวอร์ตรวจตอนส่ง (ข้อละ 1) — ส่งให้นักเรียนหลังครูปิดขั้นสอบเท่านั้น';
comment on column public.rooms.phase_opened_at is 'เวลาของเซิร์ฟเวอร์ที่ครูเปิดขั้นปัจจุบัน (จุดเริ่มนาฬิกาสอบรวมทั้งห้อง)';
