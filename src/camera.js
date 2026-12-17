import { Config } from './config.js';

/**
 * Scrolls the window so the snake head stays in view.
 * Keeps its own float position because browsers round scroll offsets.
 */
export class Camera {
    constructor() {
        this.x = window.scrollX;
        this.y = window.scrollY;
    }

    sync() {
        this.x = window.scrollX;
        this.y = window.scrollY;
    }

    /**
     * @param {number} hx head x in document pixels
     * @param {number} hy head y in document pixels
     * @param {number} dt seconds since last frame
     * @param {boolean} instant jump instead of easing
     */
    follow(hx, hy, dt, instant = false) {
        const doc = document.documentElement;
        const body = document.body;
        const quirks = document.compatMode === 'BackCompat';
        const vw = (quirks ? body?.clientWidth : doc.clientWidth) || window.innerWidth;
        const vh = (quirks ? body?.clientHeight : doc.clientHeight) || window.innerHeight;
        const maxX = Math.max(0, Math.max(doc.scrollWidth, body?.scrollWidth || 0) - vw);
        const maxY = Math.max(0, Math.max(doc.scrollHeight, body?.scrollHeight || 0) - vh);

        // The user may have scrolled with the mouse wheel; start from the real position.
        if (Math.abs(window.scrollX - this.x) > 2) this.x = window.scrollX;
        if (Math.abs(window.scrollY - this.y) > 2) this.y = window.scrollY;

        const mx = vw * Config.CAMERA_MARGIN_RATIO;
        const my = vh * Config.CAMERA_MARGIN_RATIO;
        let tx = this.x;
        let ty = this.y;
        if (hx < this.x + mx) tx = hx - mx;
        else if (hx > this.x + vw - mx) tx = hx - vw + mx;
        if (hy < this.y + my) ty = hy - my;
        else if (hy > this.y + vh - my) ty = hy - vh + my;
        tx = Math.min(maxX, Math.max(0, tx));
        ty = Math.min(maxY, Math.max(0, ty));

        const far = Math.abs(tx - this.x) > vw * 0.9 || Math.abs(ty - this.y) > vh * 0.9;
        const k = instant || far ? 1 : 1 - Math.exp(-dt * 7);
        this.x += (tx - this.x) * k;
        this.y += (ty - this.y) * k;

        if (Math.abs(this.x - window.scrollX) >= 0.5 || Math.abs(this.y - window.scrollY) >= 0.5) {
            window.scrollTo({ left: this.x, top: this.y, behavior: 'instant' });
        }
    }
}
