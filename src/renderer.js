import { Config } from './config.js';

const TAU = Math.PI * 2;

function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Precomputes `steps` colours along a multi-stop gradient. */
function gradientTable(stops, steps) {
    const rgb = stops.map(hexToRgb);
    const table = [];
    for (let i = 0; i < steps; i++) {
        const u = i / (steps - 1);
        const pos = u * (rgb.length - 1);
        const k = Math.min(rgb.length - 2, Math.floor(pos));
        const f = pos - k;
        const c = rgb[k].map((v, j) => Math.round(v + (rgb[k + 1][j] - v) * f));
        table.push(`rgb(${c[0]},${c[1]},${c[2]})`);
    }
    return table;
}

/**
 * Draws the snake, particles and score popups on a viewport-sized canvas.
 * World coordinates are document pixels; the camera is window.scroll{X,Y}.
 */
export class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.particles = [];
        this.popups = [];
        this.headAngle = 0;
        this.chompUntil = 0;
        this.setSkin(0, []);
        this.resize();
    }

    setSkin(index, skins) {
        this.skin = skins[index] || { body: ['#3ddc84', '#1fa67a', '#0f6e5c'], belly: '#b9f6ca', eye: '#fff', pupil: '#000', tongue: '#f35' };
        this.colors = gradientTable(this.skin.body, 64);
    }

    resize() {
        this.dpr = window.devicePixelRatio || 1;
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = Math.round(this.width * this.dpr);
        this.canvas.height = Math.round(this.height * this.dpr);
    }

    chomp() {
        this.chompUntil = performance.now() + 140;
    }

    /** Crumbs flying out of something that was eaten. Coordinates are document pixels. */
    burst(x, y, color, count, spread = 1) {
        for (let i = 0; i < count; i++) {
            const a = Math.random() * TAU;
            const speed = (40 + Math.random() * 160) * spread;
            this.particles.push({
                x, y,
                vx: Math.cos(a) * speed,
                vy: Math.sin(a) * speed - 60,
                life: 0,
                max: 0.45 + Math.random() * 0.45,
                size: 1.5 + Math.random() * 3 * spread,
                color,
            });
        }
        if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
    }

    popup(x, y, text, color = '#fff') {
        this.popups.push({ x, y, text, color, life: 0, max: 1.1 });
        if (this.popups.length > 30) this.popups.shift();
    }

    /**
     * @param {object} frame
     * @param {Array<{x:number,y:number}>} frame.points interpolated segment centres, head first
     * @param {object} frame.dir current direction
     * @param {boolean} frame.dead
     * @param {number} frame.dt seconds since last frame
     */
    draw(frame) {
        const { ctx } = this;
        const now = performance.now();
        if (this.canvas.width !== Math.round(window.innerWidth * (window.devicePixelRatio || 1))) this.resize();

        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, this.width, this.height);
        ctx.translate(-window.scrollX, -window.scrollY);

        this._drawParticles(frame.dt);
        if (frame.points && frame.points.length) {
            this._drawSnake(frame.points, frame.dir, frame.dead, now);
        }
        this._drawPopups(frame.dt);
    }

    _drawParticles(dt) {
        const { ctx } = this;
        let alive = 0;
        for (const p of this.particles) {
            p.life += dt;
            if (p.life >= p.max) continue;
            p.vy += 420 * dt;
            p.vx *= 0.98;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            ctx.globalAlpha = 1 - p.life / p.max;
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
            this.particles[alive++] = p;
        }
        this.particles.length = alive;
        ctx.globalAlpha = 1;
    }

    _drawPopups(dt) {
        const { ctx } = this;
        ctx.font = '800 15px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        let alive = 0;
        for (const p of this.popups) {
            p.life += dt;
            if (p.life >= p.max) continue;
            const k = p.life / p.max;
            const y = p.y - 46 * Math.sqrt(k);
            const scale = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - Math.min(0.1, (k - 0.15));
            ctx.save();
            ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
            ctx.translate(p.x, y);
            ctx.scale(scale, scale);
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(0,0,0,0.75)';
            ctx.strokeText(p.text, 0, 0);
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, 0, 0);
            ctx.restore();
            this.popups[alive++] = p;
        }
        this.popups.length = alive;
    }

    _visible(x, y, pad) {
        const sx = window.scrollX;
        const sy = window.scrollY;
        return x > sx - pad && x < sx + this.width + pad && y > sy - pad && y < sy + this.height + pad;
    }

    _drawSnake(points, dir, dead, now) {
        const { ctx, skin } = this;
        const n = points.length;
        const R = Config.CELL * 0.47;
        const breakDist = Config.CELL * 1.5;
        const samples = [];

        // Sample the body densely from tail to head so it reads as one smooth tube.
        for (let i = n - 1; i >= 0; i--) {
            const p = points[i];
            const u = n > 1 ? i / (n - 1) : 0;
            const prev = points[i + 1];
            if (prev && Math.hypot(prev.x - p.x, prev.y - p.y) < breakDist) {
                const steps = 4;
                for (let s = 1; s < steps; s++) {
                    const f = s / steps;
                    const uu = u + (1 / Math.max(1, n - 1)) * (1 - f);
                    samples.push({ x: prev.x + (p.x - prev.x) * f, y: prev.y + (p.y - prev.y) * f, u: uu, seg: -1 });
                }
            }
            samples.push({ x: p.x, y: p.y, u, seg: i });
        }
        const radius = (u) => R * (1 - 0.58 * Math.pow(u, 1.3));
        const pad = R * 3;
        const vis = samples.filter((s) => this._visible(s.x, s.y, pad));

        // 1. Soft drop shadow (one path => no alpha stacking).
        ctx.beginPath();
        for (const s of vis) {
            const r = radius(s.u);
            ctx.moveTo(s.x + 3 + r, s.y + 5);
            ctx.arc(s.x + 3, s.y + 5, r, 0, TAU);
        }
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fill();

        // 2. Optional neon glow.
        if (skin.glow) {
            ctx.save();
            ctx.shadowColor = skin.body[0];
            ctx.shadowBlur = 18;
            ctx.beginPath();
            for (const s of vis) {
                const r = radius(s.u);
                ctx.moveTo(s.x + r, s.y);
                ctx.arc(s.x, s.y, r, 0, TAU);
            }
            ctx.fillStyle = skin.body[1];
            ctx.fill();
            ctx.restore();
        }

        // 3. Body, coloured along its length.
        for (const s of vis) {
            ctx.beginPath();
            ctx.arc(s.x, s.y, radius(s.u), 0, TAU);
            ctx.fillStyle = this.colors[Math.min(63, Math.round(s.u * 63))];
            ctx.fill();
        }

        // 4. Scale pattern on every other segment.
        ctx.beginPath();
        for (const s of vis) {
            if (s.seg < 1 || s.seg % 2) continue;
            const r = radius(s.u) * (skin.spots ? 0.62 : 0.42);
            ctx.moveTo(s.x + r, s.y);
            ctx.arc(s.x, s.y, r, 0, TAU);
        }
        ctx.fillStyle = skin.spots ? 'rgba(30,20,5,0.45)' : 'rgba(0,0,0,0.13)';
        ctx.fill();

        // 5. Glossy highlight along the back.
        ctx.beginPath();
        for (const s of vis) {
            const r = radius(s.u);
            ctx.moveTo(s.x - r * 0.28 + r * 0.42, s.y - r * 0.32);
            ctx.arc(s.x - r * 0.28, s.y - r * 0.32, r * 0.42, 0, TAU);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fill();

        this._drawHead(points, dir, dead, now, R);
    }

    _drawHead(points, dir, dead, now, R) {
        const { ctx, skin } = this;
        const head = points[0];
        const neck = points[1];

        // Face the direction of travel, turning smoothly.
        let target = Math.atan2(dir.y, dir.x);
        if (neck && Math.hypot(head.x - neck.x, head.y - neck.y) < Config.CELL * 1.5
            && Math.hypot(head.x - neck.x, head.y - neck.y) > 0.5) {
            target = Math.atan2(head.y - neck.y, head.x - neck.x);
        }
        let diff = target - this.headAngle;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        this.headAngle += diff * 0.35;

        const chomping = now < this.chompUntil;
        const scale = chomping ? 1.16 : 1;

        ctx.save();
        ctx.translate(head.x, head.y);
        ctx.rotate(this.headAngle);
        ctx.scale(scale, scale);

        // Tongue flicks out every couple of seconds.
        const cycle = (now % 2200) / 2200;
        if (!dead && cycle > 0.82) {
            const out = Math.sin(((cycle - 0.82) / 0.18) * Math.PI);
            const len = R * 1.25 * out;
            ctx.strokeStyle = skin.tongue;
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(R * 1.05, 0);
            ctx.lineTo(R * 1.05 + len, 0);
            ctx.moveTo(R * 1.05 + len, 0);
            ctx.lineTo(R * 1.05 + len + R * 0.35 * out, -R * 0.25 * out);
            ctx.moveTo(R * 1.05 + len, 0);
            ctx.lineTo(R * 1.05 + len + R * 0.35 * out, R * 0.25 * out);
            ctx.stroke();
        }

        // Head shape.
        const grad = ctx.createRadialGradient(R * 0.1, -R * 0.35, R * 0.1, 0, 0, R * 1.3);
        grad.addColorStop(0, skin.belly);
        grad.addColorStop(0.35, skin.body[0]);
        grad.addColorStop(1, this.colors[8]);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(R * 0.18, 0, R * 1.18, R * 1.02, 0, 0, TAU);
        ctx.fill();

        // Nostrils.
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(R * 1.0, side * R * 0.22, R * 0.07, 0, TAU);
            ctx.fill();
        }

        // Eyes (blink now and then, X_X when dead).
        const blink = !dead && (now % 3700) < 130;
        for (const side of [-1, 1]) {
            const ex = R * 0.42;
            const ey = side * R * 0.52;
            ctx.fillStyle = skin.eye;
            ctx.beginPath();
            ctx.ellipse(ex, ey, R * 0.33, blink ? R * 0.06 : R * 0.33, 0, 0, TAU);
            ctx.fill();
            if (dead) {
                ctx.strokeStyle = skin.pupil;
                ctx.lineWidth = 2;
                const k = R * 0.18;
                ctx.beginPath();
                ctx.moveTo(ex - k, ey - k); ctx.lineTo(ex + k, ey + k);
                ctx.moveTo(ex + k, ey - k); ctx.lineTo(ex - k, ey + k);
                ctx.stroke();
            } else if (!blink) {
                ctx.fillStyle = skin.pupil;
                ctx.beginPath();
                ctx.ellipse(ex + R * 0.1, ey, R * 0.13, R * 0.19, 0, 0, TAU);
                ctx.fill();
                ctx.fillStyle = 'rgba(255,255,255,0.9)';
                ctx.beginPath();
                ctx.arc(ex + R * 0.03, ey - R * 0.1, R * 0.06, 0, TAU);
                ctx.fill();
            }
        }
        ctx.restore();
    }
}
