-- Execute no SQL Editor do Supabase (uma vez).

alter table public.contacts
  add column if not exists stage text default 'novo';

update public.contacts
  set stage = 'novo'
  where stage is null;

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text,
  contact_phone text,
  contact_email text,
  domain text,
  domain_expires_on date,
  tools text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.client_billing (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  cycle text not null check (cycle in ('mensal', 'anual')),
  amount numeric(12, 2) not null check (amount >= 0),
  payment_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists client_billing_client_id_idx on public.client_billing (client_id);