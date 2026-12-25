-- Postgres 16 + PostGIS. The API connects as `app` and runs each request in a transaction that
-- first sets app.user_id and app.church_id from the verified login. Row-level security does the rest.
-- The MCP server connects as `ai`, sets the same two values, and can only call the ai_* functions.

create extension if not exists postgis;

-- New functions are callable by nobody until granted, so none can reach `ai` by accident.
alter default privileges revoke execute on functions from public;

create type staff_role as enum ('pastor', 'admin', 'visitation', 'attendance', 'outreach');
create type person_status as enum ('contact', 'visitor', 'regular', 'member');
create type visit_result as enum ('no_answer', 'talked', 'declined', 'do_not_return');
create type suggestion_action as enum ('visit', 'route', 'meet');
create type field_target as enum ('person', 'house', 'visit');
create type field_type as enum
  ('text', 'long_text', 'number', 'date', 'phone', 'email', 'checkbox', 'choice', 'multi_choice');

create function me() returns uuid language sql stable
  as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
create function current_church() returns uuid language sql stable
  as $$ select nullif(current_setting('app.church_id', true), '')::uuid $$;


-- Accounts ---------------------------------------------------------------------------------------

create table church (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'America/New_York',
  absence_weeks int not null default 3 check (absence_weeks > 0),
  contact_expiry_months int not null default 12 check (contact_expiry_months > 0)
);

create table app_user (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null
);
create unique index on app_user (lower(email));

-- One row per role, so a person can hold several. Deleting the row ends access on the next query.
create table membership (
  church_id uuid not null default current_church() references church on delete cascade,
  user_id uuid not null references app_user on delete cascade,
  role staff_role not null,
  primary key (church_id, user_id, role)
);


-- Cards ------------------------------------------------------------------------------------------
-- Foreign keys include church_id so a row can never point into another church.

create table house (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church() references church on delete cascade,
  address text not null,
  unit text not null default '',
  city text not null,
  state char(2) not null,
  zip text not null,
  location geography(point),
  do_not_visit_at timestamptz,
  unique (church_id, id),
  unique (church_id, address, unit, city, state, zip)
);
create index on house using gist (location);

create table person (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church() references church on delete cascade,
  name text check (name <> ''),
  status person_status not null default 'visitor',
  consent_at timestamptz,
  active_at timestamptz not null default now(),
  absence_snoozed_until date,
  hide_from_ai boolean not null default false,
  unique (church_id, id),
  constraint contact_name_needs_consent
    check (status <> 'contact' or name is null or consent_at is not null)
);

-- Separate from person because an address is more sensitive than a name.
create table residence (
  church_id uuid not null default current_church(),
  person_id uuid not null,
  house_id uuid not null,
  hidden boolean not null default false,
  primary key (person_id, house_id),
  foreign key (church_id, person_id) references person (church_id, id) on delete cascade,
  foreign key (church_id, house_id) references house (church_id, id) on delete cascade
);
create index on residence (house_id);

-- Pastoral notes. Only pastors can read them.
create table note (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church(),
  person_id uuid not null,
  author_id uuid default me() references app_user on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  foreign key (church_id, person_id) references person (church_id, id) on delete cascade
);
create index on note (person_id);

-- A visitation worker can see a person only while an assignment to them is open.
create table assignment (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church(),
  person_id uuid not null,
  user_id uuid not null references app_user on delete cascade,
  due_on date,
  starts_at timestamptz,
  completed_at timestamptz,
  foreign key (church_id, person_id) references person (church_id, id) on delete cascade
);
create unique index on assignment (person_id, user_id) where completed_at is null;


-- Attendance -------------------------------------------------------------------------------------

-- Gatherings with the same name are one series, e.g. "Sunday Morning".
create table gathering (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church() references church on delete cascade,
  name text not null,
  starts_at timestamptz not null,
  unique (church_id, id),
  unique (church_id, name, starts_at)
);

create table attendance (
  church_id uuid not null default current_church(),
  gathering_id uuid not null,
  person_id uuid not null,
  primary key (gathering_id, person_id),
  foreign key (church_id, gathering_id) references gathering (church_id, id) on delete cascade,
  foreign key (church_id, person_id) references person (church_id, id) on delete cascade
);
create index on attendance (person_id);


-- Custom fields and outreach ---------------------------------------------------------------------

create table field (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church() references church on delete cascade,
  applies_to field_target not null,
  name text not null,
  type field_type not null default 'text',
  options text[] not null default '{}',
  visible_to staff_role[] not null default '{pastor,admin}',
  position int not null default 0,
  archived boolean not null default false,
  unique (church_id, id),
  unique (church_id, id, applies_to),
  unique (church_id, applies_to, name),
  constraint pastor_sees_every_field check ('pastor' = any (visible_to)),
  constraint attendance_sees_names_only check ('attendance' <> all (visible_to))
);

create table form (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church() references church on delete cascade,
  name text not null,
  unique (church_id, id)
);

create table form_field (
  church_id uuid not null default current_church(),
  form_id uuid not null,
  field_id uuid not null,
  applies_to field_target not null default 'visit' check (applies_to = 'visit'),
  position int not null default 0,
  primary key (form_id, field_id),
  foreign key (church_id, form_id) references form (church_id, id) on delete cascade,
  foreign key (church_id, field_id, applies_to) references field (church_id, id, applies_to)
    on delete cascade
);

create table outing (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church() references church on delete cascade,
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  form_id uuid,
  unique (church_id, id),
  foreign key (church_id, form_id) references form (church_id, id) on delete set null (form_id),
  check (ends_at > starts_at)
);

create table outing_volunteer (
  church_id uuid not null default current_church(),
  outing_id uuid not null,
  user_id uuid not null references app_user on delete cascade,
  primary key (outing_id, user_id),
  foreign key (church_id, outing_id) references outing (church_id, id) on delete cascade
);

create table outing_house (
  church_id uuid not null default current_church(),
  outing_id uuid not null,
  house_id uuid not null,
  primary key (outing_id, house_id),
  foreign key (church_id, outing_id) references outing (church_id, id) on delete cascade,
  foreign key (church_id, house_id) references house (church_id, id) on delete cascade
);
create index on outing_house (house_id);

-- The phone creates the id, so a retried offline upload cannot duplicate a visit.
-- A null result means the house was marked automatically and nobody tapped a result.
create table visit (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church(),
  house_id uuid not null,
  outing_id uuid,
  user_id uuid default me() references app_user on delete set null,
  visited_at timestamptz not null default now(),
  result visit_result,
  unique (church_id, id),
  unique (outing_id, house_id, user_id),
  foreign key (church_id, house_id) references house (church_id, id) on delete cascade,
  foreign key (outing_id, house_id) references outing_house (outing_id, house_id)
);
create index on visit (house_id);

-- One answer on one card. A visit field answered on the outing is the default for all its visits.
create table field_value (
  church_id uuid not null default current_church(),
  field_id uuid not null,
  person_id uuid,
  house_id uuid,
  visit_id uuid,
  outing_id uuid,
  value jsonb not null,
  applies_to field_target not null generated always as (
    case when person_id is not null then 'person'::field_target
         when house_id is not null then 'house'::field_target
         else 'visit'::field_target end) stored,
  check (num_nonnulls(person_id, house_id, visit_id, outing_id) = 1),
  unique nulls not distinct (field_id, person_id, house_id, visit_id, outing_id),
  -- No cascade: a field with answers must be archived, not deleted. Checked at commit so that
  -- deleting a whole church works.
  foreign key (church_id, field_id, applies_to) references field (church_id, id, applies_to)
    deferrable initially deferred,
  foreign key (church_id, person_id) references person (church_id, id) on delete cascade,
  foreign key (church_id, house_id) references house (church_id, id) on delete cascade,
  foreign key (church_id, visit_id) references visit (church_id, id) on delete cascade,
  foreign key (church_id, outing_id) references outing (church_id, id) on delete cascade
);
create index on field_value (person_id);
create index on field_value (house_id);
create index on field_value (visit_id);
create index on field_value (outing_id);

-- Who opened or exported what. Written by the API, append-only.
create table access_log (
  id bigint generated always as identity primary key,
  church_id uuid not null default current_church() references church on delete cascade,
  user_id uuid default me() references app_user on delete set null,
  action text not null,
  person_id uuid,
  at timestamptz not null default now()
);
create index on access_log (church_id, at);

-- A row here turns AI access on for the church. Deleting it turns access off.
create table ai_access (
  church_id uuid primary key default current_church() references church on delete cascade,
  secret uuid not null default gen_random_uuid()
);

-- What an assistant proposed. The person who connected it sees the real names in the app and decides.
create table suggestion (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null default current_church(),
  batch_id uuid not null,
  action suggestion_action not null,
  user_id uuid not null default me() references app_user on delete cascade,
  person_id uuid not null,
  reason text not null check (length(reason) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (batch_id, person_id),
  foreign key (church_id, person_id) references person (church_id, id) on delete cascade
);
create index on suggestion (person_id);


-- Permission helpers -----------------------------------------------------------------------------
-- Security definer lets these read the tables they check without triggering RLS again.

create function my_roles() returns staff_role[]
  language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(role), '{}') from membership
  where user_id = me() and church_id = current_church()
$$;

create function has_role(variadic roles staff_role[]) returns boolean
  language sql stable set search_path = public, pg_temp
  as $$ select my_roles() && roles $$;

-- The next three return what one specific role unlocks. Policies always pair a role's cards with the
-- same role's fields, so holding two roles never shows a field on a card seen only through the other.
-- Calling them as (select f()) runs them once per query instead of once per row.

create function fields_for(variadic roles staff_role[]) returns uuid[]
  language sql stable security definer set search_path = public, pg_temp as $$
  select array(select id from field where church_id = current_church()
    and visible_to && array(select unnest(roles) intersect select unnest(my_roles())))
$$;

create function my_people() returns uuid[]
  language sql stable security definer set search_path = public, pg_temp as $$
  select array(select person_id from assignment
    where has_role('visitation') and user_id = me() and church_id = current_church()
      and completed_at is null)
$$;

create function my_outings(include_ended boolean default false) returns uuid[]
  language sql stable security definer set search_path = public, pg_temp as $$
  select array(select o.id from outing o join outing_volunteer v on v.outing_id = o.id
    where has_role('outreach') and v.user_id = me() and o.church_id = current_church()
      and (include_ended or now() between o.starts_at and o.ends_at))
$$;

create function gathering_is_open(gathering uuid) returns boolean
  language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select from gathering g
    where g.id = gathering and g.church_id = current_church()
      and g.starts_at between now() - interval '1 day' and now() + interval '1 day')
$$;

-- Unlike reading, this stays true after the outing ends so offline phones can still upload.
create function can_answer(field uuid, visit uuid) returns boolean
  language sql stable security definer set search_path = public, pg_temp as $$
  select field = any (fields_for('outreach')) and exists (
    select from visit v
    where v.id = visit and v.user_id = me() and v.outing_id = any (my_outings(include_ended => true)))
$$;


-- Policies ---------------------------------------------------------------------------------------

do $$
declare t text;
begin
  -- Restrictive policies are ANDed with the rest: no other policy can cross churches.
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'church_id' loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy same_church on %I as restrictive
                    using (church_id = (select current_church()))', t);
  end loop;

  foreach t in array array['house', 'person', 'residence', 'assignment', 'gathering', 'attendance',
    'form', 'form_field', 'outing', 'outing_volunteer', 'outing_house', 'visit'] loop
    execute format('create policy leaders on %I using ((select has_role(''pastor'', ''admin'')))', t);
  end loop;
end $$;

alter table church enable row level security;
alter table app_user enable row level security;

create policy staff_read on church for select
  using (id = current_church() and my_roles() <> '{}');
create policy pastor_edit on church for update
  using (id = current_church() and has_role('pastor'));

create policy self on app_user using (id = me());
create policy leaders_read on app_user for select
  using (has_role('pastor', 'admin')
    and exists (select from membership m where m.user_id = app_user.id));

create policy own_read on membership for select using (user_id = me());
create policy leaders_read on membership for select using ((select has_role('pastor', 'admin')));
-- Pastors cannot remove their own pastor role, so a church always has one.
create policy pastor_manage on membership
  using (has_role('pastor') and (user_id, role) <> (me(), 'pastor'::staff_role));

create policy visitation_read on person for select using (id = any ((select my_people())::uuid[]));
create policy visitation_read on residence for select
  using (not hidden and person_id = any ((select my_people())::uuid[]));
create policy visitation_read on house for select
  using (id in (select house_id from residence
                where not hidden and person_id = any ((select my_people())::uuid[])));
create policy own_read on assignment for select using (user_id = me() and has_role('visitation'));

create policy pastor on note using ((select has_role('pastor')));
create policy visitation_write on note for insert
  with check (author_id = me() and person_id = any ((select my_people())::uuid[]));

create policy taker_read on gathering for select
  using ((select has_role('attendance')) and gathering_is_open(id));
create policy taker on attendance
  using ((select has_role('attendance')) and gathering_is_open(gathering_id));
create policy taker_add_visitor on person for insert
  with check (has_role('attendance') and status = 'visitor');

create policy staff_read on field for select using (my_roles() <> '{}');
create policy leaders on field using (has_role('pastor') or (has_role('admin') and 'admin' = any (visible_to)));
create policy outreach_read on form for select using ((select has_role('outreach')));
create policy outreach_read on form_field for select using ((select has_role('outreach')));

create policy outreach_read on outing for select
  using (id = any ((select my_outings(include_ended => true))::uuid[]));
create policy outreach_read on outing_volunteer for select using (user_id = me());
create policy outreach_read on outing_house for select using (outing_id = any ((select my_outings())::uuid[]));
create policy outreach_read on house for select
  using (id in (select house_id from outing_house where outing_id = any ((select my_outings())::uuid[])));
create policy outreach_add on visit for insert
  with check (user_id = me() and outing_id = any (my_outings(include_ended => true)));
create policy outreach_read on visit for select
  using (user_id = me() and outing_id = any ((select my_outings())::uuid[]));
create policy outreach_edit on visit for update
  using (user_id = me() and outing_id = any ((select my_outings())::uuid[]));

create policy leaders on field_value
  using (field_id = any ((select fields_for('pastor', 'admin'))::uuid[]));
create policy visitation_edit on field_value
  using (field_id = any ((select fields_for('visitation'))::uuid[])
    and person_id = any ((select my_people())::uuid[]));
create policy visitation_read on field_value for select
  using (field_id = any ((select fields_for('visitation'))::uuid[])
    and house_id in (select house_id from residence
                     where not hidden and person_id = any ((select my_people())::uuid[])));
create policy outreach_read on field_value for select
  using (field_id = any ((select fields_for('outreach'))::uuid[]) and (
    outing_id = any ((select my_outings())::uuid[])
    or house_id in (select house_id from outing_house where outing_id = any ((select my_outings())::uuid[]))
    or visit_id in (select id from visit where user_id = me() and outing_id = any ((select my_outings())::uuid[]))));
create policy outreach_add on field_value for insert with check (can_answer(field_id, visit_id));
create policy outreach_edit on field_value for update
  using (visit_id is not null and can_answer(field_id, visit_id));

create policy own_write on access_log for insert with check (user_id = me() and my_roles() <> '{}');
create policy pastor_read on access_log for select using ((select has_role('pastor')));

create policy pastor on ai_access using ((select has_role('pastor')));
create policy own on suggestion using (user_id = me() and (select has_role('pastor', 'admin')));


-- App functions ----------------------------------------------------------------------------------

-- Creates a church with the caller as pastor and a starter set of fields.
create function create_church(name text) returns uuid
  language plpgsql security definer set search_path = public, pg_temp as $$
declare church uuid;
begin
  insert into church (name) values (create_church.name) returning id into church;
  insert into membership values (church, me(), 'pastor');
  insert into field (church_id, applies_to, name, type, visible_to, position) values
    (church, 'person', 'Phone', 'phone', '{pastor,admin,visitation}', 1),
    (church, 'person', 'Email', 'email', '{pastor,admin,visitation}', 2),
    (church, 'person', 'Birthday', 'date', '{pastor,admin}', 3),
    (church, 'person', 'Family', 'text', '{pastor,admin,visitation}', 4),
    (church, 'person', 'How we met', 'text', '{pastor,admin}', 5),
    (church, 'person', 'Notes', 'long_text', '{pastor,admin}', 6),
    (church, 'house', 'Notes', 'long_text', '{pastor,admin}', 1),
    (church, 'visit', 'Handed out', 'text', '{pastor,admin,outreach}', 1);
  return church;
end $$;

-- The attendance screen: names only, people who come most often to this series first.
create function roster(gathering uuid)
  returns table (person_id uuid, name text, present boolean, recent_count bigint)
  language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.name, bool_or(a.gathering_id = g.id) is true,
         count(*) filter (where past.id is not null)
  from gathering g
  join person p on p.church_id = g.church_id and p.status <> 'contact'
  left join attendance a on a.person_id = p.id
  left join gathering past on past.id = a.gathering_id and past.name = g.name
    and past.starts_at between g.starts_at - interval '90 days' and g.starts_at - interval '1 second'
  where g.id = gathering and g.church_id = current_church()
    and (has_role('pastor', 'admin') or (has_role('attendance') and gathering_is_open(g.id)))
  group by p.id
  order by 4 desc, p.name
$$;

-- The volunteer's map. `skip` means "already connected" and never says who lives there.
create function outing_map(outing uuid)
  returns table (house_id uuid, address text, unit text, lon float, lat float,
                 do_not_visit boolean, skip boolean, visited boolean)
  language sql stable security definer set search_path = public, pg_temp as $$
  select h.id, h.address, h.unit, st_x(h.location::geometry), st_y(h.location::geometry),
         h.do_not_visit_at is not null,
         exists (select from residence r join person p on p.id = r.person_id
                 where r.house_id = h.id and not r.hidden and p.status in ('regular', 'member')),
         exists (select from visit v where v.house_id = h.id and v.outing_id = oh.outing_id)
  from outing_house oh join house h on h.id = oh.house_id
  where oh.outing_id = outing and oh.church_id = current_church()
    and (has_role('pastor', 'admin') or outing = any (my_outings()))
$$;

-- A function rather than an update policy, which would let a worker point an assignment at someone else.
create function complete_assignment(assignment uuid) returns void
  language sql security definer set search_path = public, pg_temp as $$
  update assignment a set completed_at = now()
  where a.id = assignment and a.user_id = me() and a.church_id = current_church() and has_role('visitation')
$$;

-- Lets a volunteer add a house missing from the map. Returns null if the address is already on file,
-- so it cannot be used to look up addresses outside the outing.
create function add_missing_house(outing uuid, address text, unit text, city text, state text, zip text,
                                  lon float, lat float) returns uuid
  language plpgsql security definer set search_path = public, pg_temp as $$
declare new_id uuid;
begin
  if outing <> all (my_outings(include_ended => true)) then raise insufficient_privilege; end if;
  insert into house (address, unit, city, state, zip, location)
    values (address, unit, city, state, zip, st_point(lon, lat, 4326))
    on conflict do nothing returning id into new_id;
  if new_id is not null then insert into outing_house values (current_church(), outing, new_id); end if;
  return new_id;
end $$;

-- The only source for maps, routes and meeting places, so hidden addresses stay off all of them.
create view mapped_person with (security_invoker = true) as
  select p.id as person_id, p.name, p.status, h.id as house_id, h.address, h.unit, h.location
  from person p
  join residence r on r.person_id = p.id and not r.hidden
  join house h on h.id = r.house_id
  where h.location is not null and h.do_not_visit_at is null;

-- People who used to come and have not been to anything lately. Obeys the caller's RLS.
create view absentee with (security_invoker = true) as
  select p.id as person_id, p.name, max(g.starts_at) as last_attended
  from person p
  join church c on c.id = p.church_id
  join attendance a on a.person_id = p.id
  join gathering g on g.id = a.gathering_id
  where p.status <> 'contact' and coalesce(p.absence_snoozed_until <= current_date, true)
  group by p.id, c.absence_weeks
  having max(g.starts_at) < now() - make_interval(weeks => c.absence_weeks);

-- AI functions -----------------------------------------------------------------------------------
-- An assistant sees a ticket like P3f9a0c21b7de in place of a person. Tickets differ per user and
-- change daily, and only the database can turn one back into a person.

-- Null unless the church allows AI and the caller is a pastor or admin.
create function ai_key() returns text
  language sql stable security definer set search_path = public, pg_temp as $$
  select concat(a.secret, me(), (now() at time zone c.timezone)::date)
  from ai_access a join church c on c.id = a.church_id
  where a.church_id = current_church() and has_role('pastor', 'admin')
$$;

create function ai_ticket(key text, person uuid) returns text language sql immutable
  as $$ select 'P' || left(encode(sha256((key || person)::bytea), 'hex'), 12) $$;

create function ai_habit(weeks bigint) returns text language sql immutable
  as $$ select case when weeks >= 9 then 'most weeks' when weeks >= 5 then 'about half'
                    when weeks >= 1 then 'now and then' else 'never' end $$;

-- `recent` is the last 13 weeks and `before` the 13 before that. `handled` means someone is already
-- visiting, the absence is snoozed, or it was suggested in the last 30 days. `weeks_away` stops at 13
-- and is null for someone who has never attended.
create function ai_people()
  returns table (ticket text, status person_status, weeks_away int, recent text, before text, handled boolean)
  language sql security definer set search_path = public, pg_temp as $$
  insert into access_log (action) select 'ai_people' where ai_key() is not null;
  select ai_ticket((select ai_key()), p.id), p.status,
         case when max(g.starts_at) is not null
              then least(extract(day from now() - max(g.starts_at))::int / 7, 13) end,
         ai_habit(count(distinct date_trunc('week', g.starts_at))
           filter (where g.starts_at > now() - interval '13 weeks')),
         ai_habit(count(distinct date_trunc('week', g.starts_at))
           filter (where g.starts_at between now() - interval '26 weeks' and now() - interval '13 weeks')),
         coalesce(p.absence_snoozed_until > current_date, false)
           or exists (select from assignment a where a.person_id = p.id and a.completed_at is null)
           or exists (select from suggestion s where s.person_id = p.id and s.created_at > now() - interval '30 days')
  from person p
  left join attendance a on a.person_id = p.id
  left join gathering g on g.id = a.gathering_id and g.starts_at <= now()
  where p.church_id = current_church() and p.status <> 'contact' and not p.hide_from_ai
    and (select ai_key()) is not null
  group by p.id
$$;

-- Weekly totals. Counts under 5 come back null, and gathering names are left out because staff type them.
create function ai_attendance() returns table (week date, people bigint)
  language sql stable security definer set search_path = public, pg_temp as $$
  select date_trunc('week', g.starts_at)::date,
         case when count(distinct a.person_id) >= 5 then count(distinct a.person_id) end
  from gathering g left join attendance a on a.gathering_id = g.id
  where g.church_id = current_church() and g.starts_at between now() - interval '26 weeks' and now()
    and (select ai_key()) is not null
  group by 1 order by 1
$$;

-- Turns tickets back into people. Not granted to `ai`.
create function ai_resolve(tickets text[]) returns table (ticket text, person_id uuid)
  language plpgsql stable security definer set search_path = public, pg_temp as $$
declare key text := ai_key();
begin
  return query select t, p.id from person p, ai_ticket(key, p.id) t
    where p.church_id = current_church() and p.status <> 'contact' and not p.hide_from_ai and t = any (tickets);
  if not found or exists (select unnest(tickets) except select ai_ticket(key, p.id) from person p
                          where p.church_id = current_church() and p.status <> 'contact' and not p.hide_from_ai) then
    raise exception 'Unknown or expired ticket. List people again.';
  end if;
end $$;

-- Rough driving minutes between people, in steps of 5 (about 2 miles) so nobody can be located from them.
-- Anyone missing from the result has no address we may use.
create function ai_travel(tickets text[]) returns table (from_ticket text, to_ticket text, minutes int)
  language sql security definer set search_path = public, pg_temp as $$
  insert into access_log (action) values ('ai_travel');
  with stop as materialized (
    select t.ticket, h.location from ai_resolve(tickets) t
    join residence r on r.person_id = t.person_id and not r.hidden
    join house h on h.id = r.house_id and h.location is not null and h.do_not_visit_at is null)
  select a.ticket, b.ticket, greatest(5, ceil(min(st_distance(a.location, b.location)) / 620 / 5) * 5)::int
  from stop a join stop b on a.ticket < b.ticket
  group by 1, 2
$$;

-- Books visits for the user only. Booking the same person again moves the visit.
create function ai_book(tickets text[], times timestamptz[]) returns void
  language sql security definer set search_path = public, pg_temp as $$
  insert into access_log (action) values ('ai_book');
  insert into assignment (person_id, user_id, starts_at)
    select t.person_id, me(), v.starts_at
    from ai_resolve(tickets) t join unnest(tickets, times) v (ticket, starts_at) using (ticket)
    on conflict (person_id, user_id) where completed_at is null do update set starts_at = excluded.starts_at
$$;

-- Queues people for the user to review and returns the batch to link to. The action picks the screen it
-- opens: assign visits, plan a route, or find a meeting place.
create function ai_suggest(action suggestion_action, tickets text[], reason text) returns uuid
  language sql security definer set search_path = public, pg_temp as $$
  insert into access_log (action) values ('ai_suggest');
  with batch as materialized (select gen_random_uuid() as id), added as (
    insert into suggestion (batch_id, action, person_id, reason)
      select batch.id, ai_suggest.action, t.person_id, ai_suggest.reason from batch, ai_resolve(tickets) t)
  select id from batch
$$;


-- Triggers and cleanup ---------------------------------------------------------------------------

create function flag_do_not_visit() returns trigger
  language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update house set do_not_visit_at = coalesce(do_not_visit_at, now()) where id = new.house_id;
  return null;
end $$;
create trigger flag_do_not_visit after insert or update of result on visit
  for each row when (new.result = 'do_not_return') execute function flag_do_not_visit();

create function touch_person() returns trigger
  language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update person set active_at = now() where id = new.person_id;
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['field_value', 'note', 'attendance', 'assignment'] loop
    execute format('create trigger touch_person after insert or update on %I
                    for each row execute function touch_person()', t);
  end loop;
end $$;

-- Nightly job, not callable by the app. Removes expired contacts, and everything personal at a
-- "do not return" house after a 7-day window to undo a mistaken tap. The flagged address stays.
create function purge() returns void
  language sql security definer set search_path = public, pg_temp as $$
  delete from person p using church c
  where c.id = p.church_id and p.status = 'contact'
    and p.active_at < now() - make_interval(months => c.contact_expiry_months);

  delete from person p using residence r, house h
  where r.person_id = p.id and h.id = r.house_id and p.status = 'contact'
    and h.do_not_visit_at < now() - interval '7 days';

  delete from field_value fv using house h
  where h.do_not_visit_at < now() - interval '7 days'
    and (fv.house_id = h.id or fv.visit_id in (select id from visit where house_id = h.id));
$$;


-- Grants -----------------------------------------------------------------------------------------

do $$ begin
  if not exists (select from pg_roles where rolname = 'app') then create role app login; end if;
  if not exists (select from pg_roles where rolname = 'ai') then create role ai login; end if;
end $$;

grant select, insert, update, delete on all tables in schema public to app;
revoke insert, update, delete on spatial_ref_sys from app;
revoke insert, delete on church, app_user from app;
revoke update, delete on access_log from app;
grant execute on all functions in schema public to app;
revoke execute on function purge() from app;
grant execute on function ai_people(), ai_attendance(), ai_travel(text[]), ai_book(text[], timestamptz[]),
  ai_suggest(suggestion_action, text[], text) to ai;
