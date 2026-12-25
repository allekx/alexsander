import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CANONICAL_HOST = 'https://www.identidadeweb.com';
const LEGACY = 'https://identidadeweb.com/';
const PRIVATE = ['login/index.html', 'crm/index.html'];

const issues = [];
const add = (level, msg) => issues.push({ level, msg });

function walkHtml(dir, acc = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git') continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkHtml(p, acc);
    else if (ent.name.endsWith('.html')) acc.push(p);
  }
  return acc;
}

const htmlFiles = walkHtml(root);
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const sitemapLocs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const sitemapSet = new Set(sitemapLocs);

const titles = new Map();
const descs = new Map();
const inbound = new Map();

const urlFromRel = (rel) => {
  if (rel === 'index.html') return `${CANONICAL_HOST}/`;
  if (rel.endsWith('/index.html')) {
    const dir = rel.slice(0, -'index.html'.length);
    return `${CANONICAL_HOST}/${dir}`;
  }
  return `${CANONICAL_HOST}/${rel}`;
};

for (const file of htmlFiles) {
  const rel = path.relative(root, file).replace(/\\/g, '/');
  const html = fs.readFileSync(file, 'utf8');
  const isPrivate = PRIVATE.includes(rel);

  if (html.includes('https://identidadeweb.com/')) {
    add('high', `URL apex sem www em ${rel}`);
  }
  if (html.includes('www.www.')) add('critical', `Host duplicado em ${rel}`);

  const titleM = html.match(/<title>([^<]*)<\/title>/i);
  if (titleM) {
    const t = titleM[1].trim();
    if (titles.has(t)) add('medium', `Título duplicado: "${t}" (${rel}, ${titles.get(t)})`);
    else titles.set(t, rel);
  }

  const descM = html.match(/<meta name="description" content="([^"]*)"/i);
  if (descM) {
    const d = descM[1];
    if (descs.has(d) && !isPrivate) add('low', `Meta description duplicada (${rel}, ${descs.get(d)})`);
    else descs.set(d, rel);
  }

  if (!isPrivate) {
    const canM = html.match(/<link rel="canonical" href="([^"]+)"/i);
    const robotsM = html.match(/<meta name="robots" content="([^"]+)"/i);
    const noindex = robotsM && /noindex/i.test(robotsM[1]);
    if (!noindex) {
      if (!canM) add('high', `Sem canonical: ${rel}`);
      else if (!canM[1].startsWith(CANONICAL_HOST)) add('high', `Canonical fora do host www: ${rel} → ${canM[1]}`);
      const expected = urlFromRel(rel);
      if (canM && canM[1] !== expected) add('medium', `Canonical ≠ esperado em ${rel}: ${canM[1]} (esp. ${expected})`);
    }
  }

  const blocks = [...html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)<\/script>/g)];
  for (let i = 0; i < blocks.length; i++) {
    try {
      JSON.parse(blocks[i][1]);
    } catch (e) {
      add('critical', `JSON-LD inválido ${rel} #${i}: ${e.message}`);
    }
  }

  const links = [...html.matchAll(/href="([^"]+)"/gi)].map((m) => m[1]);
  for (const href of links) {
    if (href.startsWith(CANONICAL_HOST) || href.startsWith('/')) {
      const u = href.startsWith('/') ? CANONICAL_HOST + href : href;
      const pathPart = u.replace(CANONICAL_HOST, '').replace(/#.*$/, '') || '/';
      inbound.set(pathPart, (inbound.get(pathPart) || 0) + 1);
    }
    if (href.includes('servicos/') || href.includes('conteudos/') || href.includes('projetos/')) {
      // relative internal - counted via sitemap orphan check
    }
  }
}

for (const rel of htmlFiles.map((f) => path.relative(root, f).replace(/\\/g, '/'))) {
  if (PRIVATE.includes(rel)) continue;
  const url = urlFromRel(rel);
  if (!sitemapSet.has(url)) add('medium', `Fora do sitemap: ${rel} (${url})`);
}
for (const loc of sitemapLocs) {
  if (loc.includes('/login') || loc.includes('/crm') || loc.includes('/api'))
    add('critical', `Sitemap inclui URL privada: ${loc}`);
  if (!loc.startsWith(CANONICAL_HOST)) add('high', `Sitemap fora de www: ${loc}`);
}

const privInSitemap = sitemapLocs.filter((u) => u.includes('login') || u.includes('crm'));
if (privInSitemap.length) add('critical', 'Login/CRM no sitemap');

// orphan indexable: in sitemap but no internal link from other public pages (simplified)
const publicPaths = sitemapLocs.map((u) => u.replace(CANONICAL_HOST, '') || '/');

for (const loc of sitemapLocs) {
  const p = loc.replace(CANONICAL_HOST, '') || '/';
  if (p === '/') continue;
  let found = false;
  for (const file of htmlFiles) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    if (PRIVATE.includes(rel)) continue;
    const html = fs.readFileSync(path.join(root, rel.replace(/\//g, path.sep)), 'utf8');
    const slug = p.split('/').pop();
    if (html.includes(p) || html.includes(slug)) found = true;
  }
  if (!found) add('low', `Poucos links internos detectados para ${p} (verificar manualmente)`);
}

const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
if (!robots.includes(`Sitemap: ${CANONICAL_HOST}/sitemap.xml`)) add('high', 'robots.txt sem Sitemap www');

const cname = fs.readFileSync(path.join(root, 'CNAME'), 'utf8').trim();
if (cname !== 'www.identidadeweb.com') add('medium', `CNAME inesperado: ${cname}`);

const summary = {
  indexableUrls: sitemapLocs.length,
  htmlFiles: htmlFiles.length,
  issuesByLevel: {
    critical: issues.filter((i) => i.level === 'critical').length,
    high: issues.filter((i) => i.level === 'high').length,
    medium: issues.filter((i) => i.level === 'medium').length,
    low: issues.filter((i) => i.level === 'low').length,
  },
  issues,
};
console.log(JSON.stringify(summary, null, 2));
process.exit(issues.some((i) => i.level === 'critical' || i.level === 'high') ? 1 : 0);