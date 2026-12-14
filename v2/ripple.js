/* ============================================================
   v2/ripple.js — click or tap anywhere in the homepage hero and a water
   ripple spreads out from that spot, then settles. Holding the mouse down
   keeps the ripples coming, and their source follows the pointer.

   At rest nothing runs and the hero is plain CSS. During a ripple a WebGL
   canvas stands in for the hero's background: the same gradient, glows and
   grain, painted once into a texture and then bent by the shader. Text and
   buttons are not touched. The canvas stays see-through where the hero fades
   out, so the real page backdrop shows behind it.

   The painting below mirrors .hero, .hero::before and .hero::after in
   home.css. Change them together.

   Off for reduced motion, high contrast, and browsers without WebGL2.
============================================================ */
(function () {
  var hero = document.querySelector('.hero');
  if (!hero || !window.WebGL2RenderingContext) return;

  /* ---- Tuning (distances are fractions of the hero's width) ---- */
  var TILT = 1.6;             // ring width : height; 1 is top-down, higher looks more angled
  var SMALLEST = 600;         // px; narrower heroes keep rings sized as if this wide
  var STRENGTH = 0.15;        // how far the background bends
  var RINGS = 5;              // ripples per unit of distance
  var PERIOD = 2.4;           // seconds between ripples while held
  var SPREAD = 0.3;           // distance per second a ripple travels
  var LENGTH = 0.4;           // width of the band of rings one click sends out
  var EDGE = 0.15;            // softness of that band's inner and outer edges
  var MAX_DROPS = 6;          // ripples on screen at once

  var WAVE = 2 * Math.PI * RINGS;
  var HELD_RATE = 2 * Math.PI / PERIOD;
  var FREE_RATE = SPREAD * WAVE;   // once let go, the rings ride out with the calm

  var root = document.documentElement;
  var reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  var canvas, gl, uniforms, texture, textureKey;
  var glow = new Image(), grain = new Image(), loaded = 0;
  var drops = [];             // { x, y, radius, tail, free, phase }
  var held = null;            // the drop under a pressed mouse or pen
  var pointer = { x: 0, y: 0, type: 'mouse' };
  var solid = [1, 1];
  var stretch = [1, 1];       // hero position (0-1) to distance across the tilted water
  var frame = 0, last = 0;

  function allowed() {
    return motionOk() && root.getAttribute('data-contrast') !== 'high';
  }

  /* ---- Source images ---- */
  function onLoad() { loaded += 1; }
  glow.onload = grain.onload = onLoad;
  glow.src = new URL('../assets/shared/glow-hero.svg', document.currentScript.src).href;
  var grainValue = getComputedStyle(hero).getPropertyValue('--grain-light').match(/url\(\s*"(.*)"\s*\)/);
  if (!grainValue) return;
  grain.src = grainValue[1];

  /* ---- Paint the hero background into a 2D canvas ---- */
  function layer(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function vertical(ctx, h, stops) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(function (s) { g.addColorStop(Math.min(1, Math.max(0, s[0] / h)), s[1]); });
    return g;
  }

  function paint(w, h, scale, fade) {
    var style = getComputedStyle(hero);
    var base = layer(w, h), ctx = base.getContext('2d');

    function color(name) {                       // normalised to #rrggbb
      ctx.fillStyle = style.getPropertyValue(name).trim();
      return ctx.fillStyle;
    }
    var sky1 = color('--sky-1'), sky2 = color('--sky-2'), sky3 = color('--sky-3');
    var glowColor = color('--glow-hero');
    function sky3At(alpha) {
      var n = parseInt(sky3.slice(1), 16);
      return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
    }

    var stops = [[0, sky1], [h - fade * 1.5, sky2], [h - fade, sky3]];
    [0.97, 0.9, 0.78, 0.65, 0.5, 0.35, 0.22, 0.1, 0.03, 0].forEach(function (alpha, i) {
      stops.push([h - fade * (0.9 - i * 0.1), sky3At(alpha)]);
    });
    ctx.fillStyle = vertical(ctx, h, stops);
    ctx.fillRect(0, 0, w, h);

    var fadeMask = [[h - fade, '#000'], [h - fade * 0.7, 'rgba(0,0,0,0.78)'],
                    [h - fade * 0.3, 'rgba(0,0,0,0.22)'], [h, 'rgba(0,0,0,0)']];

    function faded(fill, shape) {
      var c = layer(w, h), x = c.getContext('2d');
      x.fillStyle = fill;
      x.fillRect(0, 0, w, h);
      x.globalCompositeOperation = 'destination-in';
      if (shape) x.drawImage(shape, 0, 0, w, h);
      x.fillStyle = vertical(x, h, fadeMask);
      x.fillRect(0, 0, w, h);
      return c;
    }

    ctx.drawImage(faded(glowColor, glow), 0, 0);

    var tile = layer(Math.round(200 * scale), Math.round(200 * scale));
    tile.getContext('2d').drawImage(grain, 0, 0, tile.width, tile.height);
    ctx.globalAlpha = 0.14;
    ctx.drawImage(faded(ctx.createPattern(tile, 'repeat'), null), 0, 0);

    return base;
  }

  /* ---- WebGL ---- */
  var VERTEX = [
    '#version 300 es',
    'in vec2 pos;',
    'out vec2 vUv;',
    'void main() {',
    '  vUv = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5);',
    '  gl_Position = vec4(pos, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAGMENT = [
    '#version 300 es',
    'precision highp float;',
    'uniform sampler2D tex;',
    'uniform vec4 drops[' + MAX_DROPS + '];',     // x, y: source; z: outer edge; w: inner edge
    'uniform float phases[' + MAX_DROPS + '];',
    'uniform vec2 solid;',
    'uniform vec2 stretch;',
    'in vec2 vUv;',
    'out vec4 color;',
    'void main() {',
    '  float strength = ' + STRENGTH.toFixed(6) + ';',
    '  vec2 offset = vec2(0.0);',
    '  for (int i = 0; i < ' + MAX_DROPS + '; i++) {',
    '    vec2 rel = (vUv - drops[i].xy) * stretch;',
    '    float d = length(rel);',
    '    float area = (1.0 - smoothstep(drops[i].z - ' + EDGE.toFixed(6) + ', drops[i].z, d))',
    '      * smoothstep(drops[i].w, drops[i].w + ' + EDGE.toFixed(6) + ', d)',
    '      * smoothstep(0.0, 0.06, d);',
    '    vec2 dir = d > 0.0001 ? rel / d : vec2(0.0);',
    '    offset += dir * strength * area * sin(' + WAVE.toFixed(6) + ' * d - phases[i]);',
    '  }',
    /* overlapping ripples never bend further than a single one */
    '  offset *= min(1.0, strength / max(length(offset), 0.0001));',
    '  vec4 bent = texture(tex, vUv + offset / stretch);',
    /* behind the text, never let the page show through: keeps white text readable */
    '  vec4 still = textureLod(tex, vUv, 0.0);',
    '  float keep = 1.0 - smoothstep(solid.x, solid.y, vUv.y);',
    '  float lost = max(still.a - bent.a, 0.0);',
    '  color = bent + still / max(still.a, 0.0001) * lost * keep;',
    /* ease back to the resting fade at the bottom, so the canvas edge never shows */
    '  float cap = mix(1.0, still.a, smoothstep(solid.y - 0.08, 0.98, vUv.y));',
    '  color *= min(1.0, cap / max(color.a, 0.0001));',
    '}'
  ].join('\n');

  function setUp() {
    canvas = document.createElement('canvas');
    canvas.className = 'hero-ripple';
    canvas.setAttribute('aria-hidden', 'true');
    gl = canvas.getContext('webgl2', { antialias: false });
    if (!gl) return false;

    var program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (s) {
      var shader = gl.createShader(s[0]);
      gl.shaderSource(shader, s[1]);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var pos = gl.getAttribLocation(program, 'pos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    uniforms = {};
    ['drops', 'phases', 'solid', 'stretch'].forEach(function (name) {
      uniforms[name] = gl.getUniformLocation(program, name);
    });

    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    var sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    canvas.addEventListener('webglcontextlost', function () {
      stop();
      canvas.remove();
      gl = null;
      textureKey = null;
    });
    hero.insertBefore(canvas, hero.firstChild);
    return true;
  }

  /* Size the canvas to the hero; repaint only if something changed */
  function prepare() {
    if (!gl && !setUp()) return false;
    var box = hero.getBoundingClientRect();
    var scale = Math.min(window.devicePixelRatio || 1, 2,
                         gl.getParameter(gl.MAX_TEXTURE_SIZE) / Math.max(box.width, box.height));
    var w = Math.round(box.width * scale), h = Math.round(box.height * scale);
    var fade = parseFloat(getComputedStyle(hero).paddingBottom);
    solid = [1 - fade / box.height, 1 - fade * 0.5 / box.height];
    var unit = Math.max(box.width, SMALLEST);
    stretch = [box.width / unit, box.height * TILT / unit];

    var key = [w, h, fade, root.getAttribute('data-theme')].join();
    if (key !== textureKey) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint(w, h, w / box.width, fade * h / box.height));
      gl.generateMipmap(gl.TEXTURE_2D);
      textureKey = key;
    }
    return true;
  }

  /* ---- Animation ---- */
  var uniformDrops = new Float32Array(MAX_DROPS * 4);
  var uniformPhases = new Float32Array(MAX_DROPS);

  function tick(now) {
    var dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
    last = now;

    if (held) {                 // the source glides after the pointer
      var box = hero.getBoundingClientRect(), ease = Math.min(1, dt * 12);
      held.x += ((pointer.x - box.left) / box.width - held.x) * ease;
      held.y += ((pointer.y - box.top) / box.height - held.y) * ease;
    }

    drops.forEach(function (drop) {
      var free = drop !== held;
      drop.radius += SPREAD * dt;
      /* the calm centre opens once let go, after at least one band has gone out */
      if (free && drop.radius >= LENGTH - EDGE) drop.tail += SPREAD * dt;
      drop.free += ((free ? 1 : 0) - drop.free) * Math.min(1, dt * 4);
      drop.phase = (drop.phase + (HELD_RATE + (FREE_RATE - HELD_RATE) * drop.free) * dt) % (2 * Math.PI);
    });
    /* done once the calm centre has passed the far corner */
    drops = drops.filter(function (drop) {
      return drop === held || drop.tail < Math.hypot(Math.max(drop.x, 1 - drop.x) * stretch[0],
                                                     Math.max(drop.y, 1 - drop.y) * stretch[1]);
    });
    if (!drops.length) { stop(); return; }

    uniformDrops.fill(0);      // an empty slot has no width, so it draws nothing
    drops.forEach(function (drop, i) {
      uniformDrops.set([drop.x, drop.y, drop.radius, drop.tail], i * 4);
      uniformPhases[i] = drop.phase;
    });
    gl.uniform4fv(uniforms.drops, uniformDrops);
    gl.uniform1fv(uniforms.phases, uniformPhases);
    gl.uniform2f(uniforms.solid, solid[0], solid[1]);
    gl.uniform2f(uniforms.stretch, stretch[0], stretch[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    hero.classList.add('is-rippling');
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    drops = [];
    held = null;
    hero.classList.remove('is-rippling');
  }

  /* Start a ripple at the pointer; returns it, or null if ripples are off */
  function drip() {
    if (loaded < 2 || !allowed() || !prepare()) return null;
    var box = hero.getBoundingClientRect();
    var drop = {
      x: (pointer.x - box.left) / box.width,
      y: (pointer.y - box.top) / box.height,
      radius: 0, tail: -EDGE, free: 0, phase: 0
    };
    if (drops.length === MAX_DROPS) drops.shift();
    drops.push(drop);
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    return drop;
  }

  function release() { held = null; }

  function track(e) {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  }

  /* Mouse and pen: ripple on press, keep going while held. Touch is left to
     `click`, so swiping to scroll never sets one off. */
  hero.addEventListener('pointerdown', function (e) {
    pointer.type = e.pointerType;
    if (e.pointerType === 'touch' || e.button !== 0 || e.ctrlKey) return;
    track(e);
    held = drip();
  });
  /* A drag that starts on the background shouldn't highlight the hero text */
  hero.addEventListener('mousedown', function (e) {
    if (held && !e.target.closest('h1, p, li')) e.preventDefault();
  });
  hero.addEventListener('click', function (e) {
    /* detail 0 is keyboard activation: there is no spot to start from */
    if (pointer.type !== 'touch' || e.detail === 0) return;
    track(e);
    drip();
  });
  window.addEventListener('pointermove', function (e) {
    if (!held) return;
    if (e.buttons === 0) release(); else track(e);   // button let go out of view
  });
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('contextmenu', release);
  window.addEventListener('blur', release);

  /* Anything that changes what the canvas should look like ends the ripple */
  new MutationObserver(stop).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-contrast', 'data-motion'] });
  reducedQuery.addEventListener('change', stop);
  window.addEventListener('resize', stop);
  window.addEventListener('pagehide', stop);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) stop();
    }).observe(hero);
  }
})();
