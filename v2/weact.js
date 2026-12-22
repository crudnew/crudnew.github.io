/* ============================================================
   v2/weact.js — WeAct case study: click an image to enlarge it,
   and step through the persona carousel.
============================================================ */
(function () {
  var box = document.getElementById('lightbox');
  var boxImg = document.getElementById('lightbox-img');
  var view = document.getElementById('lightbox-view');
  var boxDesc = document.getElementById('lightbox-desc');

  document.querySelectorAll('.zoom').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var img = btn.querySelector('img');
      boxImg.src = img.currentSrc || img.src;
      boxImg.alt = img.alt;
      /* The longer description travels with the picture into the viewer */
      var desc = document.getElementById(btn.getAttribute('aria-describedby'));
      boxDesc.textContent = desc ? desc.textContent : '';
      if (desc) boxImg.setAttribute('aria-describedby', 'lightbox-desc');
      else boxImg.removeAttribute('aria-describedby');
      /* data-zoom="full": a big diagram, shown large and scrollable */
      var full = btn.dataset.zoom === 'full';
      box.classList.toggle('is-full', full);
      box.classList.toggle('is-navy', btn.dataset.stage === 'navy');
      box.style.setProperty('--natural', img.getAttribute('width') + 'px');
      boxImg.style.minWidth = full && btn.dataset.min ? btn.dataset.min + 'px' : '';
      if (full) {
        view.tabIndex = 0;   /* so arrow keys can scroll it */
        view.setAttribute('role', 'group');
        view.setAttribute('aria-labelledby', 'lightbox-img');
      } else {
        ['tabindex', 'role', 'aria-labelledby'].forEach(function (a) { view.removeAttribute(a); });
      }
      box.showModal();
      view.scrollTo(0, 0);
    });
  });
  document.getElementById('lightbox-close').addEventListener('click', function () { box.close(); });
  /* A click on the dimmed area closes it; so does a click on a fitted picture.
     A scrollable diagram stays open while it is being read. */
  box.addEventListener('click', function (e) {
    if (e.target === box || (e.target === boxImg && !box.classList.contains('is-full'))) box.close();
  });

  /* ---- Persona carousel ---- */
  var track = document.querySelector('.persona-track');
  var slides = track.children;
  var current = 0;

  /* Off-screen personas are inert, so Tab can't land on something hidden */
  function show(index) {
    current = (index + slides.length) % slides.length;
    track.style.transform = 'translateX(-' + current * 100 + '%)';
    Array.prototype.forEach.call(slides, function (slide, i) { slide.inert = i !== current; });
  }

  document.querySelectorAll('.carousel-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { show(current + Number(btn.dataset.dir)); });
  });
  show(0);

  document.getElementById('back-to-top').addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: motionOk() ? 'smooth' : 'auto' });
  });
})();
