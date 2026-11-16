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
