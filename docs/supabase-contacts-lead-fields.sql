-- Execute no SQL Editor do Supabase (uma vez).
-- Campos do briefing do formulário do site (origem Site).

alter table public.contacts
  add column if not exists message text;

alter table public.contacts
  add column if not exists company text;

alter table public.contacts
  add column if not exists project_interest text;

alter table public.contacts
  add column if not exists hosting_needs text;