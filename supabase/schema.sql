-- VISA WORLD — Supabase schema
-- Run in the Supabase SQL editor. Public read, server-side writes only.

create extension if not exists "pgcrypto";

create table if not exists public.countries (
  iso2 text primary key check (char_length(iso2) = 2),
  name text not null,
  region text,
  subregion text,
  official_immigration_url text,
  updated_at timestamptz not null default now()
);

create table if not exists public.visa_rules (
  passport_iso2 text not null,
  destination_iso2 text not null,
  requirement text not null,
  category text not null default 'unknown'
    check (category in ('visa-free','voa','evisa','eta','required','no-admission','unknown','home')),
  max_stay_days integer check (max_stay_days is null or max_stay_days > 0),
  source_url text not null default 'https://www.passportindex.org/',
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','verified','needs-review')),
  last_verified date,
  updated_at timestamptz not null default now(),
  primary key (passport_iso2, destination_iso2),
  constraint visa_rules_passport_fk foreign key (passport_iso2) references public.countries(iso2) on delete cascade,
  constraint visa_rules_destination_fk foreign key (destination_iso2) references public.countries(iso2) on delete cascade
);

create table if not exists public.visa_rule_history (
  id bigint generated always as identity primary key,
  passport_iso2 text not null,
  destination_iso2 text not null,
  old_requirement text,
  new_requirement text not null,
  source_url text,
  changed_at timestamptz not null default now()
);

create table if not exists public.visa_updates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  destination_iso2 text references public.countries(iso2) on delete set null,
  passports text[] not null default '{}',
  change_type text not null,
  old_requirement text,
  new_requirement text,
  summary text not null,
  effective_date date,
  end_date date,
  source_url text not null,
  source_label text,
  last_verified date,
  logged_at date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists visa_rules_destination_idx on public.visa_rules(destination_iso2);
create index if not exists visa_rules_category_idx on public.visa_rules(category);
create index if not exists visa_rules_unverified_idx on public.visa_rules(verification_status) where verification_status <> 'verified';
create index if not exists visa_rule_history_pair_idx on public.visa_rule_history(passport_iso2, destination_iso2, changed_at desc);
create index if not exists visa_updates_effective_idx on public.visa_updates(effective_date desc);
create index if not exists visa_updates_destination_idx on public.visa_updates(destination_iso2);
create index if not exists visa_updates_passports_idx on public.visa_updates using gin(passports);

alter table public.countries enable row level security;
alter table public.visa_rules enable row level security;
alter table public.visa_rule_history enable row level security;
alter table public.visa_updates enable row level security;

-- Anyone may read. Only the service role (which bypasses RLS) may write.
drop policy if exists "public read countries" on public.countries;
create policy "public read countries" on public.countries for select using (true);
drop policy if exists "public read visa_rules" on public.visa_rules;
create policy "public read visa_rules" on public.visa_rules for select using (true);
drop policy if exists "public read visa_rule_history" on public.visa_rule_history;
create policy "public read visa_rule_history" on public.visa_rule_history for select using (true);
drop policy if exists "public read visa_updates" on public.visa_updates;
create policy "public read visa_updates" on public.visa_updates for select using (true);

-- Helpful read-only view for API consumers.
create or replace view public.accessible_destinations as
select passport_iso2, destination_iso2, requirement, category, max_stay_days,
       source_url, verification_status, last_verified
from public.visa_rules
where category in ('visa-free', 'voa');