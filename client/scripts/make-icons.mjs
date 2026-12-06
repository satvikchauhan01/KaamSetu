// Renders the PWA icons from the SVG sources with a headless Chromium browser,
// so no image library is needed (R1.4). Run it only when the logo changes:
//   node scripts/make-icons.mjs "C:/Program Files/Google/Chrome/Application/chrome.exe"
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const browser = process.argv[2];
if (!browser) {
  console.error('Usage: node scripts/make-icons.mjs <path to chrome or msedge>');
  process.exit(1);
}
const icons = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const jobs = [
  // The rounded favicon for "any" purpose; the full-bleed square for "maskable"
  // (Android crops it to its own shape, the logo sits inside the safe zone).
  ['../favicon.svg', 'icon-192.png', 192],
  ['../favicon.svg', 'icon-512.png', 512],
  ['icon.svg', 'maskable-512.png', 512],
  ['icon.svg', 'apple-touch-icon.png', 180],
];
// Headless Chrome has a minimum window width, so the image is pinned to the top-left
// corner at its exact size inside a tiny page, and the screenshot is cut to that size.
const work = mkdtempSync(path.join(tmpdir(), 'ks-icons-'));
for (const [src, out, size] of jobs) {
  const page = path.join(work, `${out}.html`);
  writeFileSync(page, `<!doctype html><style>html,body{margin:0;background:transparent}</style>`
    + `<img src="${pathToFileURL(path.join(icons, src)).href}" width="${size}" height="${size}" style="position:fixed;top:0;left:0">`);
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
    `--window-size=${size},${size}`, `--screenshot=${path.join(icons, out)}`,
    '--allow-file-access-from-files', pathToFileURL(page).href,
  ], { stdio: 'ignore' });
  console.log(`${out} (${size}x${size})`);
}
rmSync(work, { recursive: true, force: true });
