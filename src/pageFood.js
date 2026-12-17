import { Config, Tiers, IGNORED_TEXT_PARENTS } from './config.js';

const HTML_NS = 'http://www.w3.org/1999/xhtml';
const HIGHLIGHT_NAME = `${Config.NS}-eaten`;
const HIDE_PROPS = ['opacity', 'visibility'];
const VISIBILITY_OPTS = { opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true };

/** TAG -> tier index for every edible tag (tier 0 = words has no tags). */
const TAG_TIER = new Map();
Tiers.forEach((tier, index) => {
    for (const tag of Object.keys(tier.foods)) {
        if (!tag.startsWith('#')) TAG_TIER.set(tag, index);
    }
});

const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: 'word' })
    : null;

/**
 * Splits a text node into "words": whitespace separated tokens (so punctuation
 * is eaten together with its word). Very long tokens - e.g. Chinese or Japanese
 * text without spaces - are cut further with Intl.Segmenter.
 */
function tokenize(text) {
    const tokens = [];
    for (const match of text.matchAll(/\S+/g)) {
        const token = match[0];
        if (token.length <= 24 || !segmenter) {
            tokens.push([match.index, match.index + token.length]);
            continue;
        }
        let current = null;
        for (const seg of segmenter.segment(token)) {
            const start = match.index + seg.index;
            const end = start + seg.segment.length;
            if (!current || (seg.isWordLike && end - current[0] > 4)) {
                current = [start, end];
                tokens.push(current);
            } else {
                current[1] = end;
            }
        }
    }
    return tokens;
}

function caretAt(x, y) {
    if (document.caretPositionFromPoint) {
        const pos = document.caretPositionFromPoint(x, y);
        return pos ? { node: pos.offsetNode, offset: pos.offset } : null;
    }
    if (document.caretRangeFromPoint) {
        const range = document.caretRangeFromPoint(x, y);
        return range ? { node: range.startContainer, offset: range.startOffset } : null;
    }
    return null;
}

function rectsIntersect(rects, box) {
    for (const r of rects) {
        if (r.width > 0 && r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom) {
            return r;
        }
    }
    return null;
}

function pickColor(el) {
    const style = getComputedStyle(el);
    const bg = style.backgroundColor;
    if (bg && !/rgba\(.*,\s*0\)$|transparent/.test(bg)) return bg;
    return style.color || '#888';
}

/**
 * Everything the snake can eat on the page, and the logic to eat it
 * without breaking the page layout:
 *  - words are hidden with the CSS Custom Highlight API (no DOM mutation at all),
 *  - elements are hidden with opacity/visibility (they keep their box, nothing reflows).
 * restore() puts the page back exactly as it was.
 */
export class PageFood {
    constructor(host) {
        this.host = host;
        this.highlight = typeof Highlight !== 'undefined' && CSS.highlights ? new Highlight() : null;
        this.sheet = null;
        this.reset();
    }

    reset() {
        this.wordsByNode = new Map();
        this.elements = new Map();
        this.totals = Tiers.map(() => 0);
        this.eaten = Tiers.map(() => 0);
        this.savedStyles = new Map();
        this.animations = new Set();
    }

    // ------------------------------------------------------------------ scanning

    scan() {
        this.reset();
        this._installHighlight();
        const started = performance.now();

        const visibleCache = new Map();
        const isVisible = (el) => {
            let v = visibleCache.get(el);
            if (v === undefined) {
                v = el.checkVisibility ? el.checkVisibility(VISIBILITY_OPTS) : el.offsetParent !== null;
                visibleCache.set(el, v);
            }
            return v;
        };

        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode: (node) => (this._acceptTextNode(node) && isVisible(node.parentElement)
                ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
        });
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            this._addTextNode(node);
        }

        const selector = [...TAG_TIER.keys()].map((t) => t.toLowerCase()).join(',');
        const bounds = this._bounds();
        for (const el of document.body.querySelectorAll(selector)) {
            if (this._isEdible(el, bounds)) this._addElement(el);
        }

        console.debug(`[${Config.NS}] scanned page in ${Math.round(performance.now() - started)}ms`, {
            totals: Object.fromEntries(Tiers.map((t, i) => [t.id, this.totals[i]])),
        });
    }

    _acceptTextNode(node) {
        const parent = node.parentElement;
        return !!parent
            && parent.namespaceURI === HTML_NS
            && !IGNORED_TEXT_PARENTS.has(parent.tagName)
            && !this._isOurs(parent)
            && /\S/.test(node.data);
    }

    _addTextNode(node) {
        const words = tokenize(node.data).map(([start, end]) => ({ node, start, end, eaten: false }));
        if (words.length) {
            this.wordsByNode.set(node, words);
            this.totals[0] += words.length;
        }
        return words;
    }

    _addElement(el) {
        const tag = el.tagName.toUpperCase();
        const tier = TAG_TIER.get(tag);
        const entry = { el, tag, tier, points: Tiers[tier].foods[tag], eaten: false };
        this.elements.set(el, entry);
        this.totals[tier]++;
        return entry;
    }

    _bounds() {
        const doc = document.documentElement;
        const body = document.body;
        return {
            vw: window.innerWidth,
            vh: window.innerHeight,
            docW: Math.max(doc.scrollWidth, body?.scrollWidth || 0, window.innerWidth),
            docH: Math.max(doc.scrollHeight, body?.scrollHeight || 0, window.innerHeight),
        };
    }

    _isEdible(el, bounds) {
        if (this._isOurs(el)) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        if (r.width * r.height > bounds.vw * bounds.vh * Config.MAX_BITE_VIEWPORT_RATIO) return false;
        const x = r.left + window.scrollX;
        const y = r.top + window.scrollY;
        if (x + r.width <= 0 || y + r.height <= 0 || x >= bounds.docW || y >= bounds.docH) return false;
        return el.checkVisibility ? el.checkVisibility(VISIBILITY_OPTS) : true;
    }

    _isOurs(node) {
        return node === this.host || this.host.contains(node);
    }

    _insideEaten(el) {
        for (let p = el; p && p !== document.body; p = p.parentElement) {
            if (this.elements.get(p)?.eaten) return true;
        }
        return false;
    }

    // ------------------------------------------------------------------ hit testing

    /**
     * Finds food under the snake head.
     * @param {number} vx head centre, viewport x
     * @param {number} vy head centre, viewport y
     * @param {number} unlockedTier highest unlocked tier index
     * @returns {{element: object|null, words: object[]}}
     */
    findFood(vx, vy, unlockedTier) {
        const result = { element: null, words: [] };
        if (vx < 0 || vy < 0 || vx > window.innerWidth || vy > window.innerHeight) return result;

        if (unlockedTier >= 1) {
            result.element = this._elementAt(vx, vy, unlockedTier);
            if (result.element) return result;
        }

        const half = Config.CELL * 0.45;
        const box = { left: vx - half, right: vx + half, top: vy - half, bottom: vy + half };
        const k = Config.CELL * 0.3;
        const seen = new Set();
        for (const [dx, dy] of [[0, 0], [-k, 0], [k, 0], [0, -k], [0, k]]) {
            const caret = caretAt(vx + dx, vy + dy);
            if (!caret || caret.node.nodeType !== Node.TEXT_NODE) continue;
            for (const word of this._wordsNear(caret.node, caret.offset)) {
                if (word.eaten || seen.has(word)) continue;
                seen.add(word);
                const range = this._range(word);
                const rect = rectsIntersect(range.getClientRects(), box);
                if (rect) result.words.push({ word, range, rect });
            }
        }
        return result;
    }

    _wordsNear(node, offset) {
        let words = this.wordsByNode.get(node);
        if (!words) {
            // Text that appeared after the scan (lazy loaded content, opened menus...).
            if (!this._acceptTextNode(node) || this._insideEaten(node.parentElement)) return [];
            words = this._addTextNode(node);
        }
        // Binary search for the first word ending at/after the offset.
        let lo = 0;
        let hi = words.length - 1;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (words[mid].end < offset) lo = mid + 1; else hi = mid;
        }
        return words.slice(Math.max(0, lo - 1), lo + 2);
    }

    _elementAt(vx, vy, unlockedTier) {
        const bounds = this._bounds();
        for (const el of document.elementsFromPoint(vx, vy)) {
            if (el === document.body || el === document.documentElement) break;
            if (this._isOurs(el)) continue;
            let entry = this.elements.get(el);
            if (!entry) {
                const tier = TAG_TIER.get(el.tagName.toUpperCase());
                if (tier === undefined || this._insideEaten(el) || !this._isEdible(el, bounds)) continue;
                entry = this._addElement(el);
            }
            if (entry.eaten || entry.tier > unlockedTier) continue;
            const r = el.getBoundingClientRect();
            if (r.width * r.height > bounds.vw * bounds.vh * Config.MAX_BITE_VIEWPORT_RATIO) continue;
            return entry;
        }
        return null;
    }

    _range(word) {
        const range = document.createRange();
        range.setStart(word.node, Math.min(word.start, word.node.length));
        range.setEnd(word.node, Math.min(word.end, word.node.length));
        return range;
    }

    // ------------------------------------------------------------------ eating

    eatWord(hit) {
        const { word, range } = hit;
        word.eaten = true;
        this.eaten[0]++;
        this.highlight?.add(range);
        const parent = word.node.parentElement;
        return {
            points: Tiers[0].foods['#word'],
            label: word.node.data.slice(word.start, word.end),
            rect: hit.rect,
            color: parent ? getComputedStyle(parent).color : '#333',
        };
    }

    eatElement(entry) {
        const { el } = entry;
        const rect = el.getBoundingClientRect();
        const color = pickColor(el);
        entry.eaten = true;
        this.eaten[entry.tier]++;

        // Everything inside is swallowed too.
        let swallowed = 0;
        for (const child of el.querySelectorAll('*')) {
            const inner = this.elements.get(child);
            if (inner && !inner.eaten) {
                inner.eaten = true;
                this.eaten[inner.tier]++;
                swallowed++;
            }
        }
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (const word of this.wordsByNode.get(node) || []) {
                if (!word.eaten) {
                    word.eaten = true;
                    this.eaten[0]++;
                    swallowed++;
                }
            }
        }

        this._hide(el);
        return { points: entry.points, label: `<${entry.tag.toLowerCase()}>`, rect, color, swallowed };
    }

    _hide(el) {
        const saved = {};
        for (const prop of HIDE_PROPS) {
            saved[prop] = [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)];
        }
        this.savedStyles.set(el, saved);

        const finish = () => {
            for (const prop of HIDE_PROPS) {
                el.style.setProperty(prop, prop === 'opacity' ? '0' : 'hidden', 'important');
            }
        };
        if (typeof el.animate !== 'function') {
            finish();
            return;
        }
        const anim = el.animate(
            [{ opacity: getComputedStyle(el).opacity, filter: 'none' }, { opacity: 0, filter: 'blur(3px) saturate(2)' }],
            { duration: 240, easing: 'ease-in', fill: 'forwards' },
        );
        this.animations.add(anim);
        anim.onfinish = () => {
            finish();
            anim.cancel();
            this.animations.delete(anim);
        };
    }

    // ------------------------------------------------------------------ cleanup

    _installHighlight() {
        if (!this.highlight) {
            console.warn(`[${Config.NS}] CSS Custom Highlight API not supported - eaten words stay visible.`);
            return;
        }
        this.highlight.clear();
        CSS.highlights.set(HIGHLIGHT_NAME, this.highlight);
        if (!this.sheet) {
            // Constructable stylesheets are not blocked by strict Content-Security-Policies.
            this.sheet = new CSSStyleSheet();
            this.sheet.replaceSync(`::highlight(${HIGHLIGHT_NAME}) {
                color: transparent; background-color: transparent;
                -webkit-text-fill-color: transparent; -webkit-text-stroke-color: transparent;
                text-shadow: none; text-decoration-color: transparent;
            }`);
        }
        if (!document.adoptedStyleSheets.includes(this.sheet)) {
            document.adoptedStyleSheets = [...document.adoptedStyleSheets, this.sheet];
        }
    }

    /** Puts the page back exactly as it was before the game started. */
    restore() {
        for (const anim of this.animations) anim.cancel();
        for (const [el, saved] of this.savedStyles) {
            for (const [prop, [value, priority]] of Object.entries(saved)) {
                if (value) el.style.setProperty(prop, value, priority);
                else el.style.removeProperty(prop);
            }
        }
        if (this.highlight) {
            this.highlight.clear();
            CSS.highlights.delete(HIGHLIGHT_NAME);
        }
        if (this.sheet) {
            document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== this.sheet);
        }
        this.reset();
    }
}
