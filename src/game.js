import { Config, Tiers, Skins } from './config.js';
import { Snake, Dir } from './snake.js';
import { Renderer } from './renderer.js';
import { Camera } from './camera.js';
import { PageFood } from './pageFood.js';
import { Hud, h } from './hud.js';
import { HUD_CSS } from './hudStyles.js';
import { Storage } from './storage.js';
import { Sfx } from './sfx.js';

export const State = { READY: 'ready', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' };

/** Physical key codes, so WASD also works on non-latin keyboard layouts. */
const DIR_KEYS = {
    ArrowUp: Dir.UP, KeyW: Dir.UP,
    ArrowDown: Dir.DOWN, KeyS: Dir.DOWN,
    ArrowLeft: Dir.LEFT, KeyA: Dir.LEFT,
    ArrowRight: Dir.RIGHT, KeyD: Dir.RIGHT,
};
const GAME_KEYS = new Set([...Object.keys(DIR_KEYS), 'Space', 'Enter', 'Escape', 'KeyQ', 'KeyC', 'KeyM', 'KeyH',
    'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract']);

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export class Game {
    constructor() {
        const settings = Storage.load();
        this.best = settings.best || 0;
        this.speed = clamp(settings.speed || Config.DEFAULT_SPEED, 1, Config.SPEED_LEVELS_MS.length);
        this.skinIndex = clamp(settings.skin || 0, 0, Skins.length - 1);
        this.sfx = new Sfx(settings.muted);

        this._mount();
        this.renderer = new Renderer(this.canvas);
        this.renderer.setSkin(this.skinIndex, Skins);
        this.camera = new Camera();
        this.food = new PageFood(this.host);
        this.hud = new Hud(this.layer, {
            start: () => this.start(),
            resume: () => this.resume(),
            quit: () => this.quit(),
        });

        this.state = State.READY;
        this.boost = false;
        this.alive = true;
        this._listeners = [];
    }

    // ------------------------------------------------------------------ lifecycle

    open() {
        this._bindEvents();
        this.food.scan();
        this._newRound();
        this.hud.showReady(this.food.totals);
        this.lastFrame = performance.now();
        this.raf = requestAnimationFrame(this._frame);
    }

    start() {
        if (this.state === State.OVER) {
            // Fresh page for a fresh game.
            this.food.restore();
            this.food.scan();
        }
        this._newRound();
        this.state = State.PLAYING;
        this.hud.hideScreen();
        this.sfx.unlock();
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.();
        this.camera.sync();
        this.acc = 0;
    }

    pause() {
        if (this.state !== State.PLAYING) return;
        this.state = State.PAUSED;
        this.boost = false;
        this.hud.showPaused();
    }

    resume() {
        if (this.state !== State.PAUSED) return;
        this.state = State.PLAYING;
        this.hud.hideScreen();
        this.camera.sync();
        this.acc = 0;
    }

    quit() {
        if (!this.alive) return;
        this.alive = false;
        cancelAnimationFrame(this.raf);
        for (const [target, type, fn, opts] of this._listeners) target.removeEventListener(type, fn, opts);
        this.food.restore();
        this.host.remove();
        if (window.__snakeHtmlEater?.game === this) delete window.__snakeHtmlEater;
    }

    _gameOver() {
        this.state = State.OVER;
        this.boost = false;
        this.sfx.die();
        const newBest = this.score > this.best;
        if (newBest) {
            this.best = this.score;
            Storage.save({ best: this.best });
        }
        const head = this.snake.interpolated(1)[0];
        this.renderer.burst(head.x, head.y, Skins[this.skinIndex].body[0], 40, 1.4);
        setTimeout(() => {
            if (this.state !== State.OVER || !this.alive) return;
            this.hud.showGameOver({
                score: this.score,
                best: this.best,
                newBest,
                words: this.stats.words,
                elements: this.stats.elements,
                length: this.snake.length,
            });
        }, 650);
    }

    _newRound() {
        const { cols, rows } = this._grid();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const start = {
            x: Math.floor((window.scrollX + vw * 0.22) / Config.CELL),
            y: Math.floor((window.scrollY + vh * 0.55) / Config.CELL),
        };
        this.snake = new Snake(start, Config.INITIAL_LENGTH, Dir.RIGHT, cols, rows);
        this.score = 0;
        this.unlocked = 0;
        this.complete = false;
        this.stats = { words: 0, elements: 0 };
        this.acc = 0;
        this.hud.clearBites();
        this._advanceTiers(true);
    }

    _mount() {
        this.host = document.createElement(`${Config.NS}-root`);
        this.host.style.cssText = [
            'all: initial', 'position: fixed', 'inset: 0', 'z-index: 2147483647', 'display: block',
            'pointer-events: none', 'contain: strict',
        ].map((d) => `${d} !important`).join(';');
        const root = this.host.attachShadow({ mode: 'open' });
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(HUD_CSS);
        root.adoptedStyleSheets = [sheet];
        this.canvas = h('canvas');
        this.layer = h('div', { class: 'layer' }, this.canvas);
        root.append(this.layer);
        // Outside <body>, so page frameworks re-rendering the body cannot remove us.
        document.documentElement.append(this.host);
    }

    // ------------------------------------------------------------------ loop

    _grid() {
        const doc = document.documentElement;
        const body = document.body;
        const w = Math.max(doc.scrollWidth, body?.scrollWidth || 0, window.innerWidth);
        const hgt = Math.max(doc.scrollHeight, body?.scrollHeight || 0, window.innerHeight);
        return { cols: Math.max(8, Math.floor(w / Config.CELL)), rows: Math.max(8, Math.floor(hgt / Config.CELL)) };
    }

    get stepMs() {
        const base = Config.SPEED_LEVELS_MS[this.speed - 1];
        return this.boost ? base * Config.BOOST_FACTOR : base;
    }

    _frame = (now) => {
        if (!this.alive) return;
        this.raf = requestAnimationFrame(this._frame);
        const dt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
        this.lastFrame = now;

        let t = 1;
        if (this.state === State.PLAYING) {
            this.acc += dt * 1000;
            let steps = 0;
            while (this.acc >= this.stepMs && this.state === State.PLAYING) {
                this.acc -= this.stepMs;
                this._tick();
                if (++steps >= 4) { this.acc = 0; break; }
            }
            t = this.state === State.PLAYING ? Math.min(1, this.acc / this.stepMs) : 1;
        }

        const points = this.snake.interpolated(t);
        if (this.state === State.PLAYING) this.camera.follow(points[0].x, points[0].y, dt);
        this.renderer.draw({ points, dir: this.snake.dir, dead: !this.snake.alive, dt });
        this.hud.setGhost(points[0].x - window.scrollX, points[0].y - window.scrollY);
        this.hud.update(this._hudState());
    };

    _tick() {
        // Bite where the head has visually arrived, then move on.
        this._bite();
        const { cols, rows } = this._grid();
        if (!this.snake.step(cols, rows)) {
            this._gameOver();
            return;
        }
        // After wrapping around an edge the head may be off-screen: jump the camera there.
        const head = this.snake.head;
        const hx = (head.x + 0.5) * Config.CELL - window.scrollX;
        const hy = (head.y + 0.5) * Config.CELL - window.scrollY;
        if (hx < 0 || hy < 0 || hx > window.innerWidth || hy > window.innerHeight) {
            this.camera.follow(hx + window.scrollX, hy + window.scrollY, 0, true);
        }
    }

    _bite() {
        const head = this.snake.head;
        const vx = (head.x + 0.5) * Config.CELL - window.scrollX;
        const vy = (head.y + 0.5) * Config.CELL - window.scrollY;
        const found = this.food.findFood(vx, vy, this.unlocked);
        let topTier = -1;

        if (found.element) {
            const tier = found.element.tier;
            const result = this.food.eatElement(found.element);
            this.stats.elements++;
            this._reward(result, tier, true);
            topTier = tier;
        }
        for (const hit of found.words) {
            const result = this.food.eatWord(hit);
            this.stats.words++;
            this._reward(result, 0, false);
            topTier = Math.max(topTier, 0);
        }
        if (topTier >= 0) {
            this.renderer.chomp();
            this.sfx.eat(topTier);
            this._advanceTiers(false);
        }
    }

    _reward(result, tier, isElement) {
        this.score += result.points;
        this.snake.grow(Tiers[tier].growth);
        const r = result.rect;
        const x = r.left + r.width / 2 + window.scrollX;
        const y = r.top + Math.min(r.height / 2, 30) + window.scrollY;
        const area = r.width * r.height;
        this.renderer.burst(x, y, result.color, isElement ? Math.min(60, 12 + area / 1500) : 7, isElement ? 1.3 : 0.8);
        this.renderer.popup(x, y, isElement ? `+${result.points} ${result.label}` : `+${result.points}`,
            isElement ? '#ffd166' : '#ffffff');
        this.hud.addBite(result.label, result.points, result.color);
    }

    /** Unlocks every tier whose predecessor is eaten enough (or has nothing to eat). */
    _advanceTiers(silent) {
        const last = Tiers.length - 1;
        const { totals, eaten } = this.food;
        const done = (i) => totals[i] === 0 || eaten[i] / totals[i] >= Config.UNLOCK_THRESHOLD;

        while (this.unlocked < last && done(this.unlocked)) {
            this.unlocked++;
            if (!silent && totals[this.unlocked] > 0) {
                const tier = Tiers[this.unlocked];
                const best = Object.entries(tier.foods).sort((a, b) => b[1] - a[1]).slice(0, 3)
                    .map(([tag, pts]) => `<${tag.toLowerCase()}> +${pts}`).join(' · ');
                this.hud.toast(`🔓 ${tier.name} unlocked!`, best);
                this.sfx.unlockTier();
            }
        }
        if (!this.complete && this.unlocked === last && done(last) && totals.some((n) => n > 0)) {
            this.complete = true;
            if (!silent) {
                this.hud.toast('🏆 Page devoured!', 'You ate this website. Keep going for a high score.');
                this.sfx.unlockTier();
            }
        }
    }

    _hudState() {
        return {
            score: this.score,
            best: this.best,
            length: this.snake.length,
            speed: this.speed,
            boost: this.boost && this.state === State.PLAYING,
            unlocked: this.unlocked,
            complete: this.complete,
            tiers: Tiers.map((_, i) => ({ eaten: this.food.eaten[i], total: this.food.totals[i] })),
        };
    }

    // ------------------------------------------------------------------ input

    _listen(target, type, fn, opts) {
        target.addEventListener(type, fn, opts);
        this._listeners.push([target, type, fn, opts]);
    }

    _bindEvents() {
        this._listen(window, 'keydown', this._onKeyDown, true);
        this._listen(window, 'keyup', this._onKeyUp, true);
        this._listen(window, 'keypress', this._swallowKey, true);
        this._listen(window, 'resize', () => this.renderer.resize());
        this._listen(window, 'blur', () => this.pause());
        this._listen(document, 'visibilitychange', () => { if (document.hidden) this.pause(); });
    }

    _swallowKey = (e) => {
        if (GAME_KEYS.has(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    };

    _onKeyUp = (e) => {
        if (e.code === 'Space') this.boost = false;
        this._swallowKey(e);
    };

    _onKeyDown = (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || !GAME_KEYS.has(e.code)) return;
        e.preventDefault();
        e.stopImmediatePropagation();

        const { state } = this;
        const dir = DIR_KEYS[e.code];
        switch (e.code) {
            case 'KeyQ':
                this.quit();
                return;
            case 'Escape':
                if (state === State.PLAYING) this.pause();
                else if (state === State.PAUSED) this.resume();
                else this.quit();
                return;
            case 'Space':
            case 'Enter':
                if (state === State.READY || state === State.OVER) { if (!e.repeat) this.start(); }
                else if (state === State.PAUSED) this.resume();
                else if (e.code === 'Space') this.boost = true;
                return;
            case 'Equal':
            case 'NumpadAdd':
            case 'Minus':
            case 'NumpadSubtract': {
                const delta = e.code === 'Equal' || e.code === 'NumpadAdd' ? 1 : -1;
                this.speed = clamp(this.speed + delta, 1, Config.SPEED_LEVELS_MS.length);
                Storage.save({ speed: this.speed });
                return;
            }
            case 'KeyC':
                this.skinIndex = (this.skinIndex + 1) % Skins.length;
                this.renderer.setSkin(this.skinIndex, Skins);
                Storage.save({ skin: this.skinIndex });
                this.hud.toast(`🎨 Skin: ${Skins[this.skinIndex].name}`);
                return;
            case 'KeyM': {
                const muted = this.sfx.toggleMute();
                Storage.save({ muted });
                this.hud.toast(muted ? '🔇 Sound off' : '🔊 Sound on');
                return;
            }
            case 'KeyH':
                this.hud.toggleCollapsed();
                return;
            default:
                if (!dir) return;
                if (state === State.READY) this.start();
                else if (state === State.PAUSED) this.resume();
                else if (state === State.OVER) return;
                this.snake.queueTurn(dir);
        }
    };
}
