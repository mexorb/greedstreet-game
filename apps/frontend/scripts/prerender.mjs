import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDir = path.resolve(__dirname, '..');
const distDir = path.join(frontendDir, 'dist');
const distSsrDir = path.join(frontendDir, 'dist-ssr');
const indexHtmlPath = path.join(distDir, 'index.html');
const ssrEntryPath = path.join(distSsrDir, 'prerender.js');
const ssrEntryMjsPath = path.join(distSsrDir, 'prerender.mjs');

const resolvedSsrEntry = fs.existsSync(ssrEntryPath) ? ssrEntryPath : ssrEntryMjsPath;
if (!fs.existsSync(resolvedSsrEntry)) {
  throw new Error(`SSR prerender entry not found in ${distSsrDir}`);
}

const { renderLandingHtml } = await import(pathToFileURL(resolvedSsrEntry).href);
const basePath = process.env.VITE_BASE_PATH || '/';
const appHtml = renderLandingHtml(basePath);

let html = fs.readFileSync(indexHtmlPath, 'utf-8');
if (!html.includes('<div id="root"></div>')) {
  throw new Error('Could not find empty <div id="root"></div> placeholder in dist/index.html');
}
html = html.replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`);

const gscToken = (process.env.VITE_GSC_VERIFICATION || '').trim();
if (gscToken && !html.includes('name="google-site-verification"')) {
  html = html.replace(
    '</head>',
    `    <meta name="google-site-verification" content="${gscToken.replace(/"/g, '&quot;')}" />\n  </head>`
  );
}

fs.writeFileSync(indexHtmlPath, html, 'utf-8');
fs.rmSync(distSsrDir, { recursive: true, force: true });

if (!/GREEDSTREET[\s\S]*Build Your Empire\./i.test(html)) {
  throw new Error('Prerendered dist/index.html verification failed: missing Hero H1 content');
}

console.log(`Prerendered GREEDSTREET Landing HTML into ${indexHtmlPath} (base=${basePath})`);
