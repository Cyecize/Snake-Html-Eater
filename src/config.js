/**
 * All tweakable game settings live here.
 */
export const Config = {
    /** Size of one grid cell (and of one snake segment) in CSS pixels. */
    CELL: 18,

    /** Snake length when a game starts. */
    INITIAL_LENGTH: 6,

    /** Hard cap for the snake length, so word-heavy pages stay playable. */
    MAX_LENGTH: 600,

    /** Milliseconds per grid step for each speed level (1..n). */
    SPEED_LEVELS_MS: [150, 120, 98, 80, 64, 52],

    /** Default speed level (1-based index into SPEED_LEVELS_MS). */
    DEFAULT_SPEED: 3,

    /** Holding Space multiplies the step duration by this factor. */
    BOOST_FACTOR: 0.45,

    /** Share of a tier (0..1) that must be eaten to unlock the next tier. */
    UNLOCK_THRESHOLD: 0.7,

    /**
     * Elements whose area is bigger than this share of the viewport are
     * "too big to swallow". Protects page-wide wrappers like <div id="root">.
     */
    MAX_BITE_VIEWPORT_RATIO: 0.6,

    /** The camera keeps the head at least this share of the viewport away from the edges. */
    CAMERA_MARGIN_RATIO: 0.28,

    /** How many recent bites the scoreboard lists. */
    RECENT_BITES: 6,

    /** Prefix used for storage keys, CSS names, global handle, etc. */
    NS: 'snake-html-eater',
};

/**
 * Food tiers. Tier 0 is always unlocked; each next tier unlocks once
 * Config.UNLOCK_THRESHOLD of the previous one has been eaten.
 * Tiers that have nothing to eat on the current page are skipped.
 *
 * `growth` is how many segments one bite adds to the snake.
 */
export const Tiers = [
    {
        id: 'words',
        name: 'Words',
        description: 'Eat the words on the page.',
        growth: 0.34,
        foods: { '#word': 1 },
    },
    {
        id: 'inline',
        name: 'Inline tags',
        description: 'Links, icons and inline text formatting.',
        growth: 1,
        foods: {
            A: 4, SPAN: 2, STRONG: 3, B: 3, EM: 3, I: 3, SMALL: 2, CODE: 4, KBD: 4,
            MARK: 4, LABEL: 3, ABBR: 4, TIME: 4, SUP: 3, SUB: 3, S: 3, U: 3, DEL: 3,
            INS: 3, CITE: 3, Q: 3, SVG: 5,
        },
    },
    {
        id: 'blocks',
        name: 'Blocks & media',
        description: 'Headings, paragraphs, images and form controls.',
        growth: 2,
        foods: {
            H1: 30, H2: 22, H3: 16, H4: 12, H5: 10, H6: 10, P: 8, LI: 5, DT: 5, DD: 5,
            IMG: 15, PICTURE: 15, VIDEO: 30, CANVAS: 20, IFRAME: 30, BUTTON: 10,
            INPUT: 10, SELECT: 10, TEXTAREA: 12, BLOCKQUOTE: 15, PRE: 15,
            FIGCAPTION: 8, TD: 4, TH: 6, HR: 5,
        },
    },
    {
        id: 'containers',
        name: 'Containers',
        description: 'Big chunks of HTML. Bon appétit!',
        growth: 3,
        foods: {
            DIV: 20, SECTION: 40, ARTICLE: 40, ASIDE: 35, NAV: 40, HEADER: 50,
            FOOTER: 50, FORM: 45, TABLE: 50, UL: 25, OL: 25, DL: 25, FIGURE: 25,
            DETAILS: 25, FIELDSET: 25, MAIN: 60,
        },
    },
];

/** Snake skins, cycled with the C key. Colours go head -> tail. */
export const Skins = [
    { name: 'Emerald', body: ['#3ddc84', '#1fa67a', '#0f6e5c'], belly: '#b9f6ca', eye: '#fff', pupil: '#102a1f', tongue: '#ff3b5c' },
    { name: 'Coral', body: ['#ffb36b', '#ff6b6b', '#b8336a'], belly: '#ffe3c2', eye: '#fff', pupil: '#3b0d1a', tongue: '#7a1fa2' },
    { name: 'Neon', body: ['#8af7ff', '#7b61ff', '#ff4fd8'], belly: '#e6fbff', eye: '#fff', pupil: '#14052e', tongue: '#ffe14f', glow: true },
    { name: 'Python', body: ['#f4d35e', '#9a7b2f', '#3d3522'], belly: '#fff4c2', eye: '#fff7d6', pupil: '#000', tongue: '#e63946', spots: true },
];

/** Tags whose content is never treated as page text. */
export const IGNORED_TEXT_PARENTS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'OPTION', 'TITLE', 'HEAD',
]);
