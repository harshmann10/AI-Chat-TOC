/**
 * AI Chat TOC - Shared Theme Data
 * Defines the 8 predefined themes and default settings.
 */

const THEMES = {
    emerald: {
        name: "Emerald",
        light: { accent: "#10a37f", accentLight: "rgba(16, 163, 127, 0.1)", accentHover: "#0d8a6a" },
        dark: { accent: "#34d399", accentLight: "rgba(52, 211, 153, 0.14)", accentHover: "#10b981" }
    },
    sapphire: {
        name: "Sapphire",
        light: { accent: "#4285f4", accentLight: "rgba(66, 133, 244, 0.1)", accentHover: "#3367d6" },
        dark: { accent: "#60a5fa", accentLight: "rgba(96, 165, 250, 0.14)", accentHover: "#3b82f6" }
    },
    teal: {
        name: "Teal",
        light: { accent: "#20b2aa", accentLight: "rgba(32, 178, 170, 0.1)", accentHover: "#1a9690" },
        dark: { accent: "#2dd4bf", accentLight: "rgba(45, 212, 191, 0.14)", accentHover: "#14b8a6" }
    },
    sunset: {
        name: "Sunset",
        light: { accent: "#ea580c", accentLight: "rgba(234, 88, 12, 0.1)", accentHover: "#c2410c" },
        dark: { accent: "#fb923c", accentLight: "rgba(251, 146, 60, 0.14)", accentHover: "#f97316" }
    },
    slate: {
        name: "Slate",
        light: { accent: "#0f172a", accentLight: "rgba(15, 23, 42, 0.1)", accentHover: "#1e293b" },
        dark: { accent: "#f8fafc", accentLight: "rgba(248, 250, 252, 0.2)", accentHover: "#e2e8f0" }
    },
    rose: {
        name: "Rose",
        light: { accent: "#e11d48", accentLight: "rgba(225, 29, 72, 0.1)", accentHover: "#be123c" },
        dark: { accent: "#fb7185", accentLight: "rgba(251, 113, 133, 0.14)", accentHover: "#f43f5e" }
    },
    violet: {
        name: "Violet",
        light: { accent: "#7c3aed", accentLight: "rgba(124, 58, 237, 0.1)", accentHover: "#6d28d9" },
        dark: { accent: "#a78bfa", accentLight: "rgba(167, 139, 250, 0.14)", accentHover: "#8b5cf6" }
    }
};

const DEFAULT_THEMES = {
    chatgpt: "emerald",
    gemini: "sapphire",
    claude: "sunset",
    grok: "slate"
};

const DEFAULT_SETTINGS = {
    themeMode: "system", // light, dark, system
    themes: DEFAULT_THEMES,
    showAnswers: false,
    // compactMode was REMOVED in v2.0.0 (feature retired): stale stored
    // `compactMode` keys are simply ignored because SETTINGS_KEYS is derived
    // from this object.
    stickyEnabled: true,        // master toggle for Sticky/Docked Mode button visibility (ON by default; starts floating)
    preferredDockSide: "right", // v2.0.0: remembered dock side ("right" | "left")
    dockedSide: "",             // v2.0.0: "" = floating, "right" | "left" = currently pinned
    dockCollapsed: false,       // v2.1.0: remembered docked drawer hidden state across chats/sites
    cacheEnabled: true // v1.9.0+: persistent TOC cache (ChatGPT /c/ & /share/, Grok /c/, Claude /chat/)
};

// Only these keys may be treated as user settings. chrome.storage.local is shared
// with the persistent TOC cache (toc_chat_*, toc_chat_index, ...), so an unfiltered
// onChanged listener rebuilds the TOC on every cache write.
const SETTINGS_KEYS = Object.keys(DEFAULT_SETTINGS);

function normalizeThemeHex(val) {
    if (typeof val !== 'string') return null;
    const s = val.trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    const m3 = s.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
    if (m3) return `#${m3[1]}${m3[1]}${m3[2]}${m3[2]}${m3[3]}${m3[3]}`.toLowerCase();
    return null;
}

function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r, g, b) {
    const to2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${to2(r)}${to2(g)}${to2(b)}`;
}

function rgbToHsl(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l };
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    return { h: h / 6, s, l };
}

function hslToRgb(h, s, l) {
    if (s === 0) {
        const v = l * 255;
        return { r: v, g: v, b: v };
    }
    const hue2rgb = (p, q, t) => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return {
        r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
        g: Math.round(hue2rgb(p, q, h) * 255),
        b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    };
}

function isLightColor(hex) {
    const norm = normalizeThemeHex(hex);
    if (!norm) return false;
    const { r, g, b } = hexToRgb(norm);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.58;
}

/**
 * Resolve { accent, accentLight, accentHover } for either a preset key in
 * THEMES or a custom `#rrggbb` hex string, tuned for light or dark mode.
 */
function resolveThemeColors(themeId, isDark) {
    if (themeId && THEMES[themeId]) {
        return isDark ? THEMES[themeId].dark : THEMES[themeId].light;
    }
    const hex = normalizeThemeHex(themeId);
    if (!hex) {
        return isDark ? THEMES.emerald.dark : THEMES.emerald.light;
    }
    let { r, g, b } = hexToRgb(hex);
    const hsl = rgbToHsl(r, g, b);
    if (isDark && hsl.l < 0.58) {
        const lifted = hslToRgb(hsl.h, hsl.s, Math.min(0.74, Math.max(hsl.l + 0.18, 0.58)));
        r = lifted.r; g = lifted.g; b = lifted.b;
    } else if (!isDark && hsl.l > 0.72) {
        const capped = hslToRgb(hsl.h, hsl.s, 0.62);
        r = capped.r; g = capped.g; b = capped.b;
    }
    const accent = rgbToHex(r, g, b);
    const hoverRgb = hslToRgb(hsl.h, hsl.s, Math.max(0.12, Math.min(0.88, (isDark ? Math.max(hsl.l, 0.58) : Math.min(hsl.l, 0.62)) - 0.08)));
    return {
        accent,
        accentLight: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.14 : 0.1})`,
        accentHover: rgbToHex(hoverRgb.r, hoverRgb.g, hoverRgb.b),
    };
}

function tocT(key, substitutions, fallback) {
    try {
        const api = (typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getMessage)
            ? chrome.i18n
            : (typeof browser !== 'undefined' && browser.i18n && browser.i18n.getMessage)
                ? browser.i18n
                : null;
        if (api) {
            const subs = substitutions === undefined || substitutions === null
                ? undefined
                : (Array.isArray(substitutions) ? substitutions.map(String) : String(substitutions));
            const msg = api.getMessage(key, subs);
            if (msg) return msg;
        }
    } catch (e) { /* fallback */ }
    return fallback !== undefined ? fallback : key;
}

if (typeof window !== 'undefined') {
    window.tocT = tocT;
}

// Make it available to content script and popup
if (typeof module !== 'undefined') {
    module.exports = { THEMES, DEFAULT_THEMES, DEFAULT_SETTINGS, SETTINGS_KEYS, normalizeThemeHex, isLightColor, resolveThemeColors, tocT };
}
