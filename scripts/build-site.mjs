import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, '_site');
const portalFiles = ['index.html', 'portal.css', 'portal.js'];
for (const file of [...portalFiles, 'blot/dist/index.html']) {
  if (!existsSync(join(root, file))) throw new Error(`Missing ${file}. Build Blot and the project chooser before packaging.`);
}
const blotHtml = readFileSync(join(root, 'blot/dist/index.html'), 'utf8');
if (/(?:src|href)=["']\/(?!\/)/.test(blotHtml)) throw new Error('Blot contains root-relative assets; use a relative Vite base for GitHub Pages.');
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
for (const file of portalFiles) cpSync(join(root, file), join(output, file));
if (existsSync(join(root, 'assets'))) cpSync(join(root, 'assets'), join(output, 'assets'), { recursive: true });
cpSync(join(root, 'blot/dist'), join(output, 'blot'), { recursive: true });
writeFileSync(join(output, '.nojekyll'), '');
console.log('Built project chooser at _site/ and Blot at _site/blot/.');
