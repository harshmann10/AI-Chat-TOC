/**
 * AI Chat TOC - Strategy C8: Native Permalink Jump (NEW, v1.9.4)
 *
 * End-to-end probe of the REAL navigation engine — this strategy runs in the
 * extension's own isolated world, so window.TOC.Virtual.Navigator is live.
 *
 * HOW IT WORKS:
 * Pick a target from the production store (the OLDEST record by default —
 * the historically hardest case), call Navigator.navigateTo(), and verify
 * the result the way the UI does: the target turn must be CONNECTED and in
 * the viewport afterwards. Success is never inferred from "a scroll
 * happened" (invariant: the Navigator never lies).
 *
 * What it exercises:
 * - Native `?message=<uuid>` router handoff (replaceState + popstate) with
 *   the stability window, router-boot re-dispatch guard, and URL cleanup.
 * - The scroll-strategy safety net (ratio jump → pagination hold → sweep)
 *   whenever the router refuses.
 *
 * OPTIONS:
 *   opts.storeId   — jump to a specific store id (default: oldest user record)
 *   opts.verifyMs  — post-jump verification window (default 1500)
 *
 * DATA SOURCE: Production store + live DOM
 * NAVIGATION: Production Navigator (native permalink → scroll strategies)
 */

window.TOC = window.TOC || {};
window.TOC.TEST = window.TOC.TEST || {};
window.TOC.TEST.STRATEGIES = window.TOC.TEST.STRATEGIES || {};

window.TOC.TEST.STRATEGIES['c8-native-jump'] = {
    name: 'C8: Native Permalink Jump',
    platform: 'chatgpt',
    description: 'Drive the production Navigator end-to-end and verify the landing',

    /** Pick the jump target: opts.storeId, else the OLDEST user record. */
    pickTarget(store, opts) {
        if (opts.storeId) {
            const rec = store.getById(opts.storeId);
            if (rec) return { rec, why: 'explicit storeId' };
            return { rec: null, why: `storeId "${opts.storeId}" not in store` };
        }
        // Oldest user record with a usable turn id — the classic far-target case.
        const all = store.getAll();
        const rec = all.find(m => m.role === 'user' && m.turnId && !m.isUserSystemMessage)
            || all.find(m => m.turnId)
            || all[0]
            || null;
        return { rec, why: rec ? `oldest record (index ${all.indexOf(rec)})` : 'store empty' };
    },

    /** True when el is connected AND at least partially inside the viewport. */
    inView(el, container) {
        try {
            if (!el || !el.isConnected) return false;
            const r = el.getBoundingClientRect();
            const vh = (container && container.clientHeight) || window.innerHeight;
            return r.height > 0 && r.bottom > -vh * 0.5 && r.top < vh * 1.5;
        } catch (e) {
            return false;
        }
    },

    /**
     * Run the strategy.
     * @param {object} opts - Options (storeId, verifyMs)
     * @returns {object} Standardized test result
     */
    async run(opts = {}) {
        const startTime = window.TOC.TEST.Metrics.startTimer();
        const notes = [];

        try {
            const Virtual = window.TOC && window.TOC.Virtual;
            const Navigator = Virtual && Virtual.Navigator;
            const StoreManager = window.TOC && window.TOC.StoreManager;
            const S = window.TOC && window.TOC.scroll;
            const dom = window.TOC && window.TOC.dom;

            if (!Navigator || typeof Navigator.navigateTo !== 'function') {
                return window.TOC.TEST.Metrics.createResult({
                    strategy: 'c8-native-jump',
                    platform: 'chatgpt',
                    success: false,
                    error: 'window.TOC.Virtual.Navigator unavailable (not loaded in the extension world)',
                    timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                    reliability: 'low',
                    notes
                });
            }
            const store = StoreManager && StoreManager.getStore ? StoreManager.getStore() : null;
            if (!store) {
                return window.TOC.TEST.Metrics.createResult({
                    strategy: 'c8-native-jump',
                    platform: 'chatgpt',
                    success: false,
                    error: 'StoreManager unavailable',
                    timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                    reliability: 'low',
                    notes
                });
            }

            const { rec, why } = this.pickTarget(store, opts);
            if (!rec) {
                return window.TOC.TEST.Metrics.createResult({
                    strategy: 'c8-native-jump',
                    platform: 'chatgpt',
                    success: false,
                    error: `No jump target — ${why}`,
                    timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                    reliability: 'low',
                    notes: [`Store size: ${store.size()}`]
                });
            }
            const turnId = rec.turnId || rec.messageId;
            notes.push(`Target: ${rec.id} (${why})${turnId ? `, turn ${turnId.slice(0, 8)}…` : ', NO turn id'}`);
            notes.push(`Store size: ${store.size()}, apiTotal: ${store.apiTotal || 'n/a'}`);
            if (typeof rec.apiIndex === 'number') notes.push(`Target apiIndex: ${rec.apiIndex}`);
            if (navigator.onLine === false) notes.push('Offline');

            const container = (dom && typeof dom.threadContainer === 'function') ? dom.threadContainer() : null;
            if (!container) {
                return window.TOC.TEST.Metrics.createResult({
                    strategy: 'c8-native-jump',
                    platform: 'chatgpt',
                    success: false,
                    error: 'No thread container (not on a conversation page?)',
                    timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                    reliability: 'low',
                    notes
                });
            }

            const wasMounted = this.inView(container.querySelector(`[data-turn-key="${turnId}"]`), container);
            if (wasMounted) notes.push('Target already in view — jump takes the fast path');
            const shBefore = container.scrollHeight;

            // --- The real navigation (native permalink → scroll strategies).
            const ok = await Navigator.navigateTo(rec.id, 'chatgpt');
            const navMs = window.TOC.TEST.Metrics.endTimer(startTime);
            notes.push(`navigateTo returned: ${ok} in ${Math.round(navMs)}ms`);
            notes.push(`Abort reason: ${(Navigator.lastAbortReason) || 'none'}`);

            // --- Verify the landing (bounded window; virtualizer may still settle).
            const verifyMs = opts.verifyMs || 1500;
            const verifyDeadline = performance.now() + verifyMs;
            let landed = false;
            while (performance.now() < verifyDeadline) {
                if (this.inView(container.querySelector(`[data-turn-key="${turnId}"]`), container)) {
                    landed = true;
                    break;
                }
                await new Promise(r => setTimeout(r, 150));
            }
            const el = container.querySelector(`[data-turn-key="${turnId}"]`);
            const urlClean = !location.href.includes('message=');
            const shAfter = container.scrollHeight;
            if (shAfter > shBefore * 1.5) {
                notes.push(`Router lazy-loaded pages (scrollHeight ${shBefore} → ${shAfter})`);
            }
            if (!urlClean) notes.push('URL still carries ?message= (jump did not complete cleanly)');
            notes.push(`Verified landing: ${landed ? 'YES' : 'NO'}`);

            return window.TOC.TEST.Metrics.createResult({
                strategy: 'c8-native-jump',
                platform: 'chatgpt',
                success: ok && landed,
                messagesFound: landed ? 1 : 0,
                userMessages: landed && rec.role === 'user' ? 1 : 0,
                assistantMessages: landed && rec.role === 'assistant' ? 1 : 0,
                hasStableIds: !!turnId,
                hasFullText: !!(rec.text && rec.text.length > 100),
                hasTruncatedText: false,
                hasAssistantContent: rec.role === 'assistant',
                navigationWorks: ok && landed && urlClean,
                navigationMethod: wasMounted ? 'fast-path (already mounted)' : 'native-permalink → scroll strategies',
                timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                domNodesScanned: document.querySelectorAll('[data-turn-key]').length,
                reliability: ok && landed ? 'high' : 'low',
                notes
            });

        } catch (e) {
            return window.TOC.TEST.Metrics.createResult({
                strategy: 'c8-native-jump',
                platform: 'chatgpt',
                success: false,
                error: e.message,
                timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                reliability: 'low',
                notes: [e.stack && e.stack.split('\n')[1] ? e.stack.split('\n')[1].trim() : '']
            });
        }
    }
};
