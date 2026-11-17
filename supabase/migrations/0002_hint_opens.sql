-- ChemCraft Lab — บันทึกการเปิดคำใบ้ (migration 0002; การ์ด Dev 7d; docs/adr/0003)
-- รันซ้ำได้ (if not exists) ต่อจาก 0001 — ยังไม่ได้รันกับโครงการ Supabase จริง ทดสอบกับ PostgreSQL ในเครื่องแล้ว
--
-- หลักความปลอดภัย (เหมือน 0001 ข้อ 1-3)
--   1. เปิด RLS โดยไม่มี policy = anon/authenticated ปฏิเสธทั้งหมด + revoke ซ้ำอีกชั้น เบราว์เซอร์ไม่แตะตารางนี้
--   2. แถวในตารางนี้เขียนโดยเซิร์ฟเวอร์เท่านั้น (PgStore.openHint) หลังยืนยัน token เครื่องของผู้เล่น — ผู้เล่นส่งมาแค่ (ด่าน, ครั้งที่ทำ, ระดับที่ขอ)
--      ข้อที่ถูกเลือก (ข้อแรกที่ยังขาดหรือผิด) ระดับถัดไปที่เปิดได้ และเวลาที่เปิด เซิร์ฟเวอร์กำหนดเองทั้งหมด
--   3. ระดับคำใบ้ที่ใช้คำนวณ "คะแนนด่าน" มาจากตารางนี้เท่านั้น (ไม่มีคอลัมน์ hint_levels ที่ผู้เล่นส่งมาเองที่ไหนเลย)
--      ผู้เล่นปลอมว่า "ไม่ได้เปิดคำใบ้" ไม่ได้ — ไม่มี API ลบ/แก้ และ attempts ไม่รับระดับคำใบ้จาก client
--   4. ไม่มีข้อความคำใบ้ในตารางนี้ (ข้อความอยู่ในไฟล์ข้อมูลฝั่งเซิร์ฟเวอร์ เก็บแค่ว่าเปิดข้อไหน ระดับใด ตอนทำครั้งที่เท่าไร)

create table if not exists public.hint_opens (
  room_id         uuid not null,
  student_number  smallint not null,
  mission         smallint not null check (mission between 1 and 4),
  -- id ข้อให้คะแนนใน SCORE_TABLE เช่น 's2.rinseBeaker' (ขึ้นต้นด้วยด่านของตนเอง ตรวจซ้ำที่ constraint ด้านล่าง)
  row_id          text not null check (row_id ~ '^s[1-4]\.[A-Za-z0-9]{1,32}$'),
  level           smallint not null check (level between 1 and 3),
  -- ครั้งที่ทำ (attempt_no) ที่กำลังทำอยู่ตอนเปิด — ใช้แยกกลุ่ม "ทำถูกหลังใช้คำใบ้" ของครั้งแรกของด่าน และระดับรายข้อของแต่ละครั้ง
  attempt_no      integer not null check (attempt_no between 1 and 200),
  -- เวลาของเซิร์ฟเวอร์ ณ ตอนเปิด (ms)
  opened_at_ms    bigint not null,
  -- หนึ่งแถวต่อ (ผู้เล่น, ด่าน, ข้อ, ระดับ): เปิดระดับเดิมซ้ำ = ไม่เพิ่มแถว (อ่านซ้ำไม่เสียเพิ่ม)
  primary key (room_id, student_number, mission, row_id, level),
  constraint hint_opens_player_fk foreign key (room_id, student_number)
    references public.players (room_id, student_number) on delete cascade,
  -- ข้อต้องเป็นข้อของด่านที่ระบุ (กันบันทึกข้อของด่านอื่น)
  constraint hint_opens_row_mission check (row_id like 's' || mission::text || '.%')
);

-- เปิดทีละระดับตามลำดับ: ระดับ 2 และ 3 ต้องมีระดับก่อนหน้าของข้อเดียวกันอยู่แล้ว (ป้องกันซ้ำชั้นกับโค้ดแอป — ข้ามระดับไม่ได้แม้เรียก SQL ตรง)
create or replace function public.hint_opens_check_sequence() returns trigger
language plpgsql as $$
begin
  if new.level > 1 and not exists (
    select 1 from public.hint_opens h
     where h.room_id = new.room_id and h.student_number = new.student_number
       and h.mission = new.mission and h.row_id = new.row_id and h.level = new.level - 1
  ) then
    raise exception 'hint level % of % requires level % first', new.level, new.row_id, new.level - 1 using errcode = '23514';
  end if;
  return new;
end
$$;

drop trigger if exists hint_opens_sequence on public.hint_opens;
create trigger hint_opens_sequence before insert on public.hint_opens
  for each row execute function public.hint_opens_check_sequence();

alter table public.hint_opens enable row level security;

-- ไม่สร้าง policy ใด ๆ ให้ anon/authenticated (ตั้งใจ — เหมือน 0001); revoke ซ้ำเผื่อมีคนเผลอสร้าง policy หรือเปิด PostgREST
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.hint_opens from anon;
    revoke all on function public.hint_opens_check_sequence() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.hint_opens from authenticated;
    revoke all on function public.hint_opens_check_sequence() from authenticated;
  end if;
end
$$;
-- ฟังก์ชันสร้างใหม่ใน public ได้ EXECUTE ให้ PUBLIC โดยปริยาย: เอาออกเพื่อไม่ให้เรียกผ่าน RPC ของ PostgREST ได้ (trigger ยังทำงานตามปกติ)
revoke all on function public.hint_opens_check_sequence() from public;

comment on table public.hint_opens is 'การเปิดคำใบ้รายข้อรายระดับ — เขียนโดยเซิร์ฟเวอร์เท่านั้น; คะแนนด่านหลังหักคำนวณจากที่นี่ ไม่ใช่ค่าที่ผู้เล่นส่ง (RLS ปฏิเสธ anon)';
