/**
 * AI Chat TOC - Main Entry Point
 * Site-specific configurations and router.
 */

// =============================================================================
// Performance Utilities
// =============================================================================

const TOC_PERF = {
    // Debounce function - waits for activity to stop before firing
    debounce: function (func, delay) {
        let timeoutId;
        return function (...args) {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => func.apply(this, args), delay);
        };
    },

    // Check if tab is visible
    isTabVisible: function () {
        return !document.hidden;
    },

    /**
     * Fallback to find the AI answer by looking ahead in the DOM.
     * Finds the first AI element that appears after the user element,
     * ensuring it doesn't belong to the *next* user element.
     */
    findAnswerElement: function (userElement, aiElements, userElements) {
        try {
            const allAi = Array.isArray(aiElements) ? aiElements : Array.from(document.querySelectorAll(aiElements));
            const allUser = Array.isArray(userElements) ? userElements : Array.from(document.querySelectorAll(userElements));

            // Helper to find the main chat bubble/wrapper for an element
            const getWrapper = (el) => el.closest('[data-turn-key], .conversation-turn, [class*="turn"], [class*="message-wrapper"], article, [class*="group"]') || el.parentElement;
            const currentWrapper = getWrapper(userElement);

            let nextUser = null;
            for (let i = 0; i < allUser.length; i++) {
                const u = allUser[i];
                const pos = userElement.compareDocumentPosition(u);

                if ((pos & Node.DOCUMENT_POSITION_FOLLOWING) && !(pos & Node.DOCUMENT_POSITION_CONTAINED_BY)) {
                    // FIX: Ignore this element if it is just a file attachment or split text inside the SAME chat bubble
                    if (currentWrapper && getWrapper(u) === currentWrapper) {
                        continue;
                    }
                    nextUser = u;
                    break;
                }
            }

            for (let i = 0; i < allAi.length; i++) {
                const ai = allAi[i];
                const pos = userElement.compareDocumentPosition(ai);
                if ((pos & Node.DOCUMENT_POSITION_FOLLOWING) && !(pos & Node.DOCUMENT_POSITION_CONTAINED_BY)) {
                    if (nextUser) {
                        const aiPosToNextUser = ai.compareDocumentPosition(nextUser);
                        if (aiPosToNextUser & Node.DOCUMENT_POSITION_PRECEDING) {
                            return null;
                        }
                    }
                    return ai;
                }
            }
        } catch (e) {
            console.debug(e);
        }
        return null;
    },

    /**
     * Shared monitor factory - eliminates per-site duplication.
     * @param {object} siteConfig - The SITES entry (has .getQueries, .delays, .lastQueryCount, .lastUrl)
     * @param {function} onUpdate - Callback to trigger a TOC rebuild.
     * @param {object} [opts]
     * @param {number}   [opts.minQueries=1]    - Minimum query count required to trigger updates.
     * @param {function} [opts.extraGuard]       - Optional function returning false to skip the periodic tick.
     */
    createSharedMonitor: function (siteConfig, onUpdate, opts) {
        const o = opts || {};
        const minQ = (o.minQueries !== undefined) ? o.minQueries : 1;
        siteConfig.lastUrl = location.href;
        siteConfig.lastQueryCount = 0;

        const scheduleUpdate = TOC_PERF.debounce(() => {
            if (!TOC_PERF.isTabVisible()) return;
            onUpdate();
        }, siteConfig.delays.chatChange);

        const handleUrlChange = () => {
            if (!TOC_PERF.isTabVisible()) return;

            const currentUrl = location.href;
            if (currentUrl === siteConfig.lastUrl) return;

            siteConfig.lastUrl = currentUrl;
            siteConfig.lastQueryCount = 0;
            scheduleUpdate();
        };

        if (!TOC_PERF._historyHooksInstalled) {
            TOC_PERF._historyHooksInstalled = true;

            const emitLocationChange = () => {
                window.dispatchEvent(new Event("toc-locationchange"));
            };

            const patchHistoryMethod = (methodName) => {
                const original = history[methodName];
                if (typeof original !== "function" || original.__tocPatched) return;

                const patched = function (...args) {
                    const result = original.apply(this, args);
                    emitLocationChange();
                    return result;
                };

                patched.__tocPatched = true;
                history[methodName] = patched;
            };

            patchHistoryMethod("pushState");
            patchHistoryMethod("replaceState");

            window.addEventListener("popstate", emitLocationChange);
            window.addEventListener("hashchange", emitLocationChange);
        }

        window.addEventListener("toc-locationchange", handleUrlChange);

        // NEW: MutationObserver for instant DOM change detection
        const containerSelector = siteConfig.selectors.chatContainer || 'main, [role="main"]';

        let observerDebounceTimer = null;
        const observerCallback = () => {
            clearTimeout(observerDebounceTimer);
            observerDebounceTimer = setTimeout(() => {
                if (!TOC_PERF.isTabVisible()) return;

                const currentQueries = document.querySelectorAll(siteConfig.selectors.userMessage).length;
                const currentUrl = location.href;

                // URL check catches same-count chat switches (e.g., 5 messages -> 5 messages)
                if (currentQueries !== siteConfig.lastQueryCount || currentUrl !== siteConfig.lastUrl) {
                    siteConfig.lastQueryCount = currentQueries;
                    siteConfig.lastUrl = currentUrl;
                    if (currentQueries >= minQ) {
                        onUpdate(); // Call onUpdate directly to avoid compounding debounces
                    } else {
                        const toc = document.getElementById("toc-extension");
                        if (toc) toc.remove();
                    }
                }
            }, 400);
        };

        // Retry-based initialization: prefer the chat container, fall back to body
        const initObserver = () => {
            const chatRoot = document.querySelector(containerSelector) || document.body;

            const domObserver = new MutationObserver(observerCallback);
            domObserver.observe(chatRoot, { childList: true, subtree: true });

            // If we fell back to body, try re-targeting once the SPA has mounted
            if (chatRoot === document.body) {
                setTimeout(() => {
                    const actualRoot = document.querySelector(containerSelector);
                    if (actualRoot) {
                        domObserver.disconnect();
                        domObserver.observe(actualRoot, { childList: true, subtree: true });
                    }
                }, 2000);
            }
        };
        initObserver();

        // Periodic safety-net check - optimized with cheap count check
        setInterval(() => {
            if (!TOC_PERF.isTabVisible()) return;
            if (o.extraGuard && !o.extraGuard()) return;

            const tocExists = document.getElementById("toc-extension");
            const currentQueries = document.querySelectorAll(siteConfig.selectors.userMessage).length;

            if (!tocExists && currentQueries >= minQ) {
                siteConfig.lastQueryCount = currentQueries;
                scheduleUpdate();
                return;
            }

            if (currentQueries !== siteConfig.lastQueryCount) {
                siteConfig.lastQueryCount = currentQueries;
                if (currentQueries >= minQ) {
                    scheduleUpdate();
                } else {
                    const toc = document.getElementById("toc-extension");
                    if (toc) toc.remove();
                }
            }
        }, siteConfig.delays.stateCheck);
    },
};

// =============================================================================
// Site Configurations
// =============================================================================

const SITES = {
    // =========================================================================
    // ChatGPT Configuration
    // =========================================================================
    chatgpt: {
        name: "ChatGPT",
        host: "chatgpt.com",
        platformKey: "chatgpt",
        storageKey: "chatgpt-toc-position",
        selectors: {
            // NEW UI (2026-10) + legacy combined — counts must be non-zero in both
            // layouts or the TOC never gets created.
            userMessage: 'div[data-message-author-role="user"], [data-user-message-bubble]',
            sendButton: '[data-testid="send-button"]',
            promptInput: "#prompt-textarea",
            chatContainer: '.thread-scroll-container',
            chatContainerLegacy: 'div[class*="scrollbar-gutter"]',
            chatContainerFallback: "main",
        },
        delays: {
            pageLoad: 2000,
            promptSubmission: 500,
            chatChange: 500,
            stateCheck: 15000,
        },

        lastQueryCount: 0,
        lastUrl: "",

        getQueries: function () {
            // v1.9.0: Prefer MessageStore (C1+C6+C3) when available, fallback to DOM
            try {
                if (window.TOC && window.TOC.StoreManager) {
                    const store = window.TOC.StoreManager.getStore();
                    if (store && store.size() > 0) {
                        const legacy = store.toLegacyQueries();
                        if (legacy.length > 0) return legacy;
                    }
                }
            } catch (e) { /* fallback to DOM */ }

            // NEW UI (2026-10): turns are [data-turn-key] wrappers and the user
            // bubble is [data-user-message-bubble]; data-testid conversation-turn
            // and data-message-author-role no longer exist.
            // Scoped to the active conversation — see window.TOC.dom.activeTurns
            const newTurns = (window.TOC.dom && window.TOC.dom.activeTurns)
                ? window.TOC.dom.activeTurns()
                : document.querySelectorAll('[data-turn-key]');
            if (newTurns.length > 0) {
                const newQueries = [];
                newTurns.forEach((turn) => {
                    const userBubble = turn.querySelector('[data-user-message-bubble]');
                    if (!userBubble) return;
                    const text = userBubble.textContent.trim() || "[Attachment]";
                    const answerElement = turn.querySelector('[data-markdown-text-style="assistant-message"]');
                    newQueries.push({
                        text,
                        element: userBubble,
                        answer: answerElement ? answerElement.textContent.trim() : "",
                        answerElement,
                    });
                });
                if (newQueries.length > 0) return newQueries;
            }

            const queryElements = document.querySelectorAll(this.selectors.userMessage);
            const queries = [];
            queryElements.forEach((el) => {
                let text = el.textContent.trim();
                if (!text) text = "[Attachment]";
                let answer = "";
                let answerElement = null;
                try {
                    const turnContainer = el.closest('[data-testid^="conversation-turn"]') || el.closest('article') || el.parentElement;
                    if (turnContainer) {
                        let nextTurn = turnContainer.nextElementSibling;
                        while (nextTurn) {
                            const assistantMsg = nextTurn.querySelector('[data-message-author-role="assistant"]');
                            if (assistantMsg) {
                                answerElement = assistantMsg;
                                answer = assistantMsg.textContent.trim();
                                break;
                            }
                            if (nextTurn.querySelector('[data-message-author-role="user"]')) break;
                            nextTurn = nextTurn.nextElementSibling;
                        }
                    }
                } catch (e) { /* silently ignore */ }
                queries.push({ text, element: el, answer, answerElement });
            });
            return queries;
        },

        setupMonitor: function (onUpdate) {
            // v1.9.0: Use Virtual (C1+C6+C3) for ChatGPT, fallback to legacy
            // Returns Virtual.init promise so UI.start() can await cache hydration.
            if (window.TOC && window.TOC.Virtual) {
                return window.TOC.Virtual.init('chatgpt', onUpdate);
            } else {
                TOC_PERF.createSharedMonitor(this, onUpdate);
                return Promise.resolve();
            }
        },
    },

    // =========================================================================
    // Gemini Configuration
    // =========================================================================
    gemini: {
        name: "Gemini",
        host: "gemini.google.com",
        platformKey: "gemini",
        storageKey: "gemini-toc-position",
        selectors: {
            userMessage: "[data-test-id='user-query'], [data-testid='user-query'], user-query, .user-message, .query",
            sendButton: 'button[aria-label="Send message"], button[aria-label*="Send"], button.send-button, [data-testid="submit-button"], button[type="submit"]',
            promptInput: 'rich-textarea .ql-editor[contenteditable="true"], .ql-editor[contenteditable="true"], rich-textarea textarea, textarea, [data-test-id="prompt-input"] [contenteditable="true"], [data-test-id="prompt-input"]',
            chatContainer: '[data-test-id="chat-container"] [class*="base-ui-disable-scrollbar"], infinite-scroller.chat-history, chat-window infinite-scroller, [role="main"], main',
        },
        delays: {
            pageLoad: 1500,
            promptSubmission: 500,
            chatChange: 500,
            stateCheck: 15000,
        },

        lastQueryCount: 0,
        lastUrl: "",

        getQueries: function () {
            if (window.TOC && window.TOC.dom && typeof window.TOC.dom.extractGeminiQueries === "function") {
                return window.TOC.dom.extractGeminiQueries();
            }
            return [];
        },

        setupMonitor: function (onUpdate) {
            if (window.TOC && window.TOC.Virtual) {
                return window.TOC.Virtual.init('gemini', onUpdate);
            } else {
                TOC_PERF.createSharedMonitor(this, onUpdate);
                return Promise.resolve();
            }
        },
    },

    // =========================================================================
    // Claude Configuration
    // =========================================================================
    claude: {
        name: "Claude",
        host: "claude.ai",
        platformKey: "claude",
        storageKey: "claude-toc-position",
        selectors: {
            userMessage: '[data-testid="transcript-row"] [data-testid="user-message"], [data-testid="transcript-row"] [data-perf-row="human"], [data-cds="UserMessage"], [data-testid="user-message"], .human-message, [class*="font-user-message"]',
            sendButton: '[data-testid="chat-input-send"], button[aria-label="Send message"], [data-testid="send-button"], button[type="submit"]',
            promptInput: '[data-testid="chat-input"], [contenteditable="true"], textarea',
            chatContainer: '[data-testid="transcript-list"], [data-testid="pane-scroller"], [data-testid="conversation-turn-list"], main',
        },
        delays: {
            pageLoad: 2000,
            promptSubmission: 500,
            chatChange: 500,
            stateCheck: 15000,
        },

        lastQueryCount: 0,
        lastUrl: "",

        getQueries: function () {
            try {
                if (window.TOC && window.TOC.StoreManager) {
                    const store = window.TOC.StoreManager.getStore();
                    if (store && store.size() > 0) {
                        const legacy = store.toLegacyQueries();
                        if (legacy.length > 0) return legacy;
                    }
                }
            } catch (e) { /* fallback to DOM */ }

            if (window.TOC && window.TOC.dom && typeof window.TOC.dom.extractClaudeQueries === "function") {
                return window.TOC.dom.extractClaudeQueries();
            }
            return [];
        },

        setupMonitor: function (onUpdate) {
            if (window.TOC && window.TOC.Virtual) {
                return window.TOC.Virtual.init('claude', onUpdate);
            } else {
                TOC_PERF.createSharedMonitor(this, onUpdate);
                return Promise.resolve();
            }
        },
    },


    // =========================================================================
    // Grok Configuration
    // =========================================================================
    grok: {
        name: "Grok",
        host: "grok.com",
        platformKey: "grok",
        storageKey: "grok-toc-position",
        selectors: {
            userMessage: "[data-testid='user-message'], [data-user-message-row], .message-bubble.bg-surface-l1, .user-message, .message-user",
            sendButton: "button[aria-label='Submit'], button[aria-label='Send'], button[type='submit'], [data-testid='send-button']",
            promptInput: "div.tiptap.ProseMirror[data-query-bar-editor], div.tiptap.ProseMirror, [contenteditable='true'], textarea",
            chatContainer: "[data-testid='chat-transcript-scroller'], #grok-content-area, [role='main'], main",
        },
        delays: {
            pageLoad: 2500,
            promptSubmission: 500,
            chatChange: 500,
            stateCheck: 15000,
        },

        lastQueryCount: 0,
        lastUrl: "",

        getQueries: function () {
            try {
                if (window.TOC && window.TOC.StoreManager) {
                    const store = window.TOC.StoreManager.getStore();
                    if (store && store.size() > 0) {
                        const legacy = store.toLegacyQueries();
                        if (legacy.length > 0) return legacy;
                    }
                }
            } catch (e) { /* fallback to DOM */ }

            if (window.TOC && window.TOC.dom && typeof window.TOC.dom.extractGrokQueries === "function") {
                return window.TOC.dom.extractGrokQueries();
            }
            return [];
        },

        setupMonitor: function (onUpdate) {
            if (window.TOC && window.TOC.Virtual) {
                return window.TOC.Virtual.init('grok', onUpdate);
            } else {
                TOC_PERF.createSharedMonitor(this, onUpdate);
                return Promise.resolve();
            }
        },
    },
};

// =============================================================================
// Router - Detect current site and initialize
// =============================================================================

(function () {
    let activeAdapter = null;

    for (const key in SITES) {
        const site = SITES[key];
        if (location.host.includes(site.host)) {
            activeAdapter = site;
            break;
        }
    }

    if (activeAdapter) {
        const ui = new window.TOC.UI(activeAdapter);

        // Async startup: UI.start() awaits Virtual.init() (cache hydrate before C1/C6).
        // The Virtual.init update callback performs the first render.
        // Fallbacks below stay gated on init completion so they can never flash
        // provisional stubs over hydrated cached titles.
        let initDone = false;
        try {
            const started = ui.start();
            if (started && typeof started.then === 'function') {
                started.then(() => { initDone = true; }).catch((e) => { initDone = true; console.debug('[TOC Router] UI start failed', e); });
            } else {
                initDone = true;
            }
        } catch (e) {
            initDone = true;
            console.debug('[TOC Router] UI start error', e);
        }

        // Fix: Ensure C1 runs before first TOC creation + safety net
        // Also handle chat switching (SPA) — re-init Virtual on URL change
        if (window.TOC && window.TOC.Virtual && window.TOC.StoreManager) {
            const getSession = () => {
                try {
                    if (window.TOC.Virtual._captureSession) return window.TOC.Virtual._captureSession();
                } catch (e) { /* ignore */ }
                return null;
            };
            let ensureAttempts = 0;
            const ensureStorePopulated = () => {
                // Never bypass hydration: wait for Virtual.init() to finish first.
                if (!initDone) {
                    if (ensureAttempts++ < 10) setTimeout(ensureStorePopulated, 800);
                    return;
                }
                const store = window.TOC.StoreManager.getStore();
                // Store empty → C6 (synchronous DOM source) fills what is rendered.
                // The prompt-bar scanner (C1) was removed in v1.9.2: ChatGPT deleted
                // its prompt-navigation UI, so there is nothing to index.
                if (store.size() === 0) {
                    const added = window.TOC.Virtual.C6.scanCurrent(activeAdapter.platformKey, getSession());
                    if (added > 0) ui.createTOC(true);
                }
            };
            // Retry after 800ms if store still empty (SPA mount delay)
            setTimeout(ensureStorePopulated, 800);
            setTimeout(ensureStorePopulated, 2000);

            // Safety net: periodic check every 15s (keep old behavior)
            setInterval(() => {
                if (!document.hidden) {
                    const store = window.TOC.StoreManager.getStore();
                    const domCount = document.querySelectorAll(activeAdapter.selectors.userMessage).length;
                    // If TOC missing but should exist, or store empty but DOM has messages
                    const tocExists = !!document.getElementById('toc-extension');
                    if ((!tocExists && domCount > 0) || (store.size() === 0 && domCount > 0)) {
                        console.log('[TOC Router] Safety net: TOC missing or store empty, rebuilding');
                        ensureStorePopulated();
                    }
                }
            }, 15000);

            // Chat switching: re-init Virtual on URL change
            // destroy() invalidates the nav generation + cancels pending C6/C7/saves;
            // init() then hydrates the new chat's cache before C1/C6.
            if (window.TOC.ConversationIdentity) {
                // v1.9.4: gate on an ACTUAL conversation-id change. The
                // callback previously fired on every href change — including
                // the query-only writes our native permalink routing makes
                // (?message=…) — tearing down Virtual mid-jump
                // (destroy() invalidates the nav generation) and pointlessly
                // rebuilding the TOC on other query-param changes. A null id
                // (home / non-chat URL) always passes, so a
                // chat → home → same chat round-trip still re-initializes.
                // lastRoutedConvId is seeded with the CURRENT id so the FIRST
                // query-only write after page load is gated too (starting at
                // null would let it tear the panel down mid-jump).
                let lastRoutedConvId = null;
                try { lastRoutedConvId = window.TOC.ConversationIdentity.getCurrentId() || null; } catch (e) { /* ignore */ }
                window.TOC.ConversationIdentity.onUrlChange((newId, newUrl) => {
                    if (newId && newId === lastRoutedConvId) return;
                    lastRoutedConvId = newId;
                    console.log(`[TOC Router] URL changed to ${newUrl}, re-initializing`);
                    // Drop the previous chat's panel/rows IMMEDIATELY so an empty TOC
                    // shell never lingers over a New Chat composer (e.g. Gemini /app).
                    try {
                        const tocEl = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
                        if (tocEl && tocEl.parentNode) tocEl.parentNode.removeChild(tocEl);
                        if (ui && typeof ui.removeDockTab === "function") {
                            ui.removeDockTab();
                            ui._activeTocIdx = -1;
                        }
                        if (ui && ui.searchManager && typeof ui.searchManager.setListItems === "function") {
                            ui.searchManager.setListItems([]);
                        }
                        if (ui && typeof ui.clearUnseen === "function") {
                            ui.clearUnseen();
                        }
                    } catch (e) { /* never block re-init */ }
                    // Reset store already done by StoreManager, now re-init Virtual
                    setTimeout(() => {
                        window.TOC.Virtual.destroy();
                        let reinitDone = false;
                        const p = window.TOC.Virtual.init(activeAdapter.platformKey, () => ui.createTOC(true));
                        if (p && typeof p.then === 'function') {
                            p.then(() => { reinitDone = true; }).catch((e) => { reinitDone = true; console.debug('[TOC Router] re-init failed', e); });
                        } else {
                            reinitDone = true;
                        }
                        // Also ensure the store fills for the new chat (slow SPA mount
                        // fallback, gated on re-init so cached titles render first).
                        // C6 is the synchronous source; C3 arrives in the background.
                        setTimeout(() => {
                            if (!reinitDone) return;
                            const store = window.TOC.StoreManager.getStore();
                            if (store.size() === 0) {
                                let s = null;
                                try {
                                    if (window.TOC.Virtual._captureSession) s = window.TOC.Virtual._captureSession();
                                } catch (e) { /* ignore */ }
                                window.TOC.Virtual.C6.scanCurrent(activeAdapter.platformKey, s);
                                ui.createTOC(true);
                            }
                        }, 500);
                    }, 300);
                });
            }
        }
    }
})();
