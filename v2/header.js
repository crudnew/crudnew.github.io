/* ============================================================
   v2/header.js — behaviour for the sticky header.
   The header markup is plain HTML in each page; this file only wires:
     • current-page marking (aria-current)
     • small-screen menu (disclosure)
     • Display preferences panel + its three switches
       (dark mode, high contrast, reduce motion), saved in localStorage.
   Also exposes motionOk() for pages that animate.
============================================================ */

/* True when animation is allowed: the Display switch AND the OS preference. */
function motionOk() {
  return document.documentElement.getAttribute('data-motion') !== 'reduced' &&
         !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function savePref(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* storage blocked: preference lasts for this visit only */ }
}

function initHeader() {
  var root = document.documentElement;
  var header = document.querySelector('.site-header');
  if (!header) return;

  /* ---- Mark the current page link ---- */
  var here = location.pathname.replace(/\/index\.html$/, '/');
  header.querySelectorAll('[data-path]').forEach(function (a) {
    if (a.getAttribute('data-path') === here) a.setAttribute('aria-current', 'page');
  });

  /* ---- Small-screen menu ---- */
  var menuBtn = header.querySelector('.menu-btn');
  var nav = header.querySelector('.site-nav');

  function setMenu(open) {
    nav.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  }

  /* ---- Display preferences panel ---- */
  var displayBtn = header.querySelector('.display-btn');
  var panel = header.querySelector('.display-panel');

  function setPanel(open) {
    panel.hidden = !open;
    displayBtn.setAttribute('aria-expanded', String(open));
  }

  menuBtn.addEventListener('click', function () {
    setPanel(false);
    setMenu(!nav.classList.contains('is-open'));
  });
  displayBtn.addEventListener('click', function () {
    setMenu(false);
    setPanel(panel.hidden);
  });

  /* Close on outside click, Escape (focus returns to the trigger), or Tab out */
  document.addEventListener('pointerdown', function (e) {
    if (!header.contains(e.target)) { setMenu(false); setPanel(false); }
  });
  header.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!panel.hidden)                     { setPanel(false); displayBtn.focus(); }
    else if (nav.classList.contains('is-open')) { setMenu(false);  menuBtn.focus(); }
  });
  header.addEventListener('focusout', function (e) {
    if (e.relatedTarget && !header.contains(e.relatedTarget)) { setMenu(false); setPanel(false); }
  });
  window.matchMedia('(max-width: 880px)').addEventListener('change', function () { setMenu(false); });
  /* Tapping an on-page link (e.g. Work) should get the menu out of the way */
  nav.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a && /^\/?#/.test(a.getAttribute('href'))) setMenu(false);
  });

  /* ---- Switches ---- */
  var darkToggle     = document.getElementById('dark-toggle-btn');
  var contrastToggle = document.getElementById('contrast-toggle-btn');
  var motionToggle   = document.getElementById('motion-toggle-btn');

  darkToggle.setAttribute('aria-checked',     String(root.getAttribute('data-theme')    === 'dark'));
  contrastToggle.setAttribute('aria-checked', String(root.getAttribute('data-contrast') === 'high'));
  motionToggle.setAttribute('aria-checked',   String(root.getAttribute('data-motion')   === 'reduced'));

  darkToggle.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    savePref('theme', next);
    this.setAttribute('aria-checked', String(next === 'dark'));
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: next } }));
  });

  contrastToggle.addEventListener('click', function () {
    var next = root.getAttribute('data-contrast') === 'high' ? 'normal' : 'high';
    root.setAttribute('data-contrast', next);
    savePref('contrast', next);
    this.setAttribute('aria-checked', String(next === 'high'));
  });

  motionToggle.addEventListener('click', function () {
    var next = root.getAttribute('data-motion') === 'reduced' ? 'normal' : 'reduced';
    savePref('motion', next);
    this.setAttribute('aria-checked', String(next === 'reduced'));
    /* Reload so page scripts re-read the setting from the start */
    setTimeout(function () { location.reload(); }, 200);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHeader);
} else {
  initHeader();
}
