/**
 * Unified TOC Extension - UI Module
 * Contains all reusable UI code: Position, Drag, Search, and DOM management.
 */

window.TOC = window.TOC || {};

// =============================================================================
// Constants
// =============================================================================

window.TOC.CONSTANTS = {
    IDS: {
        TOC_CONTAINER: "toc-extension",
        TOC_TOGGLE_BTN: "toc-toggle-btn",
        SEARCH_INPUT: "toc-search-input",
        SEARCH_CLEAR: "toc-search-clear",
    },
    CLASSES: {
        TOC_HEADER: "toc-header",
        TOC_HEADER_CONTENT: "toc-header-content",
        TOC_DRAG_HANDLE: "toc-drag-handle",
        TOC_SEARCH_CONTAINER: "toc-search-container",
        TOC_RESIZE_HANDLE: "toc-resize-handle",
        COLLAPSED: "collapsed",
        SETTING_UPDATED: "toc-setting-updated",
        UNSEEN: "has-unseen", // pill badge: additions the user has not looked at yet
        SHOWN: "show", // delta chip visible
    },
    REFRESH: {
        HOLD_MS: 800, // how long the ambient glow stays on
        DELTA_HOLD_MS: 2400, // how long the "+N" chip stays visible
    },
    CONSTRAINTS: {
        PADDING: 10,
        MIN_WIDTH: 220,
        MAX_WIDTH: 900,
        MIN_HEIGHT: 180,
        MAX_HEIGHT_VH: 0.95,
        MAX_QUERY_LENGTH: 70,
        TRUNCATE_SUFFIX: "...",
    },
};

// =============================================================================
// PositionManager - Handles saving and loading TOC position
// =============================================================================

window.TOC.PositionManager = class PositionManager {
    constructor(storageKey) {
        this.storageKey = storageKey;
        this.collapsedKey = storageKey + "-collapsed";
        this.sizeKey = storageKey + "-size";
    }

    savePosition(x, y) {
        localStorage.setItem(this.storageKey, JSON.stringify({ x, y }));
    }

    getSavedPosition() {
        const saved = localStorage.getItem(this.storageKey);
        if (!saved) return null;
        try {
            return JSON.parse(saved);
        } catch (e) {
            localStorage.removeItem(this.storageKey);
            return null;
        }
    }

    saveCollapsedState(isCollapsed) {
        localStorage.setItem(this.collapsedKey, JSON.stringify(isCollapsed));
    }

    getCollapsedState() {
        const saved = localStorage.getItem(this.collapsedKey);
        if (!saved) return false;
        try {
            return JSON.parse(saved);
        } catch (e) {
            localStorage.removeItem(this.collapsedKey);
            return false;
        }
    }

    saveSize(width, height) {
        localStorage.setItem(this.sizeKey, JSON.stringify({ width, height }));
    }

    getSavedSize() {
        const saved = localStorage.getItem(this.sizeKey);
        if (!saved) return null;
        try {
            return JSON.parse(saved);
        } catch (e) {
            this.clearSavedSize();
            return null;
        }
    }

    clearSavedSize() {
        localStorage.removeItem(this.sizeKey);
    }

    applySize(element, width, height) {
        element.style.setProperty("width", `${width}px`, "important");
        element.style.setProperty("height", `${height}px`, "important");
        element.style.setProperty("max-height", "none", "important");
    }

    clearSize(element) {
        element.style.removeProperty("width");
        element.style.removeProperty("height");
        element.style.removeProperty("max-height");
        const list = element.querySelector("ul");
        if (list) list.style.removeProperty("max-height");
    }

    applyPosition(element, x, y) {
        const styles = {
            position: "fixed",
            left: `${x}px`,
            top: `${y}px`,
            right: "auto",
            bottom: "auto",
            margin: "0",
            transform: "none",
        };

        Object.entries(styles).forEach(([prop, value]) => {
            element.style.setProperty(prop, value, "important");
        });
    }

    constrainToViewport(x, y, elementWidth, elementHeight) {
        const padding = window.TOC.CONSTANTS.CONSTRAINTS.PADDING;
        const minX = padding;
        const minY = padding;
        const maxX = window.innerWidth - elementWidth - padding;
        const maxY = window.innerHeight - elementHeight - padding;

        return {
            x: Math.max(minX, Math.min(x, maxX)),
            y: Math.max(minY, Math.min(y, maxY)),
        };
    }
};

// =============================================================================
// ThemeManager - Handles applying themes and dark mode
// =============================================================================

window.TOC.ThemeManager = class ThemeManager {
    constructor() {
        this.settings = { ...DEFAULT_SETTINGS };
        this.init();
    }

    async init() {
        await this.loadSettings();
    }

    async loadSettings() {
        return new Promise((resolve) => {
            const api = (typeof chrome !== 'undefined' && chrome.storage) ? chrome : (typeof browser !== 'undefined' && browser.storage) ? browser : null;
            if (api && api.storage && api.storage.local) {
                api.storage.local.get(DEFAULT_SETTINGS, (items) => {
                    this.settings = { ...this.settings, ...items };
                    resolve(this.settings);
                });
            } else {
                resolve(this.settings);
            }
        });
    }

    applyTheme(element, platformKey) {
        if (!element || !platformKey) return;

        const themeId = (this.settings.themes && this.settings.themes[platformKey]) || DEFAULT_THEMES[platformKey] || "emerald";
        const isDark = this.getEffectiveDarkMode();
        const colors = (typeof resolveThemeColors === "function")
            ? resolveThemeColors(themeId, isDark)
            : ((THEMES[themeId] || THEMES.emerald)[isDark ? "dark" : "light"]);
        if (!colors) return;

        const contrast = (typeof isLightColor === "function" && isLightColor(colors.accent)) ? "#1a1a2e" : "#ffffff";

        element.style.setProperty("--toc-accent", colors.accent, "important");
        element.style.setProperty("--toc-accent-light", colors.accentLight, "important");
        element.style.setProperty("--toc-accent-hover", colors.accentHover, "important");
        element.style.setProperty("--toc-accent-contrast", contrast, "important");

        this.applyDarkMode(element);
    }

    applyDarkMode(element) {
        const isDark = this.getEffectiveDarkMode();
        if (isDark) {
            element.classList.add("toc-dark");
        } else {
            element.classList.remove("toc-dark");
        }

        // Handle standalone elements like toast
        const toast = document.querySelector(".toc-toast");
        if (toast) {
            if (isDark) toast.classList.add("toc-dark");
            else toast.classList.remove("toc-dark");
        }
    }

    getEffectiveDarkMode() {
        const mode = this.settings.themeMode || "system";
        if (mode === "dark") return true;
        if (mode === "light") return false;
        return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }

    onSettingsChanged(callback) {
        // chrome.storage.local also holds the persistent TOC cache (toc_chat_*).
        // Without this filter every debounced cache save fired the callback, which
        // tore down and rebuilt the TOC ~once per second while scrolling ChatGPT.
        const settingKeys = (typeof SETTINGS_KEYS !== 'undefined' && SETTINGS_KEYS)
            ? SETTINGS_KEYS
            : Object.keys(DEFAULT_SETTINGS);

        const handler = (changes, area) => {
            if (area !== "local") return;

            let settingsTouched = false;
            for (let key in changes) {
                if (settingKeys.indexOf(key) === -1) continue;
                if (changes[key].newValue !== undefined) {
                    this.settings[key] = changes[key].newValue;
                    settingsTouched = true;
                }
            }

            if (settingsTouched && callback) callback(this.settings);
        };

        const api = (typeof chrome !== 'undefined' && chrome.storage) ? chrome : (typeof browser !== 'undefined' && browser.storage) ? browser : null;
        if (api && api.storage) {
            api.storage.onChanged.addListener(handler);
        }
    }

    saveSetting(key, value) {
        this.settings[key] = value;
        const api = (typeof chrome !== 'undefined' && chrome.storage) ? chrome : (typeof browser !== 'undefined' && browser.storage) ? browser : null;
        if (api && api.storage && api.storage.local) {
            api.storage.local.set({ [key]: value });
        }
    }
};

// =============================================================================
// DragManager - Handles drag functionality for the TOC (mouse + touch)
// =============================================================================

window.TOC.DragManager = class DragManager {
    constructor(element, positionManager) {
        this.element = element;
        this.positionManager = positionManager;
        this.isDragging = false;
        this.hasMoved = false;
        this.isClickOnToggle = false;
        this.ticking = false;
        this.startX = 0;
        this.startY = 0;
        this.pendingX = 0;
        this.pendingY = 0;
        this.startElementX = 0;
        this.startElementY = 0;
        this.dragBounds = null;
        this.dragHeader = null;
        this.dragPointerId = null;

        this.boundDrag = this.drag.bind(this);
        this.boundStopDrag = this.stopDrag.bind(this);

        this.init();
    }

    init() {
        const header = this.element.querySelector(`.${window.TOC.CONSTANTS.CLASSES.TOC_HEADER}`);
        if (!header) return;

        this.dragHeader = header;
        header.style.cursor = "move";
        header.style.userSelect = "none";
        header.style.touchAction = "none";

        header.addEventListener("pointerdown", this.startDrag.bind(this));
    }

    startDrag(e) {
        if (!e.isPrimary) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;

        const isToggleBtn = e.target.closest(`#${window.TOC.CONSTANTS.IDS.TOC_TOGGLE_BTN}`);
        const isExportBtn = e.target.closest("#toc-export-btn");
        const isScanBtn = e.target.closest("#toc-scan-btn") || e.target.closest("#toc-refresh-btn");
        const isDockBtn = e.target.closest("#toc-dock-btn");
        const isCollapsed = this.element.classList.contains(window.TOC.CONSTANTS.CLASSES.COLLAPSED);

        if (isExportBtn || isScanBtn || isDockBtn) return;

        if (isToggleBtn && !isCollapsed) {
            e.preventDefault();
            e.stopPropagation();
            this.toggleCollapse(false);
            return;
        }

        // v2.0.0: free dragging is disabled while the panel is docked — but
        // the toggle button still works (collapsed panels expand via the
        // drag machinery's isClickOnToggle path below).
        if (!isToggleBtn && (this.element.classList.contains("toc-docked-right") || this.element.classList.contains("toc-docked-left"))) {
            return;
        }

        e.preventDefault();
        e.stopPropagation();

        this.isDragging = true;
        this.hasMoved = false;
        this.ticking = false;
        this.isClickOnToggle = !!isToggleBtn;
        this.startX = e.clientX;
        this.startY = e.clientY;
        this.pendingX = e.clientX;
        this.pendingY = e.clientY;

        const rect = this.element.getBoundingClientRect();
        this.startElementX = rect.left;
        this.startElementY = rect.top;

        // Cache bounds once at drag start so pointermove never forces layout
        // reads after style writes (eliminates synchronous layout thrashing).
        const padding = window.TOC.CONSTANTS.CONSTRAINTS.PADDING;
        this.dragBounds = {
            minX: padding,
            minY: padding,
            maxX: Math.max(padding, window.innerWidth - rect.width - padding),
            maxY: Math.max(padding, window.innerHeight - rect.height - padding),
        };

        try {
            if (this.dragHeader && this.dragHeader.setPointerCapture) {
                this.dragHeader.setPointerCapture(e.pointerId);
                this.dragPointerId = e.pointerId;
            }
        } catch (err) { /* ignore */ }

        document.addEventListener("pointermove", this.boundDrag);
        document.addEventListener("pointerup", this.boundStopDrag);
        document.addEventListener("pointercancel", this.boundStopDrag);
        document.body.style.userSelect = "none";
    }

    _computeConstrainedPos(clientX, clientY) {
        const b = this.dragBounds;
        const rawX = this.startElementX + (clientX - this.startX);
        const rawY = this.startElementY + (clientY - this.startY);
        if (!b) return { x: rawX, y: rawY };
        return {
            x: Math.max(b.minX, Math.min(rawX, b.maxX)),
            y: Math.max(b.minY, Math.min(rawY, b.maxY)),
        };
    }

    drag(e) {
        if (!this.isDragging || !e.isPrimary) return;
        e.preventDefault();

        this.pendingX = e.clientX;
        this.pendingY = e.clientY;

        if (!this.hasMoved) {
            if (Math.abs(this.pendingX - this.startX) < 3 && Math.abs(this.pendingY - this.startY) < 3) return;
            this.hasMoved = true;
            // Lock left/top once when drag actually begins, then translate on
            // the GPU compositor via transform: translate3d() until release.
            this.positionManager.applyPosition(this.element, this.startElementX, this.startElementY);
            this.applyDragStyles();
        }

        if (!this.ticking) {
            this.ticking = true;
            requestAnimationFrame(() => {
                this.ticking = false;
                if (!this.isDragging) return;
                const pos = this._computeConstrainedPos(this.pendingX, this.pendingY);
                const tx = pos.x - this.startElementX;
                const ty = pos.y - this.startElementY;
                this.element.style.setProperty("transform", `translate3d(${tx}px, ${ty}px, 0)`, "important");
            });
        }
    }

    stopDrag(e) {
        if (!this.isDragging) return;
        this.isDragging = false;
        this.ticking = false;

        try {
            if (this.dragHeader && this.dragPointerId !== null && this.dragHeader.hasPointerCapture && this.dragHeader.hasPointerCapture(this.dragPointerId)) {
                this.dragHeader.releasePointerCapture(this.dragPointerId);
            }
        } catch (err) { /* ignore */ }
        this.dragPointerId = null;

        if (this.hasMoved) {
            const finalClientX = (e && Number.isFinite(e.clientX)) ? e.clientX : this.pendingX;
            const finalClientY = (e && Number.isFinite(e.clientY)) ? e.clientY : this.pendingY;
            const pos = this._computeConstrainedPos(finalClientX, finalClientY);
            this.positionManager.applyPosition(this.element, pos.x, pos.y);
            this.positionManager.savePosition(pos.x, pos.y);
            this.removeDragStyles();
        } else if (this.isClickOnToggle) {
            this.toggleCollapse(true);
        }

        this.dragBounds = null;
        document.removeEventListener("pointermove", this.boundDrag);
        document.removeEventListener("pointerup", this.boundStopDrag);
        document.removeEventListener("pointercancel", this.boundStopDrag);
        document.body.style.userSelect = "";
    }

    toggleCollapse(isExpanding) {
        if (this._isToggling) return;

        // v2.0.0: collapse is a floating-panel affordance — while docked the
        // panel is a full-height column whose geometry is owned by the dock
        // state, so the collapse/expand animation would fight the docked CSS.
        // The dock button unpins first; toggle-toc here is intentionally inert.
        if (this.element.classList.contains("toc-docked-right") || this.element.classList.contains("toc-docked-left")) {
            return;
        }

        const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const rect = this.element.getBoundingClientRect();
        const currentX = rect.left;
        const currentY = rect.top;
        const collapsedSize = 44;

        const toggleBtn = this.element.querySelector('#' + window.TOC.CONSTANTS.IDS.TOC_TOGGLE_BTN);

        if (!isExpanding) {
            const expandedWidth = rect.width;
            const expandedHeight = rect.height;
            this.element.dataset.expandedWidth = expandedWidth;
            this.element.dataset.expandedHeight = expandedHeight;

            const newX = currentX + expandedWidth - collapsedSize;
            if (toggleBtn) {
                toggleBtn.title = "Expand Table of Contents (Ctrl+Shift+F)";
            }

            if (reduceMotion) {
                this.element.classList.add(window.TOC.CONSTANTS.CLASSES.COLLAPSED);
                this.element.style.removeProperty("width");
                this.element.style.removeProperty("height");
                this.element.style.removeProperty("max-height");
                this.positionManager.applyPosition(this.element, newX, currentY);
                this.positionManager.savePosition(newX, currentY);
                this.positionManager.saveCollapsedState(true);
                return;
            }

            this._isToggling = true;
            this.element.classList.add("toc-collapsing");

            setTimeout(() => {
                this.element.classList.remove("toc-collapsing");
                this.element.classList.add(window.TOC.CONSTANTS.CLASSES.COLLAPSED);
                this.element.style.removeProperty("width");
                this.element.style.removeProperty("height");
                this.element.style.removeProperty("max-height");
                this.positionManager.applyPosition(this.element, newX, currentY);
                this.positionManager.savePosition(newX, currentY);
                this.positionManager.saveCollapsedState(true);

                this.element.classList.add("toc-pill-entering");
                setTimeout(() => {
                    this.element.classList.remove("toc-pill-entering");
                    this._isToggling = false;
                }, 160);
            }, 180);
        } else {
            const savedSize = this.positionManager.getSavedSize();
            const expandedWidth = savedSize
                ? savedSize.width
                : (parseFloat(this.element.dataset.expandedWidth) || 300);
            const expandedHeight = savedSize
                ? savedSize.height
                : (parseFloat(this.element.dataset.expandedHeight) || 400);

            const newX = currentX - (expandedWidth - collapsedSize);
            this.element.classList.remove(window.TOC.CONSTANTS.CLASSES.COLLAPSED);
            if (toggleBtn) {
                toggleBtn.title = "Collapse Table of Contents (Ctrl+Shift+F)";
            }

            if (savedSize) {
                this.positionManager.applySize(this.element, expandedWidth, expandedHeight);
                const list = this.element.querySelector("ul");
                if (list) list.style.maxHeight = "none";
            } else {
                this.element.style.removeProperty("width");
                this.element.style.removeProperty("height");
            }

            const constrained = this.positionManager.constrainToViewport(
                newX, currentY, expandedWidth, expandedHeight
            );
            this.positionManager.applyPosition(this.element, constrained.x, constrained.y);
            this.positionManager.savePosition(constrained.x, constrained.y);
            this.positionManager.saveCollapsedState(false);

            if (window.TOC && window.TOC.uiInstance) {
                window.TOC.uiInstance.clearUnseen();
            }

            if (reduceMotion) return;

            this._isToggling = true;
            this.element.classList.add("toc-expanding");
            setTimeout(() => {
                this.element.classList.remove("toc-expanding");
                this._isToggling = false;
            }, 220);
        }
    }

    applyDragStyles() {
        this.element.style.opacity = "0.8";
        this.element.style.transition = "none";
        this.element.style.zIndex = "10001";
        this.element.style.willChange = "transform";
        // v2.0.0 drag-perf: backdrop-filter must re-sample the moving
        // background EVERY drag frame (GPU cost scales with the panel area).
        // Drop it while dragging, restore on release.
        this.element.style.backdropFilter = "none";
        this.element.style.webkitBackdropFilter = "none";
        this.element.style.boxShadow = "none";
    }

    removeDragStyles() {
        this.element.style.opacity = "";
        this.element.style.transition = "";
        this.element.style.zIndex = "";
        this.element.style.willChange = "";
        this.element.style.backdropFilter = "";
        this.element.style.webkitBackdropFilter = "";
        this.element.style.boxShadow = "";
    }
};

// =============================================================================
// ResizeManager - Handles drag-to-resize functionality (Pointer Events)
// =============================================================================

window.TOC.ResizeManager = class ResizeManager {
    constructor(element, positionManager) {
        this.element = element;
        this.positionManager = positionManager;
        this.isResizing = false;
        this.isLeftResize = false;
        this.ticking = false;
        this.lastTapTime = 0;
        this.startX = 0;
        this.startY = 0;
        this.startWidth = 0;
        this.startHeight = 0;
        this.startLeft = 0;
        this.pendingX = 0;
        this.pendingY = 0;

        this.boundResize = this.resize.bind(this);
        this.boundStopResize = this.stopResize.bind(this);

        this.init();
    }

    init() {
        const handles = this.element.querySelectorAll(`.${window.TOC.CONSTANTS.CLASSES.TOC_RESIZE_HANDLE}`);
        handles.forEach(handle => {
            handle.style.touchAction = "none";
            handle.addEventListener("pointerdown", this.startResize.bind(this));
        });
    }

    startResize(e) {
        if (!e.isPrimary) return;

        // v2.0.0: resizing is disabled while the panel is docked (its
        // geometry is owned by the dock state).
        if (this.element.classList.contains("toc-docked-right") || this.element.classList.contains("toc-docked-left")) {
            return;
        }

        // Double-tap/click reset check
        const now = Date.now();
        if (now - this.lastTapTime < 300) {
            this.resetToDefault();
            this.lastTapTime = 0;
            return;
        }
        this.lastTapTime = now;

        e.preventDefault();
        e.stopPropagation();

        this.isLeftResize = e.target.classList.contains("bottom-left");
        this.isResizing = true;
        this.startX = e.clientX;
        this.startY = e.clientY;
        this.startWidth = this.element.offsetWidth;
        this.startHeight = this.element.offsetHeight;
        this.startLeft = parseFloat(this.element.style.left) || this.element.getBoundingClientRect().left;

        this.applyResizeStyles(e.target);

        document.addEventListener("pointermove", this.boundResize);
        document.addEventListener("pointerup", this.boundStopResize);
        document.addEventListener("pointercancel", this.boundStopResize);
        document.body.style.userSelect = "none";
    }

    resize(e) {
        if (!this.isResizing || !e.isPrimary) return;
        e.preventDefault();

        this.pendingX = e.clientX;
        this.pendingY = e.clientY;

        if (!this.ticking) {
            requestAnimationFrame(() => {
                this.ticking = false;
                if (!this.isResizing) return;
                this.applyResize();
            });
            this.ticking = true;
        }
    }

    applyResize() {
        const deltaX = this.pendingX - this.startX;
        const deltaY = this.pendingY - this.startY;
        const max = this.getEffectiveMax();
        const C = window.TOC.CONSTANTS.CONSTRAINTS;

        let newWidth, newHeight, newLeft;

        if (this.isLeftResize) {
            // Left resize: dragging left (negative deltaX) increases width
            newWidth = Math.max(C.MIN_WIDTH, Math.min(this.startWidth - deltaX, max.width));
            const widthDiff = newWidth - this.startWidth;
            newLeft = this.startLeft - widthDiff;
            newHeight = Math.max(C.MIN_HEIGHT, Math.min(this.startHeight + deltaY, max.height));
        } else {
            // Right resize: dragging right (positive deltaX) increases width
            newWidth = Math.max(C.MIN_WIDTH, Math.min(this.startWidth + deltaX, max.width));
            newHeight = Math.max(C.MIN_HEIGHT, Math.min(this.startHeight + deltaY, max.height));
        }

        this.positionManager.applySize(this.element, newWidth, newHeight);

        if (this.isLeftResize && newLeft !== undefined) {
            this.element.style.left = `${newLeft}px`;
        }

        const list = this.element.querySelector("ul");
        if (list) list.style.maxHeight = "none";
    }

    getEffectiveMax() {
        const rect = this.element.getBoundingClientRect();
        const padding = window.TOC.CONSTANTS.CONSTRAINTS.PADDING;
        const C = window.TOC.CONSTANTS.CONSTRAINTS;

        // When resizing from the left, space to the left is bounded by rect.right - padding
        const maxWidth = this.isLeftResize
            ? Math.min(C.MAX_WIDTH, (rect.right - padding))
            : Math.min(C.MAX_WIDTH, (window.innerWidth - rect.left - padding));

        return {
            width: maxWidth,
            height: Math.min(
                window.innerHeight * C.MAX_HEIGHT_VH,
                window.innerHeight - rect.top - padding
            )
        };
    }

    stopResize(e) {
        if (!this.isResizing) return;
        this.isResizing = false;

        const width = this.element.offsetWidth;
        const height = this.element.offsetHeight;
        this.positionManager.saveSize(width, height);

        if (this.isLeftResize) {
            const rect = this.element.getBoundingClientRect();
            this.positionManager.savePosition(rect.left, rect.top);
        }

        this.removeResizeStyles();
        document.removeEventListener("pointermove", this.boundResize);
        document.removeEventListener("pointerup", this.boundStopResize);
        document.removeEventListener("pointercancel", this.boundStopResize);
        document.body.style.userSelect = "";
    }

    resetToDefault() {
        this.positionManager.clearSavedSize();
        this.positionManager.clearSize(this.element);

        const rect = this.element.getBoundingClientRect();
        const constrained = this.positionManager.constrainToViewport(
            rect.left, rect.top, this.element.offsetWidth, this.element.offsetHeight
        );
        this.positionManager.applyPosition(this.element, constrained.x, constrained.y);
        this.positionManager.savePosition(constrained.x, constrained.y);
    }

    applyResizeStyles(activeHandle) {
        this.element.style.transition = "none";
        this.element.style.zIndex = "10001";
        this.element.style.backdropFilter = "none";
        this.element.style.webkitBackdropFilter = "none";
        this.element.style.boxShadow = "none";
        if (activeHandle) activeHandle.classList.add("resizing");
    }

    removeResizeStyles() {
        this.element.style.transition = "";
        this.element.style.zIndex = "";
        this.element.style.backdropFilter = "";
        this.element.style.webkitBackdropFilter = "";
        this.element.style.boxShadow = "";
        const handles = this.element.querySelectorAll(`.${window.TOC.CONSTANTS.CLASSES.TOC_RESIZE_HANDLE}`);
        handles.forEach(h => h.classList.remove("resizing"));
    }
};

// =============================================================================
// SearchManager - Handles search functionality
// =============================================================================

window.TOC.SearchManager = class SearchManager {
    constructor(searchInput, searchClear) {
        this.searchInput = searchInput;
        this.searchClear = searchClear;
        this.allListItems = [];

        this.init();
    }

    init() {
        this.searchInput.addEventListener("input", this.handleSearchInput.bind(this));
        this.searchClear.addEventListener("click", this.clearSearch.bind(this));
        this.searchInput.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                if (this.searchInput.value) {
                    this.clearSearch();
                } else {
                    this.searchInput.blur();
                }
            }
        });
    }

    setListItems(items) {
        this.allListItems = Array.from(items);
    }

    addListItems(items) {
        this.allListItems.push(...items);
    }

    handleSearchInput() {
        this.updateSearchResults();
        this.updateClearButtonVisibility();
    }

    updateSearchResults() {
        const searchTerm = this.searchInput.value.toLowerCase().trim();
        let matchCount = 0;

        this.allListItems.forEach((item) => {
            const text = item.querySelector("a").textContent.toLowerCase();
            const answer = (item.getAttribute("data-answer") || "").toLowerCase();
            const shouldShow = searchTerm === "" || text.includes(searchTerm) || answer.includes(searchTerm);
            item.style.display = shouldShow ? "" : "none";
            if (shouldShow) matchCount++;
        });

        // Dynamic footer count & empty search state
        const tocContainer = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
        if (tocContainer) {
            const countEl = tocContainer.querySelector(".toc-count");
            const tocList = tocContainer.querySelector("ul");
            let emptyEl = tocList ? tocList.querySelector(".toc-empty-search") : null;

            if (searchTerm !== "") {
                if (countEl) {
                    countEl.textContent = `${matchCount} of ${this.allListItems.length} queries`;
                }
                if (matchCount === 0) {
                    if (!emptyEl && tocList) {
                        emptyEl = document.createElement("li");
                        emptyEl.className = "toc-empty-search";
                        emptyEl.textContent = "No matching queries";
                        tocList.appendChild(emptyEl);
                    }
                } else if (emptyEl) {
                    emptyEl.remove();
                }
            } else {
                if (countEl) {
                    countEl.textContent = `${this.allListItems.length} queries`;
                }
                if (emptyEl) {
                    emptyEl.remove();
                }
            }
        }
    }

    updateClearButtonVisibility() {
        this.searchClear.style.display = this.searchInput.value ? "flex" : "none";
    }

    clearSearch() {
        this.searchInput.value = "";
        this.updateSearchResults();
        this.updateClearButtonVisibility();
        this.searchInput.focus();
    }

    reset() {
        this.allListItems = [];
    }
};

// =============================================================================
// UI - Main TOC UI class
// =============================================================================

window.TOC.UI = class UI {
    constructor(siteConfig) {
        this.config = siteConfig;
        this.positionManager = new window.TOC.PositionManager(siteConfig.storageKey);
        this.themeManager = new window.TOC.ThemeManager();
        this.searchManager = null;
        this.dragManager = null;
        this.createTimer = null; // Debounce timer
        this.lastCreateTime = 0; // Prevent rapid creates
        this.isNavigating = false;
        this._navTimer = null;
        this._navSessionId = 0;
        this._started = false;

        window.TOC.uiInstance = this;

        // Construction registers listeners only — scanners start in start().
        this.init();
    }

    init() {
        try {
            const stray = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
            if (stray && stray.parentNode) stray.parentNode.removeChild(stray);
        } catch (e) { /* ignore */ }
        this.setupEventListeners();
    }

    /**
     * Async startup sequence (race-safe):
     * 1. setupMonitor() -> Virtual.init() hydrates cache before C1/C6.
     * 2. Await its promise so cached render lands before background scans.
     * 3. The Virtual.init update callback performs the first render.
     * 4. A short safety fallback covers cache-miss + slow DOM mount.
     */
    async start() {
        if (this._started) return;
        this._started = true;
        try {
            const maybePromise = this.config.setupMonitor(() => this.createTOC());
            if (maybePromise && typeof maybePromise.then === 'function') {
                await maybePromise;
            }
        } catch (e) {
            console.debug('[TOC UI] start failed', e);
        }
        // Safety fallback (perceived-instant primary comes from cache callback):
        // if the store populated but no TOC exists (slow SPA mount), render once.
        // Uses the platform's pageLoad delay so non-ChatGPT timing matches legacy.
        setTimeout(() => {
            try {
                if (document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER)) return;
                const sm = window.TOC && window.TOC.StoreManager;
                if (!sm) return;
                const store = sm.getStore();
                if (store && store.size() > 0) {
                    console.log('[TOC UI] Safety fallback render');
                    this.createTOC();
                }
            } catch (e) { /* ignore */ }
        }, this.config.delays.pageLoad);
    }

    setupEventListeners() {
        window.addEventListener("load", () => this.ensureTOC());
        window.addEventListener("pageshow", () => this.ensureTOC());
        window.addEventListener("resize", () => this.handleWindowResize());

        document.addEventListener("click", (e) => this.handleDocumentClick(e), true);
        document.addEventListener("keydown", (e) => this.handleKeyDown(e), true);

        // Listen for messages from background script (Native Commands API)
        const api = (typeof chrome !== 'undefined' && chrome.runtime) ? chrome : (typeof browser !== 'undefined' && browser.runtime) ? browser : null;
        if (api) {
            api.runtime.onMessage.addListener((request) => {
                if (request.action === "toggle-toc") {
                    this.toggleTOC();
                } else if (request.action === "reset-toc-layout") {
                    this.resetLayout();
                }
            });
        }

        // Listen for theme/settings changes from popup. Provide instant visual feedback via accent pulse.
        this.themeManager.onSettingsChanged(() => {
            this.themeManager.loadSettings().then(() => {
                this.createTOC(true);
                const existingTOC = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
                if (existingTOC) {
                    this.pulseContainer(existingTOC);
                    this.applyDockState(existingTOC); // v2.0.0: dock side may have changed in the popup
                }
            });
        });
    }

    /**
     * Signals that items were added to the list:
     * - row entrance: newly appended rows animate in (handled in caller)
     * - collapsed pill: lights up an unread indicator dot while minimized
     * - live region: announces new content for screen readers
     */
    signalAddedItems(toc, count) {
        this.addUnseen(toc);
        this.announce(`${count} new item${count === 1 ? "" : "s"} added to the table of contents`);
        // Collapsed: the dot is the only visible indicator, so draw the eye to the pill.
        if (toc.classList.contains(window.TOC.CONSTANTS.CLASSES.COLLAPSED)) {
            this.pulseContainer(toc);
        }
    }

    /**
     * Activates the unread notification dot on the collapsed pill.
     * Only meaningful while collapsed: when expanded the user is looking
     * straight at the list, so nothing is unseen.
     */
    addUnseen(toc) {
        const CONSTANTS = window.TOC.CONSTANTS;
        if (!toc.classList.contains(CONSTANTS.CLASSES.COLLAPSED)) {
            this.clearUnseen();
            return;
        }
        toc.classList.add(CONSTANTS.CLASSES.UNSEEN);
    }

    clearUnseen() {
        const CONSTANTS = window.TOC.CONSTANTS;
        const toc = document.getElementById(CONSTANTS.IDS.TOC_CONTAINER);
        if (!toc) return;
        toc.classList.remove(CONSTANTS.CLASSES.UNSEEN);
    }

    /** Accent ring pulse — "look over here". */
    pulseContainer(toc) {
        if (!toc) return;
        const CONSTANTS = window.TOC.CONSTANTS;

        // Cancel any pending cleanup timer from previous pulses
        if (this._settingUpdateTimer) {
            clearTimeout(this._settingUpdateTimer);
            this._settingUpdateTimer = null;
        }

        // Reliably restart the CSS keyframe animation on EVERY change (including
        // rapid successive changes without waiting):
        // 1. Remove the animation class
        toc.classList.remove(CONSTANTS.CLASSES.SETTING_UPDATED);
        // 2. Force reflow so browser engine commits the removal before re-adding
        void toc.offsetWidth;
        // 3. Re-add class immediately so keyframe animation plays freshly from 0%
        toc.classList.add(CONSTANTS.CLASSES.SETTING_UPDATED);

        // Remove class after the 800ms animation finishes
        this._settingUpdateTimer = setTimeout(() => {
            try {
                toc.classList.remove(CONSTANTS.CLASSES.SETTING_UPDATED);
            } catch (e) { /* ignore */ }
            this._settingUpdateTimer = null;
        }, CONSTANTS.REFRESH.HOLD_MS);
    }

    /** Screen-reader announcement through the aria-live region. */
    announce(message) {
        try {
            const live = document.querySelector(
                `#${window.TOC.CONSTANTS.IDS.TOC_CONTAINER} .toc-sr-only`
            );
            if (live) live.textContent = message;
        } catch (e) { /* ignore */ }
    }

    resetLayout() {
        const tocContainer = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
        if (!tocContainer) return;

        // 1. Clear saved values in PositionManager
        localStorage.removeItem(this.positionManager.storageKey);
        localStorage.removeItem(this.positionManager.sizeKey);
        localStorage.removeItem(this.positionManager.collapsedKey);

        // 2. Clear size and position in CSS / inline styles
        this.positionManager.clearSize(tocContainer);
        tocContainer.classList.remove(window.TOC.CONSTANTS.CLASSES.COLLAPSED);
        tocContainer.classList.remove("compact-mode"); // legacy class — retired in v2.0.0, harmless
        tocContainer.classList.remove("toc-sticky-enabled", "toc-docked-right", "toc-docked-left"); // v2.0.0: reset dock
        this.themeManager.settings.stickyEnabled = false;
        this.themeManager.settings.preferredDockSide = "right";
        this.themeManager.settings.dockedSide = "";
        this.themeManager.settings.showAnswers = false;
        const api = (typeof chrome !== 'undefined' && chrome.storage) ? chrome : (typeof browser !== 'undefined' && browser.storage) ? browser : null;
        if (api && api.storage && api.storage.local) {
            api.storage.local.set({ stickyEnabled: false, preferredDockSide: "right", dockedSide: "", showAnswers: false });
        }

        // 3. Re-calculate defaults
        const width = 300;
        const height = 400;
        const x = window.innerWidth - width - 40;
        const y = 60;

        // 4. Temporarily disable transitions, apply position, and then restore
        tocContainer.style.setProperty("transition", "none", "important");
        this.positionManager.applyPosition(tocContainer, x, y);

        const list = tocContainer.querySelector("ul");
        if (list) list.style.removeProperty("max-height");

        requestAnimationFrame(() => {
            tocContainer.style.removeProperty("transition");
        });

        this.clearUnseen();
        this.showToast("TOC size & position reset to default");
    }

    toggleTOC() {
        const tocContainer = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
        if (!tocContainer) {
            this.createTOC();
            return;
        }

        const isCollapsed = tocContainer.classList.contains(window.TOC.CONSTANTS.CLASSES.COLLAPSED);

        // v2.0.0: collapse/expand is inert while docked (see toggleCollapse).
        if (tocContainer.classList.contains("toc-docked-right") || tocContainer.classList.contains("toc-docked-left")) {
            this.showToast("Unpin panel to collapse");
            return;
        }

        if (this.dragManager && this.dragManager.element === tocContainer) {
            this.dragManager.toggleCollapse(isCollapsed);
        } else if (isCollapsed) {
            // Expand
            tocContainer.classList.remove(window.TOC.CONSTANTS.CLASSES.COLLAPSED);
            const toggleBtn = tocContainer.querySelector('#' + window.TOC.CONSTANTS.IDS.TOC_TOGGLE_BTN);
            if (toggleBtn) toggleBtn.title = "Collapse Table of Contents (Ctrl+Shift+F)";
            this.positionManager.saveCollapsedState(false);
            this.clearUnseen();
        } else {
            // Collapse
            tocContainer.classList.add(window.TOC.CONSTANTS.CLASSES.COLLAPSED);
            const toggleBtn = tocContainer.querySelector('#' + window.TOC.CONSTANTS.IDS.TOC_TOGGLE_BTN);
            if (toggleBtn) toggleBtn.title = "Expand Table of Contents (Ctrl+Shift+F)";
            this.positionManager.saveCollapsedState(true);
        }

        this.showToast(isCollapsed ? "TOC expanded" : "TOC collapsed");
    }

    // -----------------------------------------------------------------
    // Docked ("sticky") panel — v2.0.0. Pins the panel to a viewport
    // edge as a full-height column (overlay-only: the host page's layout
    // is never pushed). Free drag & resize are disabled while docked;
    // undocking restores the previously saved floating position.
    //
    // GEOMETRY WAR NOTE: applyPosition/applySize write inline styles with
    // "important", and inline-important BEATS stylesheet-important — the
    // docked CSS classes alone can never win. So the dock state applies
    // its own inline-important geometry, and undocking strips it before
    // re-applying the saved floating position/size.
    // -----------------------------------------------------------------
    isDocked() {
        if (!this.themeManager.settings.stickyEnabled) return false;
        const side = this.themeManager.settings.dockedSide;
        return side === "right" || side === "left";
    }

    applyDockGeometry(el, side) {
        // Inline-"important" beats the saved inline float styles — the only
        // reliable way to own the geometry (see the war note above).
        const set = (prop, value) => el.style.setProperty(prop, value, "important");
        set("position", "fixed");
        set("top", "0");
        set("bottom", "0");
        set("height", "100vh");
        set("height", "100dvh");
        set("max-height", "none");
        set("width", "min(340px, 90vw)");
        if (side === "right") {
            set("right", "0");
            set("left", "auto");
        } else {
            set("left", "0");
            set("right", "auto");
        }
    }

    clearDockGeometry(el) {
        // Remove every dock-owned inline property so the saved floating
        // position/size (plain inline-important from applyPosition/applySize)
        // can take over again.
        ["top", "bottom", "height", "max-height", "width", "left", "right", "position"].forEach((prop) => {
            el.style.removeProperty(prop);
        });
    }

    restoreFloatingPosition(el) {
        // Re-apply the saved floating position AND size (constrained to
        // today's viewport — the saved ones may predate a window resize).
        const saved = this.positionManager.getSavedPosition();
        const size = this.positionManager.getSavedSize() || { width: 300, height: 400 };
        if (saved) {
            const p = this.positionManager.constrainToViewport(saved.x, saved.y, size.width, size.height);
            this.positionManager.applyPosition(el, p.x, p.y);
        } else {
            this.positionManager.applyPosition(el, window.innerWidth - size.width - 40, 60);
        }
        this.positionManager.applySize(el, size.width, size.height);
    }

    applyDockState(tocContainer) {
        const el = tocContainer || document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
        if (!el) return;
        const stickyEnabled = !!this.themeManager.settings.stickyEnabled;
        el.classList.toggle("toc-sticky-enabled", stickyEnabled);

        const rawSide = this.themeManager.settings.dockedSide;
        const side = (stickyEnabled && (rawSide === "right" || rawSide === "left")) ? rawSide : "";
        const prefSide = this.themeManager.settings.preferredDockSide === "left" ? "left" : "right";
        const wasDocked = el.classList.contains("toc-docked-right") || el.classList.contains("toc-docked-left");
        el.classList.remove("toc-docked-right", "toc-docked-left");
        const dockBtn = el.querySelector("#toc-dock-btn");
        const toggleBtn = el.querySelector('#' + window.TOC.CONSTANTS.IDS.TOC_TOGGLE_BTN);

        if (side === "right" || side === "left") {
            // Never stay .collapsed while docked — collapsed CSS hides all
            // content and would render a blank 340px column.
            if (el.classList.contains(window.TOC.CONSTANTS.CLASSES.COLLAPSED)) {
                el.classList.remove(window.TOC.CONSTANTS.CLASSES.COLLAPSED);
                this.positionManager.saveCollapsedState(false);
                this.clearUnseen();
            }
            el.classList.add(side === "right" ? "toc-docked-right" : "toc-docked-left");
            this.applyDockGeometry(el, side);
            if (dockBtn) {
                dockBtn.classList.add("docked");
                dockBtn.title = `Unpin panel (docked ${side})`;
            }
            if (toggleBtn) toggleBtn.title = "Panel pinned — unpin to collapse";
        } else {
            // Floating. Strip the dock-owned inline geometry ONLY on an
            // actual docked→floating transition (e.g. the popup switched
            // Sticky Mode OFF while pinned). Clearing unconditionally would
            // wipe the LIVE floating position on unrelated theme changes.
            if (wasDocked) {
                this.clearDockGeometry(el);
                this.restoreFloatingPosition(el);
            }
            if (dockBtn) {
                dockBtn.classList.remove("docked");
                dockBtn.title = `Pin panel to ${prefSide} edge`;
            }
            if (toggleBtn) {
                const isCollapsed = el.classList.contains(window.TOC.CONSTANTS.CLASSES.COLLAPSED);
                toggleBtn.title = isCollapsed
                    ? "Expand Table of Contents (Ctrl+Shift+F)"
                    : "Collapse Table of Contents (Ctrl+Shift+F)";
            }
        }
    }

    toggleDock(tocContainer) {
        const el = tocContainer || document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
        if (this.isDocked()) {
            // Undock: strip the dock-owned inline geometry and restore the
            // saved floating position AND size. Keep stickyEnabled true so
            // #toc-dock-btn stays visible in the header for 1-click re-pin.
            if (el) {
                this.clearDockGeometry(el);
                this.restoreFloatingPosition(el);
            }
            this.themeManager.saveSetting("dockedSide", "");
            this.showToast("Panel unpinned");
        } else {
            const side = this.themeManager.settings.preferredDockSide === "left" ? "left" : "right";
            this.themeManager.saveSetting("dockedSide", side);
            this.showToast(`Panel pinned to ${side} edge`);
        }
        this.applyDockState(el);
    }

    ensureTOC() {
        // Safety-net render only: never the primary first render.
        setTimeout(() => {
            try {
                if (document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER)) return;
                const sm = window.TOC && window.TOC.StoreManager;
                if (!sm) return;
                // Don't force-render an empty store on new/empty chats
                const store = sm.getStore();
                if (store && store.size() > 0) {
                    console.log(`[TOC] Safety-net create for ${this.config.name}`);
                    this.createTOC();
                }
            } catch (e) { /* ignore */ }
        }, this.config.delays.pageLoad);
    }

    delayedCreateTOC() {
        // Legacy alias preserved for backward compat — now a guarded safety net.
        this.ensureTOC();
    }

    // Debounced version - prevents multiple rapid calls
    debouncedCreateTOC() {
        // Clear any pending timer
        if (this.createTimer) {
            clearTimeout(this.createTimer);
        }

        // Debounce: wait 300ms before creating
        this.createTimer = setTimeout(() => {
            this.createTOC();
        }, 300);
    }

    createTOC(force = false) {
        // Suppress rebuild during active user navigation
        if (this.isNavigating && !force) {
            console.log("[TOC] Skipping - user is navigating");
            return;
        }

        // Throttle: prevent rapid successive creates
        const now = Date.now();
        if (!force && now - this.lastCreateTime < 300) {
            console.log("[TOC] Skipping - too soon since last create");
            return;
        }
        this.lastCreateTime = now;

        // Session guard: a render started for Chat A must never replace Chat B's
        // TOC if navigation happens during the async settings load below.
        let renderUrl = null;
        let renderConv = null;
        try {
            renderUrl = location.href;
            renderConv = (window.TOC && window.TOC.ConversationIdentity && typeof window.TOC.ConversationIdentity.getCurrentId === 'function')
                ? window.TOC.ConversationIdentity.getCurrentId()
                : null;
        } catch (e) { /* ignore */ }

        const questions = this.config.getQueries();
        if (questions.length === 0) {
            console.log("[TOC] No questions found, not creating TOC");
            return;
        }

        const existingTOC = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);

        // FAST PATH: If TOC already exists, update list in-place (ZERO FLICKER)
        if (existingTOC) {
            const tocList = existingTOC.querySelector("ul");
            const countEl = existingTOC.querySelector(".toc-count");
            if (tocList) {
                const showAnswers = !!(this.themeManager && this.themeManager.settings && this.themeManager.settings.showAnswers);
                const showAnswersChanged = this._lastShowAnswers !== undefined && this._lastShowAnswers !== showAnswers;
                this._lastShowAnswers = showAnswers;

                const currentLis = Array.from(tocList.children);
                const currentLinks = currentLis.map((li) => li.querySelector(".toc-question-row a"));

                // Check if rendered questions are identical to avoid unnecessary DOM work
                const isSame = !showAnswersChanged &&
                    currentLinks.length === questions.length &&
                    currentLinks.every((a, i) => {
                        if (!a) return false;
                        const q = questions[i];
                        const qText = typeof q === "string" ? q : q.text;
                        const storeId = q._storeId || q.id || (q.promptBarIndex !== undefined && q.promptBarIndex !== null ? `c1-${q.promptBarIndex}` : `toc-question-${i}`);
                        return a.title === qText && (!storeId || a.getAttribute("data-store-id") === storeId);
                    });

                if (isSame && !force) {
                    return;
                }

                // If identical but force is true (e.g. theme/settings change), just sync styles and return
                if (isSame && force) {
                    try {
                        this.themeManager.applyTheme(existingTOC, this.config.platformKey);
                    } catch (e) { /* ignore */ }
                    return;
                }

                // Check if we can patch existing items in-place and append new ones,
                // or if we must do a full rebuild (chat switch, items deleted, or showAnswers toggled).
                let canPatchIncrementally = !showAnswersChanged && currentLis.length <= questions.length;
                if (canPatchIncrementally) {
                    for (let i = 0; i < currentLis.length; i++) {
                        const link = currentLinks[i];
                        if (!link) { canPatchIncrementally = false; break; }
                        const q = questions[i];
                        const storeId = q._storeId || q.id || (q.promptBarIndex !== undefined && q.promptBarIndex !== null ? `c1-${q.promptBarIndex}` : `toc-question-${i}`);
                        const currentStoreId = link.getAttribute("data-store-id");
                        if (storeId && currentStoreId && storeId !== currentStoreId) {
                            canPatchIncrementally = false;
                            break;
                        }
                    }
                }

                let addedCount = 0;

                if (canPatchIncrementally) {
                    // In-place patch existing items
                    for (let i = 0; i < currentLis.length; i++) {
                        const li = currentLis[i];
                        const link = currentLinks[i];
                        const q = questions[i];
                        const qText = typeof q === "string" ? q : q.text;
                        const storeId = q._storeId || q.id || (q.promptBarIndex !== undefined && q.promptBarIndex !== null ? `c1-${q.promptBarIndex}` : `toc-question-${i}`);

                        if (link.title !== qText) {
                            link.title = qText;
                        }
                        const qSpan = link.querySelector(".toc-question-text");
                        if (qSpan && qSpan.textContent !== qText) {
                            qSpan.textContent = qText;
                        }
                        const copyBtn = li.querySelector(".toc-copy-btn");
                        if (copyBtn && copyBtn.getAttribute("data-text") !== qText) {
                            copyBtn.setAttribute("data-text", qText);
                        }
                        if (storeId && link.getAttribute("data-store-id") !== storeId) {
                            link.setAttribute("data-store-id", storeId);
                        }

                        const answerText = (typeof q !== "string" && q.answer) ? q.answer : "";
                        if (answerText) {
                            li.setAttribute("data-answer", answerText);
                            if (showAnswers) {
                                const existingAnswerRow = li.querySelector(".toc-answer-row");
                                if (existingAnswerRow) {
                                    const answerSpan = existingAnswerRow.querySelector(".toc-answer-text");
                                    if (answerSpan && answerSpan.textContent !== answerText) {
                                        answerSpan.textContent = answerText;
                                        answerSpan.title = answerText.substring(0, 500);
                                    }
                                    const answerCopyBtn = existingAnswerRow.querySelector(".toc-answer-copy");
                                    if (answerCopyBtn && answerCopyBtn.getAttribute("data-text") !== answerText) {
                                        answerCopyBtn.setAttribute("data-text", answerText);
                                    }
                                } else {
                                    const answerRow = this.createAnswerRow(q, i);
                                    if (answerRow) li.appendChild(answerRow);
                                }
                            }
                        }
                    }

                    // Append newly added items
                    addedCount = questions.length - currentLis.length;
                    if (addedCount > 0) {
                        const fragment = document.createDocumentFragment();
                        const newItems = [];
                        for (let i = currentLis.length; i < questions.length; i++) {
                            const li = this.createTOCListItem(questions[i], i, showAnswers);
                            li.classList.add("toc-row-enter");
                            fragment.appendChild(li);
                            newItems.push(li);
                        }
                        tocList.appendChild(fragment);

                        if (this.searchManager) {
                            this.searchManager.addListItems(newItems);
                            this.searchManager.updateSearchResults();
                            this.searchManager.updateClearButtonVisibility();
                        }
                    } else if (this.searchManager && this.searchManager.searchInput.value) {
                        this.searchManager.updateSearchResults();
                    }
                } else {
                    // Full repopulate: Chat switched, item count decreased, or answer visibility changed
                    const savedScrollTop = tocList.scrollTop;
                    tocList.replaceChildren();
                    this.populateTOCList(tocList, questions);
                    tocList.scrollTop = savedScrollTop;

                    if (this.searchManager) {
                        this.searchManager.setListItems(Array.from(tocList.children));
                        this.searchManager.updateSearchResults();
                        this.searchManager.updateClearButtonVisibility();
                    }
                }

                if (countEl) {
                    countEl.textContent = `${questions.length} queries`;
                    countEl.classList.remove('scan-incomplete');
                    countEl.title = '';
                }

                if (addedCount > 0) {
                    this.signalAddedItems(existingTOC, addedCount);
                }

                // Appearance sync: re-apply theme colors/mode
                try {
                    this.themeManager.applyTheme(existingTOC, this.config.platformKey);
                } catch (e) { /* never break list update */ }

                console.log(`[TOC] Updated in-place with ${questions.length} items`);
                return;
            }
        }

        // SLOW PATH: First-time creation (runs only once on initial mount)
        this.themeManager.loadSettings().then(() => {
            // Abort stale renders from a previous conversation (Chat A must not
            // replace Chat B's TOC after an SPA navigation during the await).
            try {
                if (renderUrl !== null && location.href !== renderUrl) return;
                if (window.TOC && window.TOC.ConversationIdentity && typeof window.TOC.ConversationIdentity.getCurrentId === 'function') {
                    if (window.TOC.ConversationIdentity.getCurrentId() !== renderConv) return;
                }
            } catch (e) { /* ignore */ }
            this._lastShowAnswers = !!(this.themeManager && this.themeManager.settings && this.themeManager.settings.showAnswers);
            const tocContainer = this.buildTOCStructure(questions);
            this.themeManager.applyTheme(tocContainer, this.config.platformKey);

            this.setupTOCFunctionality(tocContainer);

            this.applyInitialPosition(tocContainer);
            this.applyDockState(tocContainer); // v2.0.0: re-apply dock on every (re)build

            const currentTOC = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
            if (currentTOC && currentTOC.parentNode) {
                currentTOC.replaceWith(tocContainer);
            } else {
                document.body.appendChild(tocContainer);
            }

            console.log(`[TOC] Created with ${questions.length} items`);
        });
    }

    buildTOCStructure(questions) {
        const CONSTANTS = window.TOC.CONSTANTS;

        const tocContainer = document.createElement("div");
        tocContainer.id = CONSTANTS.IDS.TOC_CONTAINER;
        // Theme is now applied dynamically via ThemeManager

        // Header
        const tocHeader = document.createElement("div");
        tocHeader.className = CONSTANTS.CLASSES.TOC_HEADER;

        const headerContent = document.createElement("div");
        headerContent.className = CONSTANTS.CLASSES.TOC_HEADER_CONTENT;

        const dragHandle = document.createElement("div");
        dragHandle.className = CONSTANTS.CLASSES.TOC_DRAG_HANDLE;
        dragHandle.title = "Drag to move";

        const title = document.createElement("h2");
        title.textContent = "Table of Contents";

        // Header buttons container
        const headerButtons = document.createElement("div");
        headerButtons.className = "toc-header-buttons";

        // Export button
        const exportBtn = document.createElement("button");
        exportBtn.id = "toc-export-btn";
        exportBtn.title = "Export queries";
        exportBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.showExportMenu(tocContainer);
        });

        // Scan button (replaces Refresh universally — handles small + large chats)
        const scanBtn = document.createElement("button");
        scanBtn.id = "toc-scan-btn";
        scanBtn.title = "Scan full chat";
        scanBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.handleScanClick(scanBtn);
        });

        // Dock (pin) button (v2.0.0): pin the panel to a viewport edge as a
        // full-height column; side remembered, floating position restored on
        // unpin.
        const dockBtn = document.createElement("button");
        dockBtn.id = "toc-dock-btn";
        dockBtn.title = "Pin panel to screen edge";
        dockBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.toggleDock(tocContainer);
        });

        const toggleBtn = document.createElement("button");
        toggleBtn.id = CONSTANTS.IDS.TOC_TOGGLE_BTN;
        toggleBtn.title = "Collapse Table of Contents (Ctrl+Shift+F)";

        headerButtons.appendChild(exportBtn);
        headerButtons.appendChild(scanBtn);
        headerButtons.appendChild(dockBtn);
        headerButtons.appendChild(toggleBtn);

        headerContent.appendChild(dragHandle);
        headerContent.appendChild(title);
        tocHeader.appendChild(headerContent);
        tocHeader.appendChild(headerButtons);

        // Search
        const searchContainer = document.createElement("div");
        searchContainer.className = CONSTANTS.CLASSES.TOC_SEARCH_CONTAINER;

        const searchInput = document.createElement("input");
        searchInput.type = "text";
        searchInput.id = CONSTANTS.IDS.SEARCH_INPUT;
        searchInput.placeholder = "Search queries...";

        const searchClear = document.createElement("div");
        searchClear.id = CONSTANTS.IDS.SEARCH_CLEAR;
        searchClear.title = "Clear search";

        searchContainer.appendChild(searchInput);
        searchContainer.appendChild(searchClear);

        // List
        const tocList = document.createElement("ul");

        // --- EVENT DELEGATION: Handle all clicks on links and copy buttons in one place ---
        // ChatGPT: Virtual.Navigator (storeId/bar-based). Other platforms: direct
        // DOM scroll via toc-question-N / toc-answer-N element IDs (no navigator).
        tocList.addEventListener("click", async (e) => {
            const link = e.target.closest("a");
            const qCopy = e.target.closest(".toc-copy-btn");
            const aCopy = e.target.closest(".toc-answer-copy");
            const answerNav = e.target.closest(".toc-answer-content[data-nav-id]");

            if (link) {
                e.preventDefault();
                const activeItem = link.closest("li");
                const storeId = link.getAttribute("data-store-id");
                const fallbackId = link.getAttribute("href").substring(1);
                await this._navigateRow(activeItem, storeId, fallbackId, tocList);
            } else if (answerNav && !e.target.closest(".toc-answer-copy")) {
                e.preventDefault();
                const activeItem = answerNav.closest(".toc-answer-row") || answerNav;
                const fallbackId = answerNav.getAttribute("data-nav-id");
                const storeId = answerNav.getAttribute("data-store-id") || fallbackId;
                await this._navigateRow(activeItem, storeId, fallbackId, tocList);
            } else if (qCopy) {
                e.preventDefault();
                e.stopPropagation();
                const text = qCopy.getAttribute("data-text");
                this.copyToClipboard(text, "Query copied!");
            } else if (aCopy) {
                e.preventDefault();
                e.stopPropagation();
                const text = aCopy.getAttribute("data-text");
                this.copyToClipboard(text, "Answer copied!");
            }
        });

        this.populateTOCList(tocList, questions);

        // Footer with count
        const tocFooter = document.createElement("div");
        tocFooter.className = "toc-footer";
        const tocCount = document.createElement("span");
        tocCount.className = "toc-count";
        tocCount.textContent = `${questions.length} queries`;
        tocFooter.appendChild(tocCount);

        tocContainer.appendChild(tocHeader);
        tocContainer.appendChild(searchContainer);
        tocContainer.appendChild(tocList);
        tocContainer.appendChild(tocFooter);

        // Unread notification dot for the collapsed pill. A direct child (not inside the
        // header, which fades out when collapsed)
        const pillBadge = document.createElement("span");
        pillBadge.className = "toc-pill-badge";
        pillBadge.setAttribute("aria-hidden", "true");
        tocContainer.appendChild(pillBadge);

        // Every visual signal above is aria-hidden, so this is the only channel
        // screen readers get. Must exist in the DOM before it is written to.
        const liveRegion = document.createElement("div");
        liveRegion.className = "toc-sr-only";
        liveRegion.setAttribute("role", "status");
        liveRegion.setAttribute("aria-live", "polite");
        tocContainer.appendChild(liveRegion);

        // Bottom Right Resize Handle
        const resizeRight = document.createElement("div");
        resizeRight.className = `${CONSTANTS.CLASSES.TOC_RESIZE_HANDLE} bottom-right`;
        resizeRight.title = "Drag to resize \u2022 Double-click to reset";
        tocContainer.appendChild(resizeRight);

        // Bottom Left Resize Handle
        const resizeLeft = document.createElement("div");
        resizeLeft.className = `${CONSTANTS.CLASSES.TOC_RESIZE_HANDLE} bottom-left`;
        resizeLeft.title = "Drag to resize \u2022 Double-click to reset";
        tocContainer.appendChild(resizeLeft);

        return tocContainer;
    }

    /** Shared row-click navigator (questions + answers) with live footer progress. */
    async _navigateRow(activeItem, storeId, fallbackId, tocList) {
        if (activeItem && activeItem.classList.contains("toc-navigating")) {
            if (window.TOC && window.TOC.Virtual && window.TOC.Virtual.Navigator && typeof window.TOC.Virtual.Navigator.cancelJump === "function") {
                window.TOC.Virtual.Navigator.cancelJump();
            }
            return;
        }

        this.isNavigating = true;
        if (this._navTimer) clearTimeout(this._navTimer);

        const navSession = ++this._navSessionId;
        if (activeItem) activeItem.classList.add("toc-navigating");

        const savedScroll = tocList ? tocList.scrollTop : 0;
        const restoreListScroll = () => {
            try {
                const cur = document.querySelector(`#${window.TOC.CONSTANTS.IDS.TOC_CONTAINER} ul`);
                if (cur && savedScroll > 0) cur.scrollTop = savedScroll;
            } catch (err) { /* ignore */ }
        };

        const liveCountEl = () => document.querySelector(`#${window.TOC.CONSTANTS.IDS.TOC_CONTAINER} .toc-count`);
        const isScanningNow = () => !!(window.TOC && window.TOC.Virtual && window.TOC.Virtual.C7 && window.TOC.Virtual.C7.isScanning && window.TOC.Virtual.C7.isScanning());
        if (!this._navOriginalCount) {
            const c = liveCountEl();
            this._navOriginalCount = c ? c.textContent : null;
        }
        let wroteProgress = false;
        const onProgress = (info) => {
            if (this._navSessionId !== navSession || isScanningNow()) return;
            if (!info || !info.text) return;
            const c = liveCountEl();
            if (c) {
                c.textContent = info.text;
                wroteProgress = true;
            }
        };

        try {
            // Non-ChatGPT platforms: direct DOM scroll (Virtual.Navigator is ChatGPT-only).
            if (this.config.platformKey !== "chatgpt") {
                const targetElement = fallbackId ? document.getElementById(fallbackId) : null;
                if (targetElement) targetElement.scrollIntoView({ behavior: "smooth", block: "start" });
                restoreListScroll();
                return;
            }

            if (storeId && window.TOC && window.TOC.Virtual) {
                let ok = await window.TOC.Virtual.Navigator.navigateTo(storeId, this.config.platformKey, onProgress);
                if (!ok && fallbackId) {
                    const targetElement = document.getElementById(fallbackId);
                    if (targetElement) {
                        targetElement.scrollIntoView({ behavior: "smooth", block: "start" });
                        ok = true;
                    }
                }
                const abortReason = window.TOC.Virtual.Navigator && window.TOC.Virtual.Navigator.lastAbortReason;
                const wasUserCancel = abortReason === "user-scroll" || abortReason === "user-cancel";
                if (!ok && !wasUserCancel) {
                    this.showToast("Message not in view");
                } else if (abortReason === "user-cancel") {
                    this.showToast("Navigation cancelled");
                }
                restoreListScroll();
            } else if (fallbackId) {
                const targetElement = document.getElementById(fallbackId);
                if (targetElement) targetElement.scrollIntoView({ behavior: "smooth", block: "start" });
                restoreListScroll();
            }
        } finally {
            if (activeItem) activeItem.classList.remove("toc-navigating");
            if (this._navSessionId === navSession) {
                this.isNavigating = false;
                if (wroteProgress && !isScanningNow()) {
                    if (this.searchManager && this.searchManager.searchInput && this.searchManager.searchInput.value) {
                        this.searchManager.updateSearchResults();
                    } else {
                        const c = liveCountEl();
                        if (c && this._navOriginalCount !== null) c.textContent = this._navOriginalCount;
                    }
                }
                this._navOriginalCount = null;
            }
        }
    }

    showExportMenu(container) {
        // Remove existing menu if any
        const existingMenu = container.querySelector(".toc-export-menu");
        if (existingMenu) {
            existingMenu.remove();
            return;
        }

        const questions = this.config.getQueries();

        const menu = document.createElement("div");
        menu.className = "toc-export-menu";

        const options = [
            {
                label: "Copy as Text",
                icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
                action: () => this.exportAsText(questions)
            },
            {
                label: "Copy as Markdown",
                icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>`,
                action: () => this.exportAsMarkdown(questions)
            },
            {
                label: "Download as .txt",
                icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
                action: () => this.downloadAsFile(questions, "txt")
            },
            {
                label: "Download as .md",
                icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="12" x2="12" y2="18"/><polyline points="9 15 12 18 15 15"/></svg>`,
                action: () => this.downloadAsFile(questions, "md")
            },
        ];

        const closeMenu = (e) => {
            if (e.type === "keydown" && e.key === "Escape") {
                menu.remove();
                document.removeEventListener("click", closeMenu);
                document.removeEventListener("keydown", closeMenu);
            } else if (e.type === "click" && !menu.contains(e.target)) {
                menu.remove();
                document.removeEventListener("click", closeMenu);
                document.removeEventListener("keydown", closeMenu);
            }
        };

        const parser = new DOMParser();
        options.forEach(opt => {
            const btn = document.createElement("button");
            btn.className = "toc-export-option";

            try {
                const svgDoc = parser.parseFromString(opt.icon, "image/svg+xml");
                if (svgDoc.documentElement && svgDoc.documentElement.nodeName === "svg") {
                    btn.appendChild(document.importNode(svgDoc.documentElement, true));
                }
            } catch (err) { /* ignore */ }

            const labelSpan = document.createElement("span");
            labelSpan.textContent = opt.label;
            btn.appendChild(labelSpan);

            btn.addEventListener("click", () => {
                opt.action();
                menu.remove();
                document.removeEventListener("click", closeMenu);
                document.removeEventListener("keydown", closeMenu);
            });
            menu.appendChild(btn);
        });

        container.appendChild(menu);

        // Close menu when clicking outside or pressing Escape
        setTimeout(() => {
            document.addEventListener("click", closeMenu);
            document.addEventListener("keydown", closeMenu);
        }, 10);
    }

    exportAsText(questions) {
        const showAnswers = this.themeManager.settings.showAnswers;
        const text = questions.map((q, i) => {
            const qText = typeof q === "string" ? q : q.text;
            let line = `${i + 1}. Q: ${qText}`;
            if (showAnswers && q.answer) {
                line += `\n   A: ${q.answer}`;
            }
            return line;
        }).join("\n\n");
        this.copyToClipboard(text, "Copied as text!");
    }

    exportAsMarkdown(questions) {
        const siteName = this.config.name;
        const date = new Date().toLocaleDateString();
        const showAnswers = this.themeManager.settings.showAnswers;
        let md = `# ${siteName} Conversation Summary\n`;
        md += `_Exported on ${date}_\n\n`;
        md += `## ${showAnswers ? 'Conversation' : 'Queries'} (${questions.length})\n\n`;
        questions.forEach((q, i) => {
            const qText = typeof q === "string" ? q : q.text;
            md += `${i + 1}. **Q:** ${qText}\n`;
            if (showAnswers && q.answer) {
                md += `   > **A:** ${q.answer}\n`;
            }
            md += `\n`;
        });
        this.copyToClipboard(md, "Copied as Markdown!");
    }

    downloadAsFile(questions, format) {
        const siteName = this.config.name;
        const date = new Date().toISOString().split("T")[0];
        const showAnswers = this.themeManager.settings.showAnswers;
        let content, filename, mimeType;

        if (format === "md") {
            content = `# ${siteName} Conversation Summary\n`;
            content += `_Exported on ${date}_\n\n`;
            content += `## ${showAnswers ? 'Conversation' : 'Queries'} (${questions.length})\n\n`;
            questions.forEach((q, i) => {
                const qText = typeof q === "string" ? q : q.text;
                content += `${i + 1}. **Q:** ${qText}\n`;
                if (showAnswers && q.answer) {
                    content += `   > **A:** ${q.answer}\n`;
                }
                content += `\n`;
            });
            filename = `${siteName.toLowerCase()}-${showAnswers ? 'conversation' : 'queries'}-${date}.md`;
            mimeType = "text/markdown";
        } else {
            content = questions.map((q, i) => {
                const qText = typeof q === "string" ? q : q.text;
                let line = `${i + 1}. Q: ${qText}`;
                if (showAnswers && q.answer) {
                    line += `\n   A: ${q.answer}`;
                }
                return line;
            }).join("\n\n");
            filename = `${siteName.toLowerCase()}-${showAnswers ? 'conversation' : 'queries'}-${date}.txt`;
            mimeType = "text/plain";
        }

        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        this.showToast(`Downloaded ${filename}`);
    }

    copyToClipboard(text, message) {
        navigator.clipboard.writeText(text).then(() => {
            this.showToast(message);
        }).catch(() => {
            // Fallback
            const textarea = document.createElement("textarea");
            textarea.value = text;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand("copy");
            document.body.removeChild(textarea);
            this.showToast(message);
        });
    }

    showToast(message) {
        const existing = document.querySelector(".toc-toast");
        if (existing) existing.remove();

        const toast = document.createElement("div");
        toast.className = "toc-toast";
        const tocContainer = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
        if (tocContainer && (tocContainer.classList.contains("toc-dark") || document.documentElement.classList.contains("dark"))) {
            toast.classList.add("toc-dark");
        }
        toast.textContent = message;
        document.body.appendChild(toast);

        setTimeout(() => toast.classList.add("show"), 10);
        setTimeout(() => {
            toast.classList.remove("show");
            setTimeout(() => toast.remove(), 300);
        }, 2000);
    }

    /**
     * Creates an answer row for a question item if an answer exists.
     */
    createAnswerRow(item, index) {
        const questionId = `toc-question-${index}`;
        const answerId = `toc-answer-${index}`;
        const answerText = (typeof item !== "string" && item.answer) ? item.answer : "";
        const answerElement = (typeof item !== "string" && item.answerElement) ? item.answerElement : null;
        if (!answerText) return null;

        const answerRow = document.createElement("div");
        answerRow.className = "toc-answer-row";

        const answerContent = document.createElement("div");
        answerContent.className = "toc-answer-content";

        const badge = document.createElement("div");
        badge.className = "toc-answer-badge";

        const answerSpan = document.createElement("span");
        answerSpan.className = "toc-answer-text";
        answerSpan.textContent = answerText;
        answerSpan.title = answerText.substring(0, 500);

        answerContent.appendChild(badge);
        answerContent.appendChild(answerSpan);
        answerContent.setAttribute("data-nav-id", answerElement ? answerId : questionId);
        // v1.9.0: storeId for virtual navigation
        const answerStoreId = item._answerId || answerId;
        if (answerStoreId) answerContent.setAttribute("data-store-id", answerStoreId);

        // Answer copy button (stores text in data attribute for delegation)
        const answerCopyBtn = document.createElement("button");
        answerCopyBtn.className = "toc-answer-copy";
        answerCopyBtn.title = "Copy answer";
        answerCopyBtn.setAttribute("data-text", answerText);

        answerRow.appendChild(answerContent);
        answerRow.appendChild(answerCopyBtn);
        return answerRow;
    }

    /**
     * Creates a single <li> item for the table of contents.
     */
    createTOCListItem(item, index, showAnswers) {
        const questionText = typeof item === "string" ? item : item.text;
        const element = typeof item === "string" ? null : item.element;
        const answerText = (typeof item !== "string" && item.answer) ? item.answer : "";
        const answerElement = (typeof item !== "string" && item.answerElement) ? item.answerElement : null;

        const questionId = `toc-question-${index}`;
        const answerId = `toc-answer-${index}`;
        // v1.9.0: storeId for virtual navigation (Trap 15 — never store element)
        const storeId = item._storeId || item.id || (item.promptBarIndex !== undefined && item.promptBarIndex !== null ? `c1-${item.promptBarIndex}` : questionId);

        if (element) {
            element.id = questionId;
        }

        if (answerElement) {
            answerElement.id = answerId;
        }

        const listItem = document.createElement("li");
        listItem.setAttribute("data-toc-num", index + 1);
        if (questionText.startsWith("[Attachment")) {
            listItem.classList.add("toc-attachment-item");
        }
        if (answerText) {
            listItem.setAttribute("data-answer", answerText);
        }

        const link = document.createElement("a");
        link.href = `#${questionId}`;
        link.setAttribute("data-num", index + 1);
        link.title = questionText;
        link.setAttribute("data-store-id", storeId);
        // Also store promptBarIndex for fallback navigation
        if (item.promptBarIndex !== undefined && item.promptBarIndex !== null) {
            link.setAttribute("data-prompt-idx", item.promptBarIndex);
        }

        const qSpan = document.createElement("span");
        qSpan.className = "toc-question-text";
        qSpan.textContent = questionText;
        link.appendChild(qSpan);

        const questionRow = document.createElement("div");
        questionRow.className = "toc-question-row";
        questionRow.appendChild(link);

        // Copy button (stores text in data attribute for delegation)
        const copyBtn = document.createElement("button");
        copyBtn.className = "toc-copy-btn";
        copyBtn.title = "Copy query";
        copyBtn.setAttribute("data-text", questionText);

        questionRow.appendChild(copyBtn);
        listItem.appendChild(questionRow);

        if (showAnswers && answerText) {
            const answerRow = this.createAnswerRow(item, index);
            if (answerRow) listItem.appendChild(answerRow);
        }

        return listItem;
    }

    /**
     * Renders the questions into tocList using a DocumentFragment for maximum performance.
     */
    populateTOCList(tocList, questions) {
        const showAnswers = this.themeManager.settings.showAnswers;
        const fragment = document.createDocumentFragment();
        questions.forEach((item, index) => {
            const li = this.createTOCListItem(item, index, showAnswers);
            fragment.appendChild(li);
        });
        tocList.appendChild(fragment);
    }

    setupTOCFunctionality(tocContainer) {
        this.setupSearchFunctionality(tocContainer);
        this.setupDragFunctionality(tocContainer);
        this.setupResizeFunctionality(tocContainer);
        this.restoreCollapsedState(tocContainer);
    }

    restoreCollapsedState(tocContainer) {
        if (this.isDocked()) return;
        const isCollapsed = this.positionManager.getCollapsedState();
        if (isCollapsed) {
            tocContainer.classList.add(window.TOC.CONSTANTS.CLASSES.COLLAPSED);
            const toggleBtn = tocContainer.querySelector('#' + window.TOC.CONSTANTS.IDS.TOC_TOGGLE_BTN);
            if (toggleBtn) {
                toggleBtn.title = "Expand Table of Contents (Ctrl+Shift+F)";
            }
        }
    }

    setupSearchFunctionality(tocContainer) {
        const CONSTANTS = window.TOC.CONSTANTS;
        const searchInput = tocContainer.querySelector(`#${CONSTANTS.IDS.SEARCH_INPUT}`);
        const searchClear = tocContainer.querySelector(`#${CONSTANTS.IDS.SEARCH_CLEAR}`);
        const listItems = Array.from(tocContainer.querySelectorAll("li"));

        this.searchManager = new window.TOC.SearchManager(searchInput, searchClear);
        this.searchManager.setListItems(listItems);
    }

    setupDragFunctionality(tocContainer) {
        this.dragManager = new window.TOC.DragManager(tocContainer, this.positionManager);
    }

    setupResizeFunctionality(tocContainer) {
        this.resizeManager = new window.TOC.ResizeManager(tocContainer, this.positionManager);
    }

    applyInitialPosition(tocContainer) {
        const savedSize = this.positionManager.getSavedSize();
        const savedPosition = this.positionManager.getSavedPosition();
        const isCollapsed = this.positionManager.getCollapsedState();

        const width = savedSize ? savedSize.width : 300;
        const height = savedSize ? savedSize.height : 400;

        // Apply transition none to prevent any initial layout sliding animations
        tocContainer.style.setProperty("transition", "none", "important");

        if (savedSize && !isCollapsed) {
            this.positionManager.applySize(tocContainer, width, height);
            const list = tocContainer.querySelector("ul");
            if (list) list.style.maxHeight = "none";
        }

        let x, y;
        if (savedPosition) {
            const constrained = this.positionManager.constrainToViewport(
                savedPosition.x,
                savedPosition.y,
                width,
                height
            );
            x = constrained.x;
            y = constrained.y;
        } else {
            x = window.innerWidth - width - 40;
            y = 60;
        }

        this.positionManager.applyPosition(tocContainer, x, y);
        this.positionManager.savePosition(x, y);

        // Keep transition none for one render tick, then restore natural transitions
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                tocContainer.style.removeProperty("transition");
            });
        });
    }

    handleWindowResize() {
        const tocContainer = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
        if (!tocContainer) return;
        if (this.isDocked() || tocContainer.classList.contains("toc-docked-right") || tocContainer.classList.contains("toc-docked-left")) {
            return;
        }

        const rect = tocContainer.getBoundingClientRect();
        const constrained = this.positionManager.constrainToViewport(
            rect.left,
            rect.top,
            tocContainer.offsetWidth,
            tocContainer.offsetHeight
        );

        if (constrained.x !== rect.left || constrained.y !== rect.top) {
            this.positionManager.applyPosition(tocContainer, constrained.x, constrained.y);
            this.positionManager.savePosition(constrained.x, constrained.y);
        }
    }

    handleDocumentClick(event) {
        const sendButton = this.config.selectors.sendButton;
        if (sendButton && event.target.closest(sendButton)) {
            this.debouncedCreateTOC();
        }
    }

    handleKeyDown(event) {
        const promptInput = this.config.selectors.promptInput;
        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            promptInput &&
            document.activeElement.matches(promptInput)
        ) {
            this.debouncedCreateTOC();
        }
    }

    // v1.9.0: Scan handler (replaces Refresh) — handles small + large chats
    async handleScanClick(btn) {
        if (!window.TOC || !window.TOC.Virtual) {
            this.createTOC(true);
            return;
        }

        // v2.0.0: the scan scrolls the chat, which can trigger TOC rebuilds —
        // captured element references go STALE mid-scan (progress writes land
        // on a detached node, the live button keeps its pulsing class). All
        // state changes below re-query the LIVE nodes.
        const liveBtn = () => document.querySelector('#toc-extension #toc-scan-btn') || btn;
        const liveCountEl = () => {
            const c = document.querySelector('#toc-extension .toc-count');
            return c || null;
        };

        // If currently scanning, re-clicking stops the scan immediately
        if (btn.classList.contains('scanning') || liveBtn().classList.contains('scanning')) {
            if (window.TOC.Virtual.C7.abort) window.TOC.Virtual.C7.abort();
            else if (window.TOC.Virtual.C7.forceReset) window.TOC.Virtual.C7.forceReset();
            const b = liveBtn();
            b.classList.remove('scanning');
            b.title = 'Scan full chat';
            const countEl = liveCountEl();
            if (countEl && this._scanOriginalCount) {
                countEl.textContent = this._scanOriginalCount;
                countEl.classList.remove('scan-incomplete');
                countEl.title = '';
            }
            this.showToast('Scan stopped');
            return;
        }
        btn.classList.add('scanning');
        btn.title = 'Scanning... (click to stop)';
        const originalTitle = 'Scan full chat';
        const originalCount = liveCountEl() ? liveCountEl().textContent : '';
        this._scanOriginalCount = originalCount;
        const countEl0 = liveCountEl();
        if (countEl0) countEl0.classList.remove('scan-incomplete');
        // Fix: Count user only for toast (not user+assistant)
        const beforeUserCount = (() => {
            try {
                if (window.TOC.StoreManager) return window.TOC.StoreManager.getStore().getUserMessages().length;
            } catch (e) { }
            return document.querySelectorAll('#toc-extension li').length;
        })();
        // v2.0.0: expected user-message total from C3 (only when C3 actually
        // merged — otherwise C6-only stores have only the current viewport and
        // would show e.g. `18/6` mid-scan).
        const expectedTotal = (() => {
            try {
                if (window.TOC.StoreManager) {
                    const store = window.TOC.StoreManager.getStore();
                    const all = store.getAll();
                    const hasC3 = typeof store.apiTotal === 'number' || all.some(m => m && m.source === 'c3');
                    if (!hasC3) return null;
                    return all.filter(m => m.role === 'user' && m.isVisible !== false && !m.isUserSystemMessage).length;
                }
            } catch (e) { }
            return null;
        })();
        const updateProgress = (info) => {
            const countEl = liveCountEl();
            if (!countEl) return;
            if (info.paused) {
                countEl.textContent = 'Scan paused — keep tab active';
                this.showToast('Scan paused — keep tab active for full scan');
            } else if (info.isSmall) {
                countEl.textContent = `Scanned ${info.found} messages`;
            } else if (info.found !== undefined) {
                countEl.textContent = expectedTotal
                    ? `Scanning... ${info.found}/${expectedTotal}`
                    : `Scanning... ${info.found} found`;
            }
        };
        try {
            let scanSession = null;
            try {
                if (window.TOC.Virtual._captureSession) scanSession = window.TOC.Virtual._captureSession();
            } catch (e) { /* ignore */ }
            await window.TOC.Virtual.C7.scan(this.config.platformKey, updateProgress, (found) => {
                const b = liveBtn();
                b.classList.remove('scanning');
                b.title = originalTitle;
                const countEl = liveCountEl();
                if (countEl) countEl.textContent = originalCount;
                this.createTOC(true);
                const tocContainer = document.getElementById(window.TOC.CONSTANTS.IDS.TOC_CONTAINER);
                if (tocContainer) this.pulseContainer(tocContainer);
                // Fix: Toast counts user only, not total
                let userNew = found;
                try {
                    if (window.TOC.StoreManager) {
                        const afterUser = window.TOC.StoreManager.getStore().getUserMessages().length;
                        userNew = Math.max(0, afterUser - beforeUserCount);
                        // v2.0.0: amber "incomplete" state when the scan ended
                        // below the C3-expected total (a hidden/throttled tab
                        // shortchanges scans — the exporter-style budget can't
                        // run at full speed in the background).
                        const countEl2 = liveCountEl();
                        if (countEl2 && expectedTotal && afterUser < expectedTotal) {
                            countEl2.textContent = `${afterUser}/${expectedTotal} · incomplete`;
                            countEl2.classList.add('scan-incomplete');
                            countEl2.title = 'Scan reached fewer messages than the conversation API knows about — rescan with the tab in the foreground';
                        }
                    }
                } catch (e) { }
                this.showToast(userNew > 0 ? `Scan complete — ${userNew} new messages` : 'Scan complete');
            }, scanSession);
        } catch (e) {
            console.warn('[TOC] Scan failed', e);
            const b = liveBtn();
            b.classList.remove('scanning');
            b.title = originalTitle;
            const countEl = liveCountEl();
            if (countEl) countEl.textContent = originalCount;
            this.showToast('Scan failed');
        }
    }
};

console.log("[TOC] UI module loaded");
