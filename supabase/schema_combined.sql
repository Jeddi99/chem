-- ChemCraft Lab — โครงสร้างฐานข้อมูล + Row Level Security (migration 0001)
-- ยังไม่ได้รันกับโครงการ Supabase จริง (ยังไม่มีบัญชี) — ทดสอบกับ PostgreSQL ในเครื่องแล้ว ดู supabase/README.md
--
-- หลักความปลอดภัย (ต้องอ่านก่อนแก้ไฟล์นี้)
--   1. เบราว์เซอร์ (anon key / authenticated) ไม่แตะตารางใด ๆ เลย: เปิด RLS ทุกตารางโดย "ไม่มี policy" = ปฏิเสธทั้งหมด
--      และ revoke สิทธิ์ตารางจาก anon/authenticated ซ้ำอีกชั้น (Supabase ให้สิทธิ์เหล่านี้โดยปริยายกับตารางใหม่ใน schema public)
--   2. ทุกการอ่านและเขียนผ่านเซิร์ฟเวอร์ Next.js (route handler) ที่เชื่อมด้วย SUPABASE_DB_URL (เซิร์ฟเวอร์เท่านั้น ไม่ขึ้น NEXT_PUBLIC_)
--      เซิร์ฟเวอร์ตรวจ token เครื่องของผู้เล่น (เก็บเป็น sha256) หรือคุกกี้ครู แล้วคำนวณคะแนนซ้ำจากบันทึกการกระทำด้วย core
--   3. ตารางเหล่านี้ห้ามอยู่ใน publication supabase_realtime (กันการรั่วผ่าน postgres_changes) — Realtime ใช้เฉพาะ Broadcast
--   4. ไม่มีชื่อนักเรียนในตารางใดเลย (ADR 0001): ผู้เล่น = ห้องเรียน (อยู่ที่ rooms.classroom) + เลขที่

-- ───────── ห้องเกม ─────────
create table if not exists public.rooms (
  id               uuid primary key default gen_random_uuid(),
  pin              text not null check (pin ~ '^[0-9]{6}$'),
  classroom        text not null check (char_length(classroom) between 1 and 40),
  phase            text not null default 'lobby'
                   check (phase in ('lobby','pretest','mission-1','mission-2','mission-3','mission-4','posttest','closed')),
  -- ด่านที่ครูปิดแล้ว (เฉลยเปิด)
  closed_missions  smallint[] not null default '{}',
  -- ครูกดปิดด่านแล้ว กำลังนับถอยหลัง 30 วินาที (ไม่มีปุ่มยกเลิก) — ครบเวลาแล้วเซิร์ฟเวอร์ปิดด่านจริงตอนมีคนอ่านห้อง
  closing_mission  smallint check (closing_mission between 1 and 4),
  closing_ends_at  timestamptz,
  -- มุมมองจอโปรเจกเตอร์ที่ครูสั่ง: {"mode":"auto"} หรือ {"mode":"podium","scope":1..4|"overall","startedAtMs":<ms>}
  projector        jsonb not null default '{"mode":"auto"}'::jsonb,
  -- เลขรุ่น เพิ่มทุกครั้งที่ครูเปลี่ยนสถานะ ใช้เป็นกริ่ง Broadcast ให้เครื่องอื่นไปอ่านใหม่
  rev              bigint not null default 0,
  created_at       timestamptz not null default now(),
  constraint rooms_closing_pair check ((closing_mission is null) = (closing_ends_at is null))
);
create unique index if not exists rooms_pin_key on public.rooms (pin);

-- ───────── ผู้เล่น (ห้องเรียน + เลขที่ ไม่มีชื่อ) ─────────
create table if not exists public.players (
  room_id         uuid not null references public.rooms (id) on delete cascade,
  student_number  smallint not null check (student_number between 1 and 99),
  -- sha256 ของ token เครื่อง; '' = ครูปลดล็อกแล้ว เครื่องแรกที่เข้ามาได้สิทธิ์ใหม่ คะแนนเดิมอยู่ครบ
  device_hash     text not null default '',
  joined_phase    text not null,
  joined_at       timestamptz not null default now(),
  primary key (room_id, student_number)
);

-- ───────── ครั้งที่ทำ (ผลคะแนนเขียนโดยเซิร์ฟเวอร์เท่านั้น จากบันทึกการกระทำ) ─────────
create table if not exists public.attempts (
  id              text primary key,
  room_id         uuid not null,
  student_number  smallint not null,
  mission         smallint not null check (mission between 1 and 4),
  attempt_no      integer not null check (attempt_no between 1 and 200),
  seed            text not null,
  calc            jsonb,
  actions         jsonb not null default '[]'::jsonb,
  started_at_ms   bigint not null,
  ended_at_ms     bigint,
  duration_sec    numeric,
  status          text not null check (status in ('completed','redo','incomplete')),
  in_progress     boolean not null,
  ui              jsonb,
  -- ผลคะแนน/ความแม่นยำ/รหัสข้อผิดพลาด: คำนวณซ้ำโดยเซิร์ฟเวอร์ ไม่เชื่อค่าที่ client ส่ง
  result          jsonb,
  first_seen_at   timestamptz not null default now(),
  finished_at     timestamptz,
  updated_at      timestamptz not null default now(),
  constraint attempts_unique unique (room_id, student_number, mission, attempt_no),
  constraint attempts_player_fk foreign key (room_id, student_number)
    references public.players (room_id, student_number) on delete cascade,
  -- id ต้องตรงกับ (ห้อง, เลขที่, ด่าน, ครั้งที่) เสมอ กันเขียนทับครั้งที่ของคนอื่นด้วย id ปลอม
  constraint attempts_id_shape check (id = room_id::text || ':' || student_number::text || ':m' || mission::text || ':a' || attempt_no::text)
);
create index if not exists attempts_room_idx on public.attempts (room_id, mission);

-- ───────── ข้อสอบก่อน/หลังเรียน ─────────
create table if not exists public.exams (
  room_id         uuid not null,
  student_number  smallint not null,
  phase           text not null check (phase in ('pre','post')),
  started_at_ms   bigint,
  answers         jsonb not null default '[]'::jsonb,
  cursor          smallint not null default 0 check (cursor between 0 and 9),
  submitted_at_ms bigint,
  submitted_by    text check (submitted_by in ('player','timeout')),
  primary key (room_id, student_number, phase),
  constraint exams_player_fk foreign key (room_id, student_number)
    references public.players (room_id, student_number) on delete cascade
);

-- ───────── Row Level Security: ปฏิเสธทั้งหมดสำหรับ anon/authenticated ─────────
alter table public.rooms    enable row level security;
alter table public.players  enable row level security;
alter table public.attempts enable row level security;
alter table public.exams    enable row level security;

-- ไม่สร้าง policy ใด ๆ ให้ anon/authenticated (ตั้งใจ) — เซิร์ฟเวอร์เชื่อมด้วยบทบาท postgres (เจ้าของตาราง ข้าม RLS ได้โดยปริยาย)
-- ไม่ใช้ FORCE ROW LEVEL SECURITY: ถ้าบทบาทเซิร์ฟเวอร์ไม่มี BYPASSRLS เซิร์ฟเวอร์จะถูกปฏิเสธไปด้วย
-- revoke ซ้ำ เผื่อมีคนเผลอสร้าง policy หรือเปิด PostgREST: ไม่มีสิทธิ์ระดับตารางเลย
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.rooms, public.players, public.attempts, public.exams from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.rooms, public.players, public.attempts, public.exams from authenticated;
  end if;
end
$$;

comment on table public.rooms    is 'ห้องเกม — เขียน/อ่านผ่านเซิร์ฟเวอร์เท่านั้น (RLS ปฏิเสธ anon)';
comment on table public.players  is 'ผู้เล่น = เลขที่ในห้องเกม ไม่มีชื่อ; device_hash = sha256(token เครื่อง)';
comment on table public.attempts is 'ครั้งที่ทำ; result คำนวณโดยเซิร์ฟเวอร์จาก actions ด้วย core scoreAttempt';
comment on table public.exams    is 'คำตอบสอบก่อน/หลังเรียน; คะแนนคำนวณตอน Export';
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
