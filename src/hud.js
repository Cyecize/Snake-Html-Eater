import { Config, Tiers } from './config.js';

/** Minimal DOM builder. Never uses innerHTML (Trusted Types pages would reject it). */
export function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value == null || value === false) continue;
        if (key === 'class') el.className = value;
        else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
        else if (key === 'text') el.textContent = value;
        // CSSOM, not the style attribute: strict CSPs block inline style attributes.
        else if (key === 'style') el.style.cssText = value;
        else el.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
        if (child == null || child === false) continue;
        el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return el;
}

const fmt = (n) => Math.floor(n).toLocaleString();
const pct = (eaten, total) => (total ? Math.min(100, (eaten / total) * 100) : 100);

function pointsRange(tier) {
    const values = Object.values(tier.foods);
    const min = Math.min(...values);
    const max = Math.max(...values);
    return min === max ? `${min}` : `${min}–${max}`;
}

/**
 * Scoreboard panel, start / pause / game-over screens and toasts.
 * Lives inside the game's shadow root, so page CSS cannot touch it.
 */
export class Hud {
    constructor(layer, actions) {
        this.layer = layer;
        this.actions = actions;
        this.cache = {};
        this._buildPanel();
        this.screen = h('div', { class: 'screen', hidden: true });
        this.toasts = h('div', { class: 'toasts' });
        layer.append(this.panel, this.screen, this.toasts);
    }

    // ------------------------------------------------------------------ panel

    _buildPanel() {
        const stat = (cls, label) => {
            const value = h('div', { class: 'value', text: '0' });
            return [h('div', { class: `stat ${cls}` }, h('div', { class: 'label', text: label }), value), value];
        };
        const [scoreBox, scoreEl] = stat('score', 'Score');
        const [bestBox, bestEl] = stat('best', 'Best here');
        const [lengthBox, lengthEl] = stat('length', 'Length');
        this.scoreEl = scoreEl;
        this.bestEl = bestEl;
        this.lengthEl = lengthEl;
        this.speedDots = h('div', { class: 'speed-dots' },
            Config.SPEED_LEVELS_MS.map(() => h('i')));
        const speedBox = h('div', { class: 'stat speed' }, h('div', { class: 'label', text: 'Speed' }), this.speedDots);

        this.goalName = h('span', { class: 'goal-name' });
        this.goalPct = h('span', { class: 'goal-pct' });
        this.goalFill = h('div', { class: 'fill' });
        this.goalMark = h('div', { class: 'mark', style: `left: ${Config.UNLOCK_THRESHOLD * 100}%` });
        this.goalHint = h('div', { class: 'goal-hint' });
        const goal = h('div', { class: 'goal' },
            h('div', { class: 'goal-top' }, this.goalName, this.goalPct),
            h('div', { class: 'bar' }, this.goalFill, this.goalMark),
            this.goalHint);

        this.tierRows = Tiers.map((tier) => {
            const status = h('td', { class: 'status' });
            const eaten = h('td', { class: 'num' });
            const foodsRow = h('tr', { class: 'foods', hidden: true },
                h('td', { colspan: '4' }, h('div', { class: 'chips' },
                    Object.entries(tier.foods).map(([tag, pts]) => h('span', { class: 'chip' },
                        tag === '#word' ? 'any word' : `<${tag.toLowerCase()}>`, h('b', { text: `+${pts}` }))))));
            const row = h('tr', {
                class: 'tier',
                title: `${tier.description} Click to see every tag.`,
                onclick: () => { foodsRow.hidden = !foodsRow.hidden; },
            }, status, h('td', { class: 'name', text: tier.name }), h('td', { class: 'num', text: pointsRange(tier) }), eaten);
            return { row, foodsRow, status, eaten };
        });
        const table = h('table', {},
            h('thead', {}, h('tr', {}, h('th'), h('th', { text: 'Food' }), h('th', { class: 'num', text: 'Pts' }), h('th', { class: 'num', text: 'Eaten' }))),
            h('tbody', {}, this.tierRows.flatMap((r) => [r.row, r.foodsRow])));

        this.bitesList = h('ul', { class: 'bites' }, h('li', { class: 'empty', text: 'Nothing eaten yet…' }));

        const k = (t) => h('kbd', { text: t });
        const keys = h('div', { class: 'keys' },
            k('←↑→↓'), ' / ', k('WASD'), ' move · hold ', k('Space'), ' boost · ', k('+'), k('−'), ' speed · ',
            k('Esc'), ' pause · ', k('C'), ' skin · ', k('M'), ' sound · ', k('H'), ' hide · ', k('Q'), ' quit');

        this.collapseBtn = h('button', { class: 'icon-btn', title: 'Collapse (H)', text: '▾', onclick: () => this.toggleCollapsed() });
        const header = h('header', {},
            h('span', { class: 'logo', text: '🐍' }),
            h('span', { class: 'title' }, 'HTML Eater', h('small', { text: `v${__VERSION__}` })),
            this.collapseBtn,
            h('button', { class: 'icon-btn', title: 'Quit and restore the page (Q)', text: '✕', onclick: () => this.actions.quit() }));

        this.panel = h('div', { class: 'panel' }, header,
            h('div', { class: 'body' },
                h('div', { class: 'stats' }, scoreBox, bestBox, lengthBox, speedBox),
                goal,
                table,
                h('div', {}, h('div', { class: 'section-title', text: 'Recent bites' }), this.bitesList),
                keys));
        this._makeDraggable(header);
    }

    _makeDraggable(handle) {
        let start = null;
        handle.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button')) return;
            const r = this.panel.getBoundingClientRect();
            start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
            handle.setPointerCapture(e.pointerId);
        });
        handle.addEventListener('pointermove', (e) => {
            if (!start) return;
            const left = Math.max(0, Math.min(window.innerWidth - 60, start.left + e.clientX - start.x));
            const top = Math.max(0, Math.min(window.innerHeight - 40, start.top + e.clientY - start.y));
            Object.assign(this.panel.style, { left: `${left}px`, top: `${top}px`, right: 'auto' });
        });
        handle.addEventListener('pointerup', () => { start = null; });
    }

    toggleCollapsed() {
        this.panel.classList.toggle('collapsed');
        this.collapseBtn.textContent = this.panel.classList.contains('collapsed') ? '▸' : '▾';
    }

    _set(key, el, value, apply = (e, v) => { e.textContent = v; }) {
        if (this.cache[key] === value) return;
        this.cache[key] = value;
        apply(el, value);
    }

    /** Called every tick; only touches the DOM when a value actually changed. */
    update(state) {
        this._set('score', this.scoreEl, fmt(state.score));
        this._set('best', this.bestEl, fmt(Math.max(state.best, state.score)));
        this._set('length', this.lengthEl, fmt(state.length));
        this._set('speed', this.speedDots, `${state.speed}|${state.boost}`, (el) => {
            el.classList.toggle('boost', state.boost);
            [...el.children].forEach((dot, i) => dot.classList.toggle('on', i < state.speed));
        });

        const { tiers, unlocked, complete } = state;
        tiers.forEach((t, i) => {
            const row = this.tierRows[i];
            this._set(`tier${i}`, row.row, `${t.eaten}|${t.total}|${unlocked}`, () => {
                row.row.classList.toggle('locked', i > unlocked);
                row.row.classList.toggle('current', i === unlocked);
                row.status.textContent = i > unlocked ? '🔒' : (t.total === 0 ? '–' : (pct(t.eaten, t.total) >= Config.UNLOCK_THRESHOLD * 100 ? '✅' : '🍽️'));
                row.eaten.textContent = t.total ? `${fmt(t.eaten)}/${fmt(t.total)}` : 'none here';
            });
        });

        const cur = tiers[unlocked];
        const next = Tiers[unlocked + 1];
        const p = pct(cur.eaten, cur.total);
        this._set('goal', this.goalHint, `${unlocked}|${cur.eaten}|${cur.total}|${complete}`, () => {
            this.goalName.textContent = `Tier ${unlocked + 1}/${Tiers.length} · ${Tiers[unlocked].name}`;
            this.goalPct.textContent = `${Math.floor(p)}%`;
            this.goalFill.style.width = `${p}%`;
            const need = Math.max(0, Math.ceil(cur.total * Config.UNLOCK_THRESHOLD) - cur.eaten);
            if (next) {
                this.goalHint.textContent = `Eat ${fmt(need)} more to unlock ${next.name}`;
            } else if (complete) {
                this.goalHint.textContent = 'Page devoured! Keep going for a high score.';
            } else {
                this.goalHint.textContent = `Final tier · eat ${fmt(need)} more to devour the page`;
            }
        });
    }

    addBite(label, points, color) {
        const empty = this.bitesList.querySelector('.empty');
        if (empty) empty.remove();
        const text = label.length > 28 ? `${label.slice(0, 27)}…` : label;
        this.bitesList.prepend(h('li', {},
            h('span', { class: 'dot', style: `background:${color}` }),
            h('span', { class: 'what', text }),
            h('span', { class: 'pts', text: `+${points}` })));
        while (this.bitesList.children.length > Config.RECENT_BITES) this.bitesList.lastChild.remove();
    }

    clearBites() {
        this.bitesList.replaceChildren(h('li', { class: 'empty', text: 'Nothing eaten yet…' }));
    }

    /** Fades the panel when the snake crawls underneath it. */
    setGhost(vx, vy) {
        const r = this.panel.getBoundingClientRect();
        const pad = Config.CELL * 2;
        const ghost = vx > r.left - pad && vx < r.right + pad && vy > r.top - pad && vy < r.bottom + pad;
        if (ghost !== this.cache.ghost) {
            this.cache.ghost = ghost;
            this.panel.classList.toggle('ghost', ghost);
        }
    }

    // ------------------------------------------------------------------ screens & toasts

    toast(title, sub) {
        const el = h('div', { class: 'toast' }, h('strong', { text: title }), sub ? h('span', { text: sub }) : null);
        this.toasts.append(el);
        setTimeout(() => el.remove(), 3700);
    }

    hideScreen() {
        this.screen.hidden = true;
        this.screen.replaceChildren();
    }

    showReady(totals) {
        const k = (t) => h('kbd', { text: t });
        const tierList = Tiers.map((t, i) => `${t.name}${totals[i] ? '' : ' (none here)'}`).join(' → ');
        this._showCard(
            h('h1', {}, '🐍 ', h('span', { class: 'grad', text: 'Snake HTML Eater' })),
            h('p', { class: 'sub', text: 'This web page is the menu.' }),
            h('ul', { class: 'rules' },
                h('li', {}, h('span', { text: '📝' }), h('span', {}, 'Start by eating ', h('b', { text: 'words' }), '. Bigger HTML is locked for now.')),
                h('li', {}, h('span', { text: '🔓' }), h('span', {}, `Eat ${Math.round(Config.UNLOCK_THRESHOLD * 100)}% of a tier to unlock the next one: `, h('b', { text: tierList }), '.')),
                h('li', {}, h('span', { text: '🏆' }), h('span', {}, 'Bigger elements are worth more points. Don\'t bite your own tail!')),
                h('li', {}, h('span', { text: '♻️' }), h('span', {}, 'Nothing is really deleted - quitting puts the page back.'))),
            h('div', { class: 'controls' },
                h('div', {}, k('←↑→↓'), ' ', k('WASD')), h('div', { text: 'Move (edges wrap around)' }),
                h('div', {}, k('Space'), ' hold'), h('div', { text: 'Boost' }),
                h('div', {}, k('+'), ' ', k('−')), h('div', { text: 'Change base speed' }),
                h('div', {}, k('Esc')), h('div', { text: 'Pause' }),
                h('div', {}, k('C'), ' ', k('M'), ' ', k('H')), h('div', { text: 'Skin · sound · hide scoreboard' }),
                h('div', {}, k('Q')), h('div', { text: 'Quit and restore the page' })),
            h('div', { class: 'actions' },
                h('button', { class: 'btn primary pulse', text: 'Press Space to start', onclick: () => this.actions.start() }),
                h('button', { class: 'btn', text: 'Close', onclick: () => this.actions.quit() })),
        );
    }

    showPaused() {
        this._showCard(
            h('h1', { text: 'Paused' }),
            h('p', { class: 'sub', text: 'Take a breath. The page is not going anywhere.' }),
            h('div', { class: 'actions' },
                h('button', { class: 'btn primary', text: 'Resume (Esc)', onclick: () => this.actions.resume() }),
                h('button', { class: 'btn', text: 'Quit & restore page (Q)', onclick: () => this.actions.quit() })),
        );
    }

    showGameOver({ score, best, newBest, words, elements, length }) {
        this._showCard(
            h('h1', { class: 'bad', text: 'Snake ate herself!' }),
            h('p', { class: 'sub', text: 'Final score' }),
            h('div', { class: 'big', text: fmt(score) }),
            newBest ? h('div', { class: 'badge', text: '★ New best on this site!' }) : h('div', { class: 'sub', text: `Best here: ${fmt(best)}` }),
            h('div', { class: 'summary' },
                h('div', {}, h('b', { text: fmt(words) }), 'words'),
                h('div', {}, h('b', { text: fmt(elements) }), 'elements'),
                h('div', {}, h('b', { text: fmt(length) }), 'length')),
            h('div', { class: 'actions' },
                h('button', { class: 'btn primary pulse', text: 'Play again (Space)', onclick: () => this.actions.start() }),
                h('button', { class: 'btn', text: 'Quit & restore page (Q)', onclick: () => this.actions.quit() })),
        );
    }

    _showCard(...children) {
        this.screen.replaceChildren(h('div', { class: 'card' }, ...children));
        this.screen.hidden = false;
    }
}
