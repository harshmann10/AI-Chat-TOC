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

const firefoxBuild = globalThis.chrome?.runtime?.getManifest?.().manifest_version === 2;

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
};

// Keep upstream adapters available in the Chromium development build.
if (!firefoxBuild) Object.assign(SITES, {
    // =========================================================================
    // Gemini Configuration
    // =========================================================================
    gemini: {
        name: "Gemini",
        host: "gemini.google.com",
        platformKey: "gemini",
        storageKey: "gemini-toc-position",
        selectors: {
            userMessage: ".query-text-line, .user-message, .query, user-query",
            sendButton: '[data-testid="submit-button"], button[type="submit"]',
            promptInput: "textarea, #ask-input",
            chatContainer: "main, [role='main']",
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
            const containerSelector = ".user-message, .query, user-query";
            const containers = Array.from(document.querySelectorAll(containerSelector));
            const groups = [];
            const geminiAiSelector = '.model-response-text, .model-response, [class*="response"]';

            if (containers.length) {
                const aiElements = Array.from(document.querySelectorAll(geminiAiSelector));
                containers.forEach((container) => {
                    const lineNodes = Array.from(container.querySelectorAll(".query-text-line"));
                    let text;
                    if (lineNodes.length) {
                        text = lineNodes.map((n) => n.textContent).join(" ").replace(/\s+/g, " ").trim();
                    } else {
                        text = container.textContent.replace(/\s+/g, " ").trim();
                    }
                    if (!text) text = "[Attachment]";

                    // Extract AI answer from the next sibling model response
                    let answer = "";
                    let answerElement = null;
                    try {
                        const turnContainer = container.closest('.conversation-turn, [class*="turn"]') || container.parentElement;
                        if (turnContainer) {
                            let next = turnContainer.nextElementSibling;
                            while (next) {
                                const modelResp = next.querySelector('.model-response-text, .model-response, [class*="response"]');
                                if (modelResp) {
                                    answerElement = modelResp;
                                    answer = modelResp.textContent.trim();
                                    break;
                                }
                                if (next.querySelector('.user-message, .query')) break;
                                next = next.nextElementSibling;
                            }
                        }
                    } catch (e) { /* silently ignore */ }

                    if (!answerElement) {
                        answerElement = TOC_PERF.findAnswerElement(container, aiElements, containers);
                        if (answerElement) answer = answerElement.textContent.trim();
                    }

                    groups.push({ text, element: container, answer, answerElement });
                });
            } else {
                const nodes = Array.from(document.querySelectorAll(this.selectors.userMessage));
                const aiElements = Array.from(document.querySelectorAll(geminiAiSelector));
                for (let i = 0; i < nodes.length; i++) {
                    const el = nodes[i];
                    const isLine = el.classList && el.classList.contains("query-text-line");
                    let text = "";

                    if (isLine) {
                        const prev = el.previousElementSibling;
                        if (prev && prev.parentElement === el.parentElement && prev.classList.contains("query-text-line")) {
                            continue;
                        }
                        const parts = [el.textContent];
                        let j = i + 1;
                        while (j < nodes.length && nodes[j].classList && nodes[j].classList.contains("query-text-line") && nodes[j].parentElement === el.parentElement) {
                            parts.push(nodes[j].textContent);
                            j++;
                        }
                        i = j - 1;
                        text = parts.join(" ").replace(/\s+/g, " ").trim();
                    } else {
                        text = el.textContent.replace(/\s+/g, " ").trim();
                    }

                    if (!text) text = "[Attachment]";

                    let answer = "";
                    let answerElement = TOC_PERF.findAnswerElement(el, aiElements, nodes);
                    if (answerElement) answer = answerElement.textContent.trim();
                    groups.push({ text, element: el, answer, answerElement });
                }
            }

            const seen = new Set();
            return groups.filter((g) => {
                const lower = g.text.toLowerCase();
                if (lower.startsWith("hello,")) return false;
                if (lower === "[attachment]") return true;
                if (seen.has(lower)) return false;
                seen.add(lower);
                return true;
            });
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
    // Perplexity Configuration
    // =========================================================================
    perplexity: {
        name: "Perplexity",
        host: "perplexity.ai",
        platformKey: "perplexity",
        storageKey: "perplexity-toc-position",
        selectors: {
            userMessage: "h1.group\\/query, div.group\\/query, .flex.flex-col.gap-1.pb-2",
            sendButton: '[data-testid="submit-button"]',
            promptInput: "#ask-input",
            chatContainer: "main",
        },
        delays: {
            pageLoad: 2000,
            promptSubmission: 200,
            chatChange: 500,
            stateCheck: 15000,
        },

        lastQueryCount: 0,
        lastUrl: "",

        getQueries: function () {
            let queryElements = document.querySelectorAll("h1.group\\/query, div.group\\/query, .flex.flex-col.gap-1.pb-2");
            const perplexityAiSelector = '.prose, [class*="prose"]';
            let aiElements = Array.from(document.querySelectorAll(perplexityAiSelector));

            let queries = Array.from(queryElements)
                .map((el) => {
                    let text = el.textContent.trim();
                    if (!text) text = "[Attachment]";
                    // Extract answer from the next sibling answer block
                    let answer = "";
                    let answerElement = null;
                    try {
                        const queryBlock = el.closest('[class*="group/query"]') || el.parentElement;
                        if (queryBlock) {
                            let next = queryBlock.nextElementSibling;
                            if (next) {
                                const prose = next.querySelector('.prose, [class*="prose"]');
                                answerElement = prose || next;
                                answer = prose ? prose.textContent.trim() : next.textContent.trim();
                            }
                        }
                    } catch (e) { /* silently ignore */ }

                    if (!answerElement) {
                        answerElement = TOC_PERF.findAnswerElement(el, aiElements, Array.from(queryElements));
                        if (answerElement) answer = answerElement.textContent.trim();
                    }

                    return { text, element: el, answer, answerElement };
                })
                .filter((q) => q.text);

            if (queries.length === 0) {
                const fallbackSelector = '[class*="pb-2"] .font-sans.text-textMain';
                queryElements = document.querySelectorAll(fallbackSelector);
                aiElements = Array.from(document.querySelectorAll(perplexityAiSelector));
                queries = Array.from(queryElements)
                    .map((el) => {
                        let answer = "";
                        let answerElement = TOC_PERF.findAnswerElement(el, aiElements, Array.from(queryElements));
                        if (answerElement) answer = answerElement.textContent.trim();
                        let text = el.textContent.trim();
                        if (!text) text = "[Attachment]";
                        return { text, element: el, answer, answerElement };
                    })
                    .filter((q) => q.text);
            }

            return queries;
        },

        setupMonitor: function (onUpdate) {
            if (window.TOC && window.TOC.Virtual) {
                return window.TOC.Virtual.init('perplexity', onUpdate);
            } else {
                TOC_PERF.createSharedMonitor(this, onUpdate, { minQueries: 2 });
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
            userMessage: '[data-testid="user-message"], .human-message, [class*="human"], [class*="font-user-message"], .flex-wrap.justify-end',
            sendButton: '[data-testid="send-button"], button[type="submit"]',
            promptInput: '[contenteditable="true"], textarea',
            chatContainer: '[data-testid="conversation-turn-list"], main',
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
            const queries = [];

            // Primary approach: walk each user turn via .mb-1.mt-6.group wrappers.
            // This covers BOTH text messages and attachment-only messages in one pass.
            const turnWrappers = Array.from(document.querySelectorAll('.mb-1.mt-6.group'));

            if (turnWrappers.length > 0) {
                const aiSelector = '.font-claude-response, .font-claude-response-body, [data-testid="ai-message"]';

                for (const turn of turnWrappers) {
                    const userMsgEl = turn.querySelector('[data-testid="user-message"]');
                    const hasAttachment = !!turn.querySelector('[data-testid="file-thumbnail"]');

                    // Skip turns that are neither a text message nor an attachment
                    if (!userMsgEl && !hasAttachment) continue;

                    let text = userMsgEl ? userMsgEl.textContent.trim() : "";
                    if (!text) text = "[Attachment]";

                    // The scroll target: prefer the text element, fall back to attachment container
                    const element = userMsgEl || turn.querySelector('.flex-wrap.justify-end') || turn;

                    // Navigate up: .mb-1.mt-6.group -> contents -> top-level turn div
                    // nextElementSibling of the top-level turn div is the AI response div
                    let answer = "";
                    let answerElement = null;
                    try {
                        const topLevelTurn = turn.parentElement?.parentElement;
                        const aiTurn = topLevelTurn?.nextElementSibling;
                        if (aiTurn) {
                            answerElement = aiTurn.querySelector(aiSelector);
                            if (answerElement) answer = answerElement.textContent.trim();
                        }
                    } catch (e) { /* silently ignore */ }

                    // Fallback: use findAnswerElement
                    if (!answerElement) {
                        const allAi = Array.from(document.querySelectorAll(aiSelector));
                        const allUserEls = turnWrappers.map(t => t.querySelector('[data-testid="user-message"]') || t.querySelector('.flex-wrap.justify-end') || t).filter(Boolean);
                        answerElement = TOC_PERF.findAnswerElement(element, allAi, allUserEls);
                        if (answerElement) answer = answerElement.textContent.trim();
                    }

                    queries.push({ text, element, answer, answerElement });
                }

                if (queries.length > 0) {
                    const seen = new Set();
                    return queries.filter((q) => {
                        const key = q.text.substring(0, 100);
                        if (key === "[Attachment]") return true;
                        if (seen.has(key)) return false;
                        seen.add(key);
                        return true;
                    });
                }
            }

            // Fallback for older/different Claude layouts: try selectors in order
            const fallbackSelectors = [
                '[data-testid="user-message"]',
                '.human-message',
                '[class*="font-user-message"]',
                '.flex-wrap.justify-end',
            ];
            const claudeAiSelector = '[data-testid="ai-message"], .font-claude-response, .font-claude-response-body, .font-claude-message';
            const aiElements = Array.from(document.querySelectorAll(claudeAiSelector));

            for (const selector of fallbackSelectors) {
                const elements = document.querySelectorAll(selector);
                if (elements.length > 0) {
                    const elementsArr = Array.from(elements);
                    const fallbackQueries = elementsArr.map((el) => {
                        let text = el.textContent.trim();
                        if (!text) text = "[Attachment]";
                        let answer = "";
                        let answerElement = TOC_PERF.findAnswerElement(el, aiElements, elementsArr);
                        if (answerElement) answer = answerElement.textContent.trim();
                        return { text, element: el, answer, answerElement };
                    }).filter((q) => q.text && q.text.length > 0);

                    if (fallbackQueries.length > 0) {
                        const seen = new Set();
                        return fallbackQueries.filter((q) => {
                            const key = q.text.substring(0, 100);
                            if (key === "[Attachment]") return true;
                            if (seen.has(key)) return false;
                            seen.add(key);
                            return true;
                        });
                    }
                }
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
            userMessage: ".message-bubble.bg-surface-l1, .user-message, [data-testid='user-message'], .message-user",
            sendButton: "button[aria-label='Submit'], [data-testid='send-button']",
            promptInput: "div.tiptap.ProseMirror, textarea[aria-label='Ask Grok anything'], textarea, [contenteditable='true']",
            chatContainer: "main",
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
            const possibleSelectors = this.selectors.userMessage.split(",").map(s => s.trim());
            let queries = [];
            const grokAiSelector = '.message-bubble:not(.bg-surface-l1), [class*="assistant"]';
            const aiElements = Array.from(document.querySelectorAll(grokAiSelector));

            for (const selector of possibleSelectors) {
                const elements = document.querySelectorAll(selector);
                if (elements.length > 0) {
                    const elementsArr = Array.from(elements);
                    queries = elementsArr
                        .map((el) => {
                            let text = el.textContent.trim();
                            if (!text) text = "[Attachment]";
                            // Extract AI answer: find the next non-user message sibling
                            let answer = "";
                            let answerElement = null;
                            try {
                                const msgContainer = el.closest('[class*="message"], [class*="bubble"]') || el.parentElement;
                                if (msgContainer) {
                                    let next = msgContainer.nextElementSibling;
                                    while (next) {
                                        // Skip if it's another user message
                                        const isUser = next.classList.contains('bg-surface-l1') || next.querySelector('.bg-surface-l1');
                                        if (isUser) break;
                                        const responseText = next.textContent.trim();
                                        if (responseText) {
                                            answerElement = next;
                                            answer = responseText;
                                            break;
                                        }
                                        next = next.nextElementSibling;
                                    }
                                }
                            } catch (e) { /* silently ignore */ }

                            if (!answerElement) {
                                answerElement = TOC_PERF.findAnswerElement(el, aiElements, elementsArr);
                                if (answerElement) answer = answerElement.textContent.trim();
                            }

                            return { text, element: el, answer, answerElement };
                        })
                        .filter((q) => q.text && q.text.length > 0);
                    if (queries.length > 0) break;
                }
            }

            const seen = new Set();
            return queries.filter((q) => {
                const key = q.text.substring(0, 100);
                if (key === "[Attachment]") return true;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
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
});

// =============================================================================
// Router - Detect current site and initialize
// =============================================================================

(function () {
    if (firefoxBuild && location.origin !== 'https://chatgpt.com') return;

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
                    // Drop the previous chat's rows IMMEDIATELY. Re-init below
                    // repopulates from cache/DOM (usually within a frame), but
                    // without this the panel keeps showing chat A's items while
                    // chat B mounts — and keeps them forever if chat B is empty.
                    try {
                        const tocEl = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
                        const list = tocEl && tocEl.querySelector("ul");
                        if (list) list.replaceChildren();
                        if (ui && ui.searchManager && typeof ui.searchManager.setListItems === "function") {
                            ui.searchManager.setListItems([]);
                        }
                        const countEl = tocEl && tocEl.querySelector(".toc-count");
                        if (countEl) countEl.textContent = "";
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
