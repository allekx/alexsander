-- Execute no SQL Editor do Supabase (uma vez).
-- Guarda o token da conta Google Agenda do usuário do CRM.

create table if not exists public.google_calendar_accounts (
  user_id uuid primary key,
  refresh_token text not null,
  access_token text,
  access_token_expires_at timestamptz,
  google_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.google_calendar_accounts enable row level security;
