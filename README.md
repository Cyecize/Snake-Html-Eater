# 🐍 Snake HTML Eater

Turn any web page into a snake game. Eat words first, unlock higher HTML tiers as you go, and devour the whole page without breaking its layout.

## How it works

1. **Tier 1 — Words**: Start by eating text words on the page (`+1` pt each). Words disappear cleanly via the CSS Custom Highlight API without mutating the DOM.
2. **Tier 2 — Inline tags**: Unlocks once you eat **70%** of the words (`<a>`, `<span>`, `<strong>`, `<i>`, `<svg>`, …).
3. **Tier 3 — Blocks & media**: Unlocks at **70%** of Tier 2 (`<h1>`–`<h6>`, `<p>`, `<img>`, `<button>`, `<input>`, `<video>`, …).
4. **Tier 4 — Containers**: Unlocks at **70%** of Tier 3 (`<div>`, `<section>`, `<nav>`, `<header>`, `<footer>`, `<table>`, …).

Empty tiers on a page are automatically skipped. Locked elements are harmless until unlocked. Eaten elements vanish with a short chomp animation while preserving their exact layout box (`opacity: 0; visibility: hidden`), and quitting restores the page completely.

## Controls

| Key | Action |
| --- | --- |
| `←` `↑` `→` `↓` or `W` `A` `S` `D` | Move (edges wrap around, camera auto-scrolls) |
| `Space` (hold) | Boost speed |
| `+` / `-` | Adjust base speed (6 levels) |
| `Esc` | Pause / Resume |
| `C` | Cycle snake skin (Emerald, Coral, Neon, Python) |
| `M` | Toggle sound effects |
| `H` | Collapse / expand scoreboard |
| `Q` | Quit and restore the page |

Click any tier row in the scoreboard to see every tag and point value in that tier. Drag the scoreboard header to move it anywhere on screen.

## Build

Requires Node.js 18+.

```bash
npm install
npm run build
```

This generates everything in `dist/`:
- `dist/snake-html-eater.js` — standalone drop-in bundle (43 KB)
- `dist/bookmarklet.txt` — ready-to-use `javascript:` bookmarklet
- `dist/extension-chromium/` + `.zip` — Manifest V3 extension for Chrome / Edge / Brave / Opera
- `dist/extension-firefox/` + `.zip` — Manifest V3 extension for Firefox 128+

## Play

### Demo page
Open [`demo/Index.html`](demo/Index.html) in your browser after running `npm run build`.

### Browser extension
- **Chrome / Edge / Brave**: open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `dist/extension-chromium/`.
- **Firefox**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and select `dist/extension-firefox/manifest.json`.

Click the extension icon (or press `Alt+Shift+S`) on any website to launch or quit the game.

### Bookmarklet
Create a browser bookmark and paste the contents of `dist/bookmarklet.txt` as its URL, then click it on any page.

## Test

```bash
npm test
```

Runs the headless Chromium end-to-end suite (`scripts/test-e2e.mjs`) covering scanning, controls, word eating, auto-scroll, 70% tier unlocks, layout preservation, wrap-around, self-collision game over, `localStorage` high score persistence, page restoration, bookmarklet execution, and MV3 extension manifests.
