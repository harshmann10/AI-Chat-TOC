/* AI Chat TOC site — tour.js
   Tabbed feature showcase: role=tablist, arrows, dots, keyboard, cross-fade. */
(function () {
  "use strict";
  var tablist = document.querySelector("[data-tour-tablist]");
  if (!tablist) return;

  var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
  var panels = Array.prototype.slice.call(document.querySelectorAll("[data-tour-panel]"));
  var images = Array.prototype.slice.call(document.querySelectorAll("[data-tour-image]"));
  var caption = document.querySelector("[data-tour-caption]");
  var dotsWrap = document.querySelector("[data-tour-dots]");
  var prevBtn = document.querySelector("[data-tour-prev]");
  var nextBtn = document.querySelector("[data-tour-next]");
  var current = 0;

  function activate(index, focusTab) {
    current = ((index % tabs.length) + tabs.length) % tabs.length;
    tabs.forEach(function (tab, i) {
      var selected = i === current;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focusTab) tab.focus();
    });
    panels.forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-tour-panel") !== String(current);
    });
    images.forEach(function (img) {
      img.classList.toggle("active", img.getAttribute("data-tour-image") === String(current));
    });
    if (caption) {
      var activeImg = images[current];
      caption.textContent = activeImg ? activeImg.getAttribute("alt") : "";
    }
    if (dotsWrap) {
      Array.prototype.forEach.call(dotsWrap.children, function (dot, i) {
        dot.classList.toggle("active", i === current);
        dot.setAttribute("aria-label", "Show slide " + (i + 1) + ": " + tabs[i].textContent.trim());
      });
    }
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { activate(i, false); });
    tab.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); activate(current + 1, true); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); activate(current - 1, true); }
      else if (e.key === "Home") { e.preventDefault(); activate(0, true); }
      else if (e.key === "End") { e.preventDefault(); activate(tabs.length - 1, true); }
    });
  });

  if (prevBtn) prevBtn.addEventListener("click", function () { activate(current - 1, false); });
  if (nextBtn) nextBtn.addEventListener("click", function () { activate(current + 1, false); });

  if (dotsWrap) {
    Array.prototype.forEach.call(dotsWrap.children, function (dot, i) {
      dot.addEventListener("click", function () { activate(i, false); });
      dot.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") { e.preventDefault(); activate(current + 1, true); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); activate(current - 1, true); }
      });
    });
  }

  activate(0, false);
})();
