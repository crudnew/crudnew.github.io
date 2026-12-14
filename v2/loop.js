/* ============================================================
   v2/loop.js — sets up the scrolling phone screens in the project windows.

   Each .project-media holds one <img> of a seamless vertical strip of screens.
   Once the window is near the viewport, this sizes that strip to the window
   (exact whole pixels, so the loop seam never flickers) and tells the CSS the
   tile height and loop time. The CSS does the animating (compositor-only
   transform) and only while the card is hovered or keyboard-focused.
   No IntersectionObserver or image load -> the plain tilted <img> stays.
============================================================ */
(function () {
  var medias = [].slice.call(document.querySelectorAll('.project-media'));
  if (!medias.length || !('IntersectionObserver' in window)) return;

  var SPEED = 80;                       // px of scroll per second
  var SPEEDS = [1.15, 0.9, 1, 1];       // per-card pace multiplier (>1 = slower)

  function size(m) {
    var w = m.clientWidth;
    if (!w || !m._ratio) return;
    var sw = Math.round(w * (w < 420 ? 0.9 : 0.76));
    var sh = Math.round(sw * m._ratio);
    m.style.setProperty('--sw', sw + 'px');
    m.style.setProperty('--sh', sh + 'px');
    m.style.setProperty('--tile', sh + 'px');
    m.style.setProperty('--dur', (sh / SPEED * m._speed).toFixed(2) + 's');
  }

  var ro = 'ResizeObserver' in window
    ? new ResizeObserver(function (entries) { entries.forEach(function (e) { size(e.target); }); })
    : null;

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      var m = e.target, img = m.querySelector('img');
      if (!img) return;
      var probe = new Image();
      probe.onload = function () {
        m._ratio = probe.naturalHeight / probe.naturalWidth;
        m.style.setProperty('--sprite', 'url("' + probe.src + '")');
        size(m);
        m.classList.add('is-looping');
        if (ro) ro.observe(m);
      };
      probe.src = img.currentSrc || img.src;
    });
  }, { rootMargin: '300px' });

  medias.forEach(function (m, i) { m._speed = SPEEDS[i] || 1; io.observe(m); });
})();
