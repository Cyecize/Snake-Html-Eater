/**
 * End-to-end tests in real headless Chromium against demo/Index.html and a
 * synthetic test fixture. Verifies:
 *  - start screen, pause/resume (Esc), quit & full DOM restore (Q)
 *  - eating words with CSS Custom Highlight API (zero DOM mutation, zero layout shift)
 *  - 70% tier unlock progression, empty-tier skipping, and element eating
 *  - layout preservation (elements keep their exact bounding boxes after being eaten)
 *  - Space boost + +/- speed controls + skin cycling (C) + mute (M) + collapse (H)
 *  - edge wrap-around + camera auto-scroll
 *  - self-collision game over + localStorage high-score persistence
 *  - toggle behavior (re-injecting quits cleanly)
 *  - bookmarklet & extension package validity
 *
 * Run: npm test
 * Optional: SAVE_SHOTS=/path/to/dir npm test
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shotsDir = process.env.SAVE_SHOTS || '';
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const chromePath = process.env.CHROMIUM_PATH || '/snap/bin/chromium';
const bundlePath = join(root, 'dist/snake-html-eater.js');
assert.ok(existsSync(bundlePath), 'dist/snake-html-eater.js missing - run `npm run build` first');

function testArtifacts() {
    const bookmarklet = readFileSync(join(root, 'dist/bookmarklet.txt'), 'utf8');
    assert.ok(bookmarklet.startsWith('javascript:'), 'bookmarklet should start with javascript:');
    assert.ok(bookmarklet.length > 5000, 'bookmarklet looks unexpectedly short');

    for (const browser of ['chromium', 'firefox']) {
        const dir = join(root, `dist/extension-${browser}`);
        const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
        assert.equal(manifest.manifest_version, 3);
        assert.ok(manifest.permissions.includes('activeTab'));
        assert.ok(manifest.permissions.includes('scripting'));
        for (const size of ['16', '32', '48', '128']) {
            assert.ok(existsSync(join(dir, manifest.icons[size])), `missing icon ${size} for ${browser}`);
        }
        assert.ok(existsSync(join(dir, 'background.js')));
        assert.ok(existsSync(join(dir, 'snake-html-eater.js')));
        if (browser === 'chromium') {
            assert.equal(manifest.background.service_worker, 'background.js');
        } else {
            assert.deepEqual(manifest.background.scripts, ['background.js']);
            assert.ok(manifest.browser_specific_settings?.gecko?.id);
        }
    }
    console.log('✓ Build artifacts & Chromium/Firefox MV3 manifests valid');
}

async function runBrowserTests() {
    const browser = await chromium.launch({ executablePath: chromePath, headless: true });
    const errors = [];

    try {
        // ----------------------------------------------------------- 1. Demo page test
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        page.on('pageerror', (e) => errors.push(`demo pageerror: ${e.message}`));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(`demo console.error: ${m.text()}`); });

        await page.goto(`file://${join(root, 'demo/Index.html')}`, { waitUntil: 'load' });
        await page.waitForTimeout(300);

        const initial = await page.evaluate(() => {
            const g = window.__snakeHtmlEater?.game;
            return {
                hasGame: !!g,
                state: g?.state,
                totals: g?.food.totals,
                hasHighlightApi: typeof Highlight !== 'undefined' && !!CSS.highlights,
                hostMounted: !!document.querySelector('snake-html-eater-root'),
                cardTitle: g?.host.shadowRoot.querySelector('.card h1')?.textContent,
            };
        });
        assert.ok(initial.hasGame, 'game did not initialize on demo/Index.html');
        assert.equal(initial.state, 'ready');
        assert.ok(initial.hostMounted);
        assert.ok(initial.hasHighlightApi, 'CSS Custom Highlight API should be supported');
        assert.ok(initial.totals[0] > 50, `expected >50 words on demo page, got ${initial.totals[0]}`);
        assert.ok(initial.totals[2] > 10, `expected >10 blocks on demo page, got ${initial.totals[2]}`);
        assert.ok(initial.totals[3] > 5, `expected >5 containers on demo page, got ${initial.totals[3]}`);
        if (shotsDir) await page.screenshot({ path: join(shotsDir, '01-start-screen.png') });
        console.log('✓ Demo page initialized & scanned:', initial.totals);

        // Start with Space
        await page.keyboard.press('Space');
        await page.waitForTimeout(150);
        assert.equal(await page.evaluate(() => window.__snakeHtmlEater.game.state), 'playing');

        // Verify Space boost & speed controls (+/-)
        const baseStepMs = await page.evaluate(() => window.__snakeHtmlEater.game.stepMs);
        await page.keyboard.down('Space');
        await page.waitForTimeout(50);
        const boostStepMs = await page.evaluate(() => ({
            boost: window.__snakeHtmlEater.game.boost,
            stepMs: window.__snakeHtmlEater.game.stepMs,
        }));
        await page.keyboard.up('Space');
        assert.ok(boostStepMs.boost && boostStepMs.stepMs < baseStepMs, 'Space should boost speed');

        const speedBefore = await page.evaluate(() => window.__snakeHtmlEater.game.speed);
        await page.keyboard.press('Equal');
        const speedAfter = await page.evaluate(() => window.__snakeHtmlEater.game.speed);
        assert.equal(speedAfter, speedBefore + 1, '+ should increase speed');
        await page.keyboard.press('Minus');
        assert.equal(await page.evaluate(() => window.__snakeHtmlEater.game.speed), speedBefore, '- should decrease speed');

        // Verify skin cycling (C), mute (M), panel collapse (H)
        await page.keyboard.press('KeyC');
        assert.equal(await page.evaluate(() => window.__snakeHtmlEater.game.skinIndex), 1);
        await page.keyboard.press('KeyM');
        assert.equal(await page.evaluate(() => window.__snakeHtmlEater.game.sfx.muted), true);
        await page.keyboard.press('KeyH');
        assert.equal(await page.evaluate(() => window.__snakeHtmlEater.game.hud.panel.classList.contains('collapsed')), true);
        await page.keyboard.press('KeyH');
        assert.equal(await page.evaluate(() => window.__snakeHtmlEater.game.hud.panel.classList.contains('collapsed')), false);
        console.log('✓ Controls (Space boost, +/- speed, C skin, M mute, H hide) work');

        // Pause & Resume with Esc
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => window.__snakeHtmlEater.game.state), 'paused');
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => window.__snakeHtmlEater.game.state), 'playing');

        // Drive snake across the hero text ("video slider")
        await page.evaluate(() => {
            const g = window.__snakeHtmlEater.game;
            const h1 = document.querySelector('.video-slider h1');
            const range = document.createRange();
            range.selectNodeContents(h1.firstChild);
            const r = range.getBoundingClientRect();
            const cell = 18;
            const cx = Math.floor((r.left + window.scrollX - cell) / cell);
            const cy = Math.floor((r.top + window.scrollY + r.height / 2) / cell);
            // Position snake just left of the heading words, moving right
            for (let i = 0; i < g.snake.cells.length; i++) {
                g.snake.cells[i] = { x: Math.max(0, cx - i), y: cy };
                g.snake.from[i] = { ...g.snake.cells[i] };
            }
            g.snake.dir = { x: 1, y: 0, name: 'RIGHT' };
        });
        await page.waitForTimeout(900);
        const afterHeroWords = await page.evaluate(() => {
            const g = window.__snakeHtmlEater.game;
            return {
                wordsEaten: g.stats.words,
                score: g.score,
                highlightSize: g.food.highlight.size,
                bodyChildCount: document.body.childElementCount,
            };
        });
        assert.ok(afterHeroWords.wordsEaten >= 1, `expected snake to eat hero words, got ${afterHeroWords.wordsEaten}`);
        assert.ok(afterHeroWords.highlightSize >= 1, 'CSS Highlight should contain eaten word ranges');
        if (shotsDir) await page.screenshot({ path: join(shotsDir, '02-playing-eating-words.png') });
        console.log('✓ Word eating with CSS Custom Highlight API works:', afterHeroWords);

        // Test auto-scroll camera by moving snake downward into the page
        await page.keyboard.press('ArrowDown');
        await page.keyboard.down('Space');
        await page.waitForTimeout(1600);
        await page.keyboard.up('Space');
        const scrolledY = await page.evaluate(() => window.scrollY);
        assert.ok(scrolledY > 100, `expected camera auto-scroll > 100px, got ${scrolledY}`);
        console.log('✓ Camera auto-scroll works (scrollY =', Math.round(scrolledY), ')');

        await page.close();

        // ----------------------------------------------------------- 2. Focused mechanics fixture
        // Controlled page served over localhost so localStorage persistence is tested on a real origin.
        // 12 words, 0 inline tags (tests empty-tier skipping!), 2 blocks (h1, p), 2 containers (section, div)
        const fixtureHtml = `<!doctype html>
            <html><head><meta charset="utf-8"><style>
                body { margin: 40px; font: 22px/2 sans-serif; background: #f8fafc; color: #0f172a; }
                .box { width: 320px; padding: 16px; background: #e2e8f0; margin-bottom: 24px; border-radius: 8px; }
                h1 { margin: 0 0 12px; font-size: 32px; background: #bae6fd; padding: 6px; }
                p { margin: 0; background: #bbf7d0; padding: 6px; }
                .anchor { width: 200px; height: 40px; background: #fde68a; }
            </style></head><body>
                <section class="box">
                    <h1 id="title">Alpha Beta Gamma Delta Epsilon</h1>
                    <p id="para">Zeta Eta Theta Iota Kappa</p>
                </section>
                <div class="anchor" id="anchor">Anchor below</div>
            </body></html>`;
        const server = http.createServer((_, res) => {
            res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
            res.end(fixtureHtml);
        });
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const fixtureUrl = `http://127.0.0.1:${server.address().port}/`;

        const fixture = await browser.newPage({ viewport: { width: 900, height: 600 } });
        fixture.on('pageerror', (e) => errors.push(`fixture pageerror: ${e.message}`));
        await fixture.goto(fixtureUrl, { waitUntil: 'load' });

        // Snapshot anchor bounding rect BEFORE game
        const anchorBefore = await fixture.evaluate(() => {
            const r = document.getElementById('anchor').getBoundingClientRect();
            return { top: r.top, left: r.left, width: r.width, height: r.height };
        });

        await fixture.addScriptTag({ path: bundlePath });
        await fixture.waitForTimeout(150);

        // Start game
        await fixture.keyboard.press('Space');
        await fixture.waitForTimeout(80);

        const scan = await fixture.evaluate(() => ({
            totals: window.__snakeHtmlEater.game.food.totals,
            unlocked: window.__snakeHtmlEater.game.unlocked,
        }));
        // 10 words in title+para + 2 in anchor = 12 words; 0 inline; 2 blocks (h1, p); 2 containers (section, div)
        assert.equal(scan.totals[0], 12);
        assert.equal(scan.totals[1], 0);
        assert.equal(scan.totals[2], 2);
        assert.equal(scan.unlocked, 0);

        // Locked h1 must NOT be eaten while unlocked === 0
        await fixture.evaluate(() => {
            const g = window.__snakeHtmlEater.game;
            const h1 = document.getElementById('title');
            const r = h1.getBoundingClientRect();
            const found = g.food.findFood(r.left + r.width - 4, r.top + r.height / 2, g.unlocked);
            if (found.element) throw new Error('locked element was returned as edible');
        });

        // Eat 9 of 12 words (>= 70%) -> should unlock tier 2 (skipping empty tier 1: Inline tags!)
        const unlockResult = await fixture.evaluate(() => {
            const g = window.__snakeHtmlEater.game;
            // Walk across title & para words programmatically using the real bite pipeline
            const words = [];
            for (const arr of g.food.wordsByNode.values()) words.push(...arr);
            for (let i = 0; i < 9; i++) {
                const w = words[i];
                const range = document.createRange();
                range.setStart(w.node, w.start);
                range.setEnd(w.node, w.end);
                const r = range.getBoundingClientRect();
                g.snake.cells[0] = { x: Math.floor((r.left + r.width / 2) / 18), y: Math.floor((r.top + r.height / 2) / 18) };
                g._bite();
            }
            return { unlocked: g.unlocked, wordsEaten: g.food.eaten[0], score: g.score };
        });
        assert.equal(unlockResult.unlocked, 2, `expected empty tier 1 skipped -> unlocked=2, got ${unlockResult.unlocked}`);
        console.log('✓ 70% threshold & empty-tier skipping work (jumped tier 0 -> tier 2)');

        // Now eat the unlocked <h1> and <p> and verify zero layout shift on #anchor!
        const eatBlockResult = await fixture.evaluate(() => {
            const g = window.__snakeHtmlEater.game;
            const h1 = document.getElementById('title');
            const r = h1.getBoundingClientRect();
            g.snake.cells[0] = { x: Math.floor((r.left + r.width / 2) / 18), y: Math.floor((r.top + r.height / 2) / 18) };
            g._bite();
            return {
                elementsEaten: g.stats.elements,
                score: g.score,
                anchorAfter: (() => {
                    const a = document.getElementById('anchor').getBoundingClientRect();
                    return { top: a.top, left: a.left, width: a.width, height: a.height };
                })(),
            };
        });
        assert.equal(eatBlockResult.elementsEaten, 1);
        assert.ok(eatBlockResult.score >= 30, 'eating <h1> should award +30 points');
        await fixture.waitForTimeout(350); // wait for chomp animation to finish
        const h1Hidden = await fixture.evaluate(() => {
            const s = getComputedStyle(document.getElementById('title'));
            const a = document.getElementById('anchor').getBoundingClientRect();
            return { opacity: s.opacity, visibility: s.visibility, anchorTop: a.top, anchorLeft: a.left };
        });
        assert.equal(h1Hidden.opacity, '0');
        assert.equal(h1Hidden.visibility, 'hidden');
        assert.equal(h1Hidden.anchorTop, anchorBefore.top, 'eating <h1> shifted page layout vertically!');
        assert.equal(h1Hidden.anchorLeft, anchorBefore.left, 'eating <h1> shifted page layout horizontally!');
        if (shotsDir) await fixture.screenshot({ path: join(shotsDir, '03-tier-unlocked-and-eaten.png') });
        console.log('✓ Eating unlocked <h1> awards points, hides it cleanly, and preserves exact layout');

        // Edge wrap-around check
        const wrapped = await fixture.evaluate(() => {
            const g = window.__snakeHtmlEater.game;
            const { cols, rows } = g._grid();
            g.snake.cells[0] = { x: cols - 1, y: 5 };
            g.snake.dir = { x: 1, y: 0, name: 'RIGHT' };
            g.snake.turnQueue = [];
            g.snake.step(cols, rows);
            return g.snake.head.x;
        });
        assert.equal(wrapped, 0, 'snake should wrap from right edge to x=0');
        console.log('✓ Edge wrap-around works');

        // Self-collision -> Game Over + localStorage best score saved
        await fixture.evaluate(() => {
            const g = window.__snakeHtmlEater.game;
            // Build a 6-segment loop where stepping UP bites segment 4
            g.snake.cells = [
                { x: 10, y: 10 },
                { x: 11, y: 10 },
                { x: 11, y: 9 },
                { x: 10, y: 9 },
                { x: 9, y: 9 },
                { x: 9, y: 10 },
            ];
            g.snake.from = g.snake.cells.map((c) => ({ ...c }));
            g.snake.dir = { x: 0, y: -1, name: 'UP' };
            g.snake.turnQueue = [];
            g._tick();
        });
        await fixture.waitForTimeout(800); // wait for 650ms game-over card delay
        const over = await fixture.evaluate(() => {
            const g = window.__snakeHtmlEater.game;
            const saved = JSON.parse(localStorage.getItem('snake-html-eater:v2') || '{}');
            return {
                state: g.state,
                best: saved.best,
                cardHeading: g.host.shadowRoot.querySelector('.card h1')?.textContent,
            };
        });
        assert.equal(over.state, 'over');
        assert.ok(over.best >= 30, `expected localStorage best >= 30, got ${over.best}`);
        assert.equal(over.cardHeading, 'Snake ate herself!');
        if (shotsDir) await fixture.screenshot({ path: join(shotsDir, '04-game-over.png') });
        console.log('✓ Self-collision triggers Game Over & saves high score to localStorage:', over.best);

        // Toggle / Quit & full page restoration
        await fixture.addScriptTag({ path: bundlePath }); // second injection toggles quit!
        await fixture.waitForTimeout(100);
        const restored = await fixture.evaluate(() => {
            const s = getComputedStyle(document.getElementById('title'));
            return {
                hasGlobal: !!window.__snakeHtmlEater,
                hostMounted: !!document.querySelector('snake-html-eater-root'),
                h1Opacity: s.opacity,
                h1Visibility: s.visibility,
                hasHighlight: CSS.highlights.has('snake-html-eater-eaten'),
            };
        });
        assert.equal(restored.hasGlobal, false);
        assert.equal(restored.hostMounted, false);
        assert.equal(restored.h1Opacity, '1');
        assert.equal(restored.h1Visibility, 'visible');
        assert.equal(restored.hasHighlight, false);
        console.log('✓ Re-inject toggle quits cleanly and restores page completely');

        // Verify bookmarklet launches, loads saved best score from localStorage, and quits with Q
        const bmCode = decodeURIComponent(readFileSync(join(root, 'dist/bookmarklet.txt'), 'utf8').replace(/^javascript:/, ''));
        await fixture.evaluate((code) => { (0, eval)(code); }, bmCode);
        await fixture.waitForTimeout(100);
        const bmState = await fixture.evaluate(() => ({
            state: window.__snakeHtmlEater?.game?.state,
            best: window.__snakeHtmlEater?.game?.best,
        }));
        assert.equal(bmState.state, 'ready');
        assert.equal(bmState.best, over.best, 're-launched game should remember localStorage high score');
        await fixture.keyboard.press('KeyQ');
        assert.equal(await fixture.evaluate(() => !!window.__snakeHtmlEater), false);
        console.log('✓ Bookmarklet launches, remembers high score, and quits with Q');

        await fixture.close();
        server.close();
    } finally {
        await browser.close();
    }

    assert.deepEqual(errors, [], `Browser errors detected:\n${errors.join('\n')}`);
    console.log('\nAll tests passed!');
}

testArtifacts();
await runBrowserTests();
