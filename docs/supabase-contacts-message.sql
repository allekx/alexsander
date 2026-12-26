-- Execute no SQL Editor do Supabase (uma vez).
-- Permite mensagem opcional do formulário do site (origem Site).

alter table public.contacts
  add column if not exists message text;