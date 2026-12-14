/* ============================================================
   v2/linger.js — Linger case study: click an image to enlarge it, and load
   the Figma prototype only when asked (it is a heavy embed).
============================================================ */
(function () {
  var box = document.getElementById('lightbox');
  var boxImg = document.getElementById('lightbox-img');

  document.querySelectorAll('.zoom').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var img = btn.querySelector('img');
      boxImg.src = img.currentSrc || img.src;
      boxImg.alt = img.alt;
      box.showModal();
    });
  });
  document.getElementById('lightbox-close').addEventListener('click', function () { box.close(); });
  /* A click on the dimmed area or the picture closes it too */
  box.addEventListener('click', function (e) { if (e.target === box || e.target === boxImg) box.close(); });

  var tabs = document.querySelectorAll('.proto-tab');
  var poster = document.getElementById('proto-poster');
  var frame = document.getElementById('proto-iframe');
  var openLink = document.getElementById('proto-open-link');

  function show(tab) {
    tabs.forEach(function (t) { t.setAttribute('aria-pressed', String(t === tab)); });
    openLink.href = tab.dataset.open;
    poster.hidden = true;
    frame.hidden = false;
    frame.src = tab.dataset.src;
  }

  tabs.forEach(function (tab) { tab.addEventListener('click', function () { show(tab); }); });
  poster.addEventListener('click', function () {
    show(document.querySelector('.proto-tab[aria-pressed="true"]'));
    frame.focus();
  });
})();
