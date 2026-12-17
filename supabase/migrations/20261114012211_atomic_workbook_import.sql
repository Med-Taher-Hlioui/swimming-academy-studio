-- Phase 5.4 incremental candidate. Local validation only; remote execution requires approval.
begin;

create table private.workbook_import_runs (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id),
  batch_id uuid not null,
  manifest_digest text not null check (manifest_digest ~ '^[a-f0-9]{64}$'),
  state text not null check (state in ('applied','rolled_back')),
  targets jsonb not null default '{}',
  snapshot_digest text,
  counts jsonb not null default '{}',
  actor_membership_id uuid not null,
  applied_at timestamptz not null default clock_timestamp(),
  rolled_back_at timestamptz,
  unique (academy_id,id), unique (academy_id,batch_id), unique (academy_id,manifest_digest),
  foreign key (academy_id,batch_id) references private.import_batches(academy_id,id),
  foreign key (academy_id,actor_membership_id) references public.academy_memberships(academy_id,id),
  check ((state='applied' and rolled_back_at is null) or (state='rolled_back' and rolled_back_at is not null))
);

create table private.workbook_payment_evidence (
  academy_id uuid not null,
  run_id uuid not null,
  excel_row integer not null check (excel_row between 2 and 5001),
  billing_year integer not null check (billing_year between 1 and 9999),
  billing_month integer not null check (billing_month between 6 and 11),
  source_code text,
  normalized_status text check (normalized_status in ('paid','pending','unpaid','unknown')),
  selected boolean not null,
  exclusion_reason text check (exclusion_reason in ('excluded_row','pre_start_unknown')),
  primary key (academy_id,run_id,excel_row,billing_month),
  foreign key (academy_id,run_id) references private.workbook_import_runs(academy_id,id),
  check ((selected and exclusion_reason is null) or (not selected and exclusion_reason is not null)),
  check (source_code is null or upper(btrim(source_code)) in ('P','A','NP','-')),
  check (normalized_status is not distinct from private.shark_monthly_code(source_code))
);
create trigger workbook_evidence_immutable before update or delete on private.workbook_payment_evidence
for each row execute function private.append_only();

create table private.workbook_import_events (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null,
  run_id uuid not null,
  actor_membership_id uuid not null,
  action text not null check (action in ('applied','rolled_back')),
  created_at timestamptz not null default clock_timestamp(),
  unique (academy_id,run_id,action),
  foreign key (academy_id,run_id) references private.workbook_import_runs(academy_id,id),
  foreign key (academy_id,actor_membership_id) references public.academy_memberships(academy_id,id)
);
create trigger workbook_events_immutable before update or delete on private.workbook_import_events
for each row execute function private.append_only();

-- Permanent source identities survive compensation and prevent regenerated UUID duplicates.
create table private.workbook_source_rows (
  academy_id uuid not null,
  source_digest text not null check (source_digest ~ '^[a-f0-9]{64}$'),
  excel_row integer not null check (excel_row between 2 and 5001),
  source_id uuid not null,
  subscription_source_id uuid not null,
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  row_digest text not null check (row_digest ~ '^[a-f0-9]{64}$'),
  owner_run_id uuid not null,
  targets jsonb not null,
  snapshot_digest text not null,
  primary key (academy_id,source_digest,excel_row),
  unique (academy_id,source_id), unique (academy_id,subscription_source_id),
  foreign key (academy_id,owner_run_id) references private.workbook_import_runs(academy_id,id)
);
create index workbook_source_owner on private.workbook_source_rows(academy_id,owner_run_id);
create trigger workbook_rows_immutable before update or delete on private.workbook_source_rows
for each row execute function private.append_only();

create table private.workbook_run_rows (
  academy_id uuid not null,
  run_id uuid not null,
  source_digest text not null,
  excel_row integer not null,
  disposition text not null check (disposition in ('created','reused')),
  primary key (academy_id,run_id,excel_row),
  foreign key (academy_id,run_id) references private.workbook_import_runs(academy_id,id),
  foreign key (academy_id,source_digest,excel_row) references private.workbook_source_rows(academy_id,source_digest,excel_row)
);
create index workbook_run_source on private.workbook_run_rows(academy_id,source_digest,excel_row,run_id);
create trigger workbook_run_rows_immutable before update or delete on private.workbook_run_rows
for each row execute function private.append_only();

do $$
declare table_name text;
begin
  foreach table_name in array array['workbook_import_runs','workbook_payment_evidence','workbook_import_events','workbook_source_rows','workbook_run_rows'] loop
    execute format('alter table private.%I enable row level security',table_name);
    execute format('revoke all on private.%I from public,anon,authenticated,service_role',table_name);
    execute format('grant select on private.%I to authenticated',table_name);
    execute format('create policy workbook_admin_read on private.%I for select to authenticated using (private.has_role(academy_id,''admin''))',table_name);
  end loop;
end $$;

create function private.workbook_ids(p_targets jsonb,p_key text) returns uuid[]
language sql immutable set search_path='' as $$
  select coalesce(array_agg(value::uuid),'{}'::uuid[])
  from jsonb_array_elements_text(coalesce(p_targets->p_key,'[]'))
$$;

-- Hash current owned records and every downstream reference. No personal values enter the receipt.
create function private.workbook_snapshot(p_academy uuid,p_targets jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare
  swimmers uuid[] := private.workbook_ids(p_targets,'swimmers');
  contacts uuid[] := private.workbook_ids(p_targets,'contacts');
  plans uuid[] := private.workbook_ids(p_targets,'plans');
  subscriptions uuid[] := private.workbook_ids(p_targets,'subscriptions');
  snapshot jsonb;
begin
  snapshot := jsonb_build_object(
    'swimmers',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.swimmers t where academy_id=p_academy and id=any(swimmers)),
    'contacts',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from private.guardian_contacts t where academy_id=p_academy and id=any(contacts)),
    'plans',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from private.subscription_plans t where academy_id=p_academy and id=any(plans)),
    'subscriptions',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from private.swimmer_subscriptions t where academy_id=p_academy and swimmer_id=any(swimmers)),
    'months',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from private.subscription_monthly_statuses t where academy_id=p_academy and subscription_id=any(subscriptions)),
    'documents',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from private.registration_document_statuses t where academy_id=p_academy and swimmer_id=any(swimmers)),
    'details',(select coalesce(jsonb_agg(to_jsonb(t) order by swimmer_id),'[]') from private.swimmer_private_details t where academy_id=p_academy and swimmer_id=any(swimmers)),
    'contact_links',(select coalesce(jsonb_agg(to_jsonb(t) order by swimmer_id,contact_id),'[]') from private.swimmer_guardian_contacts t where academy_id=p_academy and swimmer_id=any(swimmers)),
    'source_links',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from private.import_source_links t where academy_id=p_academy and batch_id=(p_targets->>'batch_id')::uuid),
    'allocations',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.group_swimmers t where academy_id=p_academy and swimmer_id=any(swimmers)),
    'rosters',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.session_roster t where academy_id=p_academy and swimmer_id=any(swimmers)),
    'guardians',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.guardian_swimmers t where academy_id=p_academy and swimmer_id=any(swimmers)),
    'notes',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.swimmer_notes t where academy_id=p_academy and swimmer_id=any(swimmers)),
    'invitations',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from public.academy_invitations t where academy_id=p_academy and swimmer_id=any(swimmers))
  );
  return encode(extensions.digest(convert_to(snapshot::text,'UTF8'),'sha256'),'hex');
end $$;

create function private.apply_workbook(p_academy uuid,p_batch uuid,p_manifest text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := private.require_admin(p_academy);
  manifest jsonb;
  manifest_hash text;
  batch private.import_batches;
  previous private.workbook_import_runs;
  run uuid;
  row_data jsonb;
  evidence jsonb;
  source_row integer;
  year integer;
  month integer;
  swimmer uuid;
  contact uuid;
  plan uuid;
  subscription uuid;
  price numeric;
  raw_code text;
  selected boolean;
  reason text;
  subscriptions_by_row jsonb := '{}';
  rows_by_number jsonb := '{}';
  owned_targets jsonb := '{"swimmers":[],"contacts":[],"plans":[],"subscriptions":[]}';
  imported_months integer := 0;
  row_count integer;
  created_count integer := 0;
  reused_count integer := 0;
  registered private.workbook_source_rows;
  row_targets jsonb;
  new_row_targets jsonb := '{}';
  created_numbers jsonb := '[]';
  row_hash text;
  contact_matches integer;
begin
  if p_manifest is null or octet_length(p_manifest)>2000000 then
    raise exception 'Manifest missing or too large' using errcode='23514';
  end if;
  manifest_hash := encode(extensions.digest(convert_to(p_manifest,'UTF8'),'sha256'),'hex');
  manifest := p_manifest::jsonb;
  select * into batch from private.import_batches where academy_id=p_academy and id=p_batch for update;
  if not found or batch.state<>'approved' or batch.includes_months is not true
    or batch.selection_digest is distinct from manifest_hash
    or batch.source_digest is distinct from manifest->>'source_digest'
    or batch.preview_digest is distinct from manifest->>'preview_digest'
    or batch.mapping_version is distinct from manifest->>'mapping_version'
    or batch.billing_year is distinct from (manifest->>'billing_year')::integer
  then raise exception 'Manifest does not match the approved batch' using errcode='23514'; end if;

  select * into previous from private.workbook_import_runs where academy_id=p_academy and batch_id=p_batch;
  if found then
    if previous.manifest_digest<>manifest_hash or previous.state<>'applied' then
      raise exception 'Import receipt is incompatible or compensated' using errcode='40001';
    end if;
    return previous.id;
  end if;
  if (manifest->>'format_version') is distinct from '1'
    or manifest->'owner_reviewed' is distinct from 'true'::jsonb
    or manifest->>'pre_start_policy' not in ('exclude_pre_start','all_if_covered')
    or manifest->>'pre_start_policy' is null
    or jsonb_typeof(manifest->'rows') is distinct from 'array'
    or jsonb_typeof(manifest->'source_rows') is distinct from 'array'
    or jsonb_typeof(manifest->'payments') is distinct from 'array'
  then raise exception 'Reviewed manifest structure required' using errcode='23514'; end if;
  row_count := jsonb_array_length(manifest->'rows');
  year := (manifest->>'billing_year')::integer;
  if row_count not between 1 and 500
    or jsonb_array_length(manifest->'source_rows') not between row_count and 500
    or jsonb_array_length(manifest->'payments')<>6*jsonb_array_length(manifest->'source_rows')
    or (select count(distinct value) from jsonb_array_elements(manifest->'source_rows'))<>jsonb_array_length(manifest->'source_rows')
    or exists(select 1 from jsonb_array_elements_text(manifest->'source_rows') r where r::integer not between 2 and 5001)
  then raise exception 'Source row coverage is incomplete' using errcode='23514'; end if;
  -- Every run for a workbook must preserve exactly the same raw source observations.
  if exists (
    select 1 from private.workbook_payment_evidence e
    join private.workbook_import_runs r on r.academy_id=e.academy_id and r.id=e.run_id
    join private.import_batches b on b.academy_id=r.academy_id and b.id=r.batch_id
    where e.academy_id=p_academy and b.source_digest=manifest->>'source_digest'
      and (b.billing_year is distinct from year or not exists (
        select 1 from jsonb_array_elements(manifest->'payments') incoming
        where (incoming->>'excel_row')::integer=e.excel_row
          and (incoming->>'month')::integer=e.billing_month
          and incoming->>'raw' is not distinct from e.source_code)))
  then raise exception 'Original evidence changed between batches' using errcode='23514'; end if;
  if exists(select 1 from private.workbook_import_runs r join private.import_batches b
      on b.academy_id=r.academy_id and b.id=r.batch_id
      where r.academy_id=p_academy and b.source_digest=manifest->>'source_digest'
        and (select count(*) from private.workbook_payment_evidence e where e.academy_id=p_academy and e.run_id=r.id)
          <>jsonb_array_length(manifest->'payments'))
  then raise exception 'Original source coverage changed between batches' using errcode='23514'; end if;
  owned_targets := owned_targets||jsonb_build_object('batch_id',p_batch);

  insert into private.workbook_import_runs(academy_id,batch_id,manifest_digest,state,actor_membership_id)
  values(p_academy,p_batch,manifest_hash,'applied',actor) returning id into run;

  for row_data in select value from jsonb_array_elements(manifest->'rows') order by (value->>'excel_row')::integer loop
    source_row := (row_data->>'excel_row')::integer;
    if row_data->'reviewed' is distinct from 'true'::jsonb
      or not (manifest->'source_rows' @> jsonb_build_array(source_row))
      or rows_by_number ? source_row::text
      or row_data->>'level' is null
      or row_data->>'level' not in ('beginner','developing','advanced')
      or row_data->'start_reviewed' is distinct from 'true'::jsonb
      or coalesce(row_data->>'fingerprint','') !~ '^[a-f0-9]{64}$'
      or jsonb_typeof(row_data->'documents') is distinct from 'object'
      or not (row_data->'documents' ?& array['certificate','extract'])
      or (select count(*) from jsonb_object_keys(row_data->'documents'))<>2
    then raise exception 'Complete reviewed row and assessed level required' using errcode='23514'; end if;
    row_hash := encode(extensions.digest(convert_to(row_data::text,'UTF8'),'sha256'),'hex');
    select * into registered from private.workbook_source_rows
      where academy_id=p_academy and ((source_digest=manifest->>'source_digest' and excel_row=source_row)
        or source_id=(row_data->>'source_id')::uuid or subscription_source_id=(row_data->>'subscription_source_id')::uuid);
    if found then
      if registered.source_digest is distinct from manifest->>'source_digest'
        or registered.excel_row<>source_row or registered.row_digest<>row_hash
        or not exists(select 1 from private.workbook_import_runs where academy_id=p_academy and id=registered.owner_run_id and state='applied')
        or registered.snapshot_digest is distinct from private.workbook_snapshot(p_academy,registered.targets)
      then raise exception 'Source row already exists with conflicting decisions, edits or compensation' using errcode='40001'; end if;
      subscriptions_by_row := subscriptions_by_row||jsonb_build_object(source_row::text,(registered.targets->'subscriptions'->>0)::uuid);
      rows_by_number := rows_by_number||jsonb_build_object(source_row::text,row_data);
      reused_count := reused_count+1;
      continue;
    end if;
    if exists(select 1 from public.swimmers s left join private.swimmer_private_details d
        on d.academy_id=s.academy_id and d.swimmer_id=s.id
        where s.academy_id=p_academy and lower(btrim(s.display_name))=lower(btrim(row_data->>'display_name'))
          and (d.birth_date is null or (row_data->>'birth_date')::date is null or d.birth_date=(row_data->>'birth_date')::date))
    then raise exception 'Possible existing swimmer duplicate requires reconciliation' using errcode='40001'; end if;
    created_count := created_count+1;
    created_numbers := created_numbers||jsonb_build_array(source_row);
    price := (row_data->>'price_tnd')::numeric;
    if price is null or price not in (60,70,80,90) then raise exception 'Unsupported source price' using errcode='23514'; end if;
    select id into plan from private.subscription_plans where academy_id=p_academy and code='IMPORT_'||trunc(price)::text;
    if found and exists(select 1 from private.subscription_plans where id=plan and (monthly_price_tnd<>price or not active)) then
      raise exception 'Existing source plan conflicts with reviewed price' using errcode='40001';
    end if;
    if not found then
      plan := public.academy_save_subscription_plan(p_academy,null,null,'IMPORT_'||trunc(price)::text,'Formule '||trunc(price)::text||' TND',price,true);
      owned_targets := jsonb_set(owned_targets,'{plans}',owned_targets->'plans'||jsonb_build_array(plan));
    end if;
    swimmer := public.academy_save_swimmer(p_academy,row_data->>'display_name',row_data->>'level',row_data->>'status');
    owned_targets := jsonb_set(owned_targets,'{swimmers}',owned_targets->'swimmers'||jsonb_build_array(swimmer));
    perform public.academy_save_swimmer_birth_date(p_academy,swimmer,null,(row_data->>'birth_date')::date);
    contact := null;
    if row_data->'contact' is distinct from 'null'::jsonb then
      if jsonb_typeof(row_data->'contact') is distinct from 'object' then raise exception 'Explicit contact decision required' using errcode='23514'; end if;
      select min(id::text)::uuid,count(*) into contact,contact_matches from private.guardian_contacts
        where academy_id=p_academy and archived_at is null and phone is not null
          and lower(btrim(display_name))=lower(btrim(row_data->'contact'->>'display_name'))
          and phone is not distinct from row_data->'contact'->>'phone'
          and email is not distinct from row_data->'contact'->>'email';
      if contact_matches>1 then raise exception 'Ambiguous existing guardian contacts require reconciliation' using errcode='40001'; end if;
      if contact_matches=0 then
        if exists(select 1 from private.guardian_contacts where academy_id=p_academy
          and ((phone is not null and phone=row_data->'contact'->>'phone')
            or lower(btrim(display_name))=lower(btrim(row_data->'contact'->>'display_name'))))
        then raise exception 'Possible guardian duplicate requires reconciliation' using errcode='40001'; end if;
        contact := public.academy_save_guardian_contact(p_academy,null,null,row_data->'contact'->>'display_name',row_data->'contact'->>'phone',row_data->'contact'->>'email',false);
        owned_targets := jsonb_set(owned_targets,'{contacts}',owned_targets->'contacts'||jsonb_build_array(contact));
      end if;
      perform public.academy_link_guardian_contact(p_academy,swimmer,contact,true);
      perform public.academy_link_import_source(p_academy,p_batch,(row_data->'contact'->>'source_id')::uuid,row_data->>'fingerprint',null,contact,null);
    end if;
    subscription := public.academy_open_subscription(p_academy,swimmer,plan,(row_data->>'starts_on')::date,(row_data->>'ends_before')::date,true);
    owned_targets := jsonb_set(owned_targets,'{subscriptions}',owned_targets->'subscriptions'||jsonb_build_array(subscription));
    perform public.academy_link_import_source(p_academy,p_batch,(row_data->>'source_id')::uuid,row_data->>'fingerprint',swimmer,null,null);
    perform public.academy_link_import_source(p_academy,p_batch,(row_data->>'subscription_source_id')::uuid,row_data->>'fingerprint',null,null,subscription);
    insert into private.registration_document_statuses(academy_id,swimmer_id,document_type,source_batch_id,source_code,status)
    select p_academy,swimmer,key,p_batch,value #>> '{}',private.shark_document_code(value #>> '{}')
    from jsonb_each(row_data->'documents');
    row_targets := jsonb_build_object('batch_id',p_batch,'swimmers',jsonb_build_array(swimmer),'subscriptions',jsonb_build_array(subscription),'contacts',case when contact is null then '[]'::jsonb else jsonb_build_array(contact) end,'plans','[]'::jsonb);
    new_row_targets := new_row_targets||jsonb_build_object(source_row::text,row_targets);
    subscriptions_by_row := subscriptions_by_row||jsonb_build_object(source_row::text,subscription);
    rows_by_number := rows_by_number||jsonb_build_object(source_row::text,row_data);
  end loop;

  for evidence in select value from jsonb_array_elements(manifest->'payments') loop
    source_row := (evidence->>'excel_row')::integer;
    month := (evidence->>'month')::integer;
    raw_code := evidence->>'raw';
    if not (manifest->'source_rows' @> jsonb_build_array(source_row)) or month not between 6 and 11
      or jsonb_typeof(evidence->'selected') is distinct from 'boolean'
      or (raw_code is not null and private.shark_monthly_code(raw_code) is null)
    then raise exception 'Invalid original payment marker or selection' using errcode='23514'; end if;
    selected := (evidence->>'selected')::boolean;
    row_data := rows_by_number->source_row::text;
    reason := null;
    if row_data is null then
      if selected then raise exception 'Excluded row cannot have selected payments' using errcode='23514'; end if;
      reason := 'excluded_row';
    elsif private.subscription_covers_month((row_data->>'starts_on')::date,(row_data->>'ends_before')::date,year,month) then
      if not selected then raise exception 'In-term source observation must be preserved' using errcode='23514'; end if;
    else
      if selected or manifest->>'pre_start_policy'<>'exclude_pre_start'
        or private.shark_monthly_code(raw_code) is distinct from 'unknown'
        or (row_data->>'starts_on')::date is null
        or (row_data->>'starts_on')::date < (make_date(year,month,1)+interval '1 month')::date
      then raise exception 'Pre-start handling requires an approved exclusion decision' using errcode='23514'; end if;
      reason := 'pre_start_unknown';
    end if;
    insert into private.workbook_payment_evidence(academy_id,run_id,excel_row,billing_year,billing_month,source_code,normalized_status,selected,exclusion_reason)
    values(p_academy,run,source_row,year,month,raw_code,private.shark_monthly_code(raw_code),selected,reason);
    if selected and created_numbers @> jsonb_build_array(source_row) then
      insert into private.subscription_monthly_statuses(academy_id,subscription_id,billing_year,billing_month,source_batch_id,source_code,normalized_status)
      values(p_academy,(subscriptions_by_row->>source_row::text)::uuid,year,month,p_batch,raw_code,private.shark_monthly_code(raw_code));
      imported_months := imported_months+1;
    end if;
  end loop;
  for row_data in select value from jsonb_array_elements(manifest->'rows') loop
    source_row := (row_data->>'excel_row')::integer;
    if created_numbers @> jsonb_build_array(source_row) then
      row_targets := new_row_targets->source_row::text;
      insert into private.workbook_source_rows(academy_id,source_digest,excel_row,source_id,subscription_source_id,
        fingerprint,row_digest,owner_run_id,targets,snapshot_digest)
      values(p_academy,manifest->>'source_digest',source_row,(row_data->>'source_id')::uuid,
        (row_data->>'subscription_source_id')::uuid,row_data->>'fingerprint',
        encode(extensions.digest(convert_to(row_data::text,'UTF8'),'sha256'),'hex'),run,row_targets,
        private.workbook_snapshot(p_academy,row_targets));
    end if;
    insert into private.workbook_run_rows(academy_id,run_id,source_digest,excel_row,disposition)
    values(p_academy,run,manifest->>'source_digest',source_row,
      case when created_numbers @> jsonb_build_array(source_row) then 'created' else 'reused' end);
  end loop;
  -- A unique key plus exact cardinality proves six original cells per source row.
  update private.workbook_import_runs set targets=owned_targets,
    snapshot_digest=private.workbook_snapshot(p_academy,owned_targets),
    counts=jsonb_build_object('swimmers',created_count,'selected_rows',row_count,'reused_rows',reused_count,'contacts',jsonb_array_length(owned_targets->'contacts'),
      'plans',jsonb_array_length(owned_targets->'plans'),'subscriptions',created_count,'documents',2*created_count,
      'payment_evidence',jsonb_array_length(manifest->'payments'),'monthly_observations',imported_months)
    where id=run;
  insert into private.workbook_import_events(academy_id,run_id,actor_membership_id,action) values(p_academy,run,actor,'applied');
  return run;
end $$;

create function private.rollback_workbook(p_academy uuid,p_run uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := private.require_admin(p_academy);
  receipt private.workbook_import_runs;
  owned_swimmers uuid[];
  owned_contacts uuid[];
  owned_plans uuid[];
  owned_subscriptions uuid[];
begin
  select * into receipt from private.workbook_import_runs where academy_id=p_academy and id=p_run for update;
  if not found then raise exception 'Import receipt unavailable' using errcode='23514'; end if;
  if receipt.state='rolled_back' then return receipt.id; end if;
  if exists(select 1 from private.workbook_source_rows s join private.workbook_run_rows rr
      on rr.academy_id=s.academy_id and rr.source_digest=s.source_digest and rr.excel_row=s.excel_row
      join private.workbook_import_runs r on r.academy_id=rr.academy_id and r.id=rr.run_id
      where s.academy_id=p_academy and s.owner_run_id=p_run and r.id<>p_run and r.state='applied')
  then raise exception 'Another active batch depends on these source rows' using errcode='40001'; end if;
  if receipt.snapshot_digest is distinct from private.workbook_snapshot(p_academy,receipt.targets) then
    raise exception 'Imported records or dependencies changed; manual reconciliation required' using errcode='40001';
  end if;
  owned_swimmers := private.workbook_ids(receipt.targets,'swimmers');
  owned_contacts := private.workbook_ids(receipt.targets,'contacts');
  owned_plans := private.workbook_ids(receipt.targets,'plans');
  owned_subscriptions := private.workbook_ids(receipt.targets,'subscriptions');
  delete from private.import_source_links where academy_id=p_academy and batch_id=receipt.batch_id;
  delete from private.subscription_monthly_statuses where academy_id=p_academy and subscription_id=any(owned_subscriptions);
  delete from private.registration_document_statuses where academy_id=p_academy and swimmer_id=any(owned_swimmers);
  delete from private.swimmer_guardian_contacts where academy_id=p_academy and swimmer_id=any(owned_swimmers);
  delete from private.swimmer_private_details where academy_id=p_academy and swimmer_id=any(owned_swimmers);
  delete from private.swimmer_subscriptions where academy_id=p_academy and id=any(owned_subscriptions);
  delete from private.subscription_plans p where academy_id=p_academy and id=any(owned_plans)
    and not exists(select 1 from private.swimmer_subscriptions s where s.academy_id=p_academy and s.plan_id=p.id);
  delete from private.guardian_contacts c where academy_id=p_academy and id=any(owned_contacts)
    and not exists(select 1 from private.swimmer_guardian_contacts l where l.academy_id=p_academy and l.contact_id=c.id)
    and not exists(select 1 from private.import_source_links l where l.academy_id=p_academy and l.contact_id=c.id);
  update public.swimmers set archived_at=clock_timestamp() where academy_id=p_academy and id=any(owned_swimmers);
  update private.workbook_import_runs set state='rolled_back',rolled_back_at=clock_timestamp() where id=receipt.id;
  insert into private.workbook_import_events(academy_id,run_id,actor_membership_id,action) values(p_academy,receipt.id,actor,'rolled_back');
  return receipt.id;
end $$;

create function public.academy_apply_workbook(p_academy uuid,p_batch uuid,p_manifest text) returns uuid
language sql security invoker set search_path='' as $$ select private.apply_workbook(p_academy,p_batch,p_manifest) $$;
create function public.academy_rollback_workbook(p_academy uuid,p_run uuid) returns uuid
language sql security invoker set search_path='' as $$ select private.rollback_workbook(p_academy,p_run) $$;

revoke all on function private.workbook_ids(jsonb,text),private.workbook_snapshot(uuid,jsonb),
  private.apply_workbook(uuid,uuid,text),private.rollback_workbook(uuid,uuid),
  public.academy_apply_workbook(uuid,uuid,text),public.academy_rollback_workbook(uuid,uuid)
from public,anon,authenticated,service_role;
grant execute on function private.apply_workbook(uuid,uuid,text),private.rollback_workbook(uuid,uuid),
  public.academy_apply_workbook(uuid,uuid,text),public.academy_rollback_workbook(uuid,uuid) to authenticated;

commit;
