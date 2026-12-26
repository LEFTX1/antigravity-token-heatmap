import { build, transform } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = resolve(__dirname, '..');
const CSS_ORDER = ['tokens.css', 'layout.css', 'modules.css', 'modals.css', 'scenes.css'];

async function main() {
  const jsResult = await build({
    entryPoints: [resolve(FRONTEND_DIR, 'src/main.js')],
    bundle: true,
    loader: { '.webp': 'dataurl' },
    minify: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    write: false,
  });

  const rawCss = CSS_ORDER.map((name) =>
    readFileSync(resolve(FRONTEND_DIR, 'styles', name), 'utf-8')
  ).join('\n');
  const cssResult = await transform(rawCss, { loader: 'css', minify: true });
  if (cssResult.warnings.length > 0) {
    throw new Error(
      `CSS transform warnings:\n${cssResult.warnings.map((w) => w.text).join('\n')}`
    );
  }

  const jsText = jsResult.outputFiles[0].text;
  const rawLogo = readFileSync(resolve(FRONTEND_DIR, '../../assets/logo.svg'), 'utf-8');
  const compactLogo = rawLogo.replace(/>\s+</g, '><').replace(/\s+/g, ' ').trim();
  const faviconTag = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(compactLogo)}" />`;

  const csp = "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; connect-src 'none'; worker-src blob:; object-src 'none'; base-uri 'none';";
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="${csp}" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Token 热力图与战绩墙</title>${faviconTag}<style>${cssResult.code}</style></head><body><div id="app"></div><div id="modal-root"></div><script>${jsText}</script></body></html>`;

  const outPath = resolve(FRONTEND_DIR, '../app.html');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, html, 'utf-8');
  console.log(
    'Built:',
    outPath,
    'total:',
    Buffer.byteLength(html, 'utf-8'),
    'css:',
    Buffer.byteLength(cssResult.code, 'utf-8')
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
