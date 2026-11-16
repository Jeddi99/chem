-- ใช้ทดสอบกับ PostgreSQL ธรรมดาในเครื่องเท่านั้น (ไม่ใช่ migration): จำลองบทบาทและสิทธิ์โดยปริยายของ Supabase
-- Supabase สร้างบทบาท anon / authenticated / service_role ให้เอง และให้สิทธิ์ ALL บนตารางใหม่ใน schema public โดยปริยาย
-- รันก่อน migration เพื่อให้ผลทดสอบ RLS ใกล้ของจริง: ถ้า migration ไม่ revoke/ไม่เปิด RLS ผู้เล่นจะอ่านตารางได้ทันที
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end
$$;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
