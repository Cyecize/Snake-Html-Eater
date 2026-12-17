import { Game } from './game.js';

/**
 * Entry point. Injected by the browser extension, the bookmarklet, or a plain
 * <script> tag. Running it a second time closes the game (toggle).
 */
(() => {
    const existing = window.__snakeHtmlEater;
    if (existing?.game?.alive) {
        existing.game.quit();
        return;
    }
    const launch = () => {
        if (!document.body || window.__snakeHtmlEater?.game?.alive) {
            if (!document.body) console.warn('[snake-html-eater] This page has no <body> to eat.');
            return;
        }
        const game = new Game();
        window.__snakeHtmlEater = { version: __VERSION__, game };
        game.open();
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', launch, { once: true });
    } else {
        launch();
    }
})();
