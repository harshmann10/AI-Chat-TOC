/* AI Chat TOC site — lightbox.js
   Click-to-zoom <dialog> for the hero screenshot and the feature tour.
   Tour slides share ONE overlay button inside .tour-frame that opens whichever
   slide is currently active (img.active) — slides are never wrapped individually.
   Close via the visible × button, image click, backdrop click, or Esc
   (Esc is native to <dialog> showModal). */
(function () {
  "use strict";
  var dialog = document.getElementById("lightbox");
  var img = document.getElementById("lightbox-img");
  var caption = document.getElementById("lightbox-caption");
  var closeBtn = document.getElementById("lightbox-close");
  if (!dialog || !img || typeof dialog.showModal !== "function") return;

  function open(sourceEl) {
    if (!sourceEl) return;
    var src = sourceEl.getAttribute("data-lightbox") || sourceEl.currentSrc || sourceEl.src;
    if (!src) return;
    img.src = src;
    img.alt = sourceEl.getAttribute("alt") || "";
    if (caption) caption.textContent = sourceEl.getAttribute("alt") || "";
    if (!dialog.open) dialog.showModal();
  }

  // Hero screenshot: single-image trigger (wrapped in a real <button>, supporting <picture>).
  document.querySelectorAll("[data-lightbox]").forEach(function (el) {
    if (el.closest(".tour-frame")) return; // tour handled by the frame overlay below
    var target = el.closest("picture") || el;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "zoom-btn";
    btn.setAttribute("aria-label", el.getAttribute("data-lightbox-label") || "Zoom in on screenshot");
    target.parentNode.insertBefore(btn, target);
    btn.appendChild(target);
    btn.addEventListener("click", function () { open(el); });
  });

  // Feature tour: one overlay <button> inside .tour-frame opens img.active.
  var tourFrame = document.querySelector(".tour-frame");
  var tourZoomBtn = tourFrame ? tourFrame.querySelector("[data-tour-zoom]") : null;
  if (tourFrame && tourZoomBtn) {
    tourZoomBtn.addEventListener("click", function () {
      open(tourFrame.querySelector("img.active"));
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", function () { dialog.close(); });
  }
  img.addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) dialog.close();
  });
})();
