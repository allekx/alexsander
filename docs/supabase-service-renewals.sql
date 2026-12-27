-- Execute no SQL Editor do Supabase (uma vez).
-- Módulo de vencimentos de serviços + preparação de notificações.
-- Use o mesmo projeto da Vercel (SUPABASE_URL).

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

create table if not exists public.service_renewals (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  service_name text not null,
  service_type text not null check (service_type in ('dominio', 'hospedagem', 'ssl', 'contrato', 'licenca', 'manutencao', 'outros')),
  identifier text,
  expires_on date not null,
  notes text,
  remind_days integer[] not null default '{30,15,7,1,0}',
  status text not null default 'ativo' check (status in ('ativo', 'vencido', 'renovado', 'cancelado')),
  google_event_id text,
  google_nudge_event_id text,
  sync_status text not null default 'pending' check (sync_status in ('pending', 'synced', 'error', 'revoked')),
  sync_error text,
  sync_attempts integer not null default 0,
  next_retry_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists service_renewals_client_id_idx on public.service_renewals (client_id);
create index if not exists service_renewals_expires_on_idx on public.service_renewals (expires_on);
create index if not exists service_renewals_sync_idx on public.service_renewals (sync_status, next_retry_at);

alter table public.service_renewals enable row level security;

create table if not exists public.notification_settings (
  id integer primary key default 1 check (id = 1),
  sender_phone text,
  dest_phone text,
  enabled boolean not null default false,
  remind_days integer[] not null default '{30,15,7,1,0}',
  provider text not null default 'none' check (provider in ('none', 'whatsapp_cloud')),
  updated_at timestamptz not null default now()
);

alter table public.notification_settings enable row level security;

insert into public.notification_settings (id, enabled, provider)
values (1, false, 'none')
on conflict (id) do nothing;

create table if not exists public.notification_log (
  id uuid primary key default gen_random_uuid(),
  renewal_id uuid references public.service_renewals (id) on delete set null,
  channel text not null,
  status text not null,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists notification_log_created_idx on public.notification_log (created_at desc);

alter table public.notification_log enable row level security;

insert into public.service_renewals (
  client_id, service_name, service_type, identifier, expires_on, status, sync_status
)
select
  c.id,
  'Domínio',
  'dominio',
  c.domain,
  c.domain_expires_on,
  'ativo',
  'pending'
from public.clients c
where c.domain_expires_on is not null
  and not exists (
    select 1
    from public.service_renewals r
    where r.client_id = c.id
      and r.service_type = 'dominio'
      and coalesce(r.identifier, '') = coalesce(c.domain, '')
  );
