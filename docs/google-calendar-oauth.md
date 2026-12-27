# Google Agenda no CRM

Callback real do sistema (cole **exatamente** esta URL no Google Cloud):

```
https://www.identidadeweb.com/api/google/calendar/callback
```

Essa rota está em `api/google/calendar/callback.js` (Vercel). Não use outra URL.

## 1. Google Cloud

1. [Google Cloud Console](https://console.cloud.google.com/) → APIs e serviços → Tela de consentimento OAuth.
2. APIs e serviços → Biblioteca → ative **Google Calendar API**.
3. APIs e serviços → Credenciais → **Criar credenciais** → ID do cliente OAuth → tipo **Aplicativo da Web**.
4. **Origens JavaScript autorizadas:**
   - `https://www.identidadeweb.com`
5. **URIs de redirecionamento autorizados:**
   - `https://www.identidadeweb.com/api/google/calendar/callback`
6. Copie o ID do cliente e o segredo.

## 2. Vercel (variáveis de ambiente)

| Variável | Valor |
|----------|--------|
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth |
| `GOOGLE_CLIENT_SECRET` | Segredo do cliente |
| `GOOGLE_REDIRECT_URI` | `https://www.identidadeweb.com/api/google/calendar/callback` |
| `GOOGLE_STATE_SECRET` | texto longo aleatório (opcional; se vazio, usa a service role) |
| `PUBLIC_SITE_URL` | `https://www.identidadeweb.com` (opcional) |

Depois de salvar, faça um novo deploy da API.

## 3. Supabase

Rode `docs/supabase-google-calendar.sql` no SQL Editor.

## 4. Uso no CRM

No sino → **Conectar**. O Google volta para o callback, o backend grava o token e redireciona para `/crm/?gcal=ok`.

Eventos de vencimento de domínio passam a ser criados na agenda da conta conectada. Os lembretes do Google Agenda no celular (e no WhatsApp, se estiver ligado) usam esses eventos.
