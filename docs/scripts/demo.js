/* AI Chat TOC site — demo.js
   Interactive mini-demo inside the obsidian band.
   Light/Dark preview toggle is scoped to #demo-window only (no global toggle). */
(function () {
  "use strict";
  var win = document.getElementById("demo-window");
  if (!win) return;

  var winWrap = document.getElementById("demo-window-wrap");
  var chat = document.getElementById("demo-chat");
  var toc = document.getElementById("demo-toc");
  var list = document.getElementById("demo-toc-list");
  var search = document.getElementById("demo-search");
  var foot = document.getElementById("demo-toc-count");
  var emptyEl = document.getElementById("demo-toc-empty");
  var siteLabel = document.getElementById("demo-site-label");
  var toast = document.getElementById("demo-toast");
  var exportBtn = document.getElementById("demo-export-btn");
  var exportMenu = document.getElementById("demo-export-menu");
  var dockBtn = document.getElementById("demo-dock-btn");
  var answersBtn = document.getElementById("demo-answers-btn");
  var resetBtn = document.getElementById("demo-reset-btn");
  var themeBtns = document.querySelectorAll("[data-demo-theme]");
  var platformBtns = document.querySelectorAll("[data-demo-platform]");
  var minBtn = document.getElementById("demo-min-btn");
  var expandBtn = document.getElementById("demo-expand-btn");
  var head = document.getElementById("demo-toc-head");

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var mobileMq = window.matchMedia("(max-width: 767px)");
  function isMobile() { return mobileMq.matches; }

  var PLATFORMS = {
    chatgpt: { name: "ChatGPT", host: "chatgpt.com" },
    claude: { name: "Claude", host: "claude.ai" },
    gemini: { name: "Gemini", host: "gemini.google.com" },
    grok: { name: "Grok", host: "grok.com" }
  };

  var turns = [];
  if (chat) {
    chat.querySelectorAll(".demo-msg").forEach(function (msg, i) {
      var qEl = msg.querySelector(".prompt");
      var aEl = msg.querySelector(".answer");
      turns.push({
        index: i,
        el: msg,
        q: qEl ? qEl.textContent.trim() : "Prompt " + (i + 1),
        a: aEl ? aEl.textContent.trim() : ""
      });
    });
  }

  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add("show");
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(function () { toast.classList.remove("show"); }, 2400);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  // --- Build TOC rows (static HTML also ships them for no-JS readability;
  //     JS re-renders so filtering/highlight state is fully controlled) ---
  function buildRows() {
    if (!list) return;
    list.innerHTML = "";
    turns.forEach(function (turn) {
      var li = document.createElement("li");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toc-row";
      btn.setAttribute("data-turn", String(turn.index));
      btn.setAttribute("aria-label", "Jump to: " + turn.q);
      btn.innerHTML =
        '<span class="num" aria-hidden="true">' + (turn.index + 1) + "</span>" +
        '<span class="row-text"><span class="row-q"></span><span class="row-a"></span></span>';
      btn.querySelector(".row-q").textContent = turn.q;
      btn.querySelector(".row-a").textContent = turn.a;
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  function rowEls() {
    return Array.prototype.slice.call(list.querySelectorAll(".toc-row"));
  }

  function setActive(index, scrollRow) {
    rowEls().forEach(function (row) {
      row.classList.toggle("active", Number(row.getAttribute("data-turn")) === index);
    });
    if (scrollRow && list) {
      var active = list.querySelector(".toc-row.active");
      if (active) {
        // Scroll ONLY inside #demo-toc-list so the outer mobile viewport never jumps.
        var itemTop = active.offsetTop;
        var itemBottom = itemTop + active.offsetHeight;
        if (itemTop < list.scrollTop) {
          list.scrollTop = itemTop;
        } else if (itemBottom > list.scrollTop + list.clientHeight) {
          list.scrollTop = itemBottom - list.clientHeight;
        }
      }
    }
  }

  function applyFilter() {
    var q = (search && search.value ? search.value : "").trim().toLowerCase();
    var showAnswers = toc.classList.contains("show-answers");
    var visible = 0;
    rowEls().forEach(function (row) {
      var turn = turns[Number(row.getAttribute("data-turn"))];
      var hay = (turn.q + " " + (showAnswers ? turn.a : "")).toLowerCase();
      var match = !q || hay.indexOf(q) !== -1;
      row.parentElement.style.display = match ? "" : "none";
      row.style.display = match ? "" : "none";
      if (match) visible++;
    });
    if (emptyEl) emptyEl.hidden = visible !== 0;
    if (foot) foot.textContent = visible === turns.length ? turns.length + " queries" : visible + " of " + turns.length + " queries";
    // Dim non-matching messages lightly so the chat pane mirrors the filter.
    turns.forEach(function (turn) {
      var hit = !q || (turn.q + " " + (showAnswers ? turn.a : "")).toLowerCase().indexOf(q) !== -1;
      turn.el.classList.toggle("dimmed", !hit);
    });
  }

  // --- Jump to a turn ---
  var spotlightTimer = null;
  var suppressSyncUntil = 0;
  function jumpTo(index) {
    var turn = turns[index];
    if (!turn || !chat) return;
    suppressSyncUntil = Date.now() + 480;
    setActive(index, true);
    if (isMobile()) {
      win.classList.add("toc-minimized", "toc-docked");
    }
    var targetTop = turn.el.offsetTop - chat.clientHeight / 2 + turn.el.clientHeight / 2;
    chat.scrollTo({ top: Math.max(0, targetTop), behavior: reduced ? "auto" : "smooth" });
    turns.forEach(function (t) { t.el.classList.remove("spotlight"); });
    turn.el.classList.add("spotlight");
    window.clearTimeout(spotlightTimer);
    spotlightTimer = window.setTimeout(function () { turn.el.classList.remove("spotlight"); }, 1100);
  }

  if (list) {
    list.addEventListener("click", function (e) {
      var row = e.target.closest(".toc-row");
      if (row) jumpTo(Number(row.getAttribute("data-turn")));
    });
  }

  // --- Scroll-sync: highlight the turn nearest the chat viewport centre ---
  // (Single source of truth — avoids competing with IntersectionObserver.)
  var syncRaf = null;
  function syncActive() {
    if (!chat || Date.now() < suppressSyncUntil) return;
    var centre = chat.scrollTop + chat.clientHeight / 2;
    var best = 0, bestDist = Infinity;
    turns.forEach(function (turn) {
      var mid = turn.el.offsetTop + turn.el.clientHeight / 2;
      var d = Math.abs(mid - centre);
      if (d < bestDist) { bestDist = d; best = turn.index; }
    });
    setActive(best, false);
  }
  if (chat) {
    chat.addEventListener("scroll", function () {
      if (syncRaf) return;
      syncRaf = window.requestAnimationFrame(function () { syncRaf = null; syncActive(); });
    }, { passive: true });
  }

  // --- Search ---
  if (search) search.addEventListener("input", applyFilter);

  // --- Platform switcher ---
  platformBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var key = btn.getAttribute("data-demo-platform");
      var p = PLATFORMS[key];
      if (!p) return;
      win.setAttribute("data-platform", key);
      if (winWrap) winWrap.setAttribute("data-platform", key);
      platformBtns.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      if (siteLabel) siteLabel.innerHTML = "";
      if (siteLabel) {
        var strong = document.createElement("strong");
        strong.textContent = p.name;
        siteLabel.appendChild(strong);
        siteLabel.appendChild(document.createTextNode(" · " + p.host));
      }
      showToast("Previewing " + p.name + " accent");
    });
  });

  // --- Light/Dark preview toggle (scoped to demo window only) ---
  themeBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var t = btn.getAttribute("data-demo-theme");
      win.setAttribute("data-preview-theme", t);
      themeBtns.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      showToast(t === "light" ? "Demo preview: Light" : "Demo preview: Dark");
    });
  });

  // --- Dock / Float ---
  if (dockBtn) {
    dockBtn.addEventListener("click", function () {
      var docked = toc.classList.toggle("docked");
      win.classList.toggle("toc-docked", docked);
      dockBtn.setAttribute("aria-pressed", docked ? "true" : "false");
      dockBtn.textContent = docked ? "Float" : "Dock";
      if (docked) {
        toc.style.left = ""; toc.style.top = ""; toc.style.right = ""; toc.style.bottom = "";
      }
      showToast(docked ? "Docked to the right edge" : "Floating overlay — drag the header");
      window.requestAnimationFrame(syncActive);
    });
  }

  // --- Show AI Answers ---
  if (answersBtn) {
    answersBtn.addEventListener("click", function () {
      var on = toc.classList.toggle("show-answers");
      answersBtn.setAttribute("aria-pressed", on ? "true" : "false");
      applyFilter();
    });
  }

  // --- Drag floating TOC within the window (desktop only, pointer, clamped) ---
  var drag = null;
  if (head && toc) {
    head.addEventListener("pointerdown", function (e) {
      if (isMobile() || toc.classList.contains("docked")) return;
      if (e.target.closest("button") && !e.target.closest(".toc-head")) return;
      if (e.target.closest(".toc-icon-btn, .export-wrap")) return;
      var rect = toc.getBoundingClientRect();
      var bodyRect = toc.parentElement.getBoundingClientRect();
      drag = {
        startX: e.clientX, startY: e.clientY,
        left: rect.left - bodyRect.left, top: rect.top - bodyRect.top,
        w: rect.width, h: rect.height,
        winW: bodyRect.width, winH: bodyRect.height
      };
      head.setPointerCapture(e.pointerId);
      toc.classList.add("dragging");
      e.preventDefault();
    });
    head.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var nx = Math.max(0, Math.min(drag.left + (e.clientX - drag.startX), drag.winW - drag.w));
      var ny = Math.max(0, Math.min(drag.top + (e.clientY - drag.startY), drag.winH - drag.h));
      toc.style.left = nx + "px";
      toc.style.top = ny + "px";
      toc.style.right = "auto";
      toc.style.bottom = "auto";
    });
    function endDrag() { drag = null; toc.classList.remove("dragging"); }
    head.addEventListener("pointerup", endDrag);
    head.addEventListener("pointercancel", endDrag);
  }

  // --- Minimize / expand ---
  if (minBtn) {
    minBtn.addEventListener("click", function () {
      win.classList.add("toc-minimized");
      if (expandBtn) expandBtn.focus();
    });
  }
  if (expandBtn) {
    expandBtn.addEventListener("click", function () {
      win.classList.remove("toc-minimized");
    });
  }

  // --- Export menu ---
  function outlineText(format) {
    var lines = turns.map(function (t) {
      return format === "md"
        ? "- [" + (t.index + 1) + ". " + t.q + "](#turn-" + (t.index + 1) + ")"
        : (t.index + 1) + ". " + t.q;
    });
    var title = format === "md" ? "# AI Chat TOC — Demo outline\n\n" : "AI Chat TOC — Demo outline\n\n";
    return title + lines.join("\n");
  }
  if (exportBtn && exportMenu) {
    exportBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = exportMenu.classList.toggle("open");
      exportBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("click", function (e) {
      if (!exportMenu.contains(e.target) && e.target !== exportBtn) {
        exportMenu.classList.remove("open");
        exportBtn.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        exportMenu.classList.remove("open");
        exportBtn.setAttribute("aria-expanded", "false");
      }
    });
    exportMenu.querySelectorAll("[data-export]").forEach(function (item) {
      item.addEventListener("click", function () {
        var fmt = item.getAttribute("data-export");
        copyText(outlineText(fmt === "md" ? "md" : "txt")).then(function () {
          showToast(fmt === "md" ? "Markdown outline copied to clipboard" : "Text outline copied to clipboard");
        });
        exportMenu.classList.remove("open");
        exportBtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  // --- Reset ---
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      if (search) search.value = "";
      win.setAttribute("data-platform", "chatgpt");
      if (winWrap) winWrap.setAttribute("data-platform", "chatgpt");
      platformBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-demo-platform") === "chatgpt" ? "true" : "false"); });
      if (siteLabel) {
        siteLabel.innerHTML = "";
        var strong = document.createElement("strong");
        strong.textContent = "ChatGPT";
        siteLabel.appendChild(strong);
        siteLabel.appendChild(document.createTextNode(" · chatgpt.com"));
      }
      win.setAttribute("data-preview-theme", "dark");
      themeBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-demo-theme") === "dark" ? "true" : "false"); });
      toc.classList.remove("show-answers", "docked");
      win.classList.remove("toc-minimized", "toc-docked");
      toc.style.left = ""; toc.style.top = ""; toc.style.right = ""; toc.style.bottom = "";
      if (isMobile()) win.classList.add("toc-minimized", "toc-docked");
      answersBtn.setAttribute("aria-pressed", "false");
      dockBtn.setAttribute("aria-pressed", "false");
      dockBtn.textContent = "Dock";
      turns.forEach(function (t) { t.el.classList.remove("spotlight", "dimmed"); });
      applyFilter();
      suppressSyncUntil = 0;
      if (chat) chat.scrollTop = 0;
      setActive(0, false);
      showToast("Demo reset");
    });
  }

  buildRows();
  applyFilter();
  setActive(0, false);
  // On phones/narrow viewports, start with the v2.1.0 edge pull-tab so chat gets full height.
  if (isMobile()) win.classList.add("toc-minimized", "toc-docked");
})();
