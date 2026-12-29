/* AI Chat TOC — live stats updater (stats.js)
   Updates Chrome, Edge, Firefox user counts & GitHub stars directly from
   CORS-enabled public endpoints, cached in sessionStorage for 10 minutes.
   Silently preserves verified static fallback numbers if offline or blocked. */
(function () {
  "use strict";
  var elChrome = document.getElementById("stat-chrome");
  var elEdge = document.getElementById("stat-edge");
  var elFirefox = document.getElementById("stat-firefox");
  var elStars = document.getElementById("stat-stars");
  if (!elChrome && !elEdge && !elFirefox && !elStars) return;

  var CACHE_KEY = "toc-live-stats-v1";
  var TTL = 10 * 60 * 1000;

  function fmtNum(n) {
    if (typeof n !== "number" || !isFinite(n) || n < 0) return null;
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return String(Math.round(n));
  }

  function parseBadgeCount(svgText) {
    if (!svgText) return null;
    var m = svgText.match(/<title>[^<]*:\s*([^<]+)<\/title>/i) || svgText.match(/aria-label="[^"]*:\s*([^"]+)"/i);
    if (!m) return null;
    var val = m[1].trim();
    if (!/^[\d,]+(\.\d+)?[kKmM]?\+?$/.test(val)) return null;
    return val;
  }

  function setAll(selector, val, label) {
    if (!val) return;
    document.querySelectorAll(selector).forEach(function (el) {
      el.textContent = val;
      el.title = val + " " + label;
      var link = el.closest("a");
      if (link && link.hasAttribute("aria-label")) {
        link.setAttribute("aria-label", label + ": " + val);
      }
    });
  }

  function apply(data) {
    if (!data) return;
    setAll('#stat-chrome, [data-stat="chrome"]', data.chrome, "Chrome Web Store users");
    setAll('#stat-edge, [data-stat="edge"]', data.edge, "Edge Add-ons users");
    setAll('#stat-firefox, [data-stat="firefox"]', data.firefox, "Firefox Add-ons users");
    setAll('#stat-stars, [data-stat="stars"]', data.stars, "GitHub stars");
  }

  try {
    var cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
    if (cached && Date.now() - cached.ts < TTL) {
      apply(cached);
      return;
    }
  } catch (e) { /* ignore storage errors */ }

  var result = { ts: Date.now(), chrome: null, edge: null, firefox: null, stars: null };
  var tasks = [];

  if (elChrome) {
    tasks.push(
      fetch("https://img.shields.io/chrome-web-store/users/ainbhafdpkbgbkcomkhkilokelolnnpn.svg")
        .then(function (r) { return r.ok ? r.text() : null; })
        .then(function (t) { result.chrome = parseBadgeCount(t); })
        .catch(function () {})
    );
  }
  if (elEdge) {
    tasks.push(
      fetch("https://badgen.net/edge-addons/users/ciclciocehhjmkknjhnpaaligmffmpcb")
        .then(function (r) { return r.ok ? r.text() : null; })
        .then(function (t) { result.edge = parseBadgeCount(t); })
        .catch(function () {})
    );
  }
  if (elFirefox) {
    tasks.push(
      fetch("https://img.shields.io/amo/users/ai-chat-toc.svg")
        .then(function (r) { return r.ok ? r.text() : null; })
        .then(function (t) { result.firefox = parseBadgeCount(t); })
        .catch(function () {})
    );
  }
  if (elStars) {
    tasks.push(
      fetch("https://api.github.com/repos/harshmann10/AI-Chat-TOC")
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && typeof j.stargazers_count === "number") result.stars = fmtNum(j.stargazers_count); })
        .catch(function () {})
    );
  }

  if (tasks.length && window.Promise) {
    Promise.all(tasks).then(function () {
      if (result.chrome || result.edge || result.firefox || result.stars) {
        apply(result);
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(result)); } catch (e) {}
      }
    });
  }
})();
