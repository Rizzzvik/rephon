-- REPHON 24X7 fresh project setup
-- Run this file once in the Supabase SQL Editor on an empty project.
-- Existing projects: apply only unapplied files from supabase/migrations.

-- ===== 01-core.sql =====
-- REPHON 24X7 Supabase SQL Editor bundle
-- Fresh project only: run these bundles in numeric order.
-- Do not run these on a project where any original migrations have already been applied.

-- ===== Original migration: 202611070001_phone_catalogue.sql =====

create extension if not exists pgcrypto;

create table public.phone_brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint phone_brands_name_not_blank check (length(trim(name)) > 0)
);

create table public.phone_models (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.phone_brands(id) on delete restrict,
  name text not null,
  slug text not null,
  release_year smallint,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, slug),
  constraint phone_models_name_not_blank check (length(trim(name)) > 0),
  constraint phone_models_release_year_valid check (release_year is null or release_year between 1990 and 2100)
);

create table public.phone_variants (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.phone_models(id) on delete restrict,
  sku text unique,
  storage_gb integer not null,
  color text not null,
  model_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (model_id, storage_gb, color),
  constraint phone_variants_storage_valid check (storage_gb in (8, 16, 32, 64, 128, 256, 512, 1024, 2048)),
  constraint phone_variants_color_not_blank check (length(trim(color)) > 0)
);

-- Prices belong to the shared catalogue/pricing domain. No price rows are seeded;
-- unresolved prices must result in a quote request in the relevant workflow.
create table public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.phone_variants(id) on delete restrict,
  service_type text not null check (service_type in ('buyback', 'resale', 'repair')),
  amount_minor bigint not null check (amount_minor >= 0),
  currency char(3) not null default 'INR',
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint pricing_rules_valid_window check (valid_until is null or valid_until > valid_from)
);
create index pricing_rules_lookup_idx on public.pricing_rules (variant_id, service_type, valid_from desc) where is_active;
create index phone_models_brand_idx on public.phone_models (brand_id, is_active);
create index phone_variants_model_idx on public.phone_variants (model_id, is_active);

create function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger phone_brands_updated_at before update on public.phone_brands for each row execute function public.set_updated_at();
create trigger phone_models_updated_at before update on public.phone_models for each row execute function public.set_updated_at();
create trigger phone_variants_updated_at before update on public.phone_variants for each row execute function public.set_updated_at();

alter table public.phone_brands enable row level security;
alter table public.phone_models enable row level security;
alter table public.phone_variants enable row level security;
alter table public.pricing_rules enable row level security;

create policy "Active brands are publicly readable" on public.phone_brands for select using (is_active);
create policy "Active models are publicly readable" on public.phone_models for select using (is_active);
create policy "Active variants are publicly readable" on public.phone_variants for select using (is_active);
-- Pricing is server-only; no anon/authenticated read policy is intentionally provided.


-- ===== Original migration: 202611070002_service_centres.sql =====

create table if not exists public.service_centres (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  address text not null check (length(trim(address)) > 0),
  city text not null check (length(trim(city)) > 0),
  state text not null check (length(trim(state)) > 0),
  postal_code text,
  phone text,
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null))
);

create index if not exists service_centres_active_city_idx
  on public.service_centres (city, name) where is_active = true;

alter table public.service_centres enable row level security;

-- Public reads go through the server API, which selects active fields only.
-- Mutations remain restricted to trusted server-side/admin access.
revoke all on public.service_centres from anon, authenticated;
grant select, insert, update, delete on public.service_centres to service_role;


-- ===== Original migration: 202611070003_business_backend.sql =====

-- Additive business-data foundation. Existing phone catalogue records are retained.
alter table public.phone_brands add column if not exists brand_code char(2);
alter table public.phone_brands add column if not exists status smallint not null default 1 check (status in (0,1));
alter table public.phone_brands add column if not exists product_category text not null default 'Smartphones';
alter table public.phone_models add column if not exists model_code char(3);
alter table public.phone_models add column if not exists device_type text not null default 'smartphone' check (device_type in ('smartphone','feature_phone','tablet','other'));
alter table public.phone_models drop constraint if exists phone_models_device_type_check;
alter table public.phone_models add constraint phone_models_device_type_check check (device_type in ('smartphone','feature_phone','tablet','laptop','other'));
alter table public.phone_models add column if not exists specifications_json jsonb not null default '{}'::jsonb;
alter table public.phone_models add column if not exists verification_status text not null default 'needs_review' check (verification_status in ('draft','needs_review','verified','rejected'));
alter table public.phone_models add column if not exists status smallint not null default 1 check (status in (0,1));
alter table public.phone_models add column if not exists source_reference text;
alter table public.phone_models add column if not exists notes text;
alter table public.phone_variants add column if not exists variant_code char(2);
alter table public.phone_variants add column if not exists device_code char(7);
alter table public.phone_variants add column if not exists ram_gb numeric(5,2);
alter table public.phone_variants add column if not exists region text;
alter table public.phone_variants add column if not exists status smallint not null default 1 check (status in (0,1));
alter table public.phone_variants add column if not exists repair_enabled boolean not null default false;
alter table public.phone_variants add column if not exists buyback_enabled boolean not null default false;
alter table public.phone_variants add column if not exists resale_enabled boolean not null default false;
alter table public.phone_variants add column if not exists notes text;
create unique index if not exists phone_brands_code_unique on public.phone_brands(brand_code) where brand_code is not null;
create unique index if not exists phone_models_brand_code_unique on public.phone_models(brand_id, model_code) where model_code is not null;
create unique index if not exists phone_variants_device_code_unique on public.phone_variants(device_code) where device_code is not null;
create unique index if not exists phone_variants_model_variant_code_unique on public.phone_variants(model_id, variant_code) where variant_code is not null;
create unique index if not exists phone_brands_brand_code_upsert_key on public.phone_brands(brand_code);
create unique index if not exists phone_models_code_upsert_key on public.phone_models(brand_id, model_code);
create unique index if not exists phone_variants_code_upsert_key on public.phone_variants(device_code);
alter table public.phone_brands add constraint phone_brands_code_format check (brand_code is null or brand_code ~ '^[0-9]{2}$');
alter table public.phone_models add constraint phone_models_code_format check (model_code is null or model_code ~ '^[0-9]{3}$');
alter table public.phone_variants add constraint phone_variants_code_format check (variant_code is null or variant_code ~ '^[0-9]{2}$');
alter table public.phone_variants add constraint phone_variants_device_code_format check (device_code is null or device_code ~ '^[0-9]{7}$');
alter table public.phone_variants add constraint phone_variants_ram_positive check (ram_gb is null or ram_gb > 0);

create table if not exists public.repair_issues (
  id uuid primary key default gen_random_uuid(), issue_code text not null unique,
  issue_name text not null, issue_category text, description text,
  status smallint not null default 1 check(status in (0,1)), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.service_providers (
  id uuid primary key default gen_random_uuid(), provider_code text not null unique,
  business_name text not null, provider_type text, contact_person text, phone_e164 text, email text,
  city text, area text, full_address text, services_offered text, working_hours text,
  status smallint not null default 1 check(status in (0,1)), notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.repair_price_rules (
  id uuid primary key default gen_random_uuid(), rule_key text unique, device_code char(7) not null references public.phone_variants(device_code) on update cascade on delete restrict,
  issue_code text not null references public.repair_issues(issue_code) on update cascade on delete restrict,
  part_type text, part_grade text, part_cost_inr numeric(12,2), labour_cost_inr numeric(12,2), logistics_cost_inr numeric(12,2), margin_inr numeric(12,2), customer_price_inr numeric(12,2) not null check(customer_price_inr >= 0),
  warranty_days integer, city text, provider_code text references public.service_providers(provider_code) on update cascade on delete restrict,
  valid_from date, valid_to date, verified boolean not null default false, status smallint not null default 1 check(status in (0,1)), notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index if not exists repair_prices_public_lookup on public.repair_price_rules(device_code, issue_code, city, valid_from desc) where verified and status=1;

create table if not exists public.condition_grades (
  id uuid primary key default gen_random_uuid(), grade_code text not null unique, grade_name text not null, criteria text, status smallint not null default 1 check(status in (0,1)), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.buyback_rules (
  id uuid primary key default gen_random_uuid(), rule_key text unique, device_code char(7) not null references public.phone_variants(device_code) on update cascade on delete restrict,
  condition_grade text not null references public.condition_grades(grade_code) on update cascade on delete restrict,
  screen_condition text, body_condition text, battery_health_min_pct numeric(5,2), battery_health_max_pct numeric(5,2), functional_status text,
  base_value_inr numeric(12,2), deduction_inr numeric(12,2), estimated_offer_inr numeric(12,2) not null check(estimated_offer_inr >= 0),
  city text, valid_from date, valid_to date, verified boolean not null default false, status smallint not null default 1 check(status in (0,1)), notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(battery_health_min_pct is null or battery_health_min_pct between 0 and 100), check(battery_health_max_pct is null or battery_health_max_pct between 0 and 100),
  check(battery_health_min_pct is null or battery_health_max_pct is null or battery_health_max_pct >= battery_health_min_pct), check(valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index if not exists buyback_rules_public_lookup on public.buyback_rules(device_code, condition_grade, city, valid_from desc) where verified and status=1;

create table if not exists public.resale_inventory (
  id uuid primary key default gen_random_uuid(), inventory_sku text not null unique,
  device_code char(7) not null references public.phone_variants(device_code) on update cascade on delete restrict,
  condition_grade text not null references public.condition_grades(grade_code) on update cascade on delete restrict,
  battery_health_pct numeric(5,2), stock_quantity integer not null default 0 check(stock_quantity >= 0),
  purchase_cost_inr numeric(12,2), refurbishment_cost_inr numeric(12,2), selling_price_inr numeric(12,2) not null check(selling_price_inr >= 0),
  warranty_days integer, city text, listing_status text not null default 'draft' check(listing_status in ('draft','available','reserved','sold','withdrawn')),
  date_added date, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(battery_health_pct is null or battery_health_pct between 0 and 100)
);
create index if not exists resale_inventory_available_lookup on public.resale_inventory(device_code, city) where listing_status='available' and stock_quantity > 0;

create table if not exists public.accessories (
  id uuid primary key default gen_random_uuid(), accessory_code text not null, compatibility_key text not null, accessory_category text, brand text, accessory_name text not null,
  compatible_device_code char(7) references public.phone_variants(device_code) on update cascade on delete restrict, compatible_model text,
  cost_inr numeric(12,2), selling_price_inr numeric(12,2), stock_quantity integer not null default 0 check(stock_quantity >= 0), warranty_days integer,
  status smallint not null default 1 check(status in (0,1)), notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(accessory_code, compatibility_key)
);

create table if not exists public.phone_images (
  id uuid primary key default gen_random_uuid(), device_code char(7) references public.phone_variants(device_code) on update cascade on delete cascade,
  model_id uuid references public.phone_models(id) on delete cascade, variant_id uuid references public.phone_variants(id) on delete cascade,
  image_url text not null, storage_path text, image_type text not null check(image_type in ('front','back','side','gallery','colour_variant')),
  colour text, alt_text text not null, source_name text, source_url text, usage_permission text not null,
  approved_by uuid references auth.users(id), approved_at timestamptz,
  is_primary boolean not null default false, sort_order integer not null default 0, status smallint not null default 1 check(status in (0,1)), created_at timestamptz not null default now(),
  check(model_id is not null or variant_id is not null or device_code is not null)
);
create index if not exists phone_images_device_idx on public.phone_images(device_code, sort_order) where status=1;

create table if not exists public.staff_roles (
  user_id uuid primary key references auth.users(id) on delete cascade, role text not null check(role in ('admin','catalogue_manager','support_agent','inspector')), created_at timestamptz not null default now()
);
create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(), workbook text not null, uploaded_by uuid references auth.users(id) on delete set null,
  file_name text not null, file_sha256 text not null, status text not null check(status in ('preview','committed','failed','cancelled')),
  total_rows integer not null default 0, valid_rows integer not null default 0, invalid_rows integer not null default 0, duplicate_rows integer not null default 0, imported_rows integer not null default 0,
  report jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), committed_at timestamptz,
  unique(workbook,file_sha256)
);
create table if not exists public.import_errors (
  id bigint generated always as identity primary key, batch_id uuid not null references public.import_batches(id) on delete cascade,
  sheet_name text not null, row_number integer not null, severity text not null check(severity in ('error','warning','duplicate')),
  field_name text, message text not null, row_data jsonb not null default '{}'::jsonb
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(), full_name text not null, mobile text not null, email text, pin_code text,
  address text, street text, landmark text, city text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(mobile)
);
create table if not exists public.customer_reviews (
  id uuid primary key default gen_random_uuid(), customer_id uuid references public.customers(id) on delete set null,
  author_display text not null, review_text text not null check(length(trim(review_text)) between 12 and 1200), rating smallint not null check(rating between 1 and 5),
  journey text check(journey is null or journey in ('buy','sell','repair')), verified_customer boolean not null default false,
  status text not null default 'pending' check(status in ('pending','published','rejected')), published_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists customer_reviews_public_idx on public.customer_reviews(published_at desc) where status='published' and verified_customer;
create table if not exists public.questionnaire_submissions (
  id uuid primary key default gen_random_uuid(), reference text not null unique, customer_id uuid not null references public.customers(id) on delete restrict,
  journey text not null check(journey in ('buy','sell','repair')), device_code char(7) references public.phone_variants(device_code) on update cascade on delete set null,
  original_answers jsonb not null, normalized_answers jsonb not null default '{}'::jsonb,
  status text not null default 'submitted' check(status in ('submitted','under_review','needs_quote','quoted','booked','closed','cancelled')),
  idempotency_key text unique, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists submissions_customer_time on public.questionnaire_submissions(customer_id, created_at desc);
create table if not exists public.uploaded_files (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null references public.questionnaire_submissions(id) on delete cascade,
  storage_path text not null unique, mime_type text not null, byte_size bigint not null check(byte_size between 1 and 10485760), created_at timestamptz not null default now()
);
create table if not exists public.activity_logs (
  id bigint generated always as identity primary key, actor_id uuid references auth.users(id) on delete set null,
  entity_type text not null, entity_id text not null, action text not null, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.buy_enquiries (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null unique references public.questionnaire_submissions(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb, selected_inventory_id uuid references public.resale_inventory(id) on delete set null
);
create table if not exists public.buy_orders (
  id uuid primary key default gen_random_uuid(), reference text not null unique, customer_id uuid not null references public.customers(id), status text not null default 'pending' check(status in ('pending','confirmed','cancelled','fulfilled')),
  total_inr numeric(12,2) not null check(total_inr >= 0), idempotency_key text unique, created_at timestamptz not null default now()
);
create table if not exists public.buy_order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.buy_orders(id) on delete cascade,
  inventory_id uuid not null references public.resale_inventory(id), quantity integer not null check(quantity > 0), unit_price_inr numeric(12,2) not null check(unit_price_inr >= 0)
);
create table if not exists public.sell_requests (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null unique references public.questionnaire_submissions(id) on delete cascade,
  customer_reported_condition jsonb not null, staff_inspection jsonb, indicative_offer_inr numeric(12,2), final_offer_inr numeric(12,2), final_offer_approved_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists public.buyback_inspections (
  id uuid primary key default gen_random_uuid(), sell_request_id uuid not null references public.sell_requests(id) on delete cascade,
  inspector_id uuid not null references auth.users(id), screen_condition text, body_condition text, battery_condition text, functional_tests jsonb not null default '{}'::jsonb,
  final_grade text references public.condition_grades(grade_code), notes text, grade_change_reason text, inspected_at timestamptz not null default now()
);
create table if not exists public.buyback_quotes (
  id uuid primary key default gen_random_uuid(), sell_request_id uuid not null references public.sell_requests(id) on delete cascade,
  rule_id uuid references public.buyback_rules(id), amount_inr numeric(12,2) not null check(amount_inr>=0), quote_type text not null check(quote_type in ('indicative','final')),
  status text not null default 'pending_review' check(status in ('pending_review','issued','accepted','declined','expired')),
  approved_by uuid references auth.users(id), notes text, created_at timestamptz not null default now()
);
alter table public.sell_requests add column if not exists staff_assessment jsonb;
create table if not exists public.repair_requests (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null unique references public.questionnaire_submissions(id) on delete cascade,
  issue_codes text[] not null default '{}', diagnostics jsonb not null default '{}'::jsonb, quote_required boolean not null default true
);
create table if not exists public.repair_bookings (
  id uuid primary key default gen_random_uuid(), repair_request_id uuid not null references public.repair_requests(id) on delete cascade,
  provider_code text references public.service_providers(provider_code), method text not null, appointment_at timestamptz, status text not null default 'requested' check(status in ('requested','confirmed','completed','cancelled')),
  created_at timestamptz not null default now()
);
create table if not exists public.repair_quotes (
  id uuid primary key default gen_random_uuid(), repair_request_id uuid not null references public.repair_requests(id) on delete cascade,
  rule_id uuid references public.repair_price_rules(id), amount_inr numeric(12,2), status text not null default 'manual_quote' check(status in ('fixed_verified','manual_quote','accepted','declined')),
  issued_by uuid references auth.users(id), created_at timestamptz not null default now()
);

create or replace function public.create_questionnaire_submission(
  p_journey text, p_customer jsonb, p_answers jsonb, p_normalized jsonb,
  p_device_code text default null, p_idempotency_key text default null
) returns table(submission_id uuid, reference text, duplicate boolean)
language plpgsql security definer set search_path=public as $$
declare v_customer_id uuid; v_submission_id uuid; v_reference text; v_phone text; v_repair_id uuid;
begin
  if p_journey not in ('buy','sell','repair') then raise exception 'Unsupported journey'; end if;
  v_phone := regexp_replace(coalesce(p_customer->>'mobile',''), '\\D', '', 'g');
  if v_phone !~ '^[0-9]{10}$' then raise exception 'A valid 10 digit mobile number is required'; end if;
  if coalesce(length(trim(p_customer->>'fullName')),0) < 2 then raise exception 'Customer name is required'; end if;
  if coalesce((p_customer->>'pinCode'), '') !~ '^[0-9]{6}$' then raise exception 'A valid 6 digit PIN code is required'; end if;
  if p_idempotency_key is not null then
    select s.id,s.reference into v_submission_id,v_reference from public.questionnaire_submissions s where s.idempotency_key=p_idempotency_key;
    if v_submission_id is not null then return query select v_submission_id,v_reference,true; return; end if;
  end if;
  insert into public.customers(full_name,mobile,email,pin_code,address,street,landmark,city)
  values(trim(p_customer->>'fullName'),v_phone,nullif(trim(p_customer->>'email'),''),p_customer->>'pinCode',nullif(p_customer->>'address',''),nullif(p_customer->>'street',''),nullif(p_customer->>'landmark',''),nullif(p_customer->>'city',''))
  on conflict(mobile) do update set full_name=excluded.full_name,email=coalesce(excluded.email,customers.email),pin_code=coalesce(excluded.pin_code,customers.pin_code),address=coalesce(excluded.address,customers.address),street=coalesce(excluded.street,customers.street),landmark=coalesce(excluded.landmark,customers.landmark),city=coalesce(excluded.city,customers.city),updated_at=now()
  returning id into v_customer_id;
  v_reference := 'WP-' || upper(p_journey) || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.questionnaire_submissions(customer_id,journey,reference,device_code,original_answers,normalized_answers,idempotency_key)
  values(v_customer_id,p_journey,v_reference,nullif(p_device_code,''),coalesce(p_answers,'{}'::jsonb),coalesce(p_normalized,'{}'::jsonb),p_idempotency_key)
  returning id into v_submission_id;
  if p_journey='buy' then
    insert into public.buy_enquiries(submission_id,preferences) values(v_submission_id,coalesce(p_normalized->'preferences','{}'::jsonb));
  elsif p_journey='sell' then
    insert into public.sell_requests(submission_id,customer_reported_condition) values(v_submission_id,coalesce(p_normalized->'reportedCondition','{}'::jsonb));
  else
    insert into public.repair_requests(submission_id,issue_codes,diagnostics,quote_required)
    values(v_submission_id,array(select jsonb_array_elements_text(coalesce(p_normalized->'issueCodes','[]'::jsonb))),coalesce(p_normalized->'diagnostics','{}'::jsonb),true);
    if coalesce(p_normalized->'servicePreference'->>'label','') <> '' then
      select id into v_repair_id from public.repair_requests where submission_id=v_submission_id;
      insert into public.repair_bookings(repair_request_id,method,status) values(v_repair_id,p_normalized->'servicePreference'->>'label','requested');
    end if;
  end if;
  return query select v_submission_id,v_reference,false;
end; $$;
revoke all on function public.create_questionnaire_submission(text,jsonb,jsonb,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.create_questionnaire_submission(text,jsonb,jsonb,jsonb,text,text) to service_role;

create or replace function public.create_pending_buy_order(p_customer jsonb,p_items jsonb,p_idempotency_key text)
returns table(order_id uuid,reference text,duplicate boolean,total_inr numeric)
language plpgsql security definer set search_path=public as $$
declare v_customer_id uuid;v_order_id uuid;v_reference text;v_phone text;v_total numeric(12,2):=0;v_line record;v_price numeric(12,2);v_stock integer;v_lines jsonb:='[]'::jsonb;
begin
  v_phone:=regexp_replace(coalesce(p_customer->>'mobile',''),'\\D','','g');
  if v_phone !~ '^[0-9]{10}$' or coalesce(length(trim(p_customer->>'fullName')),0)<2 then raise exception 'A valid customer name and mobile number are required';end if;
  if coalesce(p_customer->>'pinCode','') !~ '^[0-9]{6}$' then raise exception 'A valid PIN code is required';end if;
  if p_idempotency_key is null or length(p_idempotency_key)>160 then raise exception 'An idempotency key is required';end if;
  select o.id,o.reference,o.total_inr into v_order_id,v_reference,v_total from public.buy_orders o where o.idempotency_key=p_idempotency_key;
  if v_order_id is not null then return query select v_order_id,v_reference,true,v_total;return;end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>10 then raise exception 'Provide between one and ten inventory items';end if;
  insert into public.customers(full_name,mobile,email,pin_code,address,street,landmark,city)
  values(trim(p_customer->>'fullName'),v_phone,nullif(trim(p_customer->>'email'),''),p_customer->>'pinCode',nullif(p_customer->>'address',''),nullif(p_customer->>'street',''),nullif(p_customer->>'landmark',''),nullif(p_customer->>'city',''))
  on conflict(mobile) do update set full_name=excluded.full_name,email=coalesce(excluded.email,customers.email),pin_code=coalesce(excluded.pin_code,customers.pin_code),address=coalesce(excluded.address,customers.address),updated_at=now() returning id into v_customer_id;
  for v_line in select * from jsonb_to_recordset(p_items) as x(inventory_id uuid,quantity integer) loop
    if v_line.quantity is null or v_line.quantity<1 then raise exception 'Order quantity must be positive';end if;
    select selling_price_inr,stock_quantity into v_price,v_stock from public.resale_inventory where id=v_line.inventory_id and listing_status='available' for update;
    if v_price is null or v_stock<v_line.quantity then raise exception 'Requested stock is no longer available';end if;
    update public.resale_inventory set stock_quantity=stock_quantity-v_line.quantity,listing_status=case when stock_quantity-v_line.quantity=0 then 'sold' else 'available' end,updated_at=now() where id=v_line.inventory_id;
    v_total:=v_total+(v_price*v_line.quantity);
    v_lines:=v_lines||jsonb_build_array(jsonb_build_object('inventory_id',v_line.inventory_id,'quantity',v_line.quantity,'unit_price_inr',v_price));
  end loop;
  v_reference:='WP-BUY-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.buy_orders(reference,customer_id,status,total_inr,idempotency_key) values(v_reference,v_customer_id,'pending',v_total,p_idempotency_key) returning id into v_order_id;
  insert into public.buy_order_items(order_id,inventory_id,quantity,unit_price_inr) select v_order_id,x.inventory_id,x.quantity,x.unit_price_inr from jsonb_to_recordset(v_lines) as x(inventory_id uuid,quantity integer,unit_price_inr numeric);
  return query select v_order_id,v_reference,false,v_total;
end;$$;
revoke all on function public.create_pending_buy_order(jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.create_pending_buy_order(jsonb,jsonb,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('customer-submissions','customer-submissions',false,10485760,array['image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime'])
on conflict(id) do nothing;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-images','product-images',false,8388608,array['image/jpeg','image/png','image/webp','image/heic'])
on conflict(id) do nothing;

-- Roles are checked server-side; customer submissions and private business records are never public table reads.
do $$ declare t text; begin
  foreach t in array array['repair_issues','service_providers','repair_price_rules','condition_grades','buyback_rules','resale_inventory','accessories','phone_images','staff_roles','import_batches','import_errors','customers','customer_reviews','questionnaire_submissions','uploaded_files','activity_logs','buy_enquiries','buy_orders','buy_order_items','sell_requests','buyback_inspections','buyback_quotes','repair_requests','repair_bookings','repair_quotes'] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

create policy "Active repair issues are readable" on public.repair_issues for select using(status=1);
create policy "Available public resale inventory is readable" on public.resale_inventory for select using(listing_status='available' and stock_quantity>0);
create policy "Active licensed device images are readable" on public.phone_images for select using(status=1 and usage_permission in ('owned','licensed','manufacturer-approved'));
create policy "Verified active repair pricing is readable" on public.repair_price_rules for select using(verified and status=1 and (valid_from is null or valid_from<=current_date) and (valid_to is null or valid_to>=current_date));
create policy "Verified active buyback rules are readable" on public.buyback_rules for select using(verified and status=1 and (valid_from is null or valid_from<=current_date) and (valid_to is null or valid_to>=current_date));
create policy "Published verified reviews are readable" on public.customer_reviews for select using(status='published' and verified_customer);

create function public.has_staff_role(allowed text[]) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.staff_roles where user_id=auth.uid() and role=any(allowed));
$$;
create policy "Staff can read roles" on public.staff_roles for select using(user_id=auth.uid() or public.has_staff_role(array['admin']));
create policy "Admins manage roles" on public.staff_roles for all using(public.has_staff_role(array['admin'])) with check(public.has_staff_role(array['admin']));

grant select on public.repair_issues, public.resale_inventory, public.phone_images, public.repair_price_rules, public.buyback_rules, public.customer_reviews to anon, authenticated;
grant all on public.repair_issues, public.service_providers, public.repair_price_rules, public.condition_grades, public.buyback_rules, public.resale_inventory, public.accessories, public.phone_images, public.import_batches, public.import_errors, public.customers, public.customer_reviews, public.questionnaire_submissions, public.uploaded_files, public.activity_logs, public.buy_enquiries, public.buy_orders, public.buy_order_items, public.sell_requests, public.buyback_inspections, public.buyback_quotes, public.repair_requests, public.repair_bookings, public.repair_quotes to service_role;
grant select on public.staff_roles to authenticated;


-- ===== 02-operations.sql =====
-- REPHON 24X7 Supabase SQL Editor bundle
-- Fresh project only: run these bundles in numeric order.
-- Do not run these on a project where any original migrations have already been applied.

-- ===== Original migration: 202611080001_variant_ram_identity.sql =====

-- A device variant is identified by model, RAM, storage, and colour.
-- Older schema versions omitted RAM, which rejected valid configurations such
-- as 8 GB / 256 GB and 12 GB / 256 GB for the same model and colour.
alter table public.phone_variants
  drop constraint if exists phone_variants_model_id_storage_gb_color_key;

create unique index if not exists phone_variants_model_ram_storage_color_key
  on public.phone_variants (model_id, (coalesce(ram_gb, 0)), storage_gb, color);


-- ===== Original migration: 202611080004_phone_brand_notes.sql =====

-- Preserve the optional notes column from DEVICE_MASTER.BRAND_REGISTRY.
alter table public.phone_brands add column if not exists notes text;


-- ===== Original migration: 202611080005_phase3_operations.sql =====

-- Phase 3 operational foundation. Additive to the existing catalogue and
-- questionnaire tables so current customer journeys keep their data.

alter table public.staff_roles drop constraint if exists staff_roles_role_check;
alter table public.staff_roles add constraint staff_roles_role_check check(role in ('admin','super_admin','sales_admin','repair_admin','catalogue_manager','inventory_manager','location_manager','support_agent','inspector'));

-- Six-digit public request codes are random references, never auth credentials.
-- The ledger intentionally has no cascading delete: retired codes stay reserved.
create table if not exists public.request_code_reservations (
  request_code char(6) primary key check (request_code ~ '^[0-9]{6}$'),
  reserved_at timestamptz not null default now()
);

create or replace function public.reserve_request_code()
returns char(6) language plpgsql security definer set search_path=public as $$
declare
  v_code char(6);
  v_value bigint;
  v_attempt integer;
  v_bytes bytea;
begin
  for v_attempt in 1..100 loop
    v_bytes:=decode(substr(gen_random_uuid()::text,1,8),'hex');
    v_value := (
      get_byte(v_bytes,0)::bigint * 16777216 +
      get_byte(v_bytes,1)::bigint * 65536 +
      get_byte(v_bytes,2)::bigint * 256 +
      get_byte(v_bytes,3)::bigint
    ) % 1000000;
    v_code := lpad(v_value::text,6,'0')::char(6);
    insert into public.request_code_reservations(request_code)
      values (v_code) on conflict do nothing;
    if found then return v_code; end if;
  end loop;
  raise exception 'Unable to allocate a unique request code';
end;
$$;
revoke all on function public.reserve_request_code() from public, anon, authenticated;
grant execute on function public.reserve_request_code() to service_role;

create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  request_code char(6) not null unique references public.request_code_reservations(request_code) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  request_type text not null check (request_type in ('buy','sell','repair','doorstep','callback')),
  request_source text not null default 'website' check (request_source in ('website','whatsapp','admin','callback','other')),
  questionnaire_submission_id uuid unique references public.questionnaire_submissions(id) on delete set null,
  device_code char(7) references public.phone_variants(device_code) on update cascade on delete set null,
  status text not null default 'submitted' check (status in ('initiated','otp_verified','submitted','under_review','contacted','quotation_sent','awaiting_customer','confirmed','assigned','in_progress','completed','cancelled','rejected')),
  request_details jsonb not null default '{}'::jsonb,
  idempotency_key text unique,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_requests_created_idx on public.service_requests(created_at desc);
create index if not exists service_requests_customer_idx on public.service_requests(customer_id,created_at desc);
create index if not exists service_requests_work_queue_idx on public.service_requests(request_type,status,created_at desc);
create unique index if not exists service_requests_whatsapp_conversation_unique
  on public.service_requests((request_details->>'conversationId'))
  where request_source='whatsapp' and request_type='callback' and request_details ? 'conversationId';

create table if not exists public.request_status_history (
  id bigint generated always as identity primary key,
  service_request_id uuid not null references public.service_requests(id) on delete restrict,
  previous_status text,
  new_status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists request_status_history_request_idx on public.request_status_history(service_request_id,created_at);

create table if not exists public.request_assignments (
  id uuid primary key default gen_random_uuid(),
  service_request_id uuid not null references public.service_requests(id) on delete restrict,
  staff_user_id uuid references auth.users(id) on delete set null,
  provider_code text references public.service_providers(provider_code) on update cascade on delete restrict,
  assigned_by uuid references auth.users(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (staff_user_id is not null or provider_code is not null)
);
create unique index if not exists request_assignments_one_active_staff
  on public.request_assignments(service_request_id,staff_user_id) where active and staff_user_id is not null;
create unique index if not exists request_assignments_one_active_provider
  on public.request_assignments(service_request_id,provider_code) where active and provider_code is not null;

create table if not exists public.request_notes (
  id uuid primary key default gen_random_uuid(),
  service_request_id uuid not null references public.service_requests(id) on delete restrict,
  author_id uuid references auth.users(id) on delete set null,
  note text not null check(length(trim(note)) between 1 and 5000),
  is_internal boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists request_notes_request_idx on public.request_notes(service_request_id,created_at desc);
create or replace function public.admin_update_service_request(p_request_id uuid,p_status text,p_staff_user_id uuid,p_note text default null)
returns table(id uuid,request_code char(6),status text,updated_at timestamptz)
language plpgsql security definer set search_path=public as $$
declare v_previous text;
begin
  if p_status not in ('initiated','otp_verified','submitted','under_review','contacted','quotation_sent','awaiting_customer','confirmed','assigned','in_progress','completed','cancelled','rejected') then
    raise exception 'Invalid request status';
  end if;
  if p_note is not null and length(trim(p_note))>5000 then raise exception 'Note is too long'; end if;
  select sr.status into v_previous from public.service_requests sr where sr.id=p_request_id for update;
  if not found then raise exception 'Request not found'; end if;
  return query update public.service_requests sr set status=p_status,updated_by=p_staff_user_id
    where sr.id=p_request_id returning sr.id,sr.request_code,sr.status,sr.updated_at;
  if p_note is not null and length(trim(p_note))>0 then
    insert into public.request_notes(service_request_id,author_id,note,is_internal) values(p_request_id,p_staff_user_id,trim(p_note),true);
  end if;
  insert into public.activity_logs(actor_id,entity_type,entity_id,action,details)
  values(p_staff_user_id,'service_request',p_request_id,'request_updated',jsonb_build_object('previousStatus',v_previous,'newStatus',p_status,'noteAdded',p_note is not null and length(trim(p_note))>0));
end;
$$;
revoke all on function public.admin_update_service_request(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.admin_update_service_request(uuid,text,uuid,text) to service_role;

create or replace function public.log_service_request_change()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then
    insert into public.request_status_history(service_request_id,new_status)
      values(new.id,new.status);
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into public.request_status_history(service_request_id,previous_status,new_status,changed_by)
      values(new.id,old.status,new.status,new.updated_by);
    if new.questionnaire_submission_id is not null then
      update public.questionnaire_submissions
      set status=case
        when new.status in ('initiated','otp_verified','submitted') then 'submitted'
        when new.status in ('under_review','contacted','assigned','in_progress') then 'under_review'
        when new.status in ('quotation_sent','awaiting_customer') then 'quoted'
        when new.status='confirmed' then 'booked'
        when new.status in ('completed','rejected') then 'closed'
        when new.status='cancelled' then 'cancelled'
        else status end,
        updated_at=now()
      where id=new.questionnaire_submission_id;
    end if;
  end if;
  new.updated_at=now();
  return new;
end;
$$;
drop trigger if exists service_requests_change_log on public.service_requests;
create trigger service_requests_change_log after insert or update on public.service_requests
  for each row execute function public.log_service_request_change();

-- Link existing Buy/Sell/Repair submissions to the shared request table and
-- automatically link future website submissions. Legacy reference values stay intact.
do $$
declare r record; v_code char(6); v_request_id uuid;
begin
  for r in select * from public.questionnaire_submissions q
    where not exists (select 1 from public.service_requests s where s.questionnaire_submission_id=q.id)
    order by q.created_at,q.id
  loop
    v_code:=public.reserve_request_code();
    insert into public.service_requests(request_code,customer_id,request_type,request_source,questionnaire_submission_id,device_code,status,request_details)
    values(v_code,r.customer_id,r.journey,'website',r.id,r.device_code,
      case r.status when 'under_review' then 'under_review' when 'needs_quote' then 'under_review' when 'quoted' then 'quotation_sent' when 'booked' then 'confirmed' when 'closed' then 'completed' when 'cancelled' then 'cancelled' else 'submitted' end,
      coalesce(r.normalized_answers,'{}'::jsonb)) returning id into v_request_id;
  end loop;
end;
$$;

create or replace function public.create_service_request_for_submission()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_code char(6);
begin
  v_code:=public.reserve_request_code();
  insert into public.service_requests(request_code,customer_id,request_type,request_source,questionnaire_submission_id,device_code,request_details)
  values(v_code,new.customer_id,new.journey,'website',new.id,new.device_code,coalesce(new.normalized_answers,'{}'::jsonb));
  return new;
end;
$$;
drop trigger if exists questionnaire_submission_create_service_request on public.questionnaire_submissions;
create trigger questionnaire_submission_create_service_request after insert on public.questionnaire_submissions
  for each row execute function public.create_service_request_for_submission();

create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  label text,
  address text not null,
  area text,
  city text not null,
  state text,
  pin_code text,
  landmark text,
  latitude double precision check(latitude is null or latitude between -90 and 90),
  longitude double precision check(longitude is null or longitude between -180 and 180),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check((latitude is null)=(longitude is null))
);
create index if not exists customer_addresses_customer_idx on public.customer_addresses(customer_id);

create table if not exists public.customer_consents (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  purpose text not null check(purpose in ('service_updates','marketing','location','privacy_policy')),
  granted boolean not null,
  policy_version text,
  source text not null default 'website',
  captured_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.customers add column if not exists phone_verified_at timestamptz;
alter table public.customers add column if not exists auth_user_id uuid unique references auth.users(id) on delete set null;
alter table public.customers add column if not exists last_login_at timestamptz;
alter table public.customers add column if not exists account_status text not null default 'active' check(account_status in ('active','blocked','deleted'));

-- Supabase Auth owns OTP generation/storage. This table stores only keyed
-- rate-limit fingerprints, never phone numbers or OTP values.
create table if not exists public.customer_otp_send_events (
  id bigint generated always as identity primary key,
  phone_hash text not null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists customer_otp_send_phone_time_idx on public.customer_otp_send_events(phone_hash,created_at desc);
create index if not exists customer_otp_send_ip_time_idx on public.customer_otp_send_events(ip_hash,created_at desc);
create or replace function public.reserve_customer_otp_send(p_phone_hash text,p_ip_hash text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_now timestamptz:=now();
begin
  if length(p_phone_hash)<>64 or length(p_ip_hash)<>64 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_phone_hash,0));
  if exists(select 1 from public.customer_otp_send_events e where e.phone_hash=p_phone_hash and e.created_at>v_now-interval '60 seconds') then return false; end if;
  if (select count(*) from public.customer_otp_send_events e where e.phone_hash=p_phone_hash and e.created_at>v_now-interval '1 hour')>=5 then return false; end if;
  if (select count(*) from public.customer_otp_send_events e where e.ip_hash=p_ip_hash and e.created_at>v_now-interval '1 hour')>=20 then return false; end if;
  insert into public.customer_otp_send_events(phone_hash,ip_hash,created_at) values(p_phone_hash,p_ip_hash,v_now);
  delete from public.customer_otp_send_events where created_at<v_now-interval '2 days';
  return true;
end;
$$;
revoke all on function public.reserve_customer_otp_send(text,text) from public,anon,authenticated;
grant execute on function public.reserve_customer_otp_send(text,text) to service_role;

create table if not exists public.doorstep_bookings (
  id uuid primary key default gen_random_uuid(),
  service_request_id uuid not null unique references public.service_requests(id) on delete restrict,
  service_type text not null,
  address text not null,
  area text,
  city text not null,
  pin_code text,
  landmark text,
  latitude double precision check(latitude is null or latitude between -90 and 90),
  longitude double precision check(longitude is null or longitude between -180 and 180),
  preferred_date date not null,
  preferred_time_slot text not null,
  additional_details text,
  provider_code text references public.service_providers(provider_code) on update cascade on delete restrict,
  booking_status text not null default 'requested' check(booking_status in ('requested','awaiting_confirmation','confirmed','assigned','in_progress','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check((latitude is null)=(longitude is null))
);

-- Extend existing service-centre/provider records rather than maintaining a
-- second source of location truth.
alter table public.service_centres add column if not exists area text;
alter table public.service_centres add column if not exists whatsapp_phone text;
alter table public.service_centres add column if not exists opening_hours jsonb not null default '{}'::jsonb;
alter table public.service_centres add column if not exists services text[] not null default '{}';
alter table public.service_centres add column if not exists photo_url text;
alter table public.service_centres add column if not exists is_demo boolean not null default false;
alter table public.service_providers add column if not exists latitude double precision check(latitude is null or latitude between -90 and 90);
alter table public.service_providers add column if not exists longitude double precision check(longitude is null or longitude between -180 and 180);
alter table public.service_providers add column if not exists is_demo boolean not null default false;
alter table public.service_providers add column if not exists brands_supported text[] not null default '{}';
alter table public.service_providers add column if not exists opening_hours jsonb not null default '{}'::jsonb;
create table if not exists public.provider_brand_coverage (
  provider_code text not null references public.service_providers(provider_code) on update cascade on delete cascade,
  brand_code char(2) not null references public.phone_brands(brand_code) on update cascade on delete restrict,
  created_at timestamptz not null default now(),
  primary key(provider_code,brand_code)
);

create table if not exists public.repair_components (
  component_code text primary key,
  component_name text not null,
  related_issue_code text references public.repair_issues(issue_code) on update cascade on delete set null,
  pricing_basis text,
  notes text,
  status smallint not null default 1 check(status in (0,1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.repair_component_price_rules (
  id uuid primary key default gen_random_uuid(),
  rule_key text unique,
  device_code char(7) not null references public.phone_variants(device_code) on update cascade on delete restrict,
  component_code text not null references public.repair_components(component_code) on update cascade on delete restrict,
  part_number_or_description text,
  part_grade text,
  part_cost_inr numeric(12,2),
  labour_cost_inr numeric(12,2),
  logistics_cost_inr numeric(12,2),
  margin_inr numeric(12,2),
  customer_price_inr numeric(12,2),
  warranty_days integer,
  city text,
  provider_code text references public.service_providers(provider_code) on update cascade on delete restrict,
  valid_from date,
  valid_to date,
  verified boolean not null default false,
  status smallint not null default 1 check(status in (0,1)),
  notes text,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(valid_to is null or valid_from is null or valid_to>=valid_from),
  check(customer_price_inr is null or customer_price_inr=coalesce(part_cost_inr,0)+coalesce(labour_cost_inr,0)+coalesce(logistics_cost_inr,0)+coalesce(margin_inr,0))
);
create index if not exists repair_component_price_lookup_idx on public.repair_component_price_rules(device_code,component_code,city,valid_from desc);

-- One versioned policy table covers approved depreciation, condition deductions,
-- buyback margins and resale pricing without activating workbook assumptions.
create table if not exists public.pricing_policies (
  id uuid primary key default gen_random_uuid(),
  policy_code text not null unique,
  policy_type text not null check(policy_type in ('age_depreciation','condition_deduction','buyback_margin','resale_pricing','formula')),
  brand_code char(2) references public.phone_brands(brand_code) on update cascade on delete restrict,
  device_segment text,
  city text,
  effective_from date,
  effective_to date,
  policy_values jsonb not null default '{}'::jsonb,
  approved boolean not null default false,
  status smallint not null default 0 check(status in (0,1)),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(effective_to is null or effective_from is null or effective_to>=effective_from)
);
create index if not exists pricing_policies_live_idx on public.pricing_policies(policy_type,brand_code,device_segment,effective_from) where approved and status=1;
alter table public.phone_variants add column if not exists original_price_inr numeric(12,2);
alter table public.phone_variants add column if not exists original_price_basis text;
alter table public.phone_variants add column if not exists launch_year smallint;
create table if not exists public.model_price_setups (
  -- Includes explicitly unknown-configuration codes from source workbooks;
  -- those codes are reference metadata and are never listed as variants.
  device_code char(7) primary key check(device_code ~ '^[0-9]{7}$'),
  original_price_inr numeric(12,2),
  original_price_basis text,
  launch_year smallint,
  notes text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
-- These rows describe possible resale pricing and must never create physical stock.
-- Blank template prices remain NULL so centralized pricing returns quote-required.
alter table public.repair_price_rules alter column customer_price_inr drop not null;
alter table public.buyback_rules alter column estimated_offer_inr drop not null;
alter table public.buyback_rules add column if not exists original_price_inr numeric(12,2);
alter table public.buyback_rules add column if not exists original_price_basis text;
alter table public.buyback_rules add column if not exists launch_year smallint;
alter table public.buyback_rules add column if not exists age_depreciation_pct numeric(7,4);
alter table public.buyback_rules add column if not exists age_depreciation_inr numeric(12,2);
alter table public.buyback_rules add column if not exists condition_deduction_inr numeric(12,2);
alter table public.buyback_rules add column if not exists refurbishment_cost_inr numeric(12,2);
alter table public.buyback_rules add column if not exists risk_margin_inr numeric(12,2);
alter table public.buyback_rules add column if not exists business_margin_inr numeric(12,2);
alter table public.buyback_rules add column if not exists estimated_resale_value_inr numeric(12,2);
alter table public.buyback_rules add column if not exists age_years numeric(5,2);
alter table public.resale_inventory add column if not exists calculated_selling_price_inr numeric(12,2);
alter table public.resale_inventory add column if not exists approved_price_override_inr numeric(12,2);
alter table public.resale_inventory add column if not exists override_reason text;
alter table public.resale_inventory add column if not exists approved_by uuid references auth.users(id) on delete set null;
alter table public.resale_inventory add column if not exists original_price_inr numeric(12,2);
alter table public.resale_inventory add column if not exists original_price_basis text;
alter table public.resale_inventory add column if not exists age_depreciation_inr numeric(12,2);
alter table public.resale_inventory add column if not exists condition_deduction_inr numeric(12,2);
alter table public.resale_inventory add column if not exists launch_year smallint;

create table if not exists public.accessory_types (
  type_code text primary key,
  type_name text not null,
  status smallint not null default 1 check(status in (0,1)),
  notes text
);
create table if not exists public.accessory_compatibility (
  accessory_id uuid not null references public.accessories(id) on delete cascade,
  device_code char(7) not null references public.phone_variants(device_code) on update cascade on delete restrict,
  verified boolean not null default false,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  notes text,
  primary key(accessory_id,device_code)
);

create table if not exists public.site_content (
  content_key text primary key,
  content jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.whatsapp_contacts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete set null,
  phone_e164 text not null unique,
  display_name text,
  phone_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.whatsapp_contacts(id) on delete restrict,
  conversation_key text not null unique,
  status text not null default 'open' check(status in ('open','waiting_customer','handoff','closed')),
  flow_state jsonb not null default '{}'::jsonb,
  assigned_staff_id uuid references auth.users(id) on delete set null,
  last_message_at timestamptz,
  service_request_id uuid unique references public.service_requests(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.whatsapp_conversations(id) on delete restrict,
  provider_message_id text unique,
  direction text not null check(direction in ('inbound','outbound')),
  message_type text not null,
  message_text text,
  payload jsonb not null default '{}'::jsonb,
  delivery_status text not null default 'received',
  created_at timestamptz not null default now()
);
create table if not exists public.whatsapp_webhook_events (
  event_id text primary key,
  payload_hash text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  processing_attempts smallint not null default 0,
  last_error text
);

create table if not exists public.admin_permissions (
  role text not null,
  permission text not null,
  granted boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key(role,permission)
);
insert into public.admin_permissions(role,permission,granted) values
  ('sales_admin','requests.read',true),('sales_admin','requests.update',true),('sales_admin','customers.read',true),
  ('repair_admin','requests.read',true),('repair_admin','requests.update',true),('repair_admin','repair.pricing.manage',true),('repair_admin','providers.read',true),
  ('support_agent','requests.read',true),('support_agent','requests.update',true),('support_agent','customers.read',true),
  ('inspector','requests.read',true),('inspector','requests.update',true),
  ('catalogue_manager','catalogue.manage',true),('catalogue_manager','imports.manage',true),
  ('inventory_manager','inventory.manage',true),('inventory_manager','imports.manage',true),
  ('location_manager','locations.manage',true),('location_manager','providers.read',true)
on conflict(role,permission) do update set granted=excluded.granted,updated_at=now();

-- Existing service-role APIs remain trusted server-side. No anonymous or
-- authenticated user can read operational/customer/WhatsApp records directly.
do $$
declare t text;
begin
  foreach t in array array[
    'request_code_reservations','service_requests','request_status_history','request_assignments','request_notes',
    'customer_addresses','customer_consents','customer_otp_send_events','doorstep_bookings','provider_brand_coverage',
    'repair_components','repair_component_price_rules','pricing_policies','model_price_setups','accessory_types',
    'accessory_compatibility','site_content','whatsapp_contacts','whatsapp_conversations','whatsapp_messages',
    'whatsapp_webhook_events','admin_permissions'
  ] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end;
$$;
alter table public.request_status_history enable row level security;
alter table public.request_assignments enable row level security;
alter table public.request_notes enable row level security;
alter table public.doorstep_bookings enable row level security;
alter table public.pricing_policies enable row level security;
alter table public.model_price_setups enable row level security;
alter table public.repair_components enable row level security;
alter table public.repair_component_price_rules enable row level security;
alter table public.accessory_compatibility enable row level security;
alter table public.site_content enable row level security;
alter table public.whatsapp_contacts enable row level security;
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_webhook_events enable row level security;
alter table public.admin_permissions enable row level security;

grant usage, select on sequence public.request_status_history_id_seq to service_role;
grant usage, select on sequence public.customer_otp_send_events_id_seq to service_role;

drop policy if exists "Admins manage roles" on public.staff_roles;
create policy "Admins manage roles" on public.staff_roles for all using(public.has_staff_role(array['admin','super_admin'])) with check(public.has_staff_role(array['admin','super_admin']));



-- ===== Original migration: 202611080006_phase3_admin_permissions.sql =====

insert into public.admin_permissions(role,permission,granted) values
  ('location_manager','providers.manage',true),
  ('sales_admin','resale.pricing.manage',true),
  ('sales_admin','buyback.pricing.manage',true),
  ('repair_admin','providers.read',true),
  ('repair_admin','repair.pricing.manage',true),
  ('catalogue_manager','catalogue.manage',true),
  ('inventory_manager','inventory.manage',true)
on conflict(role,permission) do update set granted=excluded.granted,updated_at=now();


-- ===== Original migration: 202611080007_assignment_and_webhook_claims.sql =====

alter table public.whatsapp_webhook_events
  add column if not exists claim_token uuid,
  add column if not exists claimed_at timestamptz;

create or replace function public.claim_whatsapp_webhook_event(p_event_id text,p_payload_hash text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_token uuid:=gen_random_uuid();
begin
  insert into public.whatsapp_webhook_events(event_id,payload_hash,claim_token,claimed_at,processing_attempts)
  values(p_event_id,p_payload_hash,v_token,now(),1)
  on conflict(event_id) do nothing;
  if found then return v_token; end if;
  update public.whatsapp_webhook_events e
    set claim_token=v_token,claimed_at=now(),processing_attempts=e.processing_attempts+1,payload_hash=p_payload_hash
    where e.event_id=p_event_id and e.processed_at is null and (e.claimed_at is null or e.claimed_at<now()-interval '2 minutes');
  if found then return v_token; end if;
  return null;
end;
$$;
revoke all on function public.claim_whatsapp_webhook_event(text,text) from public,anon,authenticated;
grant execute on function public.claim_whatsapp_webhook_event(text,text) to service_role;

create or replace function public.admin_update_service_request(
  p_request_id uuid,p_status text,p_staff_user_id uuid,p_note text,p_provider_code text
)
returns table(id uuid,request_code char(6),status text,updated_at timestamptz)
language plpgsql security definer set search_path=public as $$
declare v_previous text;
begin
  if p_status not in ('initiated','otp_verified','submitted','under_review','contacted','quotation_sent','awaiting_customer','confirmed','assigned','in_progress','completed','cancelled','rejected') then raise exception 'Invalid request status'; end if;
  if p_note is not null and length(trim(p_note))>5000 then raise exception 'Note is too long'; end if;
  if p_provider_code is not null and not exists(select 1 from public.service_providers where provider_code=p_provider_code and status=1) then raise exception 'Provider is unavailable'; end if;
  select sr.status into v_previous from public.service_requests sr where sr.id=p_request_id for update;
  if not found then raise exception 'Request not found'; end if;
  return query update public.service_requests sr set status=p_status,updated_by=p_staff_user_id where sr.id=p_request_id returning sr.id,sr.request_code,sr.status,sr.updated_at;
  if p_note is not null and length(trim(p_note))>0 then insert into public.request_notes(service_request_id,author_id,note,is_internal) values(p_request_id,p_staff_user_id,trim(p_note),true); end if;
  if p_provider_code is not null then
    update public.request_assignments set active=false where service_request_id=p_request_id and active and provider_code is not null;
    insert into public.request_assignments(service_request_id,provider_code,assigned_by,active) values(p_request_id,p_provider_code,p_staff_user_id,true);
  end if;
  update public.doorstep_bookings set
    provider_code=coalesce(p_provider_code,provider_code),
    booking_status=case p_status when 'confirmed' then 'confirmed' when 'assigned' then 'assigned' when 'in_progress' then 'in_progress' when 'completed' then 'completed' when 'cancelled' then 'cancelled' else booking_status end,
    updated_at=now()
  where service_request_id=p_request_id;
  insert into public.activity_logs(actor_id,entity_type,entity_id,action,details)
  values(p_staff_user_id,'service_request',p_request_id,'request_updated',jsonb_build_object('previousStatus',v_previous,'newStatus',p_status,'noteAdded',p_note is not null and length(trim(p_note))>0,'providerCode',p_provider_code));
end;
$$;
revoke all on function public.admin_update_service_request(uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.admin_update_service_request(uuid,text,uuid,text,text) to service_role;


-- ===== Original migration: 202611080008_resale_pricing_safety.sql =====

-- Allow a listing to be available while its customer price is pending review.
alter table public.resale_inventory
  alter column selling_price_inr drop not null;

-- Orders must use only an approved override or the stored approved selling price.
-- A listing with neither is a quote request, never a zero-price order.
create or replace function public.create_pending_buy_order(p_customer jsonb,p_items jsonb,p_idempotency_key text)
returns table(order_id uuid,reference text,duplicate boolean,total_inr numeric)
language plpgsql security definer set search_path=public as $$
declare v_customer_id uuid;v_order_id uuid;v_reference text;v_phone text;v_total numeric(12,2):=0;v_line record;v_price numeric(12,2);v_stock integer;v_lines jsonb:='[]'::jsonb;
begin
  v_phone:=regexp_replace(coalesce(p_customer->>'mobile',''),'\\D','','g');
  if v_phone !~ '^[0-9]{10}$' or coalesce(length(trim(p_customer->>'fullName')),0)<2 then raise exception 'A valid customer name and mobile number are required';end if;
  if coalesce(p_customer->>'pinCode','') !~ '^[0-9]{6}$' then raise exception 'A valid PIN code is required';end if;
  if p_idempotency_key is null or length(p_idempotency_key)>160 then raise exception 'An idempotency key is required';end if;
  select o.id,o.reference,o.total_inr into v_order_id,v_reference,v_total from public.buy_orders o where o.idempotency_key=p_idempotency_key;
  if v_order_id is not null then return query select v_order_id,v_reference,true,v_total;return;end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>10 then raise exception 'Provide between one and ten inventory items';end if;
  insert into public.customers(full_name,mobile,email,pin_code,address,street,landmark,city)
  values(trim(p_customer->>'fullName'),v_phone,nullif(trim(p_customer->>'email'),''),p_customer->>'pinCode',nullif(p_customer->>'address',''),nullif(p_customer->>'street',''),nullif(p_customer->>'landmark',''),nullif(p_customer->>'city',''))
  on conflict(mobile) do update set full_name=excluded.full_name,email=coalesce(excluded.email,customers.email),pin_code=coalesce(excluded.pin_code,customers.pin_code),address=coalesce(excluded.address,customers.address),updated_at=now() returning id into v_customer_id;
  for v_line in select * from jsonb_to_recordset(p_items) as x(inventory_id uuid,quantity integer) loop
    if v_line.quantity is null or v_line.quantity<1 then raise exception 'Order quantity must be positive';end if;
    select coalesce(approved_price_override_inr,selling_price_inr),stock_quantity into v_price,v_stock from public.resale_inventory where id=v_line.inventory_id and listing_status='available' for update;
    if not found or v_stock<v_line.quantity then raise exception 'Requested stock is no longer available';end if;
    if v_price is null then raise exception 'Price requires manual quotation';end if;
    update public.resale_inventory set stock_quantity=stock_quantity-v_line.quantity,listing_status=case when stock_quantity-v_line.quantity=0 then 'sold' else 'available' end,updated_at=now() where id=v_line.inventory_id;
    v_total:=v_total+(v_price*v_line.quantity);
    v_lines:=v_lines||jsonb_build_array(jsonb_build_object('inventory_id',v_line.inventory_id,'quantity',v_line.quantity,'unit_price_inr',v_price));
  end loop;
  v_reference:='WP-BUY-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.buy_orders(reference,customer_id,status,total_inr,idempotency_key) values(v_reference,v_customer_id,'pending',v_total,p_idempotency_key) returning id into v_order_id;
  insert into public.buy_order_items(order_id,inventory_id,quantity,unit_price_inr) select v_order_id,x.inventory_id,x.quantity,x.unit_price_inr from jsonb_to_recordset(v_lines) as x(inventory_id uuid,quantity integer,unit_price_inr numeric);
  return query select v_order_id,v_reference,false,v_total;
end;$$;
revoke all on function public.create_pending_buy_order(jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.create_pending_buy_order(jsonb,jsonb,text) to service_role;


-- ===== 03-device-master.sql =====
-- REPHON 24X7 Supabase SQL Editor bundle
-- Fresh project only: run these bundles in numeric order.
-- Do not run these on a project where any original migrations have already been applied.

-- ===== Original migration: 202611090001_phase4_device_master.sql =====

-- Phase 4 extends the existing phone_brands -> phone_models -> phone_variants
-- identity tree. No duplicate brand or service-specific catalogues are created.

alter table public.phone_brands
  add column if not exists brand_logo_url text,
  add column if not exists brand_website text,
  add column if not exists country_of_origin text,
  add column if not exists verification_status text not null default 'needs_review';
alter table public.phone_models
  add column if not exists launch_date date,
  add column if not exists external_source_key text,
  add column if not exists external_slug text,
  add column if not exists specifications_updated_at timestamptz;
alter table public.phone_variants
  add column if not exists variant_description text,
  add column if not exists external_slug text;
-- Existing active master brands are curated records; retain their allocations
-- and mark them verified so customer selectors continue to work after upgrade.
update public.phone_brands set verification_status=case when status=1 and is_active then 'verified' else 'inactive' end
where verification_status='needs_review';
alter table public.phone_brands drop constraint if exists phone_brands_verification_status_check;
alter table public.phone_brands add constraint phone_brands_verification_status_check
  check (verification_status in ('draft','needs_review','verified','rejected','inactive'));
alter table public.phone_brands drop constraint if exists phone_brands_brand_website_https_check;
alter table public.phone_brands add constraint phone_brands_brand_website_https_check
  check (brand_website is null or brand_website ~ '^https://');
create index if not exists phone_models_search_name_idx on public.phone_models using gin (to_tsvector('simple', coalesce(name,'')));
create index if not exists phone_variants_catalogue_search_idx on public.phone_variants(model_id, storage_gb, ram_gb, color) where status=1 and is_active;
create index if not exists phone_models_verified_brand_idx on public.phone_models(brand_id,name) where status=1 and is_active and verification_status='verified';

-- Permanent allocation ledgers preserve used codes even if catalogue rows are
-- later deactivated. Foreign keys deliberately prevent deleting allocated rows.
create table if not exists public.brand_code_allocations (
  brand_code char(2) primary key check (brand_code ~ '^[0-9]{2}$'),
  brand_id uuid not null unique references public.phone_brands(id) on delete restrict,
  allocated_at timestamptz not null default now()
);
create table if not exists public.model_code_allocations (
  brand_id uuid not null references public.phone_brands(id) on delete restrict,
  model_code char(3) not null check (model_code ~ '^[0-9]{3}$'),
  model_id uuid not null unique references public.phone_models(id) on delete restrict,
  allocated_at timestamptz not null default now(),
  primary key (brand_id, model_code)
);
create table if not exists public.device_code_allocations (
  brand_code char(2) not null check (brand_code ~ '^[0-9]{2}$'),
  model_code char(3) not null check (model_code ~ '^[0-9]{3}$'),
  variant_code char(2) not null check (variant_code ~ '^[0-9]{2}$'),
  device_code char(7) not null unique check (device_code ~ '^[0-9]{7}$'),
  variant_id uuid not null unique references public.phone_variants(id) on delete restrict,
  allocated_at timestamptz not null default now(),
  primary key (brand_code, model_code, variant_code),
  check (device_code = brand_code || model_code || variant_code)
);
do $$ begin
  if exists(select 1 from public.phone_brands where brand_code is not null and brand_code !~ '^[0-9]{2}$') then
    raise exception 'Phase 4 blocked: an allocated brand code is not two digits';
  end if;
  if exists(select brand_code from public.phone_brands where brand_code is not null group by brand_code having count(*)>1) then
    raise exception 'Phase 4 blocked: duplicate universal brand codes exist';
  end if;
  if exists(select 1 from public.phone_models where model_code is not null and model_code !~ '^[0-9]{3}$') then
    raise exception 'Phase 4 blocked: a model code is not three digits';
  end if;
  if exists(select brand_id,model_code from public.phone_models where model_code is not null group by brand_id,model_code having count(*)>1) then
    raise exception 'Phase 4 blocked: a brand has duplicate model codes';
  end if;
  if exists(select 1 from public.phone_variants where variant_code is not null and variant_code !~ '^[0-9]{2}$') then
    raise exception 'Phase 4 blocked: a variant code is not two digits';
  end if;
  if exists(select model_id,variant_code from public.phone_variants where variant_code is not null group by model_id,variant_code having count(*)>1) then
    raise exception 'Phase 4 blocked: a model has duplicate variant codes';
  end if;
  if exists(select 1 from public.phone_variants where device_code is not null and device_code !~ '^[0-9]{7}$') then
    raise exception 'Phase 4 blocked: a device code is not seven digits';
  end if;
  if exists(
    select 1 from public.phone_variants v
    join public.phone_models m on m.id=v.model_id
    join public.phone_brands b on b.id=m.brand_id
    where v.device_code is not null and (b.brand_code is null or m.model_code is null or v.variant_code is null
      or v.device_code <> b.brand_code || m.model_code || v.variant_code)
  ) then raise exception 'Phase 4 blocked: a device code does not match its allocated master identifiers'; end if;
end $$;
insert into public.brand_code_allocations(brand_code,brand_id)
select brand_code,id from public.phone_brands where brand_code is not null
on conflict do nothing;
insert into public.model_code_allocations(brand_id,model_code,model_id)
select brand_id,model_code,id from public.phone_models where model_code is not null
on conflict do nothing;
insert into public.device_code_allocations(brand_code,model_code,variant_code,device_code,variant_id)
select b.brand_code,m.model_code,v.variant_code,v.device_code,v.id
from public.phone_variants v join public.phone_models m on m.id=v.model_id
join public.phone_brands b on b.id=m.brand_id
where b.brand_code is not null and m.model_code is not null and v.variant_code is not null and v.device_code is not null
on conflict do nothing;

create or replace function public.protect_brand_code_allocation() returns trigger language plpgsql as $$
begin
  if tg_op='UPDATE' and old.brand_code is not null and new.brand_code is distinct from old.brand_code then
    raise exception 'Allocated brand codes are permanent';
  end if;
  if new.brand_code is not null then
    insert into public.brand_code_allocations(brand_code,brand_id) values(new.brand_code,new.id)
    on conflict (brand_code) do nothing;
    if not exists(select 1 from public.brand_code_allocations where brand_code=new.brand_code and brand_id=new.id) then
      raise exception 'Brand code is already allocated';
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists phone_brand_code_allocation_guard on public.phone_brands;
create trigger phone_brand_code_allocation_guard before insert or update of brand_code on public.phone_brands
for each row execute function public.protect_brand_code_allocation();

create or replace function public.protect_model_code_allocation() returns trigger language plpgsql as $$
declare v_brand_code char(2);
begin
  if tg_op='UPDATE' and (new.brand_id is distinct from old.brand_id or new.model_code is distinct from old.model_code) then
    raise exception 'Allocated model identity is permanent';
  end if;
  if new.model_code is not null then
    select brand_code into v_brand_code from public.phone_brands where id=new.brand_id;
    if v_brand_code is null then raise exception 'A model requires an allocated brand code'; end if;
    insert into public.model_code_allocations(brand_id,model_code,model_id) values(new.brand_id,new.model_code,new.id)
    on conflict (brand_id,model_code) do nothing;
    if not exists(select 1 from public.model_code_allocations where brand_id=new.brand_id and model_code=new.model_code and model_id=new.id) then
      raise exception 'Model code is already allocated for this brand';
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists phone_model_code_allocation_guard on public.phone_models;
create trigger phone_model_code_allocation_guard before insert or update of brand_id,model_code on public.phone_models
for each row execute function public.protect_model_code_allocation();

create or replace function public.protect_device_code_allocation() returns trigger language plpgsql as $$
declare v_brand_code char(2);v_model_code char(3);
begin
  if tg_op='UPDATE' and (new.model_id is distinct from old.model_id or new.variant_code is distinct from old.variant_code or new.device_code is distinct from old.device_code) then
    raise exception 'Allocated variant identity is permanent';
  end if;
  if new.device_code is not null then
    select b.brand_code,m.model_code into v_brand_code,v_model_code from public.phone_models m join public.phone_brands b on b.id=m.brand_id where m.id=new.model_id;
    if v_brand_code is null or v_model_code is null or new.variant_code is null then raise exception 'A device code requires permanent brand, model and variant codes'; end if;
    if new.device_code <> v_brand_code || v_model_code || new.variant_code then raise exception 'Device code must match its master brand/model/variant codes'; end if;
    insert into public.device_code_allocations(brand_code,model_code,variant_code,device_code,variant_id)
    values(v_brand_code,v_model_code,new.variant_code,new.device_code,new.id) on conflict do nothing;
    if not exists(select 1 from public.device_code_allocations where device_code=new.device_code and variant_id=new.id) then raise exception 'Device code is already allocated'; end if;
  end if;
  return new;
end; $$;
drop trigger if exists phone_variant_code_allocation_guard on public.phone_variants;
create trigger phone_variant_code_allocation_guard before insert or update of model_id,variant_code,device_code on public.phone_variants
for each row execute function public.protect_device_code_allocation();

create table if not exists public.device_specification_categories (
  category_key text primary key check(category_key ~ '^[a-z][a-z0-9_]{1,50}$'),
  category_name text not null,
  display_order smallint not null default 0,
  active boolean not null default true
);
insert into public.device_specification_categories(category_key,category_name,display_order) values
 ('general','General',10),('display','Display',20),('platform','Performance',30),('memory','Memory',40),
 ('main_camera','Rear camera',50),('selfie_camera','Front camera',60),('sound','Audio',70),
 ('communications','Connectivity',80),('battery','Battery',90),('features','Features',100),('misc','Other',110)
on conflict(category_key) do nothing;

create table if not exists public.device_specification_sources (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  source_url text,
  external_slug text,
  model_id uuid not null references public.phone_models(id) on delete restrict,
  variant_id uuid references public.phone_variants(id) on delete restrict,
  retrieved_at timestamptz not null default now(),
  verification_status text not null default 'pending_review' check(verification_status in ('imported','pending_review','verified','rejected','inactive')),
  verification_method text,
  confidence numeric(4,3) check(confidence is null or confidence between 0 and 1),
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  raw_response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists device_spec_sources_model_idx on public.device_specification_sources(model_id,retrieved_at desc);

create table if not exists public.device_specifications (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.phone_models(id) on delete restrict,
  variant_id uuid references public.phone_variants(id) on delete restrict,
  category_key text not null references public.device_specification_categories(category_key) on update cascade on delete restrict,
  specification_key text not null check(specification_key ~ '^[a-z][a-z0-9_]{1,80}$'),
  label text not null,
  value_text text not null check(length(trim(value_text))>0),
  source_value text,
  source_id uuid references public.device_specification_sources(id) on delete set null,
  verification_status text not null default 'pending_review' check(verification_status in ('imported','pending_review','verified','rejected','inactive')),
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists device_specs_model_key_unique on public.device_specifications(model_id,specification_key) where variant_id is null;
create unique index if not exists device_specs_variant_key_unique on public.device_specifications(variant_id,specification_key) where variant_id is not null;
create index if not exists device_specs_public_lookup on public.device_specifications(model_id,category_key,sort_order) where verification_status='verified';

create table if not exists public.external_device_source_registry (
  source_key text primary key check(source_key ~ '^[a-z][a-z0-9_-]{2,50}$'),
  source_name text not null,
  base_url text not null,
  usage_review_status text not null default 'review_required' check(usage_review_status in ('review_required','approved','blocked')),
  is_enabled boolean not null default false,
  last_health_check timestamptz,
  last_health_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.external_device_source_registry(source_key,source_name,base_url,usage_review_status,is_enabled)
values('mobile-specs-api','Mobile Specs API','https://github.com/RevengerNick/mobile-specs-api','review_required',false)
on conflict(source_key) do nothing;

create table if not exists public.external_brand_mappings (
  source_key text not null references public.external_device_source_registry(source_key) on delete restrict,
  external_brand_slug text not null,
  brand_id uuid not null references public.phone_brands(id) on delete restrict,
  external_name text,
  last_seen_at timestamptz not null default now(),
  primary key(source_key,external_brand_slug),
  unique(source_key,brand_id)
);
create table if not exists public.external_model_mappings (
  id uuid primary key default gen_random_uuid(),
  source_key text not null references public.external_device_source_registry(source_key) on delete restrict,
  external_slug text not null,
  external_name text not null,
  external_brand_slug text,
  model_id uuid references public.phone_models(id) on delete restrict,
  review_status text not null default 'pending_review' check(review_status in ('pending_review','matched','approved','rejected')),
  last_seen_at timestamptz not null default now(),
  external_data jsonb not null default '{}'::jsonb,
  unique(source_key,external_slug)
);
create index if not exists external_models_name_search on public.external_model_mappings using gin(to_tsvector('simple',external_name));

create table if not exists public.device_import_jobs (
  id uuid primary key default gen_random_uuid(),
  source_key text not null references public.external_device_source_registry(source_key) on delete restrict,
  job_type text not null check(job_type in ('brand_list','brand_models','search','details','scheduled_refresh')),
  query text,
  job_status text not null default 'pending' check(job_status in ('pending','running','completed','failed','cancelled')),
  result_count integer not null default 0,
  requested_by uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  error_summary text,
  result_cache jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists device_import_jobs_time_idx on public.device_import_jobs(created_at desc);
create table if not exists public.device_import_errors (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.device_import_jobs(id) on delete cascade,
  external_slug text,
  error_code text,
  message text not null,
  source_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.create_pending_external_model(
  p_brand_code text,p_model_name text,p_model_slug text,p_external_slug text,p_source_key text,p_raw_data jsonb,p_launch_year smallint default null
)
returns table(model_id uuid,model_code char(3),brand_id uuid)
language plpgsql security definer set search_path=public as $$
declare v_brand_id uuid;v_code char(3);v_slug text;v_model_id uuid;v_source_id uuid;
begin
  if p_model_name is null or length(trim(p_model_name))<2 or length(trim(p_model_name))>160 then raise exception 'A valid model name is required'; end if;
  if p_external_slug is null or length(p_external_slug)>200 or p_external_slug !~ '^[a-zA-Z0-9_-]+$' then raise exception 'A valid external slug is required'; end if;
  if p_source_key is distinct from 'mobile-specs-api' then raise exception 'Unsupported device source'; end if;
  select id into v_brand_id from public.phone_brands where brand_code=lpad(trim(p_brand_code),2,'0') and status=1 and is_active;
  if v_brand_id is null then raise exception 'Choose an active universal brand'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_brand_id::text,4));
  if exists(select 1 from public.phone_models where brand_id=v_brand_id and lower(trim(name))=lower(trim(p_model_name))) then raise exception 'A model with this name already exists for the selected brand'; end if;
  v_slug:=lower(regexp_replace(trim(coalesce(p_model_slug,p_model_name)),'[^a-zA-Z0-9]+','-','g'));
  v_slug:=trim(both '-' from v_slug);
  for i in 1..999 loop
    v_code:=lpad(i::text,3,'0');
    if not exists(select 1 from public.model_code_allocations where brand_id=v_brand_id and model_code=v_code) then exit; end if;
    v_code:=null;
  end loop;
  if v_code is null then raise exception 'No model codes remain for this brand'; end if;
  insert into public.phone_models(brand_id,model_code,name,slug,release_year,device_type,specifications_json,verification_status,status,is_active,source_reference,external_source_key,external_slug)
  values(v_brand_id,v_code,trim(p_model_name),left(v_slug,180),p_launch_year,'smartphone','{}'::jsonb,'needs_review',0,false,p_external_slug,p_source_key,p_external_slug)
  returning id into v_model_id;
  insert into public.device_specification_sources(source_name,source_url,external_slug,model_id,retrieved_at,verification_status,verification_method,raw_response)
  values(p_source_key,'https://github.com/RevengerNick/mobile-specs-api',p_external_slug,v_model_id,now(),'pending_review','admin_external_import',coalesce(p_raw_data,'{}'::jsonb))
  returning id into v_source_id;
  insert into public.external_model_mappings(source_key,external_slug,external_name,external_brand_slug,model_id,review_status,last_seen_at,external_data)
  values(p_source_key,p_external_slug,trim(p_model_name),null,v_model_id,'pending_review',now(),coalesce(p_raw_data,'{}'::jsonb))
  on conflict(source_key,external_slug) do update set external_name=excluded.external_name,model_id=excluded.model_id,review_status='pending_review',last_seen_at=now(),external_data=excluded.external_data;
  return query select v_model_id,v_code,v_brand_id;
end; $$;
revoke all on function public.create_pending_external_model(text,text,text,text,text,jsonb,smallint) from public,anon,authenticated;
grant execute on function public.create_pending_external_model(text,text,text,text,text,jsonb,smallint) to service_role;

-- One editable brand profile keeps website/system branding in a single place.
create table if not exists public.brand_settings (
  setting_key text primary key check(setting_key='default'),
  business_name text not null default 'REPHON 24X7',
  logo_url text,
  support_phone text,
  support_email text,
  whatsapp_phone text,
  website_url text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.brand_settings(setting_key,business_name) values('default','REPHON 24X7') on conflict do nothing;

do $$ declare t text; begin
  foreach t in array array['brand_code_allocations','model_code_allocations','device_code_allocations','device_specification_categories','device_specification_sources','device_specifications','external_device_source_registry','external_brand_mappings','external_model_mappings','device_import_jobs','device_import_errors','brand_settings'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
create policy "Verified device specifications are readable" on public.device_specifications
  for select using (verification_status='verified');
grant select on public.device_specifications,public.device_specification_categories,public.device_specification_sources to anon,authenticated;

comment on table public.phone_brands is 'Universal brand registry; brand_code allocations are permanent and shared by all service modules.';
comment on table public.device_specifications is 'Normalized model/variant specifications. Only verified values are customer-readable.';
comment on table public.device_specification_sources is 'Source URL, retrieval date, raw source response and verification provenance for device specifications.';
comment on table public.device_code_allocations is 'Permanent seven-digit BBMMM VV device-code ledger; never recycle allocated codes.';

-- Fix: the ledger trigger must run after the parent brand row exists.
drop trigger if exists phone_brand_code_allocation_guard on public.phone_brands;
create trigger phone_brand_code_allocation_guard
after insert or update of brand_code on public.phone_brands
for each row execute function public.protect_brand_code_allocation();

-- Apply the same post-insert ordering to model and variant identity ledgers.
drop trigger if exists phone_model_code_allocation_guard on public.phone_models;
create trigger phone_model_code_allocation_guard
after insert or update of brand_id,model_code on public.phone_models
for each row execute function public.protect_model_code_allocation();

drop trigger if exists phone_variant_code_allocation_guard on public.phone_variants;
create trigger phone_variant_code_allocation_guard
after insert or update of model_id,variant_code,device_code on public.phone_variants
for each row execute function public.protect_device_code_allocation();


-- ===== 04-model-price-references.sql =====
-- REPHON 24X7 Supabase SQL Editor bundle
-- Fresh project only: run these bundles in numeric order.
-- Do not run these on a project where any original migrations have already been applied.

-- ===== Original migration: 202611150001_model_price_references.sql =====

-- Source workbook values are references for staff review, never live prices by default.
create table if not exists public.model_market_price_tags (
  id uuid primary key default gen_random_uuid(), model_id uuid not null references public.phone_models(id) on delete restrict,
  buy_price_inr numeric(12,2) check (buy_price_inr is null or buy_price_inr >= 0), buy_price_basis text, buy_source text, buy_confidence text,
  sell_baseline_inr numeric(12,2) check (sell_baseline_inr is null or sell_baseline_inr >= 0), sell_price_basis text, sell_source text, sell_condition_basis text, sell_confidence text,
  market_scope text, price_as_of date, notes text, condition_baseline_note text,
  source_workbook text not null, source_sheet text not null, source_row integer not null,
  verification_status text not null default 'pending_review' check (verification_status in ('pending_review','verified','rejected','inactive')),
  is_active boolean not null default false, approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(model_id, market_scope, price_as_of, source_workbook)
);
create table if not exists public.model_repair_price_tags (
  id uuid primary key default gen_random_uuid(), model_id uuid not null references public.phone_models(id) on delete restrict,
  component_code text not null, component_name text not null, price_inr numeric(12,2) check (price_inr is null or price_inr >= 0),
  price_basis text, source_name text, price_scope text, confidence text, notes text,
  source_workbook text not null, source_sheet text not null, source_row integer not null,
  verification_status text not null default 'pending_review' check (verification_status in ('pending_review','verified','rejected','inactive')),
  is_active boolean not null default false, approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(model_id, component_code, price_scope, source_workbook)
);
create table if not exists public.model_component_deduction_tags (
  id uuid primary key default gen_random_uuid(), model_id uuid not null references public.phone_models(id) on delete restrict,
  component_code text not null, component_name text not null,
  sell_baseline_inr numeric(12,2) check(sell_baseline_inr is null or sell_baseline_inr >= 0), repair_reference_inr numeric(12,2) check(repair_reference_inr is null or repair_reference_inr >= 0),
  full_fault_deduction_pct numeric(7,3), full_fault_deduction_inr numeric(12,2), minor_fault_pct numeric(7,3), moderate_fault_pct numeric(7,3), major_fault_pct numeric(7,3), missing_component_pct numeric(7,3), component_cap_pct numeric(7,3),
  calculation_basis text, confidence_note text, source_workbook text not null, source_sheet text not null, source_row integer not null,
  verification_status text not null default 'pending_review' check (verification_status in ('pending_review','verified','rejected','inactive')),
  is_active boolean not null default false, approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (coalesce(full_fault_deduction_pct,0) between 0 and 100 and coalesce(minor_fault_pct,0) between 0 and 100 and coalesce(moderate_fault_pct,0) between 0 and 100 and coalesce(major_fault_pct,0) between 0 and 100 and coalesce(missing_component_pct,0) between 0 and 100 and coalesce(component_cap_pct,0) between 0 and 100),
  unique(model_id, component_code, source_workbook)
);
create index if not exists model_market_price_tags_review_idx on public.model_market_price_tags(verification_status, created_at desc);
create index if not exists model_repair_price_tags_review_idx on public.model_repair_price_tags(verification_status, created_at desc);
create index if not exists model_component_deduction_tags_review_idx on public.model_component_deduction_tags(verification_status, created_at desc);
do $$ declare t text; begin foreach t in array array['model_market_price_tags','model_repair_price_tags','model_component_deduction_tags'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from anon, authenticated',t); execute format('grant all on public.%I to service_role',t); end loop; end $$;
comment on table public.model_market_price_tags is 'Imported model-level market prices; inactive pending review by default and not a customer quote.';


-- ===== 05-provider-network-routing.sql =====
-- Provider network routing and shop-scoped staff access.
-- New provider locations need verified coordinates and an explicit coverage radius
-- before they can receive automatic nearest-provider assignments.

alter table public.staff_roles drop constraint if exists staff_roles_role_check;
alter table public.staff_roles add constraint staff_roles_role_check check(role in (
  'admin','super_admin','sales_admin','repair_admin','catalogue_manager',
  'inventory_manager','location_manager','support_agent','inspector','provider_staff'
));

alter table public.service_providers
  add column if not exists coverage_radius_km integer check (coverage_radius_km is null or coverage_radius_km between 1 and 250);

alter table public.request_assignments
  add column if not exists assigned_method text not null default 'manual'
    check (assigned_method in ('manual','automatic_nearest')),
  add column if not exists distance_km numeric(8,2) check (distance_km is null or distance_km >= 0);

create table if not exists public.provider_staff_memberships (
  provider_code text not null references public.service_providers(provider_code) on update cascade on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key(provider_code,user_id)
);
create index if not exists provider_staff_memberships_user_active_idx
  on public.provider_staff_memberships(user_id,provider_code) where active;
alter table public.provider_staff_memberships enable row level security;
grant all on public.provider_staff_memberships to service_role;

insert into public.admin_permissions(role,permission,granted) values
  ('provider_staff','requests.read',true),
  ('provider_staff','requests.update',true),
  ('provider_staff','customers.read',true),
  ('location_manager','providers.manage',true)
on conflict(role,permission) do update set granted=excluded.granted,updated_at=now();

create or replace function public.assign_nearest_repair_provider(
  p_request_id uuid,p_latitude double precision,p_longitude double precision
) returns table(assigned boolean,provider_code text,distance_km numeric,reason text)
language plpgsql security definer set search_path=public as $$
declare
  v_provider text;
  v_distance numeric(8,2);
  v_request public.service_requests%rowtype;
begin
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    update public.service_requests
      set request_details=request_details || jsonb_build_object('providerRouting',jsonb_build_object('state','needs_location','checkedAt',now())),
          updated_at=now()
      where id=p_request_id and request_type='repair';
    return query select false,null::text,null::numeric,'needs_location'::text;
    return;
  end if;

  select * into v_request from public.service_requests where id=p_request_id and request_type='repair' for update;
  if not found then raise exception 'Repair request not found'; end if;

  select p.provider_code,
    (6371 * 2 * asin(least(1,sqrt(
      power(sin(radians(p.latitude-p_latitude)/2),2) +
      cos(radians(p_latitude))*cos(radians(p.latitude))*
      power(sin(radians(p.longitude-p_longitude)/2),2)
    ))))::numeric(8,2)
  into v_provider,v_distance
  from public.service_providers p
  where p.status=1 and p.is_demo=false and p.latitude is not null and p.longitude is not null
    and p.coverage_radius_km is not null
    and (p.services_offered is null or p.services_offered ilike '%repair%')
    and (6371 * 2 * asin(least(1,sqrt(
      power(sin(radians(p.latitude-p_latitude)/2),2) +
      cos(radians(p_latitude))*cos(radians(p.latitude))*
      power(sin(radians(p.longitude-p_longitude)/2),2)
    )))) <= p.coverage_radius_km
  order by
    (6371 * 2 * asin(least(1,sqrt(
      power(sin(radians(p.latitude-p_latitude)/2),2) +
      cos(radians(p_latitude))*cos(radians(p.latitude))*
      power(sin(radians(p.longitude-p_longitude)/2),2)
    )))) asc
  limit 1;

  if v_provider is null or v_distance is null then
    update public.service_requests
      set request_details=request_details || jsonb_build_object('providerRouting',jsonb_build_object('state','unmatched','checkedAt',now())),
          updated_at=now()
      where id=p_request_id;
    return query select false,null::text,null::numeric,'no_provider_in_coverage'::text;
    return;
  end if;

  update public.request_assignments set active=false
    where service_request_id=p_request_id and active and provider_code is not null;
  insert into public.request_assignments(service_request_id,provider_code,assigned_by,active,assigned_method,distance_km)
    values(p_request_id,v_provider,null,true,'automatic_nearest',v_distance);
  update public.service_requests
    set status=case when status in ('submitted','under_review') then 'assigned' else status end,
        request_details=request_details || jsonb_build_object('providerRouting',jsonb_build_object(
          'state','assigned','method','automatic_nearest','providerCode',v_provider,'distanceKm',v_distance,'checkedAt',now()
        )),updated_at=now()
    where id=p_request_id;
  update public.repair_bookings rb set provider_code=v_provider
    from public.repair_requests rr
    where rr.id=rb.repair_request_id and rr.submission_id=v_request.questionnaire_submission_id;
  update public.doorstep_bookings set provider_code=v_provider,booking_status='assigned',updated_at=now()
    where service_request_id=p_request_id;
  return query select true,v_provider,v_distance,'assigned'::text;
end;
$$;
revoke all on function public.assign_nearest_repair_provider(uuid,double precision,double precision) from public,anon,authenticated;
grant execute on function public.assign_nearest_repair_provider(uuid,double precision,double precision) to service_role;

-- Repair price customization (202612180003)

-- Replace the old long-sheet metadata with one price per model and repair part.
update public.model_repair_price_tags set source_sheet = 'REPAIR_NET_PRICE_WIDE'
where source_sheet in ('REPAIR_PART_NET_TAGS', 'REPAIR_PART_PRICES')
  and source_workbook = 'REPHON_24X7_COMPLETE_MODEL_CATALOGUE_2019_2026.xlsx';
alter table public.model_repair_price_tags drop constraint if exists model_repair_price_tags_model_id_component_code_price_scope_source_workbook_key;
alter table public.model_repair_price_tags drop column if exists price_basis;
alter table public.model_repair_price_tags drop column if exists source_name;
alter table public.model_repair_price_tags drop column if exists price_scope;
alter table public.model_repair_price_tags drop column if exists confidence;
create unique index if not exists model_repair_price_tags_model_component_workbook_key
  on public.model_repair_price_tags(model_id, component_code, source_workbook);

create table if not exists public.repair_pricing_settings (
  id text primary key default 'default' check (id = 'default'),
  handling_fee_inr numeric(12,2) not null default 0 check (handling_fee_inr >= 0),
  pickup_fee_inr numeric(12,2) not null default 0 check (pickup_fee_inr >= 0),
  return_fee_inr numeric(12,2) not null default 0 check (return_fee_inr >= 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.repair_pricing_settings(id) values ('default') on conflict do nothing;

create table if not exists public.repair_price_adjustments (
  id uuid primary key default gen_random_uuid(),
  scope_type text not null check (scope_type in ('all','brand','model')),
  brand_id uuid references public.phone_brands(id) on delete cascade,
  model_id uuid references public.phone_models(id) on delete cascade,
  component_code text references public.repair_components(component_code) on update cascade on delete restrict,
  amount_type text not null check (amount_type in ('fixed','percent')),
  amount_value numeric(12,2) not null check (amount_value >= 0 and (amount_type <> 'percent' or amount_value <= 100)),
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope_type='all' and brand_id is null and model_id is null)
    or (scope_type='brand' and brand_id is not null and model_id is null)
    or (scope_type='model' and brand_id is null and model_id is not null))
);
create index if not exists repair_price_adjustments_active_idx on public.repair_price_adjustments(active,scope_type,brand_id,model_id,component_code);
alter table public.repair_pricing_settings enable row level security;
alter table public.repair_price_adjustments enable row level security;
revoke all on public.repair_pricing_settings, public.repair_price_adjustments from anon, authenticated;
grant all on public.repair_pricing_settings, public.repair_price_adjustments to service_role;


