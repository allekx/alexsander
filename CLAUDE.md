# CLAUDE.md — Identidade Web

Guia de desenvolvimento do site institucional da **Identidade Web** (criação de sites profissionais, link na bio e presença digital para pequenas empresas no Brasil). Site público em **`https://www.identidadeweb.com/`** (GitHub Pages, `CNAME` → `www.identidadeweb.com`). Apex `identidadeweb.com` redireciona para `www` (308). Canônicos, sitemap, JSON-LD e links públicos usam o host `www`.

### Produção (estado atual)

- **Deploy (Vercel + GitHub):** `www` serve HTML/CSS/JS e `/api/*` pela **Vercel** (Hobby). Push em `main` dispara o deploy. GitHub Pages/`CNAME` permanece no repo.
- **CRM no ar:** login, funil, clientes, financeiro, **vencimentos**, modo escuro, Google Agenda (OAuth).
- **Verificado em produção:** `robots.txt`, `sitemap.xml` (24 URLs), `llms.txt`, WebP (portfólio, Bob, hero, logo no header), `/api/renewals` (401 sem login).
- **Google Search Console:** propriedade conectada; sitemap `sitemap.xml` enviado.
- **Sitemap público:** `https://www.identidadeweb.com/sitemap.xml`
- **Bing Webmaster Tools (opcional, manual):** ver seção [Bing](#bing-webmaster-tools-opcional) abaixo.

---

## Visão geral do projeto

- **Stack:** HTML5 + CSS3 + JavaScript puro. **Sem build no site** (raiz sem `package.json`). Ferramentas pontuais opcionais em `scripts/` (ex.: `phase9-validate.mjs`).
  - `index.html` e `bio/index.html`: CSS e JS **embutidos**.
  - Cases (`projetos/`), serviços (`servicos/`) e artigos (`conteudos/`): CSS e JS **compartilhados** (`projetos/case.css` + `projetos/case.js`).
- **Fontes:** Google Fonts, **Inter** (corpo) + **Sora** (títulos).
- **Sem imagens de background na seção de logos** (decisão deliberada).
- **Oferta padrão:** site profissional **sempre com link na bio** no mesmo pacote (formulário usa `estrutura-web`; slugs legados `site-institucional` / `link-bio` ainda aceitos na API).

### Infraestrutura (não é só GitHub + Vercel)

| Papel | Serviço | O que hospeda |
|--------|---------|----------------|
| Código | **GitHub** | Repositório; push dispara deploy do site estático |
| Site público | **GitHub Pages** | HTML/CSS/JS (`CNAME` → `www.identidadeweb.com`) |
| API `/api/*` + site `www` | **Vercel** (Hobby) | Handlers em `api/*.js` e `api/google/calendar/*.js`. Código compartilhado em `lib/` (**fora** de `api/`). |
| Dados + login CRM | **Supabase** | `contacts`, `clients`, `client_billing`, `google_calendar_accounts`, `service_renewals`, `notification_settings`, `notification_log`; Auth para `login/` e `crm/` |
| DNS | Registrador do domínio | `www` → Vercel/Pages; apex → redirect `www` (308) |

- Bob, formulário `#contato` e CRM usam **`https://www.identidadeweb.com/api/...`**.
- **Hobby: no máximo 12 serverless functions.** Cada `.js` dentro de `api/` conta (hoje: 10). Helpers ficam em `lib/`, nunca em `api/lib/`. Sem isso o deploy falha em ~3s em «Deploying outputs».
- **Não usar `vercel.json` com crons** neste plano. Retry de sync de vencimentos roda ao abrir o CRM (`GET /api/renewals`).
- Handlers: `module.exports = async function handler(req, res)`.
- **Variáveis na Vercel:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Opcional: `GOOGLE_REDIRECT_URI` (padrão `https://www.identidadeweb.com/api/google/calendar/callback`), `PUBLIC_SITE_URL`, `GOOGLE_STATE_SECRET`. WhatsApp Cloud (desligado até configurar): `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_CLOUD_PHONE_ID`.
- SQL (uma vez, mesmo projeto da `SUPABASE_URL`): `docs/supabase-contacts-lead-fields.sql`, `docs/supabase-crm-funnel-clients.sql` (funil + `clients` + **`client_billing`**), `docs/supabase-google-calendar.sql`, `docs/supabase-service-renewals.sql` (inclui `client_billing` se só rodou vencimentos antes). Atalho só financeiro: `docs/supabase-client-billing.sql`.
- **Auth (login/CRM):** Site URL e Redirect URLs no Supabase: `https://www.identidadeweb.com/login/`. Ver `docs/supabase-auth-urls.md`.
- **Google Agenda:** URL de callback **exata** no Cloud Console: `https://www.identidadeweb.com/api/google/calendar/callback`. App em teste: adicionar o e-mail em Audience → usuários de teste. Guia: `docs/google-calendar-oauth.md`. Token de teste do Google pode expirar em ~7 dias.

### Estrutura de arquivos

```
├── index.html                    ← Home (Bob, formulário Site, oferta, JSON-LD)
├── bio/index.html                ← Link na bio
├── servicos/                     ← 10 páginas de serviço
├── conteudos/                    ← Hub + 8 artigos
├── projetos/                     ← Cases + case.css + case.js
├── assets/                       ← PNG originais + `.webp` (logo, portfólio, Bob, hero)
├── api/                          ← contact, crm, clients, finance, public-config, renewals, notify-settings
├── api/google/calendar/          ← connect, callback, account (OAuth Agenda)
├── lib/                          ← crm-auth, google-calendar, renewal-utils, notify (não é função Vercel)
├── js/crm-app.js
├── js/crm-renewals.js            ← módulo vencimentos
├── js/theme.js + js/theme.css    ← modo escuro (CRM + login)
├── js/auth.js                    ← login/CRM
├── login/index.html              ← entrar + nova senha (link do e-mail)
├── login/esqueci-senha.html      ← recuperação por e-mail
├── crm/index.html                ← noindex, nofollow
├── robots.txt
├── sitemap.xml                   ← 24 URLs indexáveis
├── llms.txt
├── CNAME
├── .gitignore
├── scripts/                      ← phase9-validate.mjs, renewals-logic.test.mjs
├── docs/supabase-contacts-lead-fields.sql
├── docs/supabase-crm-funnel-clients.sql
├── docs/supabase-client-billing.sql   ← só tabela financeiro (se CRM já tem clients)
├── docs/supabase-google-calendar.sql
├── docs/supabase-service-renewals.sql
├── docs/supabase-auth-urls.md
├── docs/google-calendar-oauth.md
├── docs/vencimentos.md
└── prints/                       ← uso interno, fora do sitemap
```

> Arquivos com espaços/parênteses usam URL-encoding no HTML (ex.: `assets/elite%20corte.png`).

### Páginas de serviço (`servicos/`)

- Dez slugs documentados; canonical `https://www.identidadeweb.com/servicos/…`, JSON-LD `Service` + FAQ.

### Central de conteúdos (`conteudos/`)

- Hub + 8 artigos; malha com `servicos/`. Sem métricas inventadas nem garantias de ranking/IA.

---

## O que já foi implementado

### Header / Menu
- Menu: Solução, Projetos, Serviços, **Conteúdos**, **Diferenciais** (`#numeros`), Contato.
- Mobile: drawer + overlay (<900px).

### Seção `#servicos`
- 10 `.service-card` → `servicos/*.html`.
- **Ver mais:** `#servicos-ver-mais`; 4 cards (mobile) / 6 (≥640px) até expandir. HTML completo no DOM (SEO).

### Seção `#numeros` (Diferenciais)
- `.stat-card` navy, kicker, CTA `.stats-cta` → `conteudos/`. Sem contadores fictícios.

### Oferta, portfólio, cases
- `#oferta`: 4 soluções (valores no guia; não alterar sem pedido).
- Cases: Shekinah, Celus, Loja LM. Sem depoimentos fictícios na home.

### Seção de contato (`#contato`)
- Classe `.contact-section`: grid **intro** (copy + bullets + CTA WhatsApp) + **formulário** (`.contact-form-panel`).
- Copy atual da intro (editável no HTML): kicker «Contato», título «Me conta o que você precisa», lead «Criamos sua identidade na web sem complicação.»

### Formulário do site (`#site-contact-form`)
- Título do card: «Ou deixe seus dados aqui». Form enxuto: **nome**, **WhatsApp** (11 dígitos, máscara), **empresa** (opcional), **projeto** (select), **domínio e hospedagem** (select).
- Valores `project_interest`: `estrutura-web` (Site + link na bio), `loja-online`, `sob-medida`, `outros`.
- Valores `hosting_needs`: `preciso`, `ja-tenho`, `nao-sei`.
- Envio: `POST /api/contact` com `{ name, phone, source: 'Site', company?, project_interest, hosting_needs }` → Supabase `contacts`.
- Campo `message` existe na API/CRM, mas **não** está no formulário da home (pode voltar depois).
- Honeypot `#site-contact-hp` (`name="website"`). CTA WhatsApp na coluna esquerda.
- **Zoho removido**; não reintroduzir iframe.

### CRM (`crm/index.html` + APIs)
- Acesso: `/login/` → `/crm/`. **Menu:** Dashboard, Funil, Clientes, Financeiro, **Vencimentos**.
- **Funil:** leads em colunas por etapa; **origem** Site/Bob/Manual nos filtros (chips).
- **Clientes:** `/api/clients` (nome, empresa, contato, domínio, validade, ferramentas).
- **Financeiro:** `/api/finance` → Supabase `client_billing` (cliente, ciclo `mensal`/`anual`, valor, `payment_date`). Formulário: campo **Valor (R$)** com máscara estilo banco (só dígitos; centavos → reais; envio numérico à API). Se a tabela não existir no Supabase, API retorna 503 com instrução de SQL e o painel mostra `#finance-setup-hint`.
- **Vencimentos:** `/api/renewals` (vários serviços por cliente: domínio, hospedagem, SSL, contrato, licença, manutenção, outros). Sync automático com Google Agenda (criar, atualizar, cancelar, renovar). Lembretes 15/7/1/0 no evento; 30 dias em evento auxiliar. Front: `js/crm-renewals.js`.
- **Modo escuro:** interruptor sol/lua; `localStorage` `iw-theme`; `js/theme.js`.
- **Sino:** avisos de serviços a vencer (30 dias). Conectar Agenda: `/api/google/calendar/connect` → callback `/api/google/calendar/callback`.
- **Notificações WhatsApp:** UI em Vencimentos (`/api/notify-settings`). Provedor oficial desligado até `WHATSAPP_CLOUD_*`. Sem libs de WhatsApp Web/QR.
- Leads: `/api/crm`. Formulário da home → `POST /api/contact`, `source: Site`.
- SQL (ordem sugerida): `supabase-contacts-lead-fields.sql` → `supabase-crm-funnel-clients.sql` (obrigatório para **financeiro**) → `supabase-google-calendar.sql` → `supabase-service-renewals.sql`. Quem rodou só vencimentos sem funil completo: `supabase-client-billing.sql` ou trecho `client_billing` no CRM SQL.
- Front: `js/crm-app.js` + `js/crm-renewals.js`. Auth: JWT + `js/auth.js`.

### SEO técnico (raiz)
- **`robots.txt`:** busca e bots de resposta/citação (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `ChatGPT-User`, `Perplexity*`, `Claude*`) com `Allow: /`. **`Disallow: /api/`**. Bots de **treinamento** com `Disallow: /`: `GPTBot`, `Google-Extended`, `CCBot`, `anthropic-ai`, `Bytespider`.
- `sitemap.xml`: 24 URLs públicas.
- `llms.txt`: referência institucional; não garante indexação nem citação em IAs.

### Desempenho (imagens)
- Logo: `assets/logo identidade web.webp` + PNG fallback em `<picture>` no `.logo-mark` (e bio). Favicon/OG mantêm PNG.
- Portfólio, hero e Bob: WebP + `<picture>` ou fallback no JS do Bob.

### Bob (assistente)
- Classes `.bob-` apenas; IIFE no `index.html`.
- Fluxo: nome → telefone (11 dígitos) → mensagem de agradecimento → fecha. **Não abre WhatsApp** sozinho.
- Após telefone válido: `POST /api/contact` com `{ name, phone, source: 'Bob' }`. Erro só no `console` se a API falhar.

### Bio
- Compacta, navy + azul. WhatsApp `5592992534622`.

---

## WhatsApp do site

- Número: `5592992534622`
- Classe: `.wa-link` | Flutuante: `.wa-float`

---

## Bing Webmaster Tools (opcional)

Passos manuais (não há arquivo no repo):

1. [Bing Webmaster Tools](https://www.bing.com/webmasters) → adicionar site `https://www.identidadeweb.com/`
2. Verificar (importar do Google Search Console ou meta tag/DNS).
3. Enviar sitemap: `https://www.identidadeweb.com/sitemap.xml`
4. Revisar relatórios de URLs e SEO periodicamente.

---

## Decisões de design

| Tema | Decisão |
|------|---------|
| Paleta | Navy `#0A2540` + azul `#3B82F6` |
| Copy | Curta, premium, **sem travessão** |
| Textos no CRM | **Sem parágrafos explicativos**; vazio ou frase mínima (erro curto, rótulo). Detalhes ficam em `docs/`, não na UI |
| Bob | Visual + captura; API Supabase quando hospedada |
| `robots.txt` | Treino bloqueado; busca e IA-on-demand liberados |
| Formulário `#contato` | Integrado ao CRM via `/api/contact` (origem Site) |
| Infra | Vercel (`www` + `api/`) + Supabase (dados/auth) + Google Agenda (OAuth) |
| Vercel Hobby | Helpers em `lib/`; máx. 12 funções em `api/` |
| WhatsApp no CRM | Só Cloud API oficial, se configurada; senão só Agenda |
| Valor no financeiro | Máscara centavos→reais no front; `validateAmount` aceita número ou pt-BR na API |

---

## Problemas conhecidos / pendências

- [x] Logo do header em WebP (`logo identidade web.webp`).
- [x] Formulário próprio no `#contato` (substitui Zoho).
- [x] Funil, clientes, financeiro, dashboard, modo escuro.
- [x] Google Agenda (callback + env na Vercel). App OAuth em **teste** (usuários de teste no Cloud).
- [x] Módulo vencimentos no ar (`/api/renewals`).
- [ ] Rodar `docs/supabase-contacts-lead-fields.sql` se as colunas do briefing ainda faltarem.
- [ ] Rodar `docs/supabase-google-calendar.sql` e `docs/supabase-service-renewals.sql` no **mesmo** projeto `SUPABASE_URL` (se ainda não rodou).
- [ ] Rodar `client_billing` no Supabase antes de usar Financeiro (`docs/supabase-crm-funnel-clients.sql` ou `docs/supabase-client-billing.sql`). Erro sem tabela: mensagem no CRM, não só log na Vercel.
- [x] Política de bots de treinamento no `robots.txt`.
- [x] Documentação Bing (checklist acima).
- [ ] Monitorar indexação no GSC (`servicos/`, `conteudos/`).
- [ ] Favicon ainda aponta para PNG grande (opcional: export 32×32 dedicado).
- [ ] Pasta `prints/` (uso interno).
- [ ] Bio sem link “Conteúdos” no menu (opcional).
- [ ] WhatsApp Cloud API (opcional; não ativar envio pago sem pedido).

---

## Instruções para continuar

- **Nada de build** no site público.
- **Bob:** não alterar fluxo nem ligar ao WhatsApp automático sem pedido explícito.
- **Oferta:** não alterar valores.
- **Não redesenhar o index** ao mexer em cases/serviços/conteúdos, exceto ajustes pontuais nas seções documentadas.
- **Commit:** o usuário comita. Mensagens em pt-BR.
- **Validação:** `node scripts/phase9-validate.mjs`. Regras de vencimento: `node scripts/renewals-logic.test.mjs`.
- **API:** alterações em `api/` e `lib/` exigem deploy na **Vercel**. Testar formulário/Bob/CRM com SQL aplicado no mesmo projeto Supabase da Vercel (`client_billing` para lançamentos financeiros).
- **Google Agenda / vencimentos:** não recriar OAuth; reutilizar `lib/google-calendar.js` e o callback já documentado.
- **Deploy Hobby:** se falhar em ~3s em Deploying outputs, contar funções em `api/` (limite 12) e não colocar utilitários lá.