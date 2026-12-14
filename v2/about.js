/* ============================================================
   v2/about.js — About page photos.
     • a frosted window over the photos clears around the pointer
     • it grows into a grid on the page; Close / Esc plays the same motion backwards
     • a photo in the grid opens large (native <dialog>) with prev / next / arrow keys
============================================================ */
(function () {
  var sleeve = document.getElementById('photo-sleeve');
  var tray   = document.getElementById('photo-tray');
  var viewer = document.getElementById('viewer');
  if (!sleeve || !tray) return;

  var photos = Array.prototype.slice.call(tray.querySelectorAll('.photo'));

  /* ---- Defrost: a clear circle trails the pointer, then frosts over again ---- */
  var frost = sleeve.querySelector('.sleeve-frost');
  var now = { x: 0, y: 0, r: 0 }, goal = { x: 0, y: 0, r: 0 }, frame = 0;

  function paint() {
    frost.style.setProperty('--x', now.x + 'px');
    frost.style.setProperty('--y', now.y + 'px');
    frost.style.setProperty('--r', now.r + 'px');
  }
  function step() {
    var ease = motionOk();
    var move = ease ? 0.18 : 1;
    var grow = ease ? (goal.r ? 0.1 : 0.05) : 1;   /* frosting back is slower than clearing */
    now.x += (goal.x - now.x) * move;
    now.y += (goal.y - now.y) * move;
    now.r += (goal.r - now.r) * grow;
    var settled = Math.abs(goal.x - now.x) < 0.5 && Math.abs(goal.y - now.y) < 0.5 && Math.abs(goal.r - now.r) < 0.5;
    if (settled) { now.x = goal.x; now.y = goal.y; now.r = goal.r; }
    paint();
    frame = settled ? 0 : requestAnimationFrame(step);
  }
  function aim(x, y, r) {
    if (now.r < 1) { now.x = x; now.y = y; }   /* fully frosted: start under the pointer */
    goal.x = x; goal.y = y; goal.r = r;
    if (!frame) frame = requestAnimationFrame(step);
  }
  function refreeze() { goal.r = 0; if (!frame) frame = requestAnimationFrame(step); }
  function defrostAt(e) {
    if (e.pointerType === 'touch') return;
    var box = sleeve.getBoundingClientRect();
    aim(e.clientX - box.left, e.clientY - box.top, 150);
  }
  sleeve.addEventListener('pointerenter', defrostAt);
  sleeve.addEventListener('pointermove', defrostAt);
  sleeve.addEventListener('pointerleave', refreeze);
  sleeve.addEventListener('focus', function () {   /* keyboard users get a clear spot in the middle */
    if (sleeve.matches(':focus-visible')) aim(sleeve.clientWidth / 2, sleeve.clientHeight * 0.38, 220);
  });
  sleeve.addEventListener('blur', refreeze);

  /* ---- Open / close: one motion, played forwards and backwards ---- */
  var GROW = 560;              /* panel height and page scroll */
  var STEP = 18;               /* stagger between photos */
  var EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  var busy = false;

  /* Have the grid's photos ready, so they don't pop in part-way through */
  function warm() {
    photos.forEach(function (p) { p.querySelector('img').loading = 'eager'; });
  }
  sleeve.addEventListener('pointerenter', warm);
  sleeve.addEventListener('focus', warm);

  function animated() { return motionOk() && !!tray.animate; }

  function swap(open) {
    tray.hidden = !open;
    sleeve.hidden = open;
    sleeve.setAttribute('aria-expanded', String(open));
  }

  function windowParts() { return sleeve.querySelectorAll('.sleeve-photos, .sleeve-front'); }

  /* Photos settle in first-to-last; backwards, they lift away last-to-first */
  function photoMotion(open) {
    var items = tray.querySelectorAll('.photo-grid li');
    return Array.prototype.map.call(items, function (li, i) {
      return li.animate(
        [{ opacity: 0, translate: '0 -16px', scale: 0.97 }, { opacity: 1, translate: '0 0', scale: 1 }],
        { duration: 420, delay: (open ? i : items.length - 1 - i) * STEP, easing: EASE,
          direction: open ? 'normal' : 'reverse', fill: 'both' });
    });
  }

  function fade(el, from, to, duration, delay) {
    return el.animate([{ opacity: from }, { opacity: to }], { duration: duration, delay: delay || 0, fill: 'both' });
  }

  /* Ease the panel between two heights while the page moves with it */
  function glide(h0, h1, y0, y1, wait, done) {
    tray.style.boxSizing = 'border-box';
    document.documentElement.style.overflowAnchor = 'none';
    function clip() { tray.style.overflow = 'clip'; }
    var start = 0;
    function frameStep(time) {
      if (!start) start = time;
      var p = Math.min((time - start) / GROW, 1);
      var e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      tray.style.height = h0 + (h1 - h0) * e + 'px';
      window.scrollTo({ top: y0 + (y1 - y0) * e, behavior: 'instant' });
      if (p < 1) requestAnimationFrame(frameStep);
      else done();
    }
    function go() { clip(); requestAnimationFrame(frameStep); }
    if (wait) setTimeout(go, wait);
    else { tray.style.height = h0 + 'px'; go(); }
  }

  function settle(running) {
    running.forEach(function (a) { a.cancel(); });
    tray.style.height = tray.style.overflow = tray.style.boxSizing = '';
    document.documentElement.style.overflowAnchor = '';
    busy = false;
  }

  function frostOver() {
    cancelAnimationFrame(frame);
    frame = 0;
    now.r = goal.r = 0;
    paint();
  }

  /* The window empties, the panel grows out of it, the photos settle in */
  function openTray() {
    if (busy) return;
    var title = document.getElementById('photo-tray-title');
    if (!animated()) {
      frostOver();
      swap(true);
      title.focus({ preventScroll: true });
      tray.scrollIntoView({ block: 'start', behavior: 'instant' });
      return;
    }
    busy = true;
    warm();
    var small = sleeve.offsetHeight;
    var leaving = Array.prototype.map.call(windowParts(), function (el) { return fade(el, 1, 0, 180); });

    leaving[0].onfinish = function () {
      frostOver();
      swap(true);
      leaving.forEach(function (a) { a.cancel(); });
      title.focus({ preventScroll: true });

      var full = tray.offsetHeight;
      var from = window.scrollY;
      var to = from + tray.getBoundingClientRect().top - 84;   /* just under the sticky header */
      to = Math.max(0, Math.min(to, document.documentElement.scrollHeight - window.innerHeight));

      var running = photoMotion(true);
      running.push(fade(tray.querySelector('.tray-head'), 0, 1, 220, 260));
      running.push(fade(tray.querySelector('.tray-foot'), 0, 1, 220, 640));
      glide(small, full, from, to, 0, function () {
        var last = running[photos.length - 1];
        function end() { settle(running); }
        if (last.playState === 'finished') end(); else last.onfinish = end;
      });
    };
  }

  /* The same, backwards: photos lift away, the panel draws up into the window */
  function closeTray() {
    if (busy) return;
    if (!animated()) {
      swap(false);
      sleeve.focus({ preventScroll: true });
      sleeve.scrollIntoView({ block: 'center', behavior: 'instant' });   /* land back where they started */
      return;
    }
    busy = true;
    tray.inert = true;

    var full = tray.offsetHeight;
    var top = tray.getBoundingClientRect().top;
    sleeve.hidden = false;                 /* measured and hidden again before anything paints */
    var small = sleeve.offsetHeight;
    sleeve.hidden = true;

    var from = window.scrollY;
    var to = from;
    if (top < 84 || top + small > window.innerHeight) to = from + top - Math.max(84, (window.innerHeight - small) / 2);
    to = Math.max(0, Math.min(to, document.documentElement.scrollHeight - (full - small) - window.innerHeight));

    var running = photoMotion(false);
    running.push(fade(tray.querySelector('.tray-foot'), 1, 0, 220));
    running.push(fade(tray.querySelector('.tray-head'), 1, 0, 220, 380));

    glide(full, small, from, to, 300, function () {
      swap(false);
      sleeve.focus({ preventScroll: true });
      tray.inert = false;
      settle(running);
      Array.prototype.forEach.call(windowParts(), function (el) {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
      });
    });
  }

  sleeve.addEventListener('click', openTray);
  Array.prototype.forEach.call(tray.querySelectorAll('[data-close-photos]'), function (b) {
    b.addEventListener('click', closeTray);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || tray.hidden || (viewer && viewer.open)) return;
    if (tray.contains(e.target) || e.target === document.body) closeTray();
  });

  /* ---- Viewer: only when a specific photo is chosen ---- */
  if (!viewer || typeof viewer.showModal !== 'function') return;
  var img   = viewer.querySelector('.viewer-img');
  var count = viewer.querySelector('.viewer-count');
  var index = 0;

  function show(i) {
    index = (i + photos.length) % photos.length;
    var p = photos[index];
    img.src = p.getAttribute('href');
    img.alt = p.querySelector('img').alt;
    count.textContent = img.alt + ' · ' + (index + 1) + ' of ' + photos.length;
  }

  photos.forEach(function (p, i) {
    p.addEventListener('click', function (e) {
      e.preventDefault();
      show(i);
      viewer.showModal();
    });
  });

  viewer.querySelector('.viewer-prev').addEventListener('click', function () { show(index - 1); });
  viewer.querySelector('.viewer-next').addEventListener('click', function () { show(index + 1); });

  viewer.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft')  { e.preventDefault(); show(index - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
  });

  /* Click on the dim area (the dialog itself) closes it */
  viewer.addEventListener('click', function (e) { if (e.target === viewer) viewer.close(); });

  viewer.addEventListener('close', function () {
    img.removeAttribute('src');
    photos[index].focus();   /* back to the photo they were on */
  });
})();
