import { Config } from './config.js';

const KEY = `${Config.NS}:v2`;

/**
 * Settings and high score, kept in the page's localStorage
 * (so the best score is per website - "best on this site").
 */
export const Storage = {
    load() {
        try {
            return JSON.parse(localStorage.getItem(KEY)) || {};
        } catch {
            return {};
        }
    },

    save(patch) {
        const data = { ...this.load(), ...patch };
        try {
            localStorage.setItem(KEY, JSON.stringify(data));
        } catch {
            // Storage can be disabled (sandboxed frames, privacy modes). Not fatal.
        }
        return data;
    },
};
