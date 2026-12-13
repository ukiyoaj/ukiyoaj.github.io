(() => {
  'use strict';

  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tactile = matchMedia('(hover: none)').matches;

  // Le nom s'écrit en caractères ASCII qui se stabilisent un par un
  if (!calme) {
    const signes = '#%&@*+=?/<>~^$';
    document.querySelectorAll('[data-brouille]').forEach((mot, m) => {
      const final = mot.textContent;
      const debut = performance.now() + m * 180;
      const etape = (t) => {
        const fini = Math.floor((t - debut) / 70);
        mot.textContent = [...final].map((c, i) => (i < fini ? c : signes[(Math.random() * signes.length) | 0])).join('');
        if (fini <= final.length) requestAnimationFrame(etape);
        else mot.textContent = final;
      };
      requestAnimationFrame(etape);
    });
  }

  // Les blocs apparaissent quand on arrive dessus
  const blocs = document.querySelectorAll('.apparait');
  if (calme || !('IntersectionObserver' in window)) {
    blocs.forEach((b) => b.classList.add('vu'));
  } else {
    const obs = new IntersectionObserver((entrees) => {
      entrees.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('vu'); obs.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    blocs.forEach((b) => obs.observe(b));
  }

  // L'essaim lumineux du haut de page suit la souris
  const canvas = document.getElementById('essaim');
  const zone = document.querySelector('.accueil');
  if (!canvas || calme) return;
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) return;

  const COULEURS = ['#ff8fb8', '#ffcf6b', '#c49bff', '#fff0f5'];
  const POIDS = [0.4, 0.28, 0.2, 0.12];
  const N = innerWidth > 900 && !tactile ? 3200 : 1000;

  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, `
    attribute vec2 aPos; attribute vec4 aCol; uniform vec2 uRes; varying vec4 vCol;
    void main() { vec2 p = aPos / uRes * 2.0 - 1.0; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); vCol = aCol; }`));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `
    precision mediump float; varying vec4 vCol; void main() { gl_FragColor = vCol; }`));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  const aCol = gl.getAttribLocation(prog, 'aCol');
  const uRes = gl.getUniformLocation(prog, 'uRes');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.enableVertexAttribArray(aPos);
  gl.enableVertexAttribArray(aCol);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 24, 0);
  gl.vertexAttribPointer(aCol, 4, gl.FLOAT, false, 24, 8);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  const pal = COULEURS.flatMap((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
  const x = new Float32Array(N), y = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N);
  const dx = new Float32Array(N), dy = new Float32Array(N), R = new Float32Array(N), A = new Float32Array(N);
  const K = new Float32Array(N), L = new Float32Array(N), S = new Float32Array(N), C = new Uint8Array(N);
  const verts = new Float32Array(N * 36);
  let W = 0, H = 0;

  const boutons = zone.querySelector('.boutons');
  const large = () => W > 900;
  // Sur grand écran l'essaim se pose à droite du texte, sinon dans l'espace libre sous les boutons
  const libre = () => {
    const haut = boutons.getBoundingClientRect().bottom - zone.getBoundingClientRect().top;
    return { haut, place: Math.max(120, H - haut - 40) };
  };
  const maison = () => {
    if (large()) return { x: W * 0.72, y: H * 0.46 };
    const l = libre();
    return { x: W * 0.5, y: l.haut + l.place / 2 };
  };
  const souris = { x: 0, y: 0, lx: 0, ly: 0, sx: 0, sy: 0, derniere: -1e9, vitesse: 0 };

  function redimensionner() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = zone.clientWidth; H = zone.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, W, H);
    const base = large() ? Math.min(W, H) * 0.95 : Math.min(W * 0.8, libre().place * 1.15);
    for (let i = 0; i < N; i++) R[i] = base * (0.09 + 0.26 * Math.sqrt((i * 0.618) % 1));
  }

  for (let i = 0; i < N; i++) {
    A[i] = Math.random() * Math.PI * 2;
    K[i] = 6 + Math.random() * 16;
    S[i] = 0.6 + Math.random() * 0.9;
    L[i] = 6 + Math.random() * 9;
    let r = Math.random(), c = 0;
    while (c < 3 && (r -= POIDS[c]) > 0) c++;
    C[i] = c;
    dx[i] = Math.cos(A[i]); dy[i] = Math.sin(A[i]);
  }
  redimensionner();
  const m = maison();
  souris.x = souris.sx = souris.lx = m.x;
  souris.y = souris.sy = souris.ly = m.y;
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.max(W, H) * (0.6 + Math.random() * 0.5);
    x[i] = m.x + Math.cos(a) * d; y[i] = m.y + Math.sin(a) * d;
  }

  zone.addEventListener('pointermove', (e) => {
    const b = zone.getBoundingClientRect();
    souris.x = e.clientX - b.left; souris.y = e.clientY - b.top; souris.derniere = performance.now();
  }, { passive: true });
  zone.addEventListener('pointerleave', () => { const p = maison(); souris.x = p.x; souris.y = p.y; });
  zone.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button')) return;
    const b = zone.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
    for (let i = 0; i < N; i++) {
      const ex = x[i] - px, ey = y[i] - py, d = Math.hypot(ex, ey) + 20;
      const f = (500 + Math.random() * 900) / Math.sqrt(d / 60);
      vx[i] += ex / d * f; vy[i] += ey / d * f;
    }
  });
  addEventListener('resize', () => { redimensionner(); const p = maison(); souris.x = p.x; souris.y = p.y; });

  let anneau = 1, rot = 0, temps = 0;
  function simuler(dt) {
    const repos = performance.now() - souris.derniere > 380 && souris.vitesse < 80;
    anneau += ((repos ? 1 : 0) - anneau) * (1 - Math.exp(-dt * (repos ? 1.8 : 6)));
    rot += dt * (0.35 + anneau * 0.25);
    temps += dt;
    const amort = 1.6 + anneau * 3.4, raideur = 0.9 + anneau * 0.3;
    const contraction = anneau + (1 - anneau) * 0.45, ondule = (1 - anneau) * 40;
    for (let i = 0; i < N; i++) {
      const a = A[i] + rot * S[i], ca = Math.cos(a), sa = Math.sin(a);
      const rr = R[i] * contraction, w = ondule * Math.sin(temps * 2 + i * 0.37);
      const k = K[i] * raideur;
      vx[i] += ((souris.sx + ca * rr - sa * w - x[i]) * k - vx[i] * amort) * dt;
      vy[i] += ((souris.sy + sa * rr + ca * w - y[i]) * k - vy[i] * amort) * dt;
      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      const v = Math.hypot(vx[i], vy[i]);
      let ux = v > 1 ? vx[i] / v : dx[i], uy = v > 1 ? vy[i] / v : dy[i];
      const wr = anneau * anneau * (v < 260 ? 1 : 0.3);
      ux = ux * (1 - wr) + ca * wr; uy = uy * (1 - wr) + sa * wr;
      const b = 1 - Math.exp(-dt * 12);
      const nx = dx[i] + (ux - dx[i]) * b, ny = dy[i] + (uy - dy[i]) * b, n = Math.hypot(nx, ny) || 1;
      dx[i] = nx / n; dy[i] = ny / n;
    }
  }

  function sommet(o, px, py, c, a, clair) {
    verts[o] = px; verts[o + 1] = py;
    for (let j = 0; j < 3; j++) verts[o + 2 + j] = pal[c + j] + (1 - pal[c + j]) * clair;
    verts[o + 5] = a;
    return o + 6;
  }
  function dessiner() {
    let o = 0;
    for (let i = 0; i < N; i++) {
      const len = L[i] * (1 + Math.min(1.8, Math.hypot(vx[i], vy[i]) / 450));
      const hx = x[i] + dx[i] * len * 0.3, hy = y[i] + dy[i] * len * 0.3;
      const qx = x[i] - dx[i] * len, qy = y[i] - dy[i] * len;
      const px = -dy[i] * 1.25, py = dx[i] * 1.25, c = C[i] * 3;
      o = sommet(o, qx - px * 0.3, qy - py * 0.3, c, 0.1, 0);
      o = sommet(o, qx + px * 0.3, qy + py * 0.3, c, 0.1, 0);
      o = sommet(o, hx + px, hy + py, c, 0.9, 0.2);
      o = sommet(o, qx - px * 0.3, qy - py * 0.3, c, 0.1, 0);
      o = sommet(o, hx + px, hy + py, c, 0.9, 0.2);
      o = sommet(o, hx - px, hy - py, c, 0.9, 0.2);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, N * 6);
  }

  let visible = false, enCours = false, t0 = 0;
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !enCours) { enCours = true; t0 = performance.now(); requestAnimationFrame(boucle); }
  }).observe(zone);

  function boucle(t) {
    if (!visible) { enCours = false; return; }
    const dt = Math.min(0.05, (t - t0) / 1000);
    t0 = t;
    const lisse = 1 - Math.exp(-dt * 14);
    souris.sx += (souris.x - souris.sx) * lisse;
    souris.sy += (souris.y - souris.sy) * lisse;
    const vit = Math.hypot(souris.x - souris.lx, souris.y - souris.ly) / Math.max(dt, 0.001);
    souris.lx = souris.x; souris.ly = souris.y;
    souris.vitesse += (vit - souris.vitesse) * Math.min(1, dt * 6);
    const pas = dt > 1 / 50 ? 2 : 1;
    for (let p = 0; p < pas; p++) simuler(dt / pas);
    dessiner();
    requestAnimationFrame(boucle);
  }
})();
