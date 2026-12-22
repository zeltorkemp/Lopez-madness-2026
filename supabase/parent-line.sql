-- Migration "speed_work_sundays_parent_line" (applied to the live project Dec 22, 2026).
-- Coach to parent updates, one private link per family, coming/out for each Sunday,
-- and parent questions that go to the coach's inbox. Additive only.
--
-- Privacy: RLS is on with no policies for every table here, so the public can only use the
-- functions below. The public can read updates and nothing else. Athletes never get messages:
-- the athlete link (#me/...) cannot open anything in this file.

alter table sws_settings add column if not exists coach_phone text; -- shown only to families with a valid link

create table if not exists sws_updates (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('on','moved','off','recap')),
  session_date date not null,
  session_time text not null default '',
  week int check (week between 1 and 10),
  body text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists sws_families (
  email text primary key,
  token text not null unique default encode(gen_random_bytes(12), 'hex'),
  created_at timestamptz not null default now()
);
create table if not exists sws_attendance (
  athlete_id uuid not null references sws_athletes(id) on delete cascade,
  session_date date not null,
  coming boolean not null,
  at timestamptz not null default now(),
  primary key (athlete_id, session_date)
);
-- One row per email to send. Question text is erased once it has been emailed.
create table if not exists sws_mail (
  id bigint generated always as identity primary key,
  to_coach boolean not null default false,
  family_email text not null,
  update_id bigint references sws_updates(id) on delete cascade,
  topic text, body text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz, sent_at timestamptz, tries int not null default 0, error text
);
alter table sws_updates enable row level security;
alter table sws_families enable row level security;
alter table sws_attendance enable row level security;
alter table sws_mail enable row level security;

create or replace function sws_family_email(p_token text) returns text
language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  select email into v from sws_families where token = p_token and length(p_token) >= 12;
  if v is null then raise exception 'unknown family link'; end if;
  return v;
end $$;

-- Public: the latest five updates.
create or replace function sws_latest_updates() returns setof sws_updates
language sql stable security definer set search_path = public as $$
  select * from sws_updates order by created_at desc, id desc limit 5
$$;

-- Family (token): their own athletes and answers, nobody else's.
create or replace function sws_family(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v text := sws_family_email(p_token);
begin
  return jsonb_build_object(
    'parent', (select split_part(trim(parent_name), ' ', 1) from sws_rsvps where lower(trim(parent_email)) = v order by created_at desc limit 1),
    'phone', (select coach_phone from sws_settings where id = 1),
    'athletes', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.display_name,
        'answers', coalesce((select jsonb_object_agg(t.session_date, t.coming) from sws_attendance t where t.athlete_id = a.id), '{}'::jsonb)) order by a.sort_order)
      from sws_athletes a join sws_rsvps r on r.id = a.rsvp_id where a.active and lower(trim(r.parent_email)) = v), '[]'::jsonb));
end $$;

create or replace function sws_answer(p_token text, p_athlete uuid, p_date date, p_coming boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v text := sws_family_email(p_token);
begin
  if not exists (select 1 from sws_athletes a join sws_rsvps r on r.id = a.rsvp_id where a.id = p_athlete and a.active and lower(trim(r.parent_email)) = v) then
    raise exception 'not your athlete';
  end if;
  if not exists (select 1 from sws_updates where session_date = p_date) then raise exception 'no session that day'; end if;
  insert into sws_attendance (athlete_id, session_date, coming) values (p_athlete, p_date, p_coming)
  on conflict (athlete_id, session_date) do update set coming = excluded.coming, at = now();
end $$;

create or replace function sws_ask(p_token text, p_topic text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare v text := sws_family_email(p_token);
begin
  if coalesce(trim(p_body), '') = '' then raise exception 'empty message'; end if;
  if (select count(*) from sws_mail where to_coach and family_email = v and created_at > now() - interval '1 day') >= 10 then raise exception 'too many messages today'; end if;
  insert into sws_mail (to_coach, family_email, topic, body) values (true, v, left(p_topic, 40), left(trim(p_body), 1500));
end $$;

-- Coach (PIN).
create or replace function sws_post_update(p_pin text, p_kind text, p_date date, p_time text, p_week int, p_body text, p_email boolean) returns int
language plpgsql security definer set search_path = public as $$
declare v_id bigint; n int := 0;
begin
  perform sws_check_pin(p_pin);
  insert into sws_updates (kind, session_date, session_time, week, body)
  values (p_kind, p_date, left(coalesce(trim(p_time), ''), 40), p_week, left(coalesce(trim(p_body), ''), 1500)) returning id into v_id;
  -- Every confirmed family gets a private link, and one email however many athletes they have.
  insert into sws_families (email) select distinct lower(trim(parent_email)) from sws_rsvps
    where status = 'confirmed' and parent_email like '%@%' on conflict do nothing;
  if p_email then
    insert into sws_mail (family_email, update_id)
      select distinct lower(trim(parent_email)), v_id from sws_rsvps where status = 'confirmed' and parent_email like '%@%';
    get diagnostics n = row_count;
  end if;
  return n;
end $$;

create or replace function sws_headcount(p_pin text, p_date date) returns table (name text, coming boolean)
language plpgsql security definer set search_path = public as $$
begin
  perform sws_check_pin(p_pin);
  return query select a.display_name, t.coming from sws_athletes a
    left join sws_attendance t on t.athlete_id = a.id and t.session_date = p_date
    where a.active order by a.sort_order nulls last;
end $$;

-- Mail sender (service role only). Claiming first means two runs can never send the same email.
create or replace function sws_claim_mail() returns table (id bigint, to_coach boolean, email text, token text, parent text, kids text, topic text, body text, update_row jsonb)
language sql security definer set search_path = public as $$
  with c as (
    update sws_mail set claimed_at = now(), tries = tries + 1
    where sws_mail.id in (select m.id from sws_mail m where m.sent_at is null and m.tries < 5
      and (m.claimed_at is null or m.claimed_at < now() - interval '9 minutes') order by m.id limit 25 for update skip locked)
    returning *)
  select c.id, c.to_coach, c.family_email, f.token,
    (select split_part(trim(r.parent_name), ' ', 1) from sws_rsvps r where lower(trim(r.parent_email)) = c.family_email order by r.created_at desc limit 1),
    (select string_agg(split_part(trim(r.athlete_name), ' ', 1), ', ' order by r.created_at) from sws_rsvps r where lower(trim(r.parent_email)) = c.family_email and r.status = 'confirmed'),
    c.topic, c.body, (select to_jsonb(u) from sws_updates u where u.id = c.update_id)
  from c left join sws_families f on f.email = c.family_email
$$;
create or replace function sws_mail_done(p_id bigint, p_error text) returns void
language sql security definer set search_path = public as $$
  update sws_mail set sent_at = case when p_error is null then now() end,
    body = case when p_error is null then null else body end, error = left(p_error, 300) where id = p_id
$$;

revoke all on function sws_family_email, sws_latest_updates, sws_family, sws_answer, sws_ask, sws_post_update, sws_headcount, sws_claim_mail, sws_mail_done from public, anon, authenticated;
grant execute on function sws_latest_updates, sws_family, sws_answer, sws_ask, sws_post_update, sws_headcount to anon;
grant execute on function sws_claim_mail, sws_mail_done to service_role;

-- Wake the sender when mail is queued, and every 5 minutes for anything left over.
create or replace function sws_mail_wake() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(url := 'https://cynkocrfhfzetlcqmcev.supabase.co/functions/v1/sws-parent-line', body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000);
  return null;
exception when others then return null; -- never block a post or a question because of email
end $$;
revoke all on function sws_mail_wake() from public, anon, authenticated;
create or replace trigger sws_mail_wake after insert on sws_mail for each statement execute function sws_mail_wake();
-- Retry job, NOT scheduled on the live project yet. Run once before shipping:
-- select cron.schedule('sws-parent-line', '*/5 * * * *', $$select net.http_post(url := 'https://cynkocrfhfzetlcqmcev.supabase.co/functions/v1/sws-parent-line', body := '{}'::jsonb) where exists (select 1 from sws_mail where sent_at is null and tries < 5)$$);
