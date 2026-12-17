import { Config } from './config.js';

export const Dir = {
    UP: { x: 0, y: -1, name: 'UP' },
    DOWN: { x: 0, y: 1, name: 'DOWN' },
    LEFT: { x: -1, y: 0, name: 'LEFT' },
    RIGHT: { x: 1, y: 0, name: 'RIGHT' },
};

const isOpposite = (a, b) => a.x === -b.x && a.y === -b.y;
const mod = (n, m) => ((n % m) + m) % m;

/**
 * Pure grid model of the snake. Knows nothing about the DOM.
 * cells[0] is the head. Coordinates are grid cells, not pixels.
 */
export class Snake {
    constructor(head, length, dir, cols, rows) {
        this.dir = dir;
        this.cells = [];
        for (let i = 0; i < length; i++) {
            this.cells.push({ x: mod(head.x - dir.x * i, cols), y: mod(head.y - dir.y * i, rows) });
        }
        /** Where every cell was before the last step; used for smooth interpolation. */
        this.from = this.cells.map((c) => ({ ...c }));
        this.turnQueue = [];
        this.pendingGrowth = 0;
        this.alive = true;
    }

    get head() {
        return this.cells[0];
    }

    get length() {
        return this.cells.length;
    }

    /**
     * Buffers up to two turns so quick "down, left" combos are not lost,
     * while still refusing to reverse into the neck.
     */
    queueTurn(dir) {
        const last = this.turnQueue.length ? this.turnQueue[this.turnQueue.length - 1] : this.dir;
        if (dir === last || isOpposite(dir, last) || this.turnQueue.length >= 2) {
            return false;
        }
        this.turnQueue.push(dir);
        return true;
    }

    grow(amount) {
        this.pendingGrowth += amount;
    }

    /**
     * Advances one cell, wrapping around the edges of a cols x rows grid.
     * @returns {boolean} false when the snake bit itself.
     */
    step(cols, rows) {
        if (this.turnQueue.length) {
            this.dir = this.turnQueue.shift();
        }

        const old = this.cells;
        const head = old[0];
        const next = { x: mod(head.x + this.dir.x, cols), y: mod(head.y + this.dir.y, rows) };
        const growing = this.pendingGrowth >= 1 && old.length < Config.MAX_LENGTH;

        // The tail moves away this step unless we are growing, so it is safe to enter it.
        const checkUntil = growing ? old.length : old.length - 1;
        for (let i = 1; i < checkUntil; i++) {
            if (old[i].x === next.x && old[i].y === next.y) {
                this.alive = false;
                return false;
            }
        }

        this.from = old.map((c) => ({ ...c }));
        this.cells = [next, ...old];
        if (growing) {
            this.pendingGrowth -= 1;
        } else {
            this.cells.pop();
        }
        if (this.pendingGrowth >= 1 && old.length >= Config.MAX_LENGTH) {
            this.pendingGrowth = 0;
        }

        // Keep the grid consistent if the page shrank since the last step.
        for (const c of this.cells) {
            c.x = mod(c.x, cols);
            c.y = mod(c.y, rows);
        }
        return true;
    }

    /**
     * Pixel positions (cell centres, document coordinates) for every segment,
     * interpolated between the previous and current step.
     * Segments that just wrapped around an edge get `wrapped: true`.
     */
    interpolated(t) {
        const size = Config.CELL;
        const out = new Array(this.cells.length);
        for (let i = 0; i < this.cells.length; i++) {
            const to = this.cells[i];
            const from = this.from[Math.min(i, this.from.length - 1)];
            let dx = to.x - from.x;
            let dy = to.y - from.y;
            let wrapped = false;
            // A jump of more than one cell means we went through an edge: slide out of it.
            if (Math.abs(dx) > 1) { dx = -Math.sign(dx); wrapped = true; }
            if (Math.abs(dy) > 1) { dy = -Math.sign(dy); wrapped = true; }
            const x = wrapped && t >= 1 ? to.x : from.x + dx * t;
            const y = wrapped && t >= 1 ? to.y : from.y + dy * t;
            out[i] = { x: (x + 0.5) * size, y: (y + 0.5) * size, wrapped };
        }
        return out;
    }
}
