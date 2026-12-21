/* =====================================================================
   SPEACH! · main.js
   Shared page behaviour (no frameworks, no build step):

   1. Page transition: peach wipe between pages
   2. Transition links: START / Home press animation, then navigate
   3. Gentle pointer parallax for the floating stickers

   This file is loaded in <head> (not deferred) on purpose: it needs to
   cover the page with the peach wipe *before* the first paint when you
   arrive from another SPEACH page, so there is no flash.
   ===================================================================== */
(function () {
  "use strict";

  var root = document.documentElement;
  var STORAGE_KEY = "speach:transition";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* Duration comes from the CSS variable --transition-ms (style.css). */
  function transitionMs() {
    var value = getComputedStyle(root).getPropertyValue("--transition-ms");
    var ms = parseInt(value, 10);
    if (reduceMotion.matches) return 200;
    return isNaN(ms) ? 750 : ms;
  }

  /* -------------------------------------------------------------------
     1. PAGE TRANSITION (arriving)
     If the previous page left with the wipe, start covered and reveal.
     ------------------------------------------------------------------- */
  var arriving = null;
  try {
    arriving = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null");
    sessionStorage.removeItem(STORAGE_KEY);
  } catch (e) { /* storage may be blocked: just skip the effect */ }

  if (arriving) {
    root.classList.add("is-entering");
  }

  function revealPage() {
    if (!root.classList.contains("is-entering")) return;
    // Two frames so the browser paints the covered state first
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        root.classList.add("is-entered");
        window.setTimeout(function () {
          root.classList.remove("is-entering", "is-entered");
        }, transitionMs() + 50);
      });
    });
  }

  /* -------------------------------------------------------------------
     1b. PAGE TRANSITION (leaving)
     Grows the peach circle from a point, then navigates.
     ------------------------------------------------------------------- */
  function leaveTo(url, originEl) {
    var wipe = document.querySelector(".page-transition");
    if (wipe && originEl) {
      var r = originEl.getBoundingClientRect();
      wipe.style.setProperty("--tx", (r.left + r.width / 2) + "px");
      wipe.style.setProperty("--ty", (r.top + r.height / 2) + "px");
    }
    root.classList.add("is-leaving");

    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ from: location.pathname })); }
    catch (e) { /* ignore */ }

    window.setTimeout(function () {
      window.location.href = url;
    }, transitionMs());
  }

  /* If the user comes back with the browser's Back button, the page can be
     restored from cache mid-transition, so reset it. */
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) {
      root.classList.remove("is-leaving", "is-entering", "is-entered");
      var pressed = document.querySelector(".is-pressed");
      if (pressed) pressed.classList.remove("is-pressed");
    }
  });

  /* -------------------------------------------------------------------
     2. TRANSITION LINKS (START button, Home button, ...)
     Any <a data-transition> is a normal link (works without JS);
     we only add the press + peach wipe before navigating.
     ------------------------------------------------------------------- */
  function initTransitionLinks() {
    var links = document.querySelectorAll("a[data-transition]");

    Array.prototype.forEach.call(links, function (link) {
      link.addEventListener("click", function (event) {
        // Let ctrl/cmd/shift/middle clicks open a new tab as usual
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        if (root.classList.contains("is-leaving")) return;

        link.classList.add("is-pressed");

        // Let the press-down read for a moment before the wipe starts
        var pressDelay = reduceMotion.matches ? 0 : 160;
        window.setTimeout(function () {
          leaveTo(link.getAttribute("href"), link);
        }, pressDelay);
      });

      // Space on a link does nothing by default; make it act like a button.
      link.addEventListener("keydown", function (event) {
        if (event.key === " " || event.key === "Spacebar") {
          event.preventDefault();
          link.click();
        }
      });
    });
  }

  /* -------------------------------------------------------------------
     3. POINTER PARALLAX
     Writes --px / --py (-1 … 1) on <html>; CSS decides who moves.
     Only on devices with a real mouse, and never with reduced motion.
     ------------------------------------------------------------------- */
  function initParallax() {
    var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!finePointer.matches || reduceMotion.matches) return;

    var targetX = 0, targetY = 0, frame = null;

    function apply() {
      root.style.setProperty("--px", targetX.toFixed(3));
      root.style.setProperty("--py", targetY.toFixed(3));
      frame = null;
    }

    window.addEventListener("pointermove", function (event) {
      targetX = (event.clientX / window.innerWidth) * 2 - 1;
      targetY = (event.clientY / window.innerHeight) * 2 - 1;
      if (!frame) frame = requestAnimationFrame(apply);
    }, { passive: true });

    document.addEventListener("pointerleave", function () {
      targetX = 0; targetY = 0;
      if (!frame) frame = requestAnimationFrame(apply);
    });
  }

  /* ------------------------------------------------------------------- */
  function init() {
    revealPage();
    initTransitionLinks();
    initParallax();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
