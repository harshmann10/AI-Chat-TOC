/* AI Chat TOC site — nav.js
   Mobile hamburger menu + copy-to-clipboard helpers.
   NOTE: intentionally NO global dark-mode toggle (DESIGN.md §2). */
(function () {
  "use strict";

  // --- Mobile menu ---
  var toggle = document.querySelector("[data-nav-toggle]");
  var menu = document.querySelector("[data-mobile-menu]");
  if (toggle && menu) {
    function closeMenu() {
      menu.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    }
    toggle.addEventListener("click", function () {
      var open = menu.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) closeMenu();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.classList.contains("open")) {
        closeMenu();
        toggle.focus();
      }
    });
    document.addEventListener("click", function (e) {
      if (menu.classList.contains("open") && !menu.contains(e.target) && !toggle.contains(e.target)) closeMenu();
    });
    window.matchMedia("(min-width: 961px)").addEventListener("change", function (e) {
      if (e.matches) closeMenu();
    });
  }

  // --- Copy buttons on code blocks ([data-copy-target]) ---
  function copyText(text, btn) {
    function done() {
      if (!btn) return;
      var orig = btn.getAttribute("data-label") || btn.textContent;
      btn.setAttribute("data-label", orig);
      btn.textContent = "Copied!";
      btn.disabled = true;
      window.setTimeout(function () {
        btn.textContent = orig;
        btn.disabled = false;
      }, 1600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else {
      fallbackCopy(text);
      done();
    }
  }
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* clipboard unavailable */ }
    document.body.removeChild(ta);
  }

  document.querySelectorAll("[data-copy-target]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = document.querySelector(btn.getAttribute("data-copy-target"));
      if (target) copyText(target.innerText.trim(), btn);
    });
  });

  // --- Send link to desktop (native share sheet with clipboard fallback) ---
  document.querySelectorAll("[data-share-desktop]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var url = window.location.href.split("#")[0];
      var payload = {
        title: "AI Chat TOC — Chat Outline & Navigation",
        text: "Install AI Chat TOC on desktop (Chrome, Firefox, or Edge):",
        url: url
      };
      if (navigator.share) {
        navigator.share(payload).catch(function () {});
      } else {
        copyText(url, btn);
      }
    });
  });
})();
