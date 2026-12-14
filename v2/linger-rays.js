/* ============================================================
   v2/linger-rays.js — underwater sun rays behind the Linger hero.

   A web port of the ray math in Figma's "Light rays" shader, using the
   settings from the design frame. Draws only the light; the water color is
   plain CSS (linger.css), so without WebGL the hero still looks right.

   Stays still when motion is reduced, is skipped in high contrast, and
   pauses while the hero is off screen. Needs header.js (motionOk).
============================================================ */
(function () {
  var hero = document.querySelector('.hero');
  if (!hero) return;

  var canvas = document.createElement('canvas');
  canvas.className = 'hero-rays';
  canvas.setAttribute('aria-hidden', 'true');
  var gl = canvas.getContext('webgl');
  if (!gl) return;
  hero.prepend(canvas);

  var vertex = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';

  var fragment = [
    'precision highp float;',
    'uniform vec2 res;',
    'uniform float time;',
    /* Figma sliders: speed 0.22, spread 0.61, density 0.75, softness 0.34,
       color blend 0.36. Light raised and dimmed a little (-0.42 / 0.085,
       from -0.32 / 0.105) so the hero text stays readable. */
    'const float LIGHT_Y = -0.42;',
    'const float INTENSITY = 0.085;',
    'const float SPREAD = 0.61;',
    'const float SPEED = 1.036;',
    'const float DETAIL = 2.297;',
    'const float BASE = 0.554;',
    'const float SWING = 0.518;',
    'const vec3 COLOR_A = vec3(0.62, 0.95, 0.94);',
    'const vec3 COLOR_B = vec3(0.26, 0.82, 0.90);',

    'float ray(vec2 s, float reach, float a, float b, float speed) {',
    '  float d = length(s);',
    '  float c = s.y / max(d, 0.0001);',
    '  float wave = (0.15 * sin(c * a + time * speed) + 0.20 * cos(-c * b + time * speed)) / 0.35;',
    '  float band = clamp(BASE + SWING * wave, 0.0, 1.0);',
    '  float near = clamp((reach - d) / reach, 0.5, 1.0);',
    '  float fade = 1.0 - smoothstep(reach * 0.35, reach, d);',
    '  float pulse = 1.0 - 0.16 * sin(time * speed * 0.55 + a * 0.1) - 0.07 * sin(time * speed * 1.27 + b * 0.1);',
    '  return band * near * fade * pulse;',
    '}',

    'void main() {',
    '  vec2 uv = vec2(gl_FragCoord.x / res.x, 1.0 - gl_FragCoord.y / res.y);',
    '  float shortest = min(res.x, res.y);',
    '  vec2 square = res / shortest;',
    '  vec2 s = uv * square - vec2(0.5, LIGHT_Y) * square;',
    '  float d = length(s);',
    '  float reach = 0.94 * (res.y / shortest) * 2.0;',
    '  float halfArc = mix(0.16, 3.14159 * 1.7, SPREAD);',
    '  float cone = 1.0 - smoothstep(halfArc * 0.6, halfArc, abs(atan(-s.x, s.y)));',
    '  float one = ray(s, reach, 36.2214 * DETAIL, 21.11349 * DETAIL, SPEED) * cone;',
    '  float two = ray(s, reach, 22.3991 * DETAIL, 18.0234 * DETAIL, SPEED * 0.2) * cone;',
    '  float bright = mix(0.5, 4.0, INTENSITY) * 0.4 / pow(max(d / reach, 0.001), 1.7);',
    '  vec3 light = (COLOR_A * one * 0.32 + COLOR_B * two * 0.68) * 0.9 * bright;',
    /* The light dies out before the water meets the page */
    '  light = clamp(light * (1.0 - smoothstep(0.55, 0.92, uv.y)), 0.0, 1.0);',
    '  gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));',
    '}'
  ].join('\n');

  function compile(type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  var program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { canvas.remove(); return; }
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(program, 'res');
  var uTime = gl.getUniformLocation(program, 'time');
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var visible = true;
  var frame = 0;

  function draw(ms) {
    /* The rays are soft, so a smaller drawing buffer looks the same and costs less */
    var w = Math.max(1, Math.round(canvas.clientWidth * 0.6));
    var h = Math.max(1, Math.round(canvas.clientHeight * 0.6));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uRes, w, h);
    gl.uniform1f(uTime, motionOk() ? ms * 0.001 : 4.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(ms) {
    draw(ms);
    frame = requestAnimationFrame(tick);
  }

  /* Animate only when it can be seen and motion is allowed; otherwise hold one frame */
  function update() {
    cancelAnimationFrame(frame);
    if (root.getAttribute('data-contrast') === 'high') return;
    if (visible && motionOk()) frame = requestAnimationFrame(tick);
    else frame = requestAnimationFrame(draw);
  }

  new IntersectionObserver(function (entries) {
    visible = entries[0].isIntersecting;
    update();
  }).observe(hero);
  new ResizeObserver(update).observe(hero);
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ['data-contrast', 'data-motion'] });
  reduced.addEventListener('change', update);
})();
