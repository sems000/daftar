/* يلا نذاكر — interaction layer: pointer glow, reveal on scroll, view fade. */
(function () {
  if (window.__hackerBooted) return;
  window.__hackerBooted = true;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) {
    var g = document.createElement('div');
    g.style.cssText = 'position:fixed;left:0;top:0;width:420px;height:420px;margin:-210px 0 0 -210px;pointer-events:none;z-index:0;border-radius:50%;opacity:.5;background:radial-gradient(circle,rgba(61,255,176,.10),transparent 62%);will-change:transform';
    document.body.appendChild(g);
    var raf = 0, x = 0, y = 0;
    window.addEventListener('pointermove', function (e) {
      x = e.clientX; y = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(function () { raf = 0; g.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'; });
    }, { passive: true });
  }
  if (!reduce) {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('nav a, nav button, [data-view]');
      if (!a) return;
      document.documentElement.classList.add('view-leaving');
      setTimeout(function () { document.documentElement.classList.remove('view-leaving'); }, 220);
    }, true);
  }
})();
