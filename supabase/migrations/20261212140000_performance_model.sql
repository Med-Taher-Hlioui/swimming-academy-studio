-- Phase 8 Performance model: swim events, World Aquatics base times, season categories,
-- time results with correction history, derived best times and points, skills checklist.
-- Additive only. Writes go through RPCs; tables have RLS and no direct write grants.
-- Access: Admin = academy; Coach = private.coach_swimmer (current groups, upcoming sessions);
-- Parent = published results / achieved skills of a verified child from the history start date.

-- ------------------------------------------------------------------ reference data
create table public.swim_events (
  code text primary key check (code ~ '^(NL|DOS|BR|PAP|4N)-[0-9]{2,4}$'),
  stroke text not null check (stroke in ('NL','DOS','BR','PAP','4N')),
  distance smallint not null check (distance in (25,50,100,200,400,800,1500)),
  short_course_only boolean not null default false,
  sort_order smallint not null,
  unique (stroke,distance),
  check (code = stroke || '-' || distance)
);
insert into public.swim_events(code,stroke,distance,short_course_only,sort_order) values
  ('NL-25','NL',25,false,1),('NL-50','NL',50,false,2),('NL-100','NL',100,false,3),('NL-200','NL',200,false,4),
  ('NL-400','NL',400,false,5),('NL-800','NL',800,false,6),('NL-1500','NL',1500,false,7),
  ('DOS-25','DOS',25,false,11),('DOS-50','DOS',50,false,12),('DOS-100','DOS',100,false,13),('DOS-200','DOS',200,false,14),
  ('BR-25','BR',25,false,21),('BR-50','BR',50,false,22),('BR-100','BR',100,false,23),('BR-200','BR',200,false,24),
  ('PAP-25','PAP',25,false,31),('PAP-50','PAP',50,false,32),('PAP-100','PAP',100,false,33),('PAP-200','PAP',200,false,34),
  ('4N-100','4N',100,true,41),('4N-200','4N',200,false,42),('4N-400','4N',400,false,43);

create table public.swim_base_times (
  event_code text not null references public.swim_events(code),
  pool_length smallint not null check (pool_length in (25,50)),
  sex text not null check (sex in ('F','M')),
  valid_from date not null,
  valid_until date not null check (valid_until >= valid_from),
  base_hundredths integer not null check (base_hundredths > 0),
  source text not null,
  primary key (event_code,pool_length,sex,valid_from)
);
-- World Aquatics Points base times (individual events). Source document:
-- https://resources.fina.org/fina/document/2026/01/27/3886f5b2-5bcf-464e-a626-059be2ed4567/Points-Base-times-SCM-and-LCM-2026_01.2026.pdf
insert into public.swim_base_times(event_code,pool_length,sex,valid_from,valid_until,base_hundredths,source)
select event_code,pool_length,sex,valid_from,valid_until,base_hundredths,'World Aquatics Points base times ' || label
from (values
  ('NL-50',25,1990,2283),('NL-100',25,4484,5025),('NL-200',25,9861,11031),('NL-400',25,21225,23025),
  ('NL-800',25,44046,47742),('NL-1500',25,84688,90824),
  ('DOS-50',25,2211,2523),('DOS-100',25,4833,5402),('DOS-200',25,10563,11804),
  ('BR-50',25,2495,2837),('BR-100',25,5528,6236),('BR-200',25,12016,13250),
  ('PAP-50',25,2132,2394),('PAP-100',25,4771,5271),('PAP-200',25,10685,11932),
  ('4N-100',25,4928,5511),('4N-200',25,10888,12163),('4N-400',25,23481,25548),
  ('NL-50',50,2091,2361),('NL-100',50,4640,5171),('NL-200',50,10200,11223),('NL-400',50,21996,23418),
  ('NL-800',50,45212,48412),('NL-1500',50,87067,92048),
  ('DOS-50',50,2355,2686),('DOS-100',50,5160,5713),('DOS-200',50,11192,12314),
  ('BR-50',50,2595,2916),('BR-100',50,5688,6413),('BR-200',50,12548,13755),
  ('PAP-50',50,2227,2443),('PAP-100',50,4945,5460),('PAP-200',50,11034,12181),
  ('4N-200',50,11269,12570),('4N-400',50,24250,26365)
) as t(event_code,pool_length,men,women)
cross join lateral (values ('M',men),('F',women)) as s(sex,base_hundredths)
cross join lateral (select
  case when pool_length = 25 then date '2025-09-01' else date '2026-01-01' end as valid_from,
  case when pool_length = 25 then date '2026-08-31' else date '2026-12-31' end as valid_until,
  case when pool_length = 25 then 'SCM 2025' else 'LCM 2026' end as label) as v;

create table public.skill_catalogue (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{1,39}$'),
  level text not null check (level in ('beginner','developing','advanced')),
  label text not null check (length(btrim(label)) between 1 and 120),
  sort_order smallint not null
);
insert into public.skill_catalogue(code,level,label,sort_order) values
  ('ventral_float','beginner','Flottaison ventrale',1),('dorsal_float','beginner','Flottaison dorsale',2),
  ('streamline_glide','beginner','Coulée en position profilée',3),('flutter_kick','beginner','Battements de jambes',4),
  ('side_breathing','beginner','Respiration latérale',5),('safe_entry','beginner','Entrée dans l’eau en sécurité',6),
  ('freestyle_25_breathing','developing','Crawl 25 m avec respiration',11),('backstroke_25','developing','Dos 25 m',12),
  ('breaststroke_kick','developing','Jambes de brasse',13),('dolphin_kick','developing','Battements ondulatoires',14),
  ('flip_turn','developing','Virage culbute',15),('racing_dive','developing','Plongeon de départ',16),
  ('butterfly_25','advanced','Papillon 25 m',21),('two_hand_turn','advanced','Virage brasse et papillon',22),
  ('backstroke_turn','advanced','Virage dos',23),('underwater_10m','advanced','Coulée sous-marine 10 m',24),
  ('medley_sequence','advanced','Enchaînement 4 nages',25),('backstroke_start','advanced','Départ de dos',26);

do $$
declare name text;
begin
  foreach name in array array['swim_events','swim_base_times','skill_catalogue']
  loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role',name);
    execute format('grant select on public.%I to authenticated',name);
    execute format('create policy reference_read on public.%I for select to authenticated using (true)',name);
  end loop;
end $$;

-- ------------------------------------------------------------------ competition sex (Admin only)
alter table private.swimmer_private_details add column competition_sex text check (competition_sex in ('F','M'));
create or replace view public.academy_admin_swimmer_private_details with (security_invoker=true) as
  select academy_id,swimmer_id,birth_date,row_version,competition_sex from private.swimmer_private_details;
revoke all on public.academy_admin_swimmer_private_details from public,anon,authenticated,service_role;
grant select on public.academy_admin_swimmer_private_details to authenticated;

-- ------------------------------------------------------------------ academy tables
create table public.swimmer_season_categories (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id),
  swimmer_id uuid not null,
  season text not null check (season ~ '^[0-9]{4}-[0-9]{4}$' and right(season,4)::int = left(season,4)::int + 1),
  category text not null check (category in ('POUSSINS','BENJAMINS','MINIMES','CADETS','JUNIORS','SENIORS','NON_DETERMINEE')),
  confirmed_by_membership_id uuid not null,
  confirmed_at timestamptz not null default clock_timestamp(),
  row_version bigint not null default 1 check (row_version > 0),
  unique (academy_id,id),
  unique (academy_id,swimmer_id,season),
  foreign key (academy_id,swimmer_id) references public.swimmers(academy_id,id)
);

create table public.swim_results (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id),
  swimmer_id uuid not null,
  event_code text not null references public.swim_events(code),
  pool_length smallint not null check (pool_length in (25,50)),
  time_hundredths integer not null check (time_hundredths between 1 and 359999),
  swum_on date not null,
  context text not null check (context in ('training','time_trial','competition')),
  competition_name varchar(120) check (competition_name is null or length(btrim(competition_name)) > 0),
  recorded_by_membership_id uuid not null,
  visibility text not null default 'internal' check (visibility in ('internal','parent_visible')),
  published_at timestamptz,
  deleted_at timestamptz,
  deletion_reason varchar(200),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  row_version bigint not null default 1 check (row_version > 0),
  unique (academy_id,id),
  foreign key (academy_id,swimmer_id) references public.swimmers(academy_id,id),
  check ((visibility = 'parent_visible') = (published_at is not null)),
  check ((deleted_at is null) = (deletion_reason is null)),
  check (deleted_at is null or visibility = 'internal')
);
create index swim_results_swimmer on public.swim_results(academy_id,swimmer_id,event_code,pool_length);

create table public.swim_result_history (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null,
  result_id uuid not null,
  action text not null check (action in ('created','corrected','deleted','published','unpublished')),
  previous jsonb,
  current jsonb not null,
  reason varchar(200),
  actor_membership_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (academy_id,result_id) references public.swim_results(academy_id,id)
);
create index swim_result_history_result on public.swim_result_history(academy_id,result_id,created_at);

create table public.swimmer_skills (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id),
  swimmer_id uuid not null,
  skill_code text not null references public.skill_catalogue(code),
  status text not null check (status in ('not_started','working_on','achieved')),
  achieved_on date,
  updated_by_membership_id uuid not null,
  updated_at timestamptz not null default clock_timestamp(),
  row_version bigint not null default 1 check (row_version > 0),
  unique (academy_id,id),
  unique (academy_id,swimmer_id,skill_code),
  foreign key (academy_id,swimmer_id) references public.swimmers(academy_id,id),
  check ((status = 'achieved') = (achieved_on is not null))
);

create table public.swimmer_skill_history (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null,
  skill_row_id uuid not null,
  previous_status text check (previous_status in ('not_started','working_on','achieved')),
  new_status text not null check (new_status in ('not_started','working_on','achieved')),
  achieved_on date,
  actor_membership_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (academy_id,skill_row_id) references public.swimmer_skills(academy_id,id)
);
create index swimmer_skill_history_row on public.swimmer_skill_history(academy_id,skill_row_id,created_at);

create function private.performance_history_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Performance history is append-only' using errcode='42501';
end $$;
revoke all on function private.performance_history_append_only() from public,anon,authenticated,service_role;
create trigger swim_result_history_append_only before update or delete on public.swim_result_history
for each row execute function private.performance_history_append_only();
create trigger swimmer_skill_history_append_only before update or delete on public.swimmer_skill_history
for each row execute function private.performance_history_append_only();

-- ------------------------------------------------------------------ access helpers
create function private.manages_swimmer(p_academy uuid,p_swimmer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(p_academy,'admin') or private.coach_swimmer(p_academy,p_swimmer)
$$;
create function private.manages_result(p_academy uuid,p_result uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.swim_results r where r.academy_id = p_academy and r.id = p_result
    and private.manages_swimmer(r.academy_id,r.swimmer_id))
$$;
create function private.manages_skill_row(p_academy uuid,p_row uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.swimmer_skills s where s.academy_id = p_academy and s.id = p_row
    and private.manages_swimmer(s.academy_id,s.swimmer_id))
$$;
revoke all on function private.manages_swimmer(uuid,uuid),private.manages_result(uuid,uuid),private.manages_skill_row(uuid,uuid)
  from public,anon,authenticated,service_role;
grant execute on function private.manages_swimmer(uuid,uuid),private.manages_result(uuid,uuid),private.manages_skill_row(uuid,uuid)
  to authenticated;

/** Writer check shared by Admin and Coach writes; returns the actor membership. */
create function private.require_swimmer_manager(p_academy uuid,p_swimmer uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_academy(p_academy);
  if not private.manages_swimmer(p_academy,p_swimmer) then
    raise exception 'Operation not permitted' using errcode = '42501';
  end if;
  return private.actor_membership(p_academy);
end $$;
revoke all on function private.require_swimmer_manager(uuid,uuid) from public,anon,authenticated,service_role;

-- ------------------------------------------------------------------ RLS
do $$
declare name text;
begin
  foreach name in array array['swimmer_season_categories','swim_results','swim_result_history','swimmer_skills','swimmer_skill_history']
  loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role',name);
    execute format('grant select on public.%I to authenticated',name);
  end loop;
end $$;
create policy category_read on public.swimmer_season_categories for select to authenticated
using (private.manages_swimmer(academy_id,swimmer_id) or private.parent_history_from(academy_id,swimmer_id) is not null);
create policy result_read on public.swim_results for select to authenticated
using (private.has_role(academy_id,'admin')
  or (deleted_at is null and private.coach_swimmer(academy_id,swimmer_id))
  or (deleted_at is null and visibility = 'parent_visible' and swum_on >= private.parent_history_from(academy_id,swimmer_id)));
create policy result_history_read on public.swim_result_history for select to authenticated
using (private.manages_result(academy_id,result_id));
create policy skill_read on public.swimmer_skills for select to authenticated
using (private.manages_swimmer(academy_id,swimmer_id)
  or (status = 'achieved' and private.parent_history_from(academy_id,swimmer_id) is not null));
create policy skill_history_read on public.swimmer_skill_history for select to authenticated
using (private.manages_skill_row(academy_id,skill_row_id));

-- ------------------------------------------------------------------ write RPCs
create function private.swim_result_json(r public.swim_results) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('event_code',r.event_code,'pool_length',r.pool_length,'time_hundredths',r.time_hundredths,
    'swum_on',r.swum_on,'context',r.context,'competition_name',r.competition_name,'visibility',r.visibility,'deleted',r.deleted_at is not null)
$$;
revoke all on function private.swim_result_json(public.swim_results) from public,anon,authenticated,service_role;

create function private.check_swim_result(p_academy uuid,p_event text,p_pool integer,p_swum_on date,p_context text,p_competition text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists(select 1 from public.swim_events e where e.code = p_event and e.short_course_only) and p_pool = 50 then
    raise exception 'This event is swum in a 25 m pool only' using errcode='23514';
  end if;
  if p_swum_on > private.academy_today(p_academy) then
    raise exception 'A time cannot be in the future' using errcode='23514';
  end if;
  if p_context <> 'competition' and p_competition is not null then
    raise exception 'Only competition times have a competition name' using errcode='23514';
  end if;
end $$;
revoke all on function private.check_swim_result(uuid,text,integer,date,text,text) from public,anon,authenticated,service_role;

create function private.academy_record_swim_result(p_academy uuid,p_swimmer uuid,p_event text,p_pool integer,p_time integer,
  p_swum_on date,p_context text,p_competition text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  saved public.swim_results;
begin
  actor := private.require_swimmer_manager(p_academy,p_swimmer);
  perform private.check_swim_result(p_academy,p_event,p_pool,p_swum_on,p_context,nullif(btrim(p_competition),''));
  insert into public.swim_results(academy_id,swimmer_id,event_code,pool_length,time_hundredths,swum_on,context,competition_name,recorded_by_membership_id)
  values(p_academy,p_swimmer,p_event,p_pool,p_time,p_swum_on,p_context,nullif(btrim(p_competition),''),actor)
  returning * into saved;
  insert into public.swim_result_history(academy_id,result_id,action,previous,current,actor_membership_id)
  values(p_academy,saved.id,'created',null,private.swim_result_json(saved),actor);
  return saved.id;
end $$;

create function private.academy_correct_swim_result(p_academy uuid,p_id uuid,p_expected bigint,p_event text,p_pool integer,p_time integer,
  p_swum_on date,p_context text,p_competition text,p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  existing public.swim_results;
  saved public.swim_results;
begin
  select * into existing from public.swim_results where academy_id = p_academy and id = p_id;
  if not found then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  actor := private.require_swimmer_manager(p_academy,existing.swimmer_id);
  perform private.check_swim_result(p_academy,p_event,p_pool,p_swum_on,p_context,nullif(btrim(p_competition),''));
  -- A corrected time is unpublished until it is published again.
  update public.swim_results set event_code=p_event,pool_length=p_pool,time_hundredths=p_time,swum_on=p_swum_on,context=p_context,
    competition_name=nullif(btrim(p_competition),''),visibility='internal',published_at=null,updated_at=clock_timestamp(),row_version=row_version+1
  where academy_id = p_academy and id = p_id and row_version = p_expected and deleted_at is null
  returning * into saved;
  if saved.id is null then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  insert into public.swim_result_history(academy_id,result_id,action,previous,current,reason,actor_membership_id)
  values(p_academy,p_id,'corrected',private.swim_result_json(existing),private.swim_result_json(saved),nullif(btrim(p_reason),''),actor);
  return p_id;
end $$;

create function private.academy_delete_swim_result(p_academy uuid,p_id uuid,p_expected bigint,p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  existing public.swim_results;
  saved public.swim_results;
begin
  select * into existing from public.swim_results where academy_id = p_academy and id = p_id;
  if not found then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  actor := private.require_swimmer_manager(p_academy,existing.swimmer_id);
  if nullif(btrim(p_reason),'') is null then raise exception 'A reason is required' using errcode='23514'; end if;
  update public.swim_results set deleted_at=clock_timestamp(),deletion_reason=btrim(p_reason),visibility='internal',published_at=null,
    updated_at=clock_timestamp(),row_version=row_version+1
  where academy_id = p_academy and id = p_id and row_version = p_expected and deleted_at is null
  returning * into saved;
  if saved.id is null then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  insert into public.swim_result_history(academy_id,result_id,action,previous,current,reason,actor_membership_id)
  values(p_academy,p_id,'deleted',private.swim_result_json(existing),private.swim_result_json(saved),btrim(p_reason),actor);
  return p_id;
end $$;

create function private.academy_publish_swim_result(p_academy uuid,p_id uuid,p_expected bigint,p_visible boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  existing public.swim_results;
  saved public.swim_results;
begin
  select * into existing from public.swim_results where academy_id = p_academy and id = p_id;
  if not found then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  actor := private.require_swimmer_manager(p_academy,existing.swimmer_id);
  update public.swim_results set visibility=case when p_visible then 'parent_visible' else 'internal' end,
    published_at=case when p_visible then clock_timestamp() end,updated_at=clock_timestamp(),row_version=row_version+1
  where academy_id = p_academy and id = p_id and row_version = p_expected and deleted_at is null
  returning * into saved;
  if saved.id is null then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  insert into public.swim_result_history(academy_id,result_id,action,previous,current,actor_membership_id)
  values(p_academy,p_id,case when p_visible then 'published' else 'unpublished' end,private.swim_result_json(existing),private.swim_result_json(saved),actor);
  return p_id;
end $$;

create function private.academy_set_swimmer_skill(p_academy uuid,p_swimmer uuid,p_skill text,p_expected bigint,p_status text,p_achieved_on date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  existing public.swimmer_skills;
  result uuid;
  achieved date := case when p_status = 'achieved' then p_achieved_on end;
begin
  actor := private.require_swimmer_manager(p_academy,p_swimmer);
  if p_status = 'achieved' and (p_achieved_on is null or p_achieved_on > private.academy_today(p_academy)) then
    raise exception 'An achieved skill needs a date that is not in the future' using errcode='23514';
  end if;
  if p_expected is null then
    insert into public.swimmer_skills(academy_id,swimmer_id,skill_code,status,achieved_on,updated_by_membership_id)
    values(p_academy,p_swimmer,p_skill,p_status,achieved,actor) returning id into result;
    insert into public.swimmer_skill_history(academy_id,skill_row_id,previous_status,new_status,achieved_on,actor_membership_id)
    values(p_academy,result,null,p_status,achieved,actor);
  else
    select * into existing from public.swimmer_skills
    where academy_id = p_academy and swimmer_id = p_swimmer and skill_code = p_skill and row_version = p_expected for update;
    if not found then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
    update public.swimmer_skills set status=p_status,achieved_on=achieved,updated_by_membership_id=actor,updated_at=clock_timestamp(),row_version=row_version+1
    where academy_id = p_academy and id = existing.id returning id into result;
    insert into public.swimmer_skill_history(academy_id,skill_row_id,previous_status,new_status,achieved_on,actor_membership_id)
    values(p_academy,result,existing.status,p_status,achieved,actor);
  end if;
  return result;
end $$;

create function private.academy_set_season_category(p_academy uuid,p_swimmer uuid,p_season text,p_expected bigint,p_category text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  result uuid;
begin
  actor := private.require_admin(p_academy);
  if p_expected is null then
    insert into public.swimmer_season_categories(academy_id,swimmer_id,season,category,confirmed_by_membership_id)
    values(p_academy,p_swimmer,p_season,p_category,actor) returning id into result;
  else
    update public.swimmer_season_categories set category=p_category,confirmed_by_membership_id=actor,confirmed_at=clock_timestamp(),row_version=row_version+1
    where academy_id = p_academy and swimmer_id = p_swimmer and season = p_season and row_version = p_expected returning id into result;
  end if;
  if result is null then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  return result;
end $$;

create function private.academy_save_competition_sex(p_academy uuid,p_swimmer uuid,p_expected bigint,p_sex text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
begin
  perform private.require_admin(p_academy);
  if p_expected is null then
    insert into private.swimmer_private_details(academy_id,swimmer_id,competition_sex)
    values(p_academy,p_swimmer,p_sex) returning swimmer_id into result;
  else
    update private.swimmer_private_details set competition_sex=p_sex
    where academy_id = p_academy and swimmer_id = p_swimmer and row_version = p_expected returning swimmer_id into result;
  end if;
  if result is null then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  return result;
end $$;

-- ------------------------------------------------------------------ read functions
/** World Aquatics points for one time, or NULL when there is no base time or no competition sex. */
create function private.swim_points(p_academy uuid,p_swimmer uuid,p_event text,p_pool integer,p_swum_on date,p_time integer) returns integer
language sql stable security definer set search_path = '' as $$
  select floor(1000 * power(b.base_hundredths::numeric / p_time, 3))::integer
  from private.swimmer_private_details d
  cross join lateral (
    select t.base_hundredths from public.swim_base_times t
    where t.event_code = p_event and t.pool_length = p_pool and t.sex = d.competition_sex
    order by (t.valid_from <= p_swum_on) desc, case when t.valid_from <= p_swum_on then t.valid_from end desc nulls last, t.valid_from
    limit 1) b
  where d.academy_id = p_academy and d.swimmer_id = p_swimmer and d.competition_sex is not null and p_time > 0
    and (private.manages_swimmer(p_academy,p_swimmer) or private.parent_history_from(p_academy,p_swimmer) is not null)
$$;
revoke all on function private.swim_points(uuid,uuid,text,integer,date,integer) from public,anon,authenticated,service_role;
grant execute on function private.swim_points(uuid,uuid,text,integer,date,integer) to authenticated;

/** Best time per event and pool, from the results the caller may read (RLS applies). */
create function public.academy_best_times(p_academy uuid,p_swimmer uuid)
returns table(event_code text,stroke text,distance smallint,pool_length smallint,time_hundredths integer,swum_on date,context text,result_id uuid,points integer)
language sql stable security invoker set search_path = '' as $$
  select b.event_code,e.stroke,e.distance,b.pool_length,b.time_hundredths,b.swum_on,b.context,b.id,
    private.swim_points(p_academy,p_swimmer,b.event_code,b.pool_length,b.swum_on,b.time_hundredths)
  from (
    select distinct on (r.event_code,r.pool_length) r.*
    from public.swim_results r
    where r.academy_id = p_academy and r.swimmer_id = p_swimmer and r.deleted_at is null
    order by r.event_code,r.pool_length,r.time_hundredths,r.swum_on,r.id
  ) b join public.swim_events e on e.code = b.event_code
  order by e.sort_order,b.pool_length
$$;
revoke all on function public.academy_best_times(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.academy_best_times(uuid,uuid) to authenticated;

-- ------------------------------------------------------------------ public wrappers
create function public.academy_record_swim_result(p_academy uuid,p_swimmer uuid,p_event text,p_pool integer,p_time integer,
  p_swum_on date,p_context text,p_competition text) returns uuid
language sql security invoker set search_path = '' as $$
  select private.academy_record_swim_result(p_academy,p_swimmer,p_event,p_pool,p_time,p_swum_on,p_context,p_competition)
$$;
create function public.academy_correct_swim_result(p_academy uuid,p_id uuid,p_expected bigint,p_event text,p_pool integer,p_time integer,
  p_swum_on date,p_context text,p_competition text,p_reason text) returns uuid
language sql security invoker set search_path = '' as $$
  select private.academy_correct_swim_result(p_academy,p_id,p_expected,p_event,p_pool,p_time,p_swum_on,p_context,p_competition,p_reason)
$$;
create function public.academy_delete_swim_result(p_academy uuid,p_id uuid,p_expected bigint,p_reason text) returns uuid
language sql security invoker set search_path = '' as $$
  select private.academy_delete_swim_result(p_academy,p_id,p_expected,p_reason)
$$;
create function public.academy_publish_swim_result(p_academy uuid,p_id uuid,p_expected bigint,p_visible boolean) returns uuid
language sql security invoker set search_path = '' as $$
  select private.academy_publish_swim_result(p_academy,p_id,p_expected,p_visible)
$$;
create function public.academy_set_swimmer_skill(p_academy uuid,p_swimmer uuid,p_skill text,p_expected bigint,p_status text,p_achieved_on date) returns uuid
language sql security invoker set search_path = '' as $$
  select private.academy_set_swimmer_skill(p_academy,p_swimmer,p_skill,p_expected,p_status,p_achieved_on)
$$;
create function public.academy_set_season_category(p_academy uuid,p_swimmer uuid,p_season text,p_expected bigint,p_category text) returns uuid
language sql security invoker set search_path = '' as $$
  select private.academy_set_season_category(p_academy,p_swimmer,p_season,p_expected,p_category)
$$;
create function public.academy_save_competition_sex(p_academy uuid,p_swimmer uuid,p_expected bigint,p_sex text) returns uuid
language sql security invoker set search_path = '' as $$
  select private.academy_save_competition_sex(p_academy,p_swimmer,p_expected,p_sex)
$$;

revoke all on function
  private.academy_record_swim_result(uuid,uuid,text,integer,integer,date,text,text),public.academy_record_swim_result(uuid,uuid,text,integer,integer,date,text,text),
  private.academy_correct_swim_result(uuid,uuid,bigint,text,integer,integer,date,text,text,text),public.academy_correct_swim_result(uuid,uuid,bigint,text,integer,integer,date,text,text,text),
  private.academy_delete_swim_result(uuid,uuid,bigint,text),public.academy_delete_swim_result(uuid,uuid,bigint,text),
  private.academy_publish_swim_result(uuid,uuid,bigint,boolean),public.academy_publish_swim_result(uuid,uuid,bigint,boolean),
  private.academy_set_swimmer_skill(uuid,uuid,text,bigint,text,date),public.academy_set_swimmer_skill(uuid,uuid,text,bigint,text,date),
  private.academy_set_season_category(uuid,uuid,text,bigint,text),public.academy_set_season_category(uuid,uuid,text,bigint,text),
  private.academy_save_competition_sex(uuid,uuid,bigint,text),public.academy_save_competition_sex(uuid,uuid,bigint,text)
from public,anon,authenticated,service_role;
grant execute on function
  private.academy_record_swim_result(uuid,uuid,text,integer,integer,date,text,text),public.academy_record_swim_result(uuid,uuid,text,integer,integer,date,text,text),
  private.academy_correct_swim_result(uuid,uuid,bigint,text,integer,integer,date,text,text,text),public.academy_correct_swim_result(uuid,uuid,bigint,text,integer,integer,date,text,text,text),
  private.academy_delete_swim_result(uuid,uuid,bigint,text),public.academy_delete_swim_result(uuid,uuid,bigint,text),
  private.academy_publish_swim_result(uuid,uuid,bigint,boolean),public.academy_publish_swim_result(uuid,uuid,bigint,boolean),
  private.academy_set_swimmer_skill(uuid,uuid,text,bigint,text,date),public.academy_set_swimmer_skill(uuid,uuid,text,bigint,text,date),
  private.academy_set_season_category(uuid,uuid,text,bigint,text),public.academy_set_season_category(uuid,uuid,text,bigint,text),
  private.academy_save_competition_sex(uuid,uuid,bigint,text),public.academy_save_competition_sex(uuid,uuid,bigint,text)
to authenticated;
