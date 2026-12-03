-- =====================================================================
--  요가실 예약 — Supabase 스키마
--  Supabase 대시보드 > SQL Editor 에 통째로 붙여넣고 Run 하세요.
--
--  보안 원칙
--   1. 방문자(anon)는 예약 테이블을 직접 읽거나 쓸 수 없습니다.
--      → "어느 시간대가 찼는지"만 알려주는 함수, "예약 1건 생성" 함수만 호출 가능.
--   2. 학생증 사진은 비공개 버킷에 저장되고, 방문자는 업로드만 가능합니다.
--      → 목록 보기/다운로드/덮어쓰기 불가. 관리자만 열람.
--   3. 모든 검증(지난 날짜, 주말, 휴관일, 중복 예약, 입력 형식)은 서버(DB)에서 합니다.
--      → 브라우저 코드를 조작해도 규칙을 우회할 수 없습니다.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 운영 시간대 (프론트엔드 src/lib/config.ts 의 SLOTS 와 반드시 같아야 합니다)
-- ---------------------------------------------------------------------
create or replace function public.yoga_slots()
returns text[] language sql immutable as $$
  select array['12:00-14:00','14:00-16:00','16:00-18:00','18:00-20:00','20:00-22:00']
$$;

create or replace function public.kst_today()
returns date language sql stable as $$
  select (now() at time zone 'Asia/Seoul')::date
$$;

-- ---------------------------------------------------------------------
-- 테이블
-- ---------------------------------------------------------------------
create table if not exists public.reservations (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique,
  date                date not null,
  time_slot           text not null,
  representative_name text not null check (char_length(representative_name) between 1 and 20),
  student_id          text not null check (student_id ~ '^[0-9]{8,10}$'),
  phone_number        text not null check (phone_number ~ '^010-[0-9]{4}-[0-9]{4}$'),
  total_renters       int  not null check (total_renters between 1 and 20),
  other_renters       text[] not null default '{}',
  id_card_path        text not null unique,
  status              text not null default 'confirmed' check (status in ('confirmed','cancelled')),
  created_at          timestamptz not null default now(),
  cancelled_at        timestamptz,
  constraint valid_slot check (time_slot = any (public.yoga_slots()))
);

-- 같은 날짜·같은 시간대에는 "확정" 예약이 1건만 존재할 수 있음 (동시 신청 경쟁도 DB가 막음)
create unique index if not exists reservations_one_per_slot
  on public.reservations (date, time_slot) where status = 'confirmed';

create table if not exists public.blocked_dates (
  date   date primary key,
  reason text not null default '이 날은 요가실을 운영하지 않습니다.'
);

create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- RLS: 켜두고, 방문자(anon)용 정책은 하나도 만들지 않습니다 = 전면 차단
-- ---------------------------------------------------------------------
alter table public.reservations  enable row level security;
alter table public.blocked_dates enable row level security;
alter table public.admins        enable row level security;

revoke all on public.reservations, public.blocked_dates, public.admins from anon;
revoke all on public.reservations, public.blocked_dates, public.admins from authenticated;
grant select, update on public.reservations to authenticated;
grant select, insert, update, delete on public.blocked_dates to authenticated;
grant select on public.admins to authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

drop policy if exists "admin read reservations"   on public.reservations;
drop policy if exists "admin update reservations" on public.reservations;
drop policy if exists "admin manage blocked"      on public.blocked_dates;
drop policy if exists "see own admin row"         on public.admins;

create policy "admin read reservations"   on public.reservations
  for select to authenticated using (public.is_admin());
create policy "admin update reservations" on public.reservations
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin manage blocked"      on public.blocked_dates
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "see own admin row"         on public.admins
  for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 공개 함수 1) 하루 현황: 찬 시간대 이름 + 휴관 사유만 반환 (개인정보 없음)
-- ---------------------------------------------------------------------
create or replace function public.get_day_status(p_date date)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'bookedSlots', coalesce((
      select json_agg(time_slot order by time_slot)
      from public.reservations
      where date = p_date and status = 'confirmed'
    ), '[]'::json),
    'blockedReason', (select reason from public.blocked_dates where date = p_date)
  )
$$;

-- ---------------------------------------------------------------------
-- 공개 함수 2) 달력용 현황: 날짜별 "찬 타임 개수" + 휴관 사유 (최대 62일)
-- ---------------------------------------------------------------------
create or replace function public.get_range_status(p_from date, p_to date)
returns table (date date, booked_count int, blocked_reason text)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_to < p_from or p_to - p_from > 62 then
    raise exception '조회 기간이 올바르지 않습니다.';
  end if;
  return query
    select d::date,
           (select count(*)::int from public.reservations r
             where r.date = d::date and r.status = 'confirmed'),
           (select b.reason from public.blocked_dates b where b.date = d::date)
    from generate_series(p_from, p_to, interval '1 day') as d;
end $$;

-- ---------------------------------------------------------------------
-- 공개 함수 3) 예약 생성: 모든 규칙을 서버에서 검증. 예약번호만 반환.
-- ---------------------------------------------------------------------
create or replace function public.create_reservation(
  p_date date,
  p_time_slot text,
  p_representative_name text,
  p_student_id text,
  p_phone_number text,
  p_other_renters text[],
  p_id_card_path text
) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  v_today   date := public.kst_today();
  v_now     time := (now() at time zone 'Asia/Seoul')::time;
  v_blocked text;
  v_others  text[];
  v_code    text;
begin
  -- 날짜
  if p_date is null or p_date < v_today then
    raise exception '지난 날짜는 예약할 수 없습니다.';
  end if;
  if extract(isodow from p_date) in (6, 7) then
    raise exception '주말(토, 일)에는 예약이 불가능합니다.';
  end if;
  select reason into v_blocked from public.blocked_dates where date = p_date;
  if v_blocked is not null then
    raise exception '%', v_blocked;
  end if;

  -- 시간대
  if not (p_time_slot = any (public.yoga_slots())) then
    raise exception '존재하지 않는 시간대입니다.';
  end if;
  if p_date = v_today and split_part(p_time_slot, '-', 1)::time <= v_now then
    raise exception '이미 시작된 시간대는 예약할 수 없습니다.';
  end if;

  -- 함께 이용하는 사람 정리 (빈 칸 제거, 앞뒤 공백 제거)
  select coalesce(array_agg(trim(n)), '{}') into v_others
    from unnest(coalesce(p_other_renters, '{}')) as n
   where trim(n) <> '';
  if exists (select 1 from unnest(v_others) n where char_length(n) > 20) then
    raise exception '함께 이용하는 사람 이름이 너무 깁니다.';
  end if;

  -- 학생증 사진: 실제로 업로드된 파일인지 확인
  if p_id_card_path !~ '^[0-9a-f-]{36}\.jpg$'
     or not exists (select 1 from storage.objects
                     where bucket_id = 'id-cards' and name = p_id_card_path) then
    raise exception '학생증 사진을 다시 업로드해 주세요.';
  end if;

  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  begin
    insert into public.reservations (
      code, date, time_slot, representative_name, student_id, phone_number,
      total_renters, other_renters, id_card_path
    ) values (
      v_code, p_date, p_time_slot, trim(p_representative_name), trim(p_student_id),
      trim(p_phone_number), 1 + coalesce(array_length(v_others, 1), 0), v_others, p_id_card_path
    );
  exception
    when unique_violation then
      raise exception '방금 다른 사람이 이 시간대를 예약했습니다. 다른 시간을 선택해 주세요.';
    when check_violation then
      raise exception '입력한 정보 형식을 다시 확인해 주세요.';
  end;

  return json_build_object('code', v_code);
end $$;

-- 함수 실행 권한: 필요한 것만 공개
revoke all on function public.get_day_status(date)                 from public;
revoke all on function public.get_range_status(date, date)         from public;
revoke all on function public.create_reservation(date, text, text, text, text, text[], text) from public;
revoke all on function public.is_admin()                           from public;
grant execute on function public.get_day_status(date)              to anon, authenticated;
grant execute on function public.get_range_status(date, date)      to anon, authenticated;
grant execute on function public.create_reservation(date, text, text, text, text, text[], text) to anon, authenticated;
grant execute on function public.is_admin()                        to authenticated;

-- ---------------------------------------------------------------------
-- Storage: 비공개 버킷 + 업로드 전용 정책
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('id-cards', 'id-cards', false, 3145728, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

drop policy if exists "anyone can upload id card" on storage.objects;
drop policy if exists "admin can read id card"    on storage.objects;
drop policy if exists "admin can delete id card"  on storage.objects;

-- 방문자: 무작위 UUID 파일명으로 "새 파일 올리기"만 가능 (읽기·목록·덮어쓰기 불가)
create policy "anyone can upload id card" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'id-cards' and name ~ '^[0-9a-f-]{36}\.jpg$');

create policy "admin can read id card" on storage.objects
  for select to authenticated
  using (bucket_id = 'id-cards' and public.is_admin());

create policy "admin can delete id card" on storage.objects
  for delete to authenticated
  using (bucket_id = 'id-cards' and public.is_admin());

-- =====================================================================
--  관리자 등록 방법
--  1) 대시보드 > Authentication > Users > Add user 로 관리자 계정(이메일/비번) 생성
--  2) 아래 쿼리의 이메일을 바꿔 실행
--
--  insert into public.admins (user_id)
--  select id from auth.users where email = 'admin@example.com';
--
--  휴관일 예시 (관리자 페이지에서도 추가할 수 있습니다)
--  insert into public.blocked_dates (date, reason) values ('2026-12-25', '성탄절 휴관');
-- =====================================================================
