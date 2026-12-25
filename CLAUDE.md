# CLAUDE.md — Identidade Web

Guia de desenvolvimento do site institucional da **Identidade Web** (criação de sites profissionais, link na bio e presença digital para pequenas empresas no Brasil). Deploy via **GitHub Pages** em **`www.identidadeweb.com`** (`CNAME` na raiz). O apex `identidadeweb.com` deve redirecionar para `www` no DNS/registrador; canônicos, sitemap, JSON-LD e links públicos usam `https://www.identidadeweb.com/`.

---

## Visão geral do projeto

- **Stack:** HTML5 + CSS3 + JavaScript puro. **Sem build tooling, sem package.json, sem dependências.**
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
- Problema, solução, serviços (cards linkam para `servicos/`), seção **Diferenciais** (`#numeros`).
- **Sem seção de depoimentos fictícios** na home.
- **Oferta `#oferta`:** 4 soluções (não tabela SaaS).
  1. Landing Page: R$ 400 a R$ 600. Domínio/hospedagem **não** inclusos.
  2. Site Institucional: R$ 900 a R$ 1.400. Domínio/hospedagem **não** inclusos.
  3. Estrutura Completa (destaque): R$ 3,90 no 1º mês, depois R$ 89/mês. Anual R$ 890 (de R$ 1.068, economia R$ 178). Domínio/hospedagem **inclusos**.
  4. Projetos Sob Medida: a combinar.
- Layout da oferta: 1 coluna no celular, **2×2 no notebook (≥700px)**.
- CTA final + iframe Zoho.

### Seção `#numeros` (Diferenciais)
- Título: “O que sustenta nosso trabalho”.
- Três pilares **qualitativos** (sem contadores 100+ / 95%).
- Link para `conteudos/`.

### SEO técnico (raiz)
- `robots.txt`: `Allow: /` para `*` e bots nomeados (Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, Perplexity*, Claude*); `Disallow: /api/`; `Sitemap:` URL absoluta.
- `sitemap.xml`: home, bio, 3 cases, 10 serviços, hub + 8 artigos (não inclui login/CRM).
- Home: canonical, OG, JSON-LD rico (`Organization`, `#founder`, `WebSite`, serviços, ofertas).
- `llms.txt`: espelho institucional; **não** é garantia de indexação ou recomendação por IAs.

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

---

## Problemas conhecidos / pendências

- [ ] **Deploy:** publicar fases 1–9; validar `robots.txt`, `sitemap.xml`, `llms.txt`, `servicos/`, `conteudos/` em `https://www.identidadeweb.com/`.
- [ ] **DNS/GitHub Pages:** `CNAME` = `www.identidadeweb.com`; apex redirecionando para `www`; Search Console na propriedade `www`.
- [ ] Enviar nome/telefone do Bob para backend.
- [ ] Otimizar PNGs pesados (Bob, cases, logo) sem mudar layout.
- [ ] Iframe Zoho e pasta `prints/`.
- [ ] Bio sem item “Conteúdos” no menu (opcional).

---

## Instruções para continuar

- **Nada de build.** Index e bio: CSS/JS no HTML. Cases, serviços e conteúdos: `projetos/case.css` e `projetos/case.js`.
- **Bob:** só classes `.bob-`. Não cobrir o header no mobile.
- **Não redesenhar o index** ao mexer em cases, serviços ou conteúdos.
- **Oferta:** não alterar valores.
- **Copy:** sem travessão. Sem métricas ou garantias de ranking/IA não comprovadas.
- **Commit:** o usuário comita. Mensagens curtas em pt-BR.
- **Diagnóstico local:** `python -m http.server <porta>` ou servidor estático equivalente.