/**
 * Builds everything into ./dist:
 *   dist/snake-html-eater.js        - the game as a single drop-in script
 *   dist/bookmarklet.txt            - the game as a javascript: bookmarklet
 *   dist/extension-chromium/        - unpacked MV3 extension for Chrome / Edge / Brave / Opera
 *   dist/extension-firefox/         - unpacked MV3 extension for Firefox (128+)
 *   dist/*.zip                      - the two extensions zipped, ready for the stores
 *
 * Usage: node scripts/build.mjs [--watch] [--no-minify]
 */
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const watch = process.argv.includes('--watch');
const minify = !process.argv.includes('--no-minify');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

const buildOptions = {
    entryPoints: [join(root, 'src/main.js')],
    bundle: true,
    format: 'iife',
    target: ['chrome110', 'firefox128', 'safari17'],
    minify,
    legalComments: 'none',
    banner: { js: `/* Snake HTML Eater v${pkg.version} | MIT | https://github.com/Cyecize/Snake-Html-Eater */` },
    outfile: join(dist, 'snake-html-eater.js'),
    define: { __VERSION__: JSON.stringify(pkg.version) },
    logLevel: 'info',
};

function packageEverything() {
    const game = readFileSync(join(dist, 'snake-html-eater.js'), 'utf8');

    // Bookmarklet: the whole game inlined, so it also works on pages whose CSP blocks external scripts.
    const bookmarklet = 'javascript:' + encodeURIComponent(game.replace(/^\/\*.*?\*\/\s*/s, ''));
    writeFileSync(join(dist, 'bookmarklet.txt'), bookmarklet);

    const manifest = JSON.parse(readFileSync(join(root, 'extension/manifest.json'), 'utf8'));
    manifest.version = pkg.version;

    const targets = {
        chromium: { ...manifest, background: { service_worker: 'background.js' } },
        firefox: {
            ...manifest,
            background: { scripts: ['background.js'] },
            browser_specific_settings: {
                gecko: {
                    id: 'snake-html-eater@cyecize',
                    strict_min_version: '128.0',
                    data_collection_permissions: { required: ['none'] },
                },
            },
        },
    };

    for (const [browser, browserManifest] of Object.entries(targets)) {
        const out = join(dist, `extension-${browser}`);
        rmSync(out, { recursive: true, force: true });
        mkdirSync(out, { recursive: true });
        cpSync(join(root, 'extension'), out, {
            recursive: true,
            filter: (src) => !src.endsWith('manifest.json') && !src.endsWith('.svg'),
        });
        cpSync(join(dist, 'snake-html-eater.js'), join(out, 'snake-html-eater.js'));
        writeFileSync(join(out, 'manifest.json'), JSON.stringify(browserManifest, null, 2));

        const zip = join(dist, `snake-html-eater-${browser}-v${pkg.version}.zip`);
        rmSync(zip, { force: true });
        try {
            execFileSync('zip', ['-qr', zip, '.'], { cwd: out });
        } catch {
            console.warn(`[build] "zip" not available, skipped ${zip}`);
        }
    }

    console.log('[build] packaged bookmarklet and extensions in dist/');
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

if (watch) {
    const ctx = await esbuild.context({
        ...buildOptions,
        plugins: [{ name: 'package', setup: (b) => b.onEnd((r) => { if (!r.errors.length) packageEverything(); }) }],
    });
    await ctx.watch();
} else {
    await esbuild.build(buildOptions);
    if (!existsSync(join(dist, 'snake-html-eater.js'))) process.exit(1);
    packageEverything();
}
