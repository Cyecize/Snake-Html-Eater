/**
 * Tiny synthesized sound effects, no audio files needed.
 */
export class Sfx {
    constructor(muted) {
        this.muted = !!muted;
        this.ctx = null;
    }

    /** Must be called from a user gesture (key press) because of autoplay rules. */
    unlock() {
        if (this.ctx || this.muted) return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
    }

    toggleMute() {
        this.muted = !this.muted;
        if (!this.muted) this.unlock();
        return this.muted;
    }

    _tone(freq, duration, { type = 'square', volume = 0.05, delay = 0, slide = 0 } = {}) {
        if (this.muted || !this.ctx) return;
        const t = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + duration);
        gain.gain.setValueAtTime(volume, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + duration + 0.02);
    }

    eat(tier) {
        this._tone(320 + tier * 140 + Math.random() * 40, 0.07, { type: 'triangle', volume: 0.07, slide: 180 });
    }

    unlockTier() {
        [523, 659, 784, 1046].forEach((f, i) => this._tone(f, 0.14, { type: 'triangle', volume: 0.06, delay: i * 0.09 }));
    }

    die() {
        this._tone(330, 0.5, { type: 'sawtooth', volume: 0.05, slide: -260 });
    }
}
