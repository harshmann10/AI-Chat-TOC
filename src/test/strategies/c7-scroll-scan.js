/**
 * AI Chat TOC - Strategy C7: Scroll-and-Capture Scan (migrated 2026-11-30)
 *
 * Migrated to the redesigned ChatGPT UI (v1.9.4 test-harness migration):
 * - ALL scrolling routes through window.TOC.scroll (logical axis: 0 = oldest,
 *   maxTop = newest). NEVER raw scrollTop — ChatGPT's thread scroller has
 *   flipped between `column` and `column-reverse`, and on `column-reverse`
 *   the native range is [-maxTop, 0]: a positive assignment is silently
 *   clamped and does nothing.
 * - Capture uses window.TOC.dom.activeTurns() (ACTIVE conversation only) —
 *   a document-wide turn query absorbs the outgoing chat's still-mounted
 *   turns during a swap.
 * - Turn identity = data-turn-key (== the turn-anchor user-message UUID);
 *   positions are logical, comparable across pages/steps.
 *
 * HOW IT WORKS:
 * Programmatically sweep the conversation (logical 0 → maxTop), capturing
 * turns at each stop, deduplicating by turn key.
 *
 * DATA SOURCE: Live DOM (walks the mounted windows)
 * NAVIGATION: Logical scroll (layout-independent)
 */

window.TOC = window.TOC || {};
window.TOC.TEST = window.TOC.TEST || {};
window.TOC.TEST.STRATEGIES = window.TOC.TEST.STRATEGIES || {};

window.TOC.TEST.STRATEGIES['c7-scroll-scan'] = {
    name: 'C7: Scroll-and-Capture Scan',
    platform: 'all',
    description: 'Logical-axis sweep, capture per stop, dedupe by turn key',

    /** Resolve the ChatGPT selector table (extension present) or defaults. */
    chatgptSelectors() {
        const sel = (window.TOC && window.TOC.SELECTORS && window.TOC.SELECTORS.chatgpt) || null;
        return {
            turnContainer: sel ? sel.turnContainerNew : '[data-turn-key]',
            turnKeyAttr: sel ? sel.turnKeyAttr : 'data-turn-key',
            userMessage: sel ? sel.userMessageNew : '[data-user-message-bubble]',
            assistantMessage: sel ? sel.assistantMessageNew : '[data-markdown-text-style="assistant-message"]',
        };
    },

    /**
     * Find the scroll container: the ACTIVE thread scroller first, generic
     * fallback for other platforms / bare harness.
     * @returns {Element|null}
     */
    findScrollContainer() {
        const dom = (window.TOC && window.TOC.dom) ? window.TOC.dom : null;
        if (dom && typeof dom.threadContainer === 'function') {
            try {
                const c = dom.threadContainer();
                if (c) return c;
            } catch (e) { /* fall through */ }
        }
        return document.querySelector('main') ||
            Array.from(document.querySelectorAll('div')).find(d =>
                d.scrollHeight > 5000 && d.clientHeight < 2000
            );
    },

    /**
     * Capture currently rendered turns of the ACTIVE conversation.
     * @param {Set} seenIds - Deduplication set (turn keys)
     * @returns {object[]} New turns found
     */
    captureCurrentTurns(seenIds) {
        const newMessages = [];
        const sel = this.chatgptSelectors();
        const dom = (window.TOC && window.TOC.dom) ? window.TOC.dom : null;

        let turns = null;
        if (dom && typeof dom.activeTurns === 'function') {
            try { turns = dom.activeTurns(); } catch (e) { turns = null; }
        }
        if (!turns) turns = Array.from(document.querySelectorAll(sel.turnContainer));

        for (const turn of turns) {
            const turnId = turn.getAttribute(sel.turnKeyAttr) || '';
            const key = turnId || (turn.offsetTop + 'x' + turn.offsetHeight);
            const userMsg = turn.querySelector(sel.userMessage);
            const assistantMsg = turn.querySelector(sel.assistantMessage);

            if (key && !seenIds.has(key)) {
                seenIds.add(key);
                newMessages.push({
                    key,
                    turnId,
                    userText: (userMsg && userMsg.textContent ? userMsg.textContent : '').trim(),
                    assistantText: (assistantMsg && assistantMsg.textContent ? assistantMsg.textContent : '').trim(),
                    height: turn.offsetHeight
                });
            }
        }

        return newMessages;
    },

    /**
     * Run the strategy.
     * @param {object} opts - Options
     * @param {boolean} opts.fullScan - If true, actually sweep the conversation
     * @param {number} opts.maxSteps - Maximum sweep steps
     * @param {number} opts.stepDelay - Delay between sweep steps (ms)
     * @returns {object} Standardized test result
     */
    async run(opts = {}) {
        const startTime = window.TOC.TEST.Metrics.startTimer();
        const notes = [];
        const fullScan = opts.fullScan || false;
        const maxSteps = opts.maxSteps || 30;
        const stepDelay = opts.stepDelay || 200;
        const S = (window.TOC && window.TOC.scroll) ? window.TOC.scroll : null;

        try {
            const scrollContainer = this.findScrollContainer();

            if (!scrollContainer) {
                return window.TOC.TEST.Metrics.createResult({
                    strategy: 'c7-scroll-scan',
                    platform: 'all',
                    success: false,
                    error: 'No scroll container found',
                    timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                    reliability: 'low',
                    notes
                });
            }

            const seenIds = new Set();
            const allMessages = [];
            const scrollHeight = scrollContainer.scrollHeight;
            const clientHeight = scrollContainer.clientHeight;
            const isVirtualized = scrollHeight / clientHeight > 5;
            const hasLogical = !!(S && typeof S.getLogical === 'function' && typeof S.setLogical === 'function');

            notes.push(`Scroll height: ${scrollHeight}`);
            notes.push(`Virtualized: ${isVirtualized ? 'YES' : 'NO'}`);
            notes.push(hasLogical ? 'Scroll: logical axis (window.TOC.scroll)' : 'Scroll: raw scrollTop fallback');

            if (!fullScan) {
                // Quick mode: just capture what's currently rendered
                const captured = this.captureCurrentTurns(seenIds);
                allMessages.push(...captured);
                notes.push(`Quick scan: found ${captured.length} turns`);
            } else if (hasLogical) {
                // Full sweep on the LOGICAL axis: 0 (oldest) → maxTop (newest).
                // scrollHeight grows as pages lazy-load mid-sweep — re-aim each
                // step with the CURRENT maxTop instead of a precomputed range.
                const savedLogical = S.getLogical(scrollContainer);
                let logicalMax = (typeof S.maxTop === 'function') ? S.maxTop(scrollContainer) : clientHeight * 10;
                const step = Math.max(clientHeight * 0.8, 300);
                const estimatedSteps = Math.min(Math.ceil(logicalMax / step) + 4, maxSteps);

                notes.push(`Full sweep: ~${estimatedSteps} steps of ${Math.round(step)}px, ${stepDelay}ms delay`);

                S.setLogical(scrollContainer, 0);
                await new Promise(r => setTimeout(r, 300));

                for (let stepIndex = 0; stepIndex < estimatedSteps; stepIndex++) {
                    allMessages.push(...this.captureCurrentTurns(seenIds));

                    // Re-aim: maxTop moves as the virtualizer refines heights.
                    try { logicalMax = (typeof S.maxTop === 'function') ? S.maxTop(scrollContainer) : logicalMax; } catch (e) { /* keep */ }
                    const nextLogical = S.getLogical(scrollContainer) + step;
                    if (typeof logicalMax === 'number' && nextLogical > logicalMax) {
                        S.setLogical(scrollContainer, logicalMax);
                        await new Promise(r => setTimeout(r, stepDelay));
                        allMessages.push(...this.captureCurrentTurns(seenIds));
                        notes.push(`Reached logical end (${Math.round(logicalMax)}) after ${stepIndex + 1} steps`);
                        break;
                    }
                    S.setLogical(scrollContainer, nextLogical);
                    await new Promise(r => setTimeout(r, stepDelay));
                }

                // Restore the logical position (same axis — layout-independent).
                S.setLogical(scrollContainer, savedLogical);
                notes.push(`Restored logical position to ${Math.round(savedLogical)}`);
            } else {
                // Raw fallback (non-ChatGPT platforms): legacy top-to-bottom.
                const savedScrollTop = scrollContainer.scrollTop;
                const scrollStep = Math.max(clientHeight * 0.8, 300);
                const totalSteps = Math.min(Math.ceil(scrollHeight / scrollStep), maxSteps);

                notes.push(`Full scan (raw): ${totalSteps} steps, ${stepDelay}ms delay`);

                scrollContainer.scrollTop = 0;
                await new Promise(r => setTimeout(r, 300));

                for (let stepIndex = 0; stepIndex < totalSteps; stepIndex++) {
                    allMessages.push(...this.captureCurrentTurns(seenIds));
                    scrollContainer.scrollTop += scrollStep;
                    await new Promise(r => setTimeout(r, stepDelay));
                }

                scrollContainer.scrollTop = scrollHeight;
                await new Promise(r => setTimeout(r, 300));
                allMessages.push(...this.captureCurrentTurns(seenIds));

                scrollContainer.scrollTop = savedScrollTop;
                notes.push(`Restored scroll position to ${savedScrollTop}`);
            }

            const userMessages = allMessages.filter(m => m.userText);
            const assistantMessages = allMessages.filter(m => m.assistantText);

            return window.TOC.TEST.Metrics.createResult({
                strategy: 'c7-scroll-scan',
                platform: 'all',
                success: allMessages.length > 0,
                messagesFound: allMessages.length,
                userMessages: userMessages.length,
                assistantMessages: assistantMessages.length,
                hasStableIds: allMessages.some(m => m.turnId),
                hasFullText: allMessages.some(m => (m.userText + m.assistantText).length > 200),
                hasTruncatedText: false,
                hasAssistantContent: assistantMessages.length > 0,
                navigationWorks: true,
                navigationMethod: 'logical-scroll',
                timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                domNodesScanned: document.querySelectorAll('[data-turn-key]').length,
                reliability: fullScan ? 'high' : 'medium',
                notes
            });

        } catch (e) {
            return window.TOC.TEST.Metrics.createResult({
                strategy: 'c7-scroll-scan',
                platform: 'all',
                success: false,
                error: e.message,
                timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                reliability: 'low',
                notes: [e.stack && e.stack.split('\n')[1] ? e.stack.split('\n')[1].trim() : '']
            });
        }
    }
};
