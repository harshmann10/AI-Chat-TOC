/**
 * AI Chat TOC - Test Module Index
 * Loads all test strategies and harness in correct order.
 *
 * This file is loaded as a content script in test mode (dev builds only —
 * build.ps1 strips the test folder and the test/* manifest entries).
 *
 * Load order matters: metrics & reporter first, then strategies, then harness
 * (Each file attaches to window.TOC.TEST namespace)
 *
 * Roster (2026-11-30 migration): c3-backend-api, c4-fiber-nav (experimental),
 * c6-dom-store, c7-scroll-scan, c8-native-jump. c1-prompt-bars was removed —
 * ChatGPT deleted the prompt-bar UI (production C1 removed in v1.9.2).
 */

// All files are loaded via the dev manifests' content_scripts list.
// This file is just a documentation index — actual loading is done by the browser.

console.log('[TOC Test] All test modules loaded. Use window.__TOC_TEST__ to interact.');
