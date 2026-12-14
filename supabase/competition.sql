-- Scion competition: tie an email to a leaderboard run via a QR link.
-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again; it only (re)creates the competition objects.

create table if not exists public.competition_admins (
	user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists public.competition_claims (
	token uuid primary key default gen_random_uuid(),
	leaderboard_id bigint not null unique references public.leaderboard (id) on delete cascade,
	email text,
	phone text,
	consent_at timestamptz,
	claimed_at timestamptz,
	created_at timestamptz not null default now(),
	created_by uuid default auth.uid()
);

alter table public.competition_claims add column if not exists phone text;

drop function if exists public.competition_list_claims();
drop function if exists public.competition_submit_email(uuid, text, boolean);

alter table public.competition_admins enable row level security;
alter table public.competition_claims enable row level security;
revoke all on public.competition_admins from anon, authenticated;
revoke all on public.competition_claims from anon, authenticated;

create or replace function public.competition_is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
	select exists (select 1 from public.competition_admins where user_id = auth.uid());
$$;

create or replace function public.competition_create_claim(p_leaderboard_id bigint)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
	v_token uuid;
begin
	if not public.competition_is_admin() then
		raise exception 'not allowed' using errcode = '42501';
	end if;

	insert into public.competition_claims (leaderboard_id)
	values (p_leaderboard_id)
	on conflict (leaderboard_id) do update set leaderboard_id = excluded.leaderboard_id
	returning token into v_token;

	return v_token;
end;
$$;

create or replace function public.competition_reset_claim(p_leaderboard_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
begin
	if not public.competition_is_admin() then
		raise exception 'not allowed' using errcode = '42501';
	end if;

	delete from public.competition_claims where leaderboard_id = p_leaderboard_id;
end;
$$;

create or replace function public.competition_list_claims()
returns table (
	leaderboard_id bigint,
	token uuid,
	player_name text,
	time_seconds double precision,
	deaths integer,
	email text,
	phone text,
	claimed_at timestamptz,
	created_at timestamptz
)
language plpgsql stable security definer set search_path = public
as $$
begin
	if not public.competition_is_admin() then
		raise exception 'not allowed' using errcode = '42501';
	end if;

	return query
	select c.leaderboard_id, c.token, l.player_name::text, l.time_seconds::double precision, l.deaths::integer, c.email, c.phone, c.claimed_at, c.created_at
	from public.competition_claims c
	join public.leaderboard l on l.id = c.leaderboard_id
	order by l.time_seconds asc, l.id asc;
end;
$$;

create or replace function public.competition_claim_info(p_token uuid)
returns table (
	player_name text,
	time_seconds double precision,
	deaths integer,
	rank bigint,
	claimed boolean
)
language sql stable security definer set search_path = public
as $$
	select
		l.player_name::text,
		l.time_seconds::double precision,
		l.deaths::integer,
		(select count(*) + 1 from public.leaderboard o
			where o.time_seconds < l.time_seconds or (o.time_seconds = l.time_seconds and o.id < l.id)),
		c.email is not null
	from public.competition_claims c
	join public.leaderboard l on l.id = c.leaderboard_id
	where c.token = p_token;
$$;

create or replace function public.competition_submit_email(p_token uuid, p_email text, p_phone text, p_consent boolean)
returns text
language plpgsql security definer set search_path = public
as $$
declare
	v_email text := lower(trim(coalesce(p_email, '')));
	v_phone text := nullif(regexp_replace(trim(coalesce(p_phone, '')), '\s+', ' ', 'g'), '');
	v_digits int := length(regexp_replace(coalesce(v_phone, ''), '[^0-9]', '', 'g'));
begin
	if not coalesce(p_consent, false) then
		return 'consent_required';
	end if;

	if length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
		return 'invalid_email';
	end if;

	if v_phone is not null and (length(v_phone) > 30 or v_phone !~ '^\+?[0-9 ()./-]+$' or v_digits < 6 or v_digits > 15) then
		return 'invalid_phone';
	end if;

	update public.competition_claims
	set email = v_email, phone = v_phone, consent_at = now(), claimed_at = now()
	where token = p_token and email is null;

	if found then
		return 'saved';
	end if;

	if exists (select 1 from public.competition_claims where token = p_token) then
		return 'already_claimed';
	end if;

	return 'invalid_link';
end;
$$;

revoke execute on function public.competition_is_admin() from public, anon, authenticated;
revoke execute on function public.competition_create_claim(bigint) from public, anon, authenticated;
revoke execute on function public.competition_reset_claim(bigint) from public, anon, authenticated;
revoke execute on function public.competition_list_claims() from public, anon, authenticated;
revoke execute on function public.competition_claim_info(uuid) from public, anon, authenticated;
revoke execute on function public.competition_submit_email(uuid, text, text, boolean) from public, anon, authenticated;

grant execute on function public.competition_is_admin() to authenticated;
grant execute on function public.competition_create_claim(bigint) to authenticated;
grant execute on function public.competition_reset_claim(bigint) to authenticated;
grant execute on function public.competition_list_claims() to authenticated;
grant execute on function public.competition_claim_info(uuid) to anon, authenticated;
grant execute on function public.competition_submit_email(uuid, text, text, boolean) to anon, authenticated;

-- Make someone an admin (after creating their account under Authentication -> Users -> Add user):
-- insert into public.competition_admins (user_id)
-- select id from auth.users where email = 'admin@example.com';

-- After the competition, remove all stored emails and phone numbers:
-- delete from public.competition_claims;
