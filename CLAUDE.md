# CLAUDE.md — Identidade Web

Guia de desenvolvimento do site institucional da **Identidade Web** (criação de sites profissionais, link na bio e presença digital para pequenas empresas no Brasil). Site público em **`https://www.identidadeweb.com/`** (GitHub Pages, `CNAME` → `www.identidadeweb.com`). Apex `identidadeweb.com` redireciona para `www` (308). Canônicos, sitemap, JSON-LD e links públicos usam o host `www`.

### Produção (estado atual)

- **Deploy:** fases 1–9 + melhorias da home (serviços ver mais, diferenciais, formulário de contato, logo WebP) quando publicadas no GitHub Pages.
- **Verificado em produção:** `robots.txt`, `sitemap.xml` (24 URLs), `llms.txt`, WebP (portfólio, Bob, hero, logo no header).
- **Google Search Console:** propriedade conectada; sitemap `sitemap.xml` enviado.
- **Sitemap público:** `https://www.identidadeweb.com/sitemap.xml`
- **Bing Webmaster Tools (opcional, manual):** ver seção [Bing](#bing-webmaster-tools-opcional) abaixo.

---

## Visão geral do projeto

- **Stack:** HTML5 + CSS3 + JavaScript puro. **Sem build no site** (raiz sem `package.json`). Ferramentas pontuais opcionais em `scripts/` (ex.: `phase9-validate.mjs`).
  - `index.html` e `bio/index.html`: CSS e JS **embutidos**.
  - Cases (`projetos/`), serviços (`servicos/`) e artigos (`conteudos/`): CSS e JS **compartilhados** (`projetos/case.css` + `projetos/case.js`).
- **Deploy:** GitHub Pages (arquivo `CNAME` → `www.identidadeweb.com`).
- **API de contatos (Bob):** `api/contact.js` (serverless, ex.: Vercel) + Supabase. **Não roda no GitHub Pages estático**; o Bob faz `POST /api/contact` na mesma origem quando a API está publicada.
- **Fontes:** Google Fonts, **Inter** (corpo) + **Sora** (títulos).
- **Sem imagens de background na seção de logos** (decisão deliberada).

### Estrutura de arquivos

```
├── index.html                    ← Home (Bob, formulário Site, oferta, JSON-LD)
├── bio/index.html                ← Link na bio
├── servicos/                     ← 10 páginas de serviço
├── conteudos/                    ← Hub + 8 artigos
├── projetos/                     ← Cases + case.css + case.js
├── assets/                       ← PNG originais + `.webp` (logo, portfólio, Bob, hero)
├── api/                          ← contact.js (Bob/Supabase), crm.js
├── js/auth.js                    ← login/CRM
├── login/index.html              ← noindex, nofollow
├── crm/index.html                ← noindex, nofollow
├── robots.txt
├── sitemap.xml                   ← 24 URLs indexáveis
├── llms.txt
├── CNAME
├── .gitignore
├── scripts/                      ← validação opcional
├── docs/supabase-contacts-lead-fields.sql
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

### Formulário de contato (`#contato`)
- Card `.contact-form-panel` com `#site-contact-form`: nome, WhatsApp (11 dígitos), mensagem opcional.
- Envio: `POST /api/contact` com `{ name, phone, source: 'Site', company?, project_interest, hosting_needs, message? }` → Supabase `contacts`.
- Layout em duas colunas (intro + briefing); campos: empresa, interesse, domínio/hospedagem (chips).
- Origens no CRM: **Bob**, **Site**, **Manual**.
- Honeypot `#site-contact-company` (anti-spam simples). WhatsApp continua como CTA acima do formulário.
- **Supabase:** rodar uma vez `docs/supabase-contacts-lead-fields.sql` (`message`, `company`, `project_interest`, `hosting_needs`).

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
| Bob | Visual + captura; API Supabase quando hospedada |
| `robots.txt` | Treino bloqueado; busca e IA-on-demand liberados |
| Formulário `#contato` | Integrado ao CRM via `/api/contact` (origem Site) |

---

## Problemas conhecidos / pendências

- [x] Logo do header em WebP (`logo identidade web.webp`).
- [x] Formulário próprio no `#contato` (substitui Zoho).
- [ ] Rodar `docs/supabase-contacts-lead-fields.sql` no Supabase (colunas do briefing).
- [x] Política de bots de treinamento no `robots.txt`.
- [x] Documentação Bing (checklist acima).
- [ ] Confirmar em produção: API `/api/contact` (Vercel ou equivalente) + variáveis `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] Publicar commit com estas alterações se ainda não estiverem no ar.
- [ ] Monitorar indexação no GSC (`servicos/`, `conteudos/`).
- [ ] Favicon ainda aponta para PNG grande (opcional: export 32×32 dedicado).
- [ ] Pasta `prints/` (uso interno).
- [ ] Bio sem link “Conteúdos” no menu (opcional).

---

## Instruções para continuar

- **Nada de build** no site público.
- **Bob:** não alterar fluxo nem ligar ao WhatsApp automático sem pedido explícito.
- **Oferta:** não alterar valores.
- **Não redesenhar o index** ao mexer em cases/serviços/conteúdos, exceto ajustes pontuais nas seções documentadas.
- **Commit:** o usuário comita. Mensagens em pt-BR.
- **Validação:** `node scripts/phase9-validate.mjs`