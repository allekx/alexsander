import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = path.join(root, 'assets');

const targets = [
  'bob/bob-acenando.png',
  'bob/bob-beleza.png',
  'carrossel celus.png',
  'telas shekinah.png',
  'telas loja lm.png',
  'identidadeweb modelo.png',
  'Logo celus (1).png',
];

const report = [];
for (const rel of targets) {
  const src = path.join(assetsDir, rel);
  if (!fs.existsSync(src)) {
    report.push({ rel, skip: 'missing' });
    continue;
  }
  const dest = src.replace(/\.png$/i, '.webp');
  const before = fs.statSync(src).size;
  await sharp(src).webp({ quality: 82, effort: 4 }).toFile(dest);
  const after = fs.statSync(dest).size;
  report.push({ rel, before, after, pct: Math.round((1 - after / before) * 100) });
}
console.log(JSON.stringify(report, null, 2));