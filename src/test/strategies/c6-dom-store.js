/**
 * AI Chat TOC - Strategy C6: DOM Accumulating Store (migrated 2026-11-30)
 *
 * Migrated to the redesigned ChatGPT UI (v1.9.4 test-harness migration):
 * - Turns: [data-turn-key] containers, scoped to the ACTIVE conversation via
 *   window.TOC.dom.activeTurns() — a plain document-wide query absorbs the
 *   OUTGOING chat's still-mounted turns during a swap (the cross-chat leak).
 * - Messages: [data-user-message-bubble] / [data-markdown-text-style="assistant-message"],
 *   with per-unit message ids from data-chatgpt-search-message-ids.
 * - Scroll metrics through window.TOC.scroll (logical axis: 0 = oldest,
 *   maxTop = newest — identical on both `column` and `column-reverse`
 *   layouts; raw scrollTop is silently clamped on `column-reverse`).
 * - Non-ChatGPT platforms keep the generic role-attribute fallback.
 *
 * HOW IT WORKS:
 * Scan the currently rendered window, merge into a UUID-keyed view.
 * Messages accumulate over time as the user scrolls (virtualization swaps
 * the render window, the keys stay stable).
 *
 * DATA SOURCE: Live DOM (current render window)
 * NAVIGATION: Offset-based scroll (estimate position)
 */

window.TOC = window.TOC || {};
window.TOC.TEST = window.TOC.TEST || {};
window.TOC.TEST.STRATEGIES = window.TOC.TEST.STRATEGIES || {};

window.TOC.TEST.STRATEGIES['c6-dom-store'] = {
    name: 'C6: DOM Accumulating Store',
    platform: 'all',
    description: 'Scan the ACTIVE thread DOM (new-UI selectors), measure coverage',

    /** Resolve the ChatGPT selector table (extension present) or defaults. */
    chatgptSelectors() {
        const sel = (window.TOC && window.TOC.SELECTORS && window.TOC.SELECTORS.chatgpt) || null;
        return {
            turnContainer: sel ? sel.turnContainerNew : '[data-turn-key]',
            turnKeyAttr: sel ? sel.turnKeyAttr : 'data-turn-key',
            userMessage: sel ? sel.userMessageNew : '[data-user-message-bubble]',
            assistantMessage: sel ? sel.assistantMessageNew : '[data-markdown-text-style="assistant-message"]',
            unitMsgIdsAttr: sel ? sel.unitMsgIdsAttr : 'data-chatgpt-search-message-ids',
            convIdAttr: sel ? sel.convIdAttr : 'data-chatgpt-selection-conversation-id',
        };
    },

    /** First UUID of a turn's search-unit ids (the turn-anchor message). */
    firstUnitMsgId(turn, sel) {
        try {
            const unit = turn.querySelector(`[${sel.unitMsgIdsAttr}$=":user"]`) ||
                turn.querySelector(`[${sel.unitMsgIdsAttr}]`);
            const raw = unit && unit.getAttribute(sel.unitMsgIdsAttr);
            return raw ? raw.trim().split(/\s+/)[0] : null;
        } catch (e) {
            return null;
        }
    },

    /**
     * Scan the ACTIVE conversation's mounted turns.
     * @returns {object} Scan results
     */
    scanDOM() {
        const messages = [];
        let domNodesScanned = 0;
        const sel = this.chatgptSelectors();
        const dom = (window.TOC && window.TOC.dom) ? window.TOC.dom : null;

        // ACTIVE-thread scoping: falls back to a raw new-UI query only when
        // the extension helpers are unavailable (harness without extension).
        let turns = null;
        if (dom && typeof dom.activeTurns === 'function') {
            try { turns = dom.activeTurns(); } catch (e) { turns = null; }
        }
        if (!turns) {
            turns = Array.from(document.querySelectorAll(sel.turnContainer));
        }
        domNodesScanned = turns.length;

        for (const turn of turns) {
            const turnId = turn.getAttribute(sel.turnKeyAttr) || '';
            const userMsg = turn.querySelector(sel.userMessage);
            const assistantMsg = turn.querySelector(sel.assistantMessage);
            const userMsgId = this.firstUnitMsgId(turn, sel);
            const userText = (userMsg && userMsg.textContent ? userMsg.textContent : '').trim();
            const assistantText = (assistantMsg && assistantMsg.textContent ? assistantMsg.textContent : '').trim();

            if (userText || assistantText) {
                messages.push({
                    turnId,
                    turnNum: this.turnNumberFromEl(turn),
                    role: userText ? 'user' : 'assistant',
                    userMsgId,
                    userText,
                    assistantMsgId: userMsgId, // the unit's anchor id keys the turn
                    assistantText,
                    hasStableId: !!(userMsgId || turnId),
                    offsetTop: turn.offsetTop,
                    height: turn.offsetHeight
                });
            }
        }

        // Non-ChatGPT platforms: generic role-attribute fallback (unchanged).
        if (messages.length === 0) {
            const userMsgs = document.querySelectorAll('[data-message-author-role="user"]');
            domNodesScanned += userMsgs.length;

            for (const msg of userMsgs) {
                const msgId = msg.getAttribute('data-message-id');
                messages.push({
                    turnId: msgId,
                    turnNum: null,
                    role: 'user',
                    userMsgId: msgId,
                    userText: msg.textContent ? msg.textContent.trim() : '',
                    assistantMsgId: null,
                    assistantText: '',
                    hasStableId: !!msgId,
                    offsetTop: msg.offsetTop,
                    height: msg.offsetHeight
                });
            }
        }

        return { messages, domNodesScanned };
    },

    /** Turn index from the unit key: "fallback-turn-7:0:user" → 7. */
    turnNumberFromEl(turnEl) {
        try {
            // data-chatgpt-search-unit-key == SELECTORS.chatgpt.unitKeyAttr
            const unit = turnEl.querySelector('[data-chatgpt-search-unit-key]');
            const key = unit && unit.getAttribute('data-chatgpt-search-unit-key');
            const m = key && key.match(/turn-(\d+)/i);
            return m ? parseInt(m[1], 10) : null;
        } catch (e) {
            return null;
        }
    },

    /**
     * Scroll metrics through the logical axis (extension present) with a
     * generic-container fallback for other platforms.
     * @returns {object|null} Scroll metrics
     */
    getScrollMetrics() {
        const S = (window.TOC && window.TOC.scroll) ? window.TOC.scroll : null;
        const dom = (window.TOC && window.TOC.dom) ? window.TOC.dom : null;

        let scrollContainer = null;
        if (dom && typeof dom.threadContainer === 'function') {
            try { scrollContainer = dom.threadContainer(); } catch (e) { scrollContainer = null; }
        }
        if (!scrollContainer) {
            scrollContainer = document.querySelector('main') ||
                Array.from(document.querySelectorAll('div')).find(d => d.scrollHeight > 5000);
        }
        if (!scrollContainer) return null;

        const base = {
            scrollHeight: scrollContainer.scrollHeight,
            clientHeight: scrollContainer.clientHeight,
            ratio: scrollContainer.scrollHeight / scrollContainer.clientHeight,
            isVirtualized: scrollContainer.scrollHeight / scrollContainer.clientHeight > 5
        };

        if (S && typeof S.getLogical === 'function') {
            // Logical axis: 0 = oldest, maxTop = newest — layout-independent.
            let logical = null;
            let maxTop = null;
            let isReverse = null;
            try {
                logical = Math.round(S.getLogical(scrollContainer));
                maxTop = (typeof S.maxTop === 'function') ? S.maxTop(scrollContainer) : null;
                maxTop = (typeof maxTop === 'number' && !isNaN(maxTop)) ? Math.round(maxTop) : null;
                isReverse = (typeof S.isReverse === 'function') ? !!S.isReverse(scrollContainer) : null;
            } catch (e) { /* keep nulls */ }
            return { ...base, logical, maxTop, isReverse, axis: 'logical (window.TOC.scroll)' };
        }
        return { ...base, scrollTop: scrollContainer.scrollTop, axis: 'raw scrollTop (fallback)' };
    },

    /**
     * Run the strategy.
     * @returns {object} Standardized test result
     */
    async run() {
        const startTime = window.TOC.TEST.Metrics.startTimer();
        const notes = [];

        try {
            const { messages, domNodesScanned } = this.scanDOM();
            const scrollMetrics = this.getScrollMetrics();

            if (scrollMetrics) {
                notes.push(`Scroll ratio: ${scrollMetrics.ratio.toFixed(1)}x`);
                notes.push(`Virtualized: ${scrollMetrics.isVirtualized ? 'YES' : 'NO'}`);
                notes.push(`Scroll axis: ${scrollMetrics.axis}`);
                if (typeof scrollMetrics.logical === 'number') {
                    notes.push(`Logical position: ${scrollMetrics.logical}/${scrollMetrics.maxTop}${scrollMetrics.isReverse ? ' (reverse layout)' : ''}`);
                }
            }
            if ((window.TOC && window.TOC.dom && typeof window.TOC.dom.activeTurns === 'function')) {
                notes.push('Turn source: window.TOC.dom.activeTurns() (ACTIVE conversation only)');
            } else {
                notes.push('Turn source: raw querySelector (extension helpers unavailable)');
            }

            const userMessages = messages.filter(m => m.role === 'user');
            const assistantMessages = messages.filter(m => m.role === 'assistant');
            const hasStableIds = messages.some(m => m.hasStableId);
            const hasFullText = messages.some(m => (m.userText + m.assistantText).length > 200);

            // Estimate total messages from scroll ratio
            if (scrollMetrics && scrollMetrics.isVirtualized && messages.length > 0) {
                const avgHeight = messages.reduce((sum, m) => sum + m.height, 0) / messages.length;
                const estimatedTotal = Math.round(scrollMetrics.scrollHeight / avgHeight);
                notes.push(`Estimated total messages: ~${estimatedTotal}`);
                notes.push(`Currently rendered: ${messages.length}`);
                notes.push(`Coverage: ${Math.round((messages.length / estimatedTotal) * 100)}%`);
            }

            return window.TOC.TEST.Metrics.createResult({
                strategy: 'c6-dom-store',
                platform: 'all',
                success: messages.length > 0,
                messagesFound: messages.length,
                userMessages: userMessages.length,
                assistantMessages: assistantMessages.length,
                hasStableIds,
                hasFullText,
                hasTruncatedText: false,
                hasAssistantContent: assistantMessages.some(m => m.assistantText.length > 0),
                navigationWorks: true,
                navigationMethod: 'offset-based',
                timeMs: window.TOC.TEST.Metrics.endTimer(startTime),
                domNodesScanned,
                reliability: 'high',
                notes
            });

        } catch (e) {
            return window.TOC.TEST.Metrics.createResult({
                strategy: 'c6-dom-store',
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
