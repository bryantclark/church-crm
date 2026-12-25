-- Checks what each role can and cannot do. Run on an empty database after schema.sql:
--   psql -v ON_ERROR_STOP=1 -d <db> -f test.sql
\set QUIET on
begin;
alter default privileges grant execute on functions to public; -- for the helpers below

create function id(n int) returns uuid language sql immutable
  as $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function login(u int, church int default 1) returns void language sql as $$
  select set_config('app.user_id', id(u)::text, true), set_config('app.church_id', id(church)::text, true) $$;
create function eq(label text, actual anyelement, expected anyelement) returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL %: expected %, got %', label, expected, actual;
  end if;
  raise notice 'ok   %', label;
end $$;
-- Passes if the statement errors or touches no rows.
create function denied(label text, statement text) returns void language plpgsql as $$
declare n int := 0;
begin
  begin
    execute statement;
    get diagnostics n = row_count;
  exception when insufficient_privilege or foreign_key_violation or check_violation or raise_exception then n := 0;
  end;
  perform eq(label, n, 0);
end $$;
create function answer(field_name text, person uuid) returns jsonb language sql as $$
  select value from field_value v join field f on f.id = v.field_id
  where f.name = field_name and v.person_id = person $$;

-- Users: 1 pastor, 2 admin, 3 visitation, 4 attendance, 5 outreach, 6 visitation + attendance,
-- 7 pastor of another church, 8 signed up with no role.
insert into app_user (id, email, name) select id(n), n || '@example.com', 'User ' || n from generate_series(1, 8) n;
insert into church (id, name) values (id(1), 'Grace'), (id(2), 'Hope');
insert into membership (church_id, user_id, role) values
  (id(1), id(1), 'pastor'), (id(1), id(2), 'admin'), (id(1), id(3), 'visitation'),
  (id(1), id(4), 'attendance'), (id(1), id(5), 'outreach'),
  (id(1), id(6), 'visitation'), (id(1), id(6), 'attendance'), (id(2), id(7), 'pastor');

select login(1);
-- People: 1 member, 2 regular (hidden address), 3 contact, 4 visitor
insert into person (id, name, status, consent_at) values
  (id(1), 'Ann', 'member', null), (id(2), 'Bob', 'regular', null),
  (id(3), 'Cal', 'contact', now()), (id(4), 'Dee', 'visitor', null);
insert into house (id, address, city, state, zip, location) select id(n), n || ' Oak St', 'Dayton', 'OH', '45402',
  st_point(-84.19 + n * 0.001, 39.76, 4326) from generate_series(1, 5) n;
insert into residence (person_id, house_id, hidden) values
  (id(1), id(1), false), (id(2), id(2), true), (id(3), id(3), false);
insert into field (id, applies_to, name, visible_to) values
  (id(1), 'person', 'Phone', '{pastor,admin,visitation}'), (id(2), 'person', 'Health', '{pastor}'),
  (id(3), 'visit', 'Handed out', '{pastor,admin,outreach}'), (id(4), 'house', 'Gate code', '{pastor,admin}');
insert into field_value (field_id, person_id, value) values
  (id(1), id(1), '"555-1"'), (id(1), id(2), '"555-2"'), (id(2), id(1), '"private"');
insert into field_value (field_id, house_id, value) values (id(4), id(1), '"1234"');
insert into note (person_id, body) values (id(1), 'pastoral');
insert into assignment (id, person_id, user_id) values
  (id(1), id(1), id(3)), (id(2), id(1), id(6)), (id(3), id(2), id(3));
insert into gathering (id, name, starts_at) values
  (id(1), 'Sunday', now()), (id(2), 'Sunday', now() - interval '7 days'), (id(3), 'Sunday', now() - interval '35 days');
insert into attendance (gathering_id, person_id) values (id(2), id(2)), (id(3), id(2)), (id(3), id(1));
insert into outing (id, name, starts_at, ends_at) values
  (id(1), 'Today', now() - interval '1 hour', now() + interval '1 hour'),
  (id(2), 'Yesterday', now() - interval '25 hours', now() - interval '23 hours');
insert into outing_volunteer (outing_id, user_id) values (id(1), id(5)), (id(2), id(5));
insert into outing_house (outing_id, house_id) values
  (id(1), id(1)), (id(1), id(2)), (id(1), id(3)), (id(2), id(4));
insert into field_value (field_id, outing_id, value) values (id(3), id(1), '"book"');

set local role app;

\echo '-- pastor'
select login(1);
select eq('sees everyone', count(*), 4::bigint) from person;
select eq('sees notes', count(*), 1::bigint) from note;
select eq('sees pastor-only field', answer('Health', id(1)), '"private"');
select eq('absence list', array_agg(name), '{Ann}') from absentee;
select eq('hidden address stays off the map', array_agg(name order by name), '{Ann,Cal}') from mapped_person;
select denied('cannot drop own pastor role', format('delete from membership where user_id = %L', id(1)));
select denied('cannot erase the access log', 'delete from access_log');
select denied('contact name needs consent', $$insert into person (name, status) values ('X', 'contact')$$);

select set_staff('New@Example.com', 'New', '{visitation}') as new_staff \gset
select set_staff('new@example.com', 'Other', '{outreach,visitation}');
select eq('adds staff once and changes their roles', array_agg(role order by role), '{visitation,outreach}') from membership where user_id = :'new_staff';
select denied('cannot drop own pastor role by editing staff', $$select set_staff('1@example.com', '', '{admin}')$$);
select set_staff('new@example.com', '', '{}');
select eq('removes staff', count(*), 0::bigint) from membership where user_id = :'new_staff';

\echo '-- admin'
select login(2);
select denied('cannot add staff', $$select set_staff('x@example.com', 'X', '{pastor}')$$);
select eq('sees everyone', count(*), 4::bigint) from person;
select eq('no notes', count(*), 0::bigint) from note;
select eq('sees phone', answer('Phone', id(1)), '"555-1"');
select eq('no pastor-only field', answer('Health', id(1)), null);
select denied('cannot unlock a pastor-only field',
  format('update field set visible_to = %L where id = %L', '{pastor,admin}', id(2)));
select denied('cannot promote self', format('insert into membership (user_id, role) values (%L, %L)', id(2), 'pastor'));

\echo '-- visitation'
select login(3);
select eq('sees only assigned people', array_agg(name order by name), '{Ann,Bob}') from person;
select eq('sees assigned phone', answer('Phone', id(1)), '"555-1"');
select eq('no pastor-only field', answer('Health', id(1)), null);
select eq('sees assigned house, not hidden one', array_agg(address), '{1 Oak St}') from house;
select eq('no hidden residence', count(*), 1::bigint) from residence;
select eq('no gate code', count(*), 0::bigint) from field_value where house_id is not null;
insert into note (person_id, body) values (id(1), 'visited');
select eq('can write a note but not read it', count(*), 0::bigint) from note;
select denied('cannot write about others', format('insert into note (person_id, body) values (%L, %L)', id(4), 'x'));
select denied('cannot redirect an assignment', format('update assignment set person_id = %L', id(4)));
select denied('cannot change status', $$update person set status = 'contact'$$);
insert into calendar default values returning token as feed \gset
select eq('calendar feed lists only scheduled visits', count(*), 0::bigint) from calendar_feed(:'feed');
reset role; update assignment set starts_at = now() where user_id = id(3); set local role app;
select eq('and leaves out hidden addresses', array_agg(name || ' ' || coalesce(address, 'none') order by name), '{"Ann 1 Oak St, Dayton","Bob none"}') from calendar_feed(:'feed');
select complete_assignment(id(1)), complete_assignment(id(2));
select eq('completing it ends access', array_agg(name), '{Bob}') from person;

\echo '-- visitation + attendance'
select login(6);
select eq('another worker cannot complete my assignment', array_agg(name), '{Ann}') from person;
select eq('roster does not widen phone access', count(*), 1::bigint) from field_value;

\echo '-- attendance'
select login(4);
select eq('no cards', count(*), 0::bigint) from person;
select eq('no fields', count(*), 0::bigint) from field_value;
select eq('regulars first, no contacts', array_agg(name), '{Bob,Ann,Dee}') from roster(id(1));
select eq('no roster for past gatherings', count(*), 0::bigint) from roster(id(3));
insert into attendance (gathering_id, person_id) values (id(1), id(1));
select eq('marks present', present, true) from roster(id(1)) where name = 'Ann';
delete from attendance where gathering_id = id(1) and person_id = id(1);
select eq('unmarks', present, false) from roster(id(1)) where name = 'Ann';
insert into person (id, name) values (id(9), 'Eve');
select eq('adds a visitor', count(*), 4::bigint) from roster(id(1));
select denied('cannot add a member', $$insert into person (name, status) values ('X', 'member')$$);
select denied('cannot edit past attendance', format('delete from attendance where gathering_id = %L', id(3)));

\echo '-- outreach'
select login(5);
select eq('no people', count(*), 0::bigint) from person;
select eq('no residences', count(*), 0::bigint) from residence;
select eq('sees only the active outing''s houses', count(*), 3::bigint) from house;
select eq('no gate code', count(*), 0::bigint) from field_value where house_id is not null;
select eq('skips members, not hidden ones', array_agg(address), '{1 Oak St}') from outing_map(id(1)) where skip;
select eq('ended outing map is gone', count(*), 0::bigint) from outing_map(id(2));
select upload_visit(id(1), id(1), id(3), now(), null, jsonb_build_object(id(3), 'bible'));
select upload_visit(id(1), id(1), id(3), now(), null, jsonb_build_object(id(3), 'bible'));
select eq('retrying an upload does not duplicate', count(*), 1::bigint) from visit;
select eq('answers a survey', count(*), 1::bigint) from field_value where visit_id = id(1);
select upload_visit(id(2), id(2), id(4), now(), null, jsonb_build_object(id(3), 'late'));
select eq('can upload after the outing but not read back', count(*), 1::bigint) from visit;
select denied('cannot visit a house outside the outing',
  format('select upload_visit(%L, %L, %L, now(), null, %L)', id(8), id(1), id(5), '{}'));
select denied('cannot skip the upload rules', format('insert into visit (house_id, outing_id) values (%L, %L)', id(3), id(1)));
select denied('cannot edit a visit directly', 'update visit set visited_at = now()');
select denied('cannot add people', $$insert into person (name) values ('X')$$);
select eq('adds a missing house', add_missing_house(id(1), '9 Elm St', '', 'Dayton', 'OH', '45402', -84.1, 39.7) is not null, true);
select eq('cannot probe a known address', add_missing_house(id(1), '5 Oak St', '', 'Dayton', 'OH', '45402', -84.1, 39.7), null);
select upload_visit(id(2), id(2), id(4), now(), 'talked', jsonb_build_object(id(3), 'later', id(4), 'hidden field'));
select upload_visit(id(2), id(2), id(4), now(), 'talked', jsonb_build_object(id(3), 'later'));
select eq('no outing is not an outing', can_upload(null), false);
select denied('cannot upload to an outing they were not on', format('select upload_visit(%L, %L, %L, now(), null, %L)', id(8), id(9), id(4), '{}'));
select upload_visit(id(1), id(1), id(3), now(), 'do_not_return', '{}');
select eq('do not return flags the house', do_not_visit, true) from outing_map(id(1)) where address = '3 Oak St';
select upload_visit(id(1), id(1), id(3), now(), 'talked', '{}');
select eq('taking it back clears the flag', do_not_visit, false) from outing_map(id(1)) where address = '3 Oak St';
select upload_visit(id(1), id(1), id(3), now(), 'do_not_return', jsonb_build_object(id(3), 'bible'));
select upload_visit(id(3), id(1), id(2), now(), null, '{}');
select remove_visit(id(3));
select eq('can remove a wrong mark', count(*), 0::bigint) from visit where visit.id = id(3);

\echo '-- other church, no role, logged out'
select login(7, 2);
select eq('sees no people', count(*), 0::bigint) from person;
select denied('cannot write into another church',
  format('insert into person (church_id, name) values (%L, %L)', id(1), 'X'));
select denied('cannot link to another church', format('insert into assignment (person_id, user_id) values (%L, %L)', id(1), id(7)));
select login(7, 1);
select eq('naming another church shows nothing', count(*), 0::bigint) from person;
select login(8);
select eq('no role sees nothing', (select count(*) from person) + (select count(*) from field) + (select count(*) from church), 0::bigint);
select denied('a server for one church takes no second', $$select create_church('Second', 'Pat', true)$$);
select create_church('New', 'Pat') as new_church \gset
select set_config('app.church_id', :'new_church', true);
select eq('new church gets default fields', count(*), 11::bigint) from field;
select eq('and a survey', count(*), 3::bigint) from form_field;
select eq('and shows in my churches', array_agg(name), '{New}') from my_churches();
select eq('and its creator is pastor', my_roles(), '{pastor}');
select eq('and has a name', name, 'Pat') from staff;
select set_config('app.user_id', '', true);
select eq('logged out sees nothing', count(*), 0::bigint) from person;

\echo '-- ai'
reset role;
set local role ai;
select login(1);
select eq('off until the pastor turns it on', count(*), 0::bigint) from ai_people();
reset role;
set local role app;
select login(2);
select denied('admin cannot turn it on', 'insert into ai_access default values');
select login(1);
insert into ai_access default values;
insert into residence (person_id, house_id) values (id(9), id(5));
update person set hide_from_ai = true where id = id(4);
reset role;
set local role ai;
select eq('can read no table', string_agg(relname, ','), null) from pg_class
  where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'm') and has_table_privilege('ai', oid, 'select')
    and relname not in ('spatial_ref_sys', 'geometry_columns', 'geography_columns');
select eq('can call only its eight functions', array_agg(proname::text order by proname), '{ai_attendance,ai_book,ai_church,ai_people,ai_save_survey,ai_suggest,ai_surveys,ai_travel}')
  from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('ai', p.oid, 'execute')
    and proname not in ('id', 'login', 'eq', 'denied', 'answer') -- the helpers above
    and not exists (select from pg_depend d where d.objid = p.oid and d.deptype = 'e'); -- PostGIS
select denied('cannot read names', 'select name from person');
select denied('cannot use the roster', format('select * from roster(%L)', id(1)));
select denied('cannot make a ticket', format('select ai_ticket(ai_key(), %L)', id(1)));
select denied('cannot resolve a ticket', $$select * from ai_resolve('{x}')$$);
create temp table seen on commit drop as select * from ai_people();
select eq('leaves out contacts and hidden people', count(*), 3::bigint) from seen;
select eq('tickets say nothing else', bool_and(ticket ~ '^P[0-9a-f]{12}$'), true) from seen;
select eq('shows a pattern', array_agg(distinct recent || ', ' || weeks_away), '{"now and then, 1","now and then, 5"}')
  from seen where weeks_away is not null;
select eq('finds the church', ai_church(), id(1));
select eq('small totals are hidden', count(people), 0::bigint) from ai_attendance();
select ai_suggest('visit', array_agg(ticket), 'Away 5 weeks') as batch from seen where weeks_away = 5 \gset
select eq('then counts as handled', handled, true) from ai_people() where weeks_away = 5;
select ai_book(array_agg(ticket), array_agg('2030-01-01 13:00+00'::timestamptz)) from seen where weeks_away = 5;
select ai_book(array_agg(ticket), array_agg('2030-01-01 15:00+00'::timestamptz)) from seen where weeks_away = 5;
select eq('travel times are rough and skip hidden addresses', array_agg(minutes), '{5}') from ai_travel(array(select ticket from seen));
select denied('one bad ticket stops the whole booking',
  (select format('select ai_book(%L, %L)', array[ticket, 'P0'], array[now(), now()]) from seen limit 1));
select ai_save_survey(null, 'Door survey', '[{"question":"Home church?","type":"choice","choices":["Yes","No"]}]') as survey \gset
select ai_save_survey(:'survey', 'Door survey', '[{"question":"Prayer needs","type":"long_text","choices":[]},{"question":"Home church?","type":"choice","choices":["No","Looking"]}]');
select eq('saves a survey and keeps old choices', questions::jsonb,
  '[{"question":"Prayer needs","type":"long_text","choices":[]},{"question":"Home church?","type":"choice","choices":["Yes","No","Looking"]}]')
  from ai_surveys() where id = :'survey';
select denied('cannot change the kind of a question', $$select ai_save_survey(null, 'X', '[{"question":"Home church?","type":"text","choices":[]}]')$$);
select denied('a made-up ticket fails', $$select ai_suggest('visit', '{P000000000000}', 'x')$$);
select login(2);
select eq('another user gets different tickets', count(*), 0::bigint) from ai_people() join seen using (ticket);
select denied('and cannot use mine', (select format('select ai_suggest(%L, %L, %L)', 'visit', array[ticket], 'x') from seen limit 1));
select login(3);
select eq('visitation gets nothing', count(*), 0::bigint) from ai_people();
select eq('nor surveys', count(*), 0::bigint) from ai_surveys();
select denied('and cannot save one', $$select ai_save_survey(null, 'X', '[]')$$);
select login(7, 2);
select eq('nor does another church', count(*), 0::bigint) from ai_people();
select denied('which cannot change our survey', format('select ai_save_survey(%L, %L, %L)', :'survey', 'X', '[]'));
reset role;
set local role app;
select login(1);
select eq('the pastor sees who it was', array_agg(p.name), '{Ann}')
  from suggestion s join person p on p.id = s.person_id where s.batch_id = :'batch';
select eq('and the booked visit, moved not doubled', array_agg(p.name || ' ' || extract(hour from starts_at at time zone 'utc')), '{"Ann 15"}')
  from assignment a join person p on p.id = a.person_id where user_id = id(1);
select eq('and what the assistant did', array_agg(distinct action), '{ai_attendance,ai_book,ai_people,ai_save_survey,ai_suggest,ai_surveys,ai_travel}') from access_log;
select login(2);
select eq('others do not see my suggestions', count(*), 0::bigint) from suggestion;
select login(1);
delete from ai_access;
reset role;
set local role ai;
select eq('turning it off ends access', count(*), 0::bigint) from ai_people();

\echo '-- admin + outreach'
reset role;
insert into membership values (id(1), id(5), 'admin');
insert into field (id, church_id, applies_to, name, visible_to) values (id(5), id(1), 'visit', 'Survey', '{pastor,outreach}');
insert into field_value (church_id, field_id, visit_id, value) values (id(1), id(5), id(1), '1'), (id(1), id(5), id(2), '1');
set local role app;
select login(5);
select eq('sees every visit as admin', count(*), 2::bigint) from visit;
select eq('outreach-only answers stay limited to the active outing', array_agg(visit_id), array[id(1)])
  from field_value where field_id = id(5);

\echo '-- role removal and purge'
reset role;
delete from membership where user_id = id(5);
set local role app;
select login(5);
select eq('removing the role ends access', (select count(*) from house) + (select count(*) from outing_map(id(1))), 0::bigint);
reset role;
select purge();
select eq('undo window keeps the contact', count(*), 1::bigint) from person where id = id(3);
update house set do_not_visit_at = now() - interval '8 days' where id = id(3);
select purge();
select eq('then the contact is deleted', count(*), 0::bigint) from person where id = id(3);
select eq('and the survey answers', count(*), 0::bigint) from field_value where visit_id = id(1);
select eq('but the address stays flagged', count(*), 1::bigint) from house where id = id(3) and do_not_visit_at is not null;
insert into person (id, church_id, status, active_at) values (id(10), id(1), 'contact', now() - interval '13 months');
select purge();
select eq('inactive contacts expire', count(*), 0::bigint) from person where id = id(10);
delete from church where id = id(1);
set constraints all immediate;
select eq('deleting a church removes its cards', count(*), 0::bigint) from person;
select eq('functions with extra rights cannot be pointed at other tables', string_agg(proname, ','), null) from pg_proc
  where pronamespace = 'public'::regnamespace and prosecdef and proname not like 'st\_%'
    and coalesce(array_to_string(proconfig, ','), '') not like '%search_path=%';
select eq('every table has row-level security', string_agg(relname, ','), null) from pg_class
  where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity and relname not in ('spatial_ref_sys', 'address_point');

rollback;
