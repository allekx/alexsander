# CLAUDE.md — Identidade Web

Guia de desenvolvimento do site institucional da **Identidade Web** (criação de sites profissionais, link na bio e presença digital para pequenas empresas no Brasil). Site público em **`https://www.identidadeweb.com/`** (GitHub Pages, `CNAME` → `www.identidadeweb.com`). Apex `identidadeweb.com` redireciona para `www` (308). Canônicos, sitemap, JSON-LD e links públicos usam o host `www`.

### Produção (estado atual)

- **Deploy:** fases 1–9 publicadas em GitHub Pages (home, bio, cases, serviços, conteúdos, SEO técnico).
- **Verificado em produção:** `robots.txt`, `sitemap.xml` (24 URLs), `llms.txt`, WebP do portfólio/Bob.
- **Google Search Console:** propriedade conectada; sitemap `sitemap.xml` enviado e OK.
- **Sitemap público:** `https://www.identidadeweb.com/sitemap.xml`

---

## Visão geral do projeto

- **Stack:** HTML5 + CSS3 + JavaScript puro. **Sem build no site** (raiz sem `package.json`). Ferramentas pontuais opcionais em `scripts/` (ex.: validação pós-deploy).
  - `index.html` e `bio/index.html`: CSS e JS **embutidos**.
  - Cases (`projetos/`), serviços (`servicos/`) e artigos (`conteudos/`): CSS e JS **compartilhados** (`projetos/case.css` + `projetos/case.js`).
- **Deploy:** GitHub Pages (arquivo `CNAME` → `www.identidadeweb.com`).
- **Fontes:** Google Fonts, **Inter** (corpo) + **Sora** (títulos).
- **Sem imagens de background na seção de logos** (decisão deliberada).

### Estrutura de arquivos

```
├── index.html                    ← Home (Bob, oferta, JSON-LD Organization/Services)
├── bio/index.html                ← Link na bio
├── servicos/                     ← 10 páginas de serviço (FAQ + JSON-LD Service)
├── conteudos/                    ← Hub + 8 artigos (Article + FAQ + malha com serviços)
├── projetos/                     ← Cases + case.css + case.js
├── assets/                       ← PNG originais + variantes `.webp` (portfólio, Bob, hero)
├── api/                          ← contact.js, crm.js (robots: Disallow /api/)
├── js/auth.js                    ← login/CRM (páginas com noindex)
├── login/index.html              ← noindex, nofollow
├── crm/index.html                ← noindex, nofollow
├── robots.txt
├── sitemap.xml                   ← 24 URLs indexáveis públicas
├── llms.txt                      ← Referência institucional (sem garantia de citação em IAs)
├── CNAME
├── .gitignore                    ← ignora scripts/node_modules/
├── scripts/                      ← validação (phase9-validate.mjs), opcional
└── prints/                       ← uso interno, não no sitemap
```

> Arquivos com espaços/parênteses usam URL-encoding no HTML (ex.: `assets/elite%20corte.png`). Preserve esse padrão.

### Páginas de serviço (`servicos/`)

- `sites-profissionais.html`, `landing-pages.html`, `sites-institucionais.html`, `lojas-virtuais.html`, `link-na-bio.html`, `seo-google.html`, `seo-local-google-maps.html`, `visibilidade-em-ias.html`, `sistemas-personalizados.html`, `automacao-empresarial.html`
- Cada uma: canonical absoluto `https://www.identidadeweb.com/servicos/…`, meta `index, follow`, bloco JSON-LD (`WebPage`, `Service` com `@id` alinhado à home, `BreadcrumbList`, `FAQPage`).
- Malha: cartões “Serviços relacionados” e, onde couber, “Conteúdo” apontando para artigos em `conteudos/`.

### Central de conteúdos (`conteudos/`)

- Hub: `conteudos/index.html` → canonical `https://www.identidadeweb.com/conteudos/`
- Artigos: como aparecer no Google, preço de site, Google Maps, IAs, automação, landing vs institucional, sistemas personalizados, SEO local.
- JSON-LD: `CollectionPage` (hub), `Article` + `FAQPage` (artigos), autor `https://www.identidadeweb.com/#founder`, datas reais de publicação no HTML.
- Copy: sem métricas inventadas, sem promessa de #1 no Google ou recomendação garantida em IAs.

---

## O que já foi implementado

### Header / Menu
- Header fixo com faixa azul de 3px.
- Sem rolagem: barra branca full-width, 2rem de margem, cantos retos.
- Scrolled: `.header-inner` vira pill. Header `z-index: 100`.
- Menu: Solução, Projetos, Serviços, **Conteúdos**, **Diferenciais** (`#numeros`), Contato.
- CTA WhatsApp: `.main-nav .nav-cta` (especificidade maior que `.main-nav a`).
- Mobile (<900px): drawer + overlay. Overlay `z-index: 80`, drawer `90`.

### Hero, logos, portfólio, cases, seções
- Hero navy, CTA único.
- Logos em marquee CSS + JS (espaçamento em `margin-right` nos itens).
- Portfólio `#projetos`: Shekinah, Celus, Loja LM.
- Cases em `projetos/` com a mesma identidade.
- Problema, solução, **serviços** (`#servicos`), **Diferenciais** (`#numeros`).
- **Sem seção de depoimentos fictícios** na home.

### Seção `#servicos` (“Estrutura digital completa…”)
- Grid de **10** `.service-card` com links para `servicos/*.html`.
- **Ver mais:** `.services-grid-wrap` + botão `#servicos-ver-mais` (`.services-more-btn` com seta). Recolhido mostra **4 cards** (mobile) ou **6** (≥640px); expandido mostra todos. Degradê `.services-grid-fade` no estado recolhido. Toggle em JS no `index.html` (`aria-expanded`). **Todo o HTML dos cards permanece no DOM** (SEO).

### Seção `#numeros` (Diferenciais — menu “Diferenciais”)
- Fundo navy, faixa azul no topo, kicker `.stats-kicker`, título “O que sustenta nosso trabalho”.
- Três `.stat-card` (ícone azul `.stat-card__icon`, borda glass, hover alinhado à seção Problema). Pilares qualitativos, **sem contadores** inventados.
- CTA `.stats-cta` (pill) → `conteudos/`. Link inline `.stats-inline-link` para `#oferta` no primeiro card.
- **Oferta `#oferta`:** 4 soluções (não tabela SaaS).
  1. Landing Page: R$ 400 a R$ 600. Domínio/hospedagem **não** inclusos.
  2. Site Institucional: R$ 900 a R$ 1.400. Domínio/hospedagem **não** inclusos.
  3. Estrutura Completa (destaque): R$ 3,90 no 1º mês, depois R$ 89/mês. Anual R$ 890 (de R$ 1.068, economia R$ 178). Domínio/hospedagem **inclusos**.
  4. Projetos Sob Medida: a combinar.
- Layout da oferta: 1 coluna no celular, **2×2 no notebook (≥700px)**.
- CTA final + iframe Zoho.

### SEO técnico (raiz)
- `robots.txt`: `Allow: /` para `*` e bots nomeados (Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, Perplexity*, Claude*); `Disallow: /api/`; `Sitemap: https://www.identidadeweb.com/sitemap.xml`.
- `sitemap.xml`: **24 URLs** (home, bio, 3 cases, 10 serviços, hub + 8 artigos). Não inclui login/CRM.
- Home: canonical, OG, JSON-LD rico (`Organization`, `#founder`, `WebSite`, serviços, ofertas). Todos os `@id` usam `https://www.identidadeweb.com/#…`.
- `llms.txt`: espelho institucional; **não** é garantia de indexação ou recomendação por IAs.
- **Desempenho:** PNGs pesados do portfólio, hero e Bob têm variantes `.webp` com `<picture>` ou fallback no JS do Bob; PNGs originais mantidos no repo.

### Bio (`bio/index.html`)
- Link na bio **navy + azul**, compacta, **sem rolagem** no celular.
- WhatsApp: `5592992534622`.

### Bob (assistente no `index.html`)
Widget flutuante comercial. Classes só com prefixo `.bob-`. IIFE próprio, separado do JS do site.

**Fluxo atual:** nome → WhatsApp mascarado → agradecimento e fecha; **não** abre WA nem persiste em backend.

**Posição:** mobile superior direito (`top: 5.5rem`, `z-index: 90`); desktop inferior direito à esquerda do `.wa-float`.

---

## WhatsApp do site

- Número: `5592992534622`
- URL: `https://wa.me/5592992534622?text=...`
- Classe: `.wa-link`
- Mensagem padrão: `Olá, quero criar minha estrutura digital com a Identidade Web`
- Botão flutuante: `.wa-float` (`z-index: 200`)

---

## Decisões de design

| Tema | Decisão |
|------|---------|
| Paleta | Navy `#0A2540` + azul `#3B82F6` (index, cases, bio, serviços, conteúdos). |
| Tipografia | Sora (títulos) + Inter (corpo). |
| Copy | Curta, premium, **sem travessão**. |
| Oferta | 4 soluções. Completa em destaque. Mobile 1 coluna, notebook 2×2. |
| Bob | Assistente visual. Não envia dados ainda. |
| Home `#servicos` | Grid recolhível “Ver mais serviços”; não remover cards do HTML. |
| Home `#numeros` | Cards navy com ícone; sem métricas fictícias. |

---

## Problemas conhecidos / pendências

- [x] **Deploy** fases 1–9 em `https://www.identidadeweb.com/`.
- [x] **DNS / host:** apex → `www`; `CNAME` = `www.identidadeweb.com`.
- [x] **Search Console:** propriedade conectada; sitemap enviado.
- [ ] **Home (repo):** após alterações em `#servicos` (ver mais) e `#numeros` (stat-cards), fazer deploy do `index.html` atualizado.
- [ ] Monitorar indexação (GSC: Páginas / Desempenho) das URLs novas em `servicos/` e `conteudos/`.
- [ ] Bing Webmaster Tools (opcional): mesmo sitemap.
- [ ] Enviar nome/telefone do Bob para backend.
- [ ] Reduzir peso de `assets/logo identidade web.png` (WebP ou export menor) sem mudar visual do header.
- [ ] Iframe Zoho e pasta `prints/`.
- [ ] Bio sem item “Conteúdos” no menu (opcional).
- [ ] Política explícita para bots de **treino** de IA em `robots.txt` (só se decidir restringir; busca e bots de resposta permanecem liberados).

---

## Instruções para continuar

- **Nada de build.** Index e bio: CSS/JS no HTML. Cases, serviços e conteúdos: `projetos/case.css` e `projetos/case.js`.
- **Bob:** só classes `.bob-`. Não cobrir o header no mobile.
- **Não redesenhar o index** ao mexer em cases, serviços ou conteúdos. Exceções já consolidadas: `#servicos` (ver mais) e `#numeros` (stat-cards).
- **`#servicos` / `#numeros`:** manter classes documentadas acima; preferir ajustes de copy/espacamento a mudança de layout sem pedido explícito.
- **Oferta:** não alterar valores.
- **Copy:** sem travessão. Sem métricas ou garantias de ranking/IA não comprovadas.
- **Commit:** o usuário comita. Mensagens curtas em pt-BR.
- **Diagnóstico local:** `python -m http.server <porta>` ou servidor estático equivalente.
- **Validação local (domínio/sitemap):** `node scripts/phase9-validate.mjs` na raiz do repo.