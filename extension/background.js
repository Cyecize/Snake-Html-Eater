/**
 * Clicking the toolbar button (or pressing Alt+Shift+S) injects the game into
 * the current tab. Clicking again quits the game and restores the page.
 *
 * Only `activeTab` + `scripting` are needed: the extension can touch a page
 * solely when the user explicitly clicks the button on it.
 */
const api = globalThis.browser ?? globalThis.chrome;

api.action.onClicked.addListener(async (tab) => {
    if (tab.id == null) return;
    try {
        await api.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['snake-html-eater.js'],
            // Run in the page's own JS world, exactly like the bookmarklet does.
            world: 'MAIN',
        });
        await api.action.setBadgeText({ tabId: tab.id, text: '' });
    } catch (error) {
        // Browser-internal pages (settings, extension stores, PDF viewer...) cannot be scripted.
        console.warn('Snake HTML Eater cannot run on this page:', error);
        await api.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#d33' });
        await api.action.setBadgeText({ tabId: tab.id, text: '✕' });
        await api.action.setTitle({ tabId: tab.id, title: 'Snake HTML Eater cannot run on this page (protected by the browser).' });
    }
});
