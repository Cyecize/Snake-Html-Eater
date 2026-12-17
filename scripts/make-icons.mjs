/**
 * Dev helper: renders extension/icons/icon.svg into the PNG sizes the
 * extension manifest needs. Run once after editing the SVG:
 *   CHROMIUM_PATH=/path/to/chromium node scripts/make-icons.mjs
 */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'extension/icons/icon.svg'), 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/snap/bin/chromium' });

for (const size of [16, 32, 48, 128]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await page.screenshot({ path: join(root, `extension/icons/icon-${size}.png`), omitBackground: true });
    await page.close();
}
await browser.close();
console.log('icons written to extension/icons/');
