# Vencimentos de serviços (CRM)

OAuth do Google Agenda **não foi refeito**. Continuam valendo:

- `https://www.identidadeweb.com/api/google/calendar/callback`
- `/api/google/calendar/connect`
- tabela `google_calendar_accounts`

## SQL (obrigatório)

No SQL Editor do Supabase, rode `docs/supabase-service-renewals.sql`.

Isso cria `service_renewals`, `notification_settings` e `notification_log`, e copia domínios já cadastrados em clientes.

## Variáveis de ambiente

Já usadas (não inventar valores):

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI` (opcional)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Opcionais, só quando for autorizar WhatsApp Cloud API oficial:

- `WHATSAPP_CLOUD_TOKEN`
- `WHATSAPP_CLOUD_PHONE_ID`
Sem essas do WhatsApp, o envio **permanece desligado**. Os lembretes do Google Agenda seguem funcionando. Tentativas de sync pendentes rodam ao abrir o CRM.

## Testar

1. Rode o SQL.
2. CRM → **Vencimentos** → **+ Vencimento**.
3. Com a Agenda conectada, o evento aparece no Google (título `Vencimento de domínio: Nome`).
4. Edite a data: o mesmo evento é atualizado (sem duplicar).
5. **Renovar** pede `AAAA-MM-DD` e atualiza a Agenda.
6. **Cancelar** / **Excluir** remove o evento.
7. Lembrete de 30 dias vira um evento auxiliar, se a data ainda não passou.
8. Sem Agenda conectada, o status fica pendente; **Sincronizar** tenta de novo.

Teste automático local:

`node scripts/renewals-logic.test.mjs`

## Publicar

Commit + push em `main` (GitHub Pages + Vercel). Depois do SQL, faça um refresh no CRM.
