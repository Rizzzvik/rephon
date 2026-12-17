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
