-- ChemCraft Lab — migration 0004 (การ์ด Dev 8b): จุดเริ่มนาฬิกาสอบ 10 นาทีของทั้งห้อง แยกตามชุดข้อสอบ
-- รันซ้ำได้ (if not exists) ต่อจาก 0001-0003 — ทดสอบกับ PostgreSQL ในเครื่อง ยังไม่ได้รันกับโครงการ Supabase จริง
--
-- เหตุผล: rooms.phase_opened_at (0003) ถูกเขียนทับทุกครั้งที่ครูเปิดขั้นถัดไป แต่เซิร์ฟเวอร์ต้องรู้ "เวลาหมด" ของข้อสอบต่อไปอีกอย่างน้อย
--         10 นาทีแม้ครูปิดขั้นสอบก่อนเวลา (ส่งคำตอบหลังหมดเวลาต้องถูกปฏิเสธ) จึงเก็บจุดเริ่มของสองชุดไว้ถาวรต่อห้อง
--
-- หลักความปลอดภัย (เหมือน 0001 ข้อ 1-3): ไม่เพิ่มตาราง — คอลัมน์ใหม่อยู่ในตาราง rooms ที่ RLS เปิดและไม่มี policy (anon/authenticated อ่านไม่ได้)
--   เวลาทั้งหมดเขียนโดยเซิร์ฟเวอร์ด้วย clock_timestamp() ตอนครูเปิดขั้น ผู้เล่นไม่มีทางเขียน/ปลอมเวลา

alter table public.rooms add column if not exists pretest_opened_at timestamptz;
alter table public.rooms add column if not exists posttest_opened_at timestamptz;

comment on column public.rooms.pretest_opened_at is 'เวลาของเซิร์ฟเวอร์ที่ครูเปิดขั้นสอบก่อนเรียน (จุดเริ่มนาฬิกา 10 นาทีของทั้งห้อง) — null = ยังไม่เปิด/ห้องเก่าก่อน migration นี้ (ไม่บังคับเวลา)';
comment on column public.rooms.posttest_opened_at is 'เวลาของเซิร์ฟเวอร์ที่ครูเปิดขั้นสอบหลังเรียน (จุดเริ่มนาฬิกา 10 นาทีของทั้งห้อง) — null = ยังไม่เปิด/ห้องเก่าก่อน migration นี้ (ไม่บังคับเวลา)';
