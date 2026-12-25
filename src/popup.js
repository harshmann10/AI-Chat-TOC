/**
 * AI Chat TOC – Popup Logic
 */
document.addEventListener('DOMContentLoaded', async () => {

    // ── i18n helper + static DOM hydration ───────────────────────
    const t = (key, subs, fallback) => (typeof window.tocT === 'function' ? window.tocT(key, subs, fallback) : (fallback !== undefined ? fallback : key));
    document.querySelectorAll('[data-i18n]').forEach(el => {
        el.textContent = t(el.dataset.i18n, undefined, el.textContent);
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
        el.title = t(el.dataset.i18nTitle, undefined, el.title);
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
        el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel, undefined, el.getAttribute('aria-label') || ''));
    });

    // ── Storage helper (MV2 / MV3 compat) ────────────────────────
    const storageAPI = (typeof chrome !== 'undefined' && chrome.storage)
        ? chrome.storage.local
        : (typeof browser !== 'undefined' && browser.storage)
            ? browser.storage.local
            : null;

    // ── Update version from manifest (Single Source of Truth) ──────
    const versionSpan = document.querySelector('.header-version');
    if (versionSpan) {
        try {
            const manifest = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest)
                ? chrome.runtime.getManifest()
                : (typeof browser !== 'undefined' && browser.runtime && browser.runtime.getManifest)
                    ? browser.runtime.getManifest()
                    : null;
            if (manifest && manifest.version) {
                versionSpan.textContent = `v${manifest.version}`;
            }
        } catch (e) { /* ignore */ }
    }

    // ── External links (MV2 / MV3 safe tab opener) ───────────────
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[href]');
        if (!link) return;
        const href = link.getAttribute('href');
        if (href && (href.startsWith('http://') || href.startsWith('https://'))) {
            e.preventDefault();
            const api = (typeof chrome !== 'undefined' && chrome.tabs)
                ? chrome
                : (typeof browser !== 'undefined' && browser.tabs)
                    ? browser
                    : null;
            if (api && api.tabs && api.tabs.create) {
                api.tabs.create({ url: href });
            } else {
                window.open(href, '_blank', 'noopener,noreferrer');
            }
        }
    });

    // ── Tab switching ────────────────────────────────────────────
    const tabs = document.querySelectorAll('.tab');
    const panels = document.querySelectorAll('.panel');
    const indicator = document.querySelector('.tab-indicator');

    function updateTabIndicator(activeTab) {
        if (!indicator || !activeTab) return;
        const index = Array.from(tabs).indexOf(activeTab);
        const gap = 4;
        const x = index * (activeTab.offsetWidth + gap);
        indicator.style.transform = `translateX(${x}px)`;
    }

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            panels.forEach(p => p.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById(tab.dataset.tab).classList.add('active');
            updateTabIndicator(tab);
        });
    });

    // Run initially for default active tab
    setTimeout(() => updateTabIndicator(document.querySelector('.tab.active')), 10);

    // ── Load settings (cross-browser via shared safeStorage adapter) ──
    let settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

    function safeAdapter() {
        return (window.TOC && window.TOC.safeStorage) || null;
    }

    async function loadSettings() {
        // Prefer the shared adapter (promise-style, Firefox browser.* compatible).
        // Fall back to callback-style chrome.storage for older contexts.
        try {
            const adapter = safeAdapter();
            if (adapter) {
                const items = await adapter.get(DEFAULT_SETTINGS);
                settings = { ...settings, ...(items || {}) };
                return;
            }
        } catch (e) { /* fall through */ }
        if (!storageAPI) return;
        // Detect promise-style (Firefox browser.*) vs callback-style (Chrome)
        try {
            const maybePromise = storageAPI.get(DEFAULT_SETTINGS);
            if (maybePromise && typeof maybePromise.then === 'function') {
                const items = await maybePromise;
                settings = { ...settings, ...(items || {}) };
                return;
            }
        } catch (e) { /* try callback style */ }
        return new Promise(resolve => {
            try {
                storageAPI.get(DEFAULT_SETTINGS, items => {
                    settings = { ...settings, ...(items || {}) };
                    resolve();
                });
            } catch (e) {
                resolve();
            }
        });
    }

    // ── Saved Toast Indicator ────────────────────────────────────
    const savedToast = document.getElementById('saved-toast');
    const headerRight = document.querySelector('.header-right');
    let savedToastTimer = null;

    function showSavedToast(text = t('popupSaved', undefined, 'Saved')) {
        if (!savedToast) return;
        const span = savedToast.querySelector('span');
        if (span) span.textContent = text;
        savedToast.classList.add('visible');
        if (headerRight) headerRight.classList.add('toast-active');
        if (savedToastTimer) clearTimeout(savedToastTimer);
        savedToastTimer = setTimeout(() => {
            savedToast.classList.remove('visible');
            if (headerRight) headerRight.classList.remove('toast-active');
        }, 1200);
    }

    function saveKeys(updates) {
        showSavedToast(t('popupSaved', undefined, 'Saved'));
        try {
            const adapter = safeAdapter();
            if (adapter) {
                adapter.set(updates);
                return;
            }
        } catch (e) { /* fall through */ }
        try {
            if (storageAPI) {
                const r = storageAPI.set(updates);
                if (r && typeof r.catch === 'function') r.catch(() => { });
            }
        } catch (e) { /* ignore */ }
    }

    function saveKey(key, value) {
        saveKeys({ [key]: value });
    }

    await loadSettings();

    // ── Sticky / Docked Mode ──────────────────────────────────────
    // Master toggle (stickyEnabled, ON by default) shows #toc-dock-btn in the
    // TOC header and reveals the Left/Right side selector in popup. Starts
    // floating (dockedSide: "") until pinned; unpinning from the page header
    // clears dockedSide while keeping stickyEnabled true for 1-click re-pin.
    const stickyToggle = document.getElementById('toggle-sticky-enabled');
    const dockSideRow = document.getElementById('dock-side-row');
    const dockBtns = document.querySelectorAll('.dock-option');

    function refreshDockUI() {
        const enabled = !!settings.stickyEnabled;
        const activeSide = settings.preferredDockSide === 'left' ? 'left' : 'right';
        if (stickyToggle) stickyToggle.checked = enabled;
        if (dockSideRow) dockSideRow.classList.toggle('visible', enabled);
        dockBtns.forEach(btn =>
            btn.classList.toggle('active', btn.dataset.dock === activeSide)
        );
    }

    if (stickyToggle) {
        stickyToggle.addEventListener('change', () => {
            const enabled = stickyToggle.checked;
            settings.stickyEnabled = enabled;
            if (enabled) {
                const side = settings.preferredDockSide === 'left' ? 'left' : 'right';
                settings.preferredDockSide = side;
                settings.dockedSide = side;
                saveKeys({ stickyEnabled: true, preferredDockSide: side, dockedSide: side });
            } else {
                settings.dockedSide = '';
                saveKeys({ stickyEnabled: false, dockedSide: '' });
            }
            refreshDockUI();
        });
    }

    dockBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const side = btn.dataset.dock === 'left' ? 'left' : 'right';
            settings.stickyEnabled = true;
            settings.preferredDockSide = side;
            settings.dockedSide = side;
            saveKeys({ stickyEnabled: true, preferredDockSide: side, dockedSide: side });
            refreshDockUI();
        });
    });

    // ── Mode toggle ──────────────────────────────────────────────
    const modeBtns = document.querySelectorAll('.mode-option');

    function applyDarkMode() {
        let isDark = false;
        if (settings.themeMode === "dark") {
            isDark = true;
        } else if (settings.themeMode === "light") {
            isDark = false;
        } else {
            isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        }

        if (isDark) {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
    }

    function refreshModeUI() {
        modeBtns.forEach(btn =>
            btn.classList.toggle('active', btn.dataset.mode === settings.themeMode)
        );
        applyDarkMode();
    }

    modeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            settings.themeMode = btn.dataset.mode;
            saveKey('themeMode', settings.themeMode);
            refreshModeUI();
            renderThemePicker();
        });
    });

    // Live OS appearance change listener for "system" mode
    const osDarkQuery = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
    if (osDarkQuery) {
        const onOsThemeChange = () => {
            if (settings.themeMode === 'system' || !settings.themeMode) {
                refreshModeUI();
                renderThemePicker();
            }
        };
        if (typeof osDarkQuery.addEventListener === 'function') {
            osDarkQuery.addEventListener('change', onOsThemeChange);
        } else if (typeof osDarkQuery.addListener === 'function') {
            osDarkQuery.addListener(onOsThemeChange);
        }
    }

    // ── Show Answers toggle ──────────────────────────────────────
    const showAnswersToggle = document.getElementById('toggle-show-answers');

    function refreshShowAnswersUI() {
        if (showAnswersToggle) {
            showAnswersToggle.checked = !!settings.showAnswers;
        }
    }

    if (showAnswersToggle) {
        showAnswersToggle.addEventListener('change', () => {
            settings.showAnswers = showAnswersToggle.checked;
            saveKey('showAnswers', settings.showAnswers);
        });
    }

    // ── Cache toggle (v1.9.0) ───────────────────────────────────
    // (The v1.9.0 "Conversation API" toggle was removed in v1.9.3 — the API
    // became load-bearing for navigation and is now always on. The v1.9.0
    // "Compact Navigation Mode" toggle was removed in v2.0.0 — feature
    // retired; stale `compactMode` storage keys are ignored.)
    const cacheEnabledToggle = document.getElementById('toggle-cache-enabled');

    function refreshCacheEnabledUI() {
        if (cacheEnabledToggle) {
            cacheEnabledToggle.checked = settings.cacheEnabled !== false;
        }
    }

    if (cacheEnabledToggle) {
        cacheEnabledToggle.addEventListener('change', () => {
            settings.cacheEnabled = cacheEnabledToggle.checked;
            saveKey('cacheEnabled', settings.cacheEnabled);
        });
    }

    // ── Clear TOC cache (v1.9.0, shared helper) ──────────────────
    const clearCacheBtn = document.getElementById('clear-toc-cache');
    const cacheStatus = document.getElementById('toc-cache-status');
    const cacheBadge = document.getElementById('toc-cache-badge');

    async function refreshCacheStats() {
        try {
            const adapter = (window.TOC && window.TOC.safeStorage) || null;
            if (!adapter) return;
            const all = await adapter.getAll();
            const prefix = (window.TOC && window.TOC.CACHE_PREFIX) || 'toc_chat_';
            const indexKey = (window.TOC && window.TOC.CACHE_INDEX_KEY) || 'toc_chat_index';
            const chatEntries = Object.entries(all || {}).filter(([k]) => k.indexOf(prefix) === 0 && k !== indexKey);
            const count = chatEntries.length;

            let approxBytes = 0;
            for (const [, val] of chatEntries) {
                try {
                    approxBytes += JSON.stringify(val).length;
                } catch (e) { /* ignore */ }
            }
            const approxKb = Math.round(approxBytes / 1024);

            if (cacheBadge) {
                if (count > 0) {
                    cacheBadge.textContent = approxKb > 0
                        ? t('cacheBadgeChatsSize', [count, approxKb], `${count} chats • ${approxKb} KB`)
                        : t('cacheBadgeChats', count, `${count} chat${count === 1 ? '' : 's'}`);
                    cacheBadge.classList.add('has-items');
                } else {
                    cacheBadge.textContent = t('cacheBadgeEmpty', undefined, 'Empty');
                    cacheBadge.classList.remove('has-items');
                }
            }

            if (cacheStatus) {
                cacheStatus.textContent = count > 0
                    ? t('cacheStatusCount', count, `${count} cached chat outline${count === 1 ? '' : 's'} stored locally`)
                    : t('cacheStatusEmpty', undefined, 'Stored chat outlines for instant load');
            }

            if (clearCacheBtn && !clearCacheBtn.classList.contains('cleared') && !clearCacheBtn.classList.contains('clearing')) {
                clearCacheBtn.disabled = count === 0;
            }
        } catch (e) { /* ignore */ }
    }

    if (clearCacheBtn) {
        const setClearBtnState = (isCleared, labelText) => {
            const btnText = clearCacheBtn.querySelector('.btn-text');
            if (btnText) btnText.textContent = labelText;
            const icon = clearCacheBtn.querySelector('svg.cache-icon');
            if (!icon) return;
            while (icon.firstChild) icon.removeChild(icon.firstChild);
            const ns = 'http://www.w3.org/2000/svg';
            if (isCleared) {
                icon.setAttribute('stroke-width', '2.5');
                const poly = document.createElementNS(ns, 'polyline');
                poly.setAttribute('points', '20 6 9 17 4 12');
                icon.appendChild(poly);
            } else {
                icon.setAttribute('stroke-width', '2');
                const poly = document.createElementNS(ns, 'polyline');
                poly.setAttribute('points', '3 6 5 6 21 6');
                const path = document.createElementNS(ns, 'path');
                path.setAttribute('d', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2');
                icon.appendChild(poly);
                icon.appendChild(path);
            }
        };

        clearCacheBtn.addEventListener('click', async () => {
            clearCacheBtn.disabled = true;
            clearCacheBtn.classList.add('clearing');
            const btnText = clearCacheBtn.querySelector('.btn-text');
            if (btnText) btnText.textContent = t('clearingBtn', undefined, 'Clearing...');

            try {
                let removed = 0;
                if (window.TOC && typeof window.TOC.clearTOCCache === 'function') {
                    removed = await window.TOC.clearTOCCache();
                }
                clearCacheBtn.classList.remove('clearing');
                clearCacheBtn.classList.add('cleared');
                setClearBtnState(true, t('clearedBtn', undefined, 'Cleared!'));
                if (cacheStatus) {
                    cacheStatus.textContent = t('cacheCleared', removed, `Cleared ${removed} cached chat${removed === 1 ? '' : 's'}`);
                }
                showSavedToast(t('cacheClearedToast', undefined, 'Cache cleared'));
            } catch (e) {
                clearCacheBtn.classList.remove('clearing');
                if (cacheStatus) cacheStatus.textContent = t('cacheClearFailed', undefined, 'Failed to clear cache');
            } finally {
                setTimeout(async () => {
                    clearCacheBtn.classList.remove('cleared');
                    setClearBtnState(false, t('clearBtn', undefined, 'Clear'));
                    await refreshCacheStats();
                }, 1400);
            }
        });
    }

    // ── Platform pills, palette & custom hex picker (v2.0.0) ────
    const platformPillsEl = document.getElementById('platform-pills');
    const paletteSwatchesEl = document.getElementById('palette-swatches');
    const activeThemeNameEl = document.getElementById('active-theme-name');
    const activeThemeHexEl = document.getElementById('active-theme-hex');
    const miniPreviewEl = document.getElementById('theme-mini-preview');
    const applyAllBtn = document.getElementById('apply-theme-all');
    const customColorRow = document.getElementById('custom-color-row');
    const customHueSlider = document.getElementById('custom-hue-slider');
    const customHexInput = document.getElementById('custom-hex-input');

    const PLATFORMS = [
        { key: 'chatgpt', name: 'ChatGPT', host: 'chatgpt.com' },
        { key: 'claude', name: 'Claude', host: 'claude.ai' },
        { key: 'gemini', name: 'Gemini', host: 'gemini.google.com' },
        { key: 'grok', name: 'Grok', host: 'grok.com' }
    ];

    let selectedPlatform = 'chatgpt';
    let customSaveTimer = null;
    let customPickerOpen = false;

    async function detectActivePlatform() {
        try {
            const api = (typeof browser !== 'undefined' && browser.tabs) ? browser
                : (typeof chrome !== 'undefined' && chrome.tabs) ? chrome : null;
            if (!api || !api.tabs || !api.tabs.query) return 'chatgpt';
            let tabs = null;
            try {
                const res = api.tabs.query({ active: true, currentWindow: true });
                tabs = (res && typeof res.then === 'function')
                    ? await res
                    : await new Promise(r => api.tabs.query({ active: true, currentWindow: true }, r));
            } catch (e) { tabs = null; }
            const url = tabs && tabs[0] && tabs[0].url;
            if (url) {
                const match = PLATFORMS.find(p => url.includes(p.host));
                if (match) return match.key;
            }
        } catch (e) { /* default to chatgpt */ }
        return 'chatgpt';
    }

    function getEffectiveDark() {
        if (settings.themeMode === 'dark') return true;
        if (settings.themeMode === 'light') return false;
        return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    function getPlatformThemeId(platformKey) {
        return (settings.themes && settings.themes[platformKey]) || DEFAULT_THEMES[platformKey] || 'emerald';
    }

    function syncDynamicAccent() {
        const isDark = getEffectiveDark();
        const themeId = getPlatformThemeId(selectedPlatform);
        const colors = resolveThemeColors(themeId, isDark);
        const normCustom = normalizeThemeHex(themeId);
        const themeNameKey = (id) => `theme${id.charAt(0).toUpperCase()}${id.slice(1)}`;
        const label = THEMES[themeId]
            ? t(themeNameKey(themeId), undefined, THEMES[themeId].name)
            : (normCustom ? t('themeCustom', undefined, 'Custom') : t('themeEmerald', undefined, 'Emerald'));

        document.body.style.setProperty('--p-accent', colors.accent);
        document.body.style.setProperty('--p-accent-bg', colors.accentLight);

        if (activeThemeNameEl) activeThemeNameEl.textContent = label;
        if (activeThemeHexEl) activeThemeHexEl.textContent = colors.accent.toUpperCase();
        if (miniPreviewEl) {
            miniPreviewEl.style.setProperty('--preview-accent', colors.accent);
            miniPreviewEl.style.setProperty('--preview-accent-light', colors.accentLight);
            const numEl = miniPreviewEl.querySelector('.preview-num');
            if (numEl) {
                numEl.style.color = isLightColor(colors.accent) ? '#0f172a' : '#ffffff';
            }
        }
    }

    function renderPlatformPills() {
        if (!platformPillsEl) return;
        const isDark = getEffectiveDark();
        platformPillsEl.textContent = '';
        PLATFORMS.forEach(p => {
            const themeId = getPlatformThemeId(p.key);
            const colors = resolveThemeColors(themeId, isDark);

            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'platform-pill' + (selectedPlatform === p.key ? ' active' : '');

            const dot = document.createElement('span');
            dot.className = 'platform-pill-dot';
            dot.style.backgroundColor = colors.accent;

            const text = document.createElement('span');
            text.textContent = p.name;

            pill.appendChild(dot);
            pill.appendChild(text);
            pill.addEventListener('click', () => {
                selectedPlatform = p.key;
                customPickerOpen = false;
                renderThemePicker();
            });
            platformPillsEl.appendChild(pill);
        });
    }

    function renderPaletteSwatches() {
        if (!paletteSwatchesEl) return;
        const isDark = getEffectiveDark();
        const current = getPlatformThemeId(selectedPlatform);
        const customHex = normalizeThemeHex(current);
        paletteSwatchesEl.textContent = '';

        Object.entries(THEMES).forEach(([id, theme]) => {
            const c = resolveThemeColors(id, isDark).accent;
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'swatch'
                + (current === id ? ' active' : '')
                + (isLightColor(c) ? ' light-swatch' : '');
            dot.style.backgroundColor = c;
            dot.title = t(`theme${id.charAt(0).toUpperCase()}${id.slice(1)}`, undefined, theme.name);
            dot.addEventListener('click', () => {
                customPickerOpen = false;
                settings.themes[selectedPlatform] = id;
                saveKey('themes', settings.themes);
                renderThemePicker();
            });
            paletteSwatchesEl.appendChild(dot);
        });

        // Custom hex color swatch (opens inline hue + hex controls — never OS dialog)
        const resolvedCurrent = resolveThemeColors(current, isDark).accent;
        const customBtn = document.createElement('button');
        customBtn.type = 'button';
        customBtn.className = 'swatch swatch-custom'
            + (customHex ? ' has-custom active' : '')
            + (customHex && isLightColor(resolvedCurrent) ? ' light-swatch' : '');
        customBtn.title = customHex
            ? t('customColorTitleHex', customHex.toUpperCase(), `Custom (${customHex.toUpperCase()})`)
            : t('customColorTitle', undefined, 'Custom color');
        if (customHex) {
            customBtn.style.setProperty('--custom-swatch-color', resolvedCurrent);
        }

        const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        iconSvg.setAttribute('class', 'swatch-custom-icon');
        iconSvg.setAttribute('viewBox', '0 0 24 24');
        iconSvg.setAttribute('fill', 'none');
        iconSvg.setAttribute('stroke', 'currentColor');
        iconSvg.setAttribute('stroke-width', '2.8');
        iconSvg.setAttribute('stroke-linecap', 'round');
        const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        p1.setAttribute('x1', '12'); p1.setAttribute('y1', '5'); p1.setAttribute('x2', '12'); p1.setAttribute('y2', '19');
        const p2 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        p2.setAttribute('x1', '5'); p2.setAttribute('y1', '12'); p2.setAttribute('x2', '19'); p2.setAttribute('y2', '12');
        iconSvg.appendChild(p1);
        iconSvg.appendChild(p2);

        customBtn.appendChild(iconSvg);
        customBtn.addEventListener('click', () => {
            customPickerOpen = !customPickerOpen;
            if (customColorRow) customColorRow.classList.toggle('visible', customPickerOpen);
            if (customPickerOpen) syncCustomRowInputs(customHex || resolvedCurrent);
        });
        paletteSwatchesEl.appendChild(customBtn);

        if (customColorRow) {
            customColorRow.classList.toggle('visible', customPickerOpen);
            if (customPickerOpen) syncCustomRowInputs(customHex || resolvedCurrent);
        }
    }

    function syncCustomRowInputs(hex) {
        const norm = normalizeThemeHex(hex);
        if (!norm) return;
        if (customHexInput && document.activeElement !== customHexInput) {
            customHexInput.value = norm.toUpperCase();
        }
        if (customHueSlider && document.activeElement !== customHueSlider) {
            const { r, g, b } = hexToRgb(norm);
            const { h } = rgbToHsl(r, g, b);
            customHueSlider.value = String(Math.round(h * 360));
        }
    }

    function applyCustomHex(hex, immediate) {
        const norm = normalizeThemeHex(hex);
        if (!norm) return;
        const isDark = getEffectiveDark();
        settings.themes[selectedPlatform] = norm;
        syncDynamicAccent();
        const resolved = resolveThemeColors(norm, isDark).accent;
        const activeDot = platformPillsEl && platformPillsEl.querySelector('.platform-pill.active .platform-pill-dot');
        if (activeDot) activeDot.style.backgroundColor = resolved;
        const customSwatch = paletteSwatchesEl && paletteSwatchesEl.querySelector('.swatch-custom');
        if (customSwatch) {
            customSwatch.classList.add('has-custom', 'active');
            customSwatch.classList.toggle('light-swatch', isLightColor(resolved));
            customSwatch.style.setProperty('--custom-swatch-color', resolved);
            paletteSwatchesEl.querySelectorAll('.swatch:not(.swatch-custom)').forEach(s => s.classList.remove('active'));
        }
        if (customSaveTimer) {
            clearTimeout(customSaveTimer);
            customSaveTimer = null;
        }
        if (immediate) {
            saveKey('themes', settings.themes);
        } else {
            customSaveTimer = setTimeout(() => {
                customSaveTimer = null;
                saveKey('themes', settings.themes);
            }, 120);
        }
    }

    function flushCustomSave() {
        if (customSaveTimer) {
            clearTimeout(customSaveTimer);
            customSaveTimer = null;
            saveKey('themes', settings.themes);
        }
    }
    window.addEventListener('pagehide', flushCustomSave);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) flushCustomSave();
    });

    if (customHueSlider) {
        const onHue = (immediate) => {
            const deg = parseFloat(customHueSlider.value) || 0;
            const rgb = hslToRgb(deg / 360, 0.76, 0.48);
            const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
            if (customHexInput) customHexInput.value = hex.toUpperCase();
            applyCustomHex(hex, immediate);
        };
        customHueSlider.addEventListener('input', () => onHue(false));
        customHueSlider.addEventListener('change', () => onHue(true));
    }

    if (customHexInput) {
        customHexInput.addEventListener('input', () => {
            const raw = customHexInput.value.trim();
            const withHash = raw.startsWith('#') ? raw : `#${raw}`;
            const norm = normalizeThemeHex(withHash);
            if (norm) {
                const { r, g, b } = hexToRgb(norm);
                if (customHueSlider) customHueSlider.value = String(Math.round(rgbToHsl(r, g, b).h * 360));
                applyCustomHex(norm, false);
            }
        });
        customHexInput.addEventListener('change', () => {
            const raw = customHexInput.value.trim();
            const withHash = raw.startsWith('#') ? raw : `#${raw}`;
            const norm = normalizeThemeHex(withHash);
            if (norm) {
                customHexInput.value = norm.toUpperCase();
                applyCustomHex(norm, true);
            }
        });
    }

    function renderThemePicker() {
        renderPlatformPills();
        renderPaletteSwatches();
        syncDynamicAccent();
    }

    if (applyAllBtn) {
        applyAllBtn.addEventListener('click', () => {
            const activeThemeId = getPlatformThemeId(selectedPlatform);
            PLATFORMS.forEach(p => {
                settings.themes[p.key] = activeThemeId;
            });
            saveKey('themes', settings.themes);
            showSavedToast(t('popupApplied', undefined, 'Applied'));
            renderThemePicker();
        });
    }

    // ── Reset ────────────────────────────────────────────────────
    document.getElementById('reset-defaults').addEventListener('click', () => {
        customPickerOpen = false;
        settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
        try {
            const adapter = safeAdapter();
            if (adapter) adapter.set(DEFAULT_SETTINGS);
            else if (storageAPI) storageAPI.set(DEFAULT_SETTINGS);
        } catch (e) { /* ignore */ }
        showSavedToast(t('popupDefaultsReset', undefined, 'Defaults reset'));
        refreshModeUI();
        refreshShowAnswersUI();
        refreshDockUI();
        refreshCacheEnabledUI();
        refreshCacheStats();
        renderThemePicker();

        // Broadcast layout reset command to all content tabs
        const api = (typeof chrome !== 'undefined') ? chrome : (typeof browser !== 'undefined') ? browser : null;
        if (api && api.tabs) {
            api.tabs.query({}, (tabs) => {
                tabs.forEach(tab => {
                    api.tabs.sendMessage(tab.id, { action: "reset-toc-layout" }).catch(() => { });
                });
            });
        }
    });

    // ── Init ─────────────────────────────────────────────────────
    selectedPlatform = await detectActivePlatform();
    refreshModeUI();
    refreshShowAnswersUI();
    refreshDockUI();
    refreshCacheEnabledUI();
    renderThemePicker();
    refreshCacheStats();
});
