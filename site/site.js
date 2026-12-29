'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (a, b, x) => clamp((x - a) / (b - a));
const ease = (a, b, x) => { const u = ramp(a, b, x); return u * u * (3 - 2 * u); };
const out = (a, b, x) => 1 - (1 - ramp(a, b, x)) ** 3;
const desk = () => innerWidth >= 900 && innerWidth >= innerHeight;

// ---------- Cena presa: progresso suavizado de 0 a "len" telas ----------
const scenes = [];
function pin(sel, len, draw) {
  const el = $(sel);
  el.style.setProperty('--len', len);
  const s = { el, stage: $('.stage', el), len, draw, u: 0, goal: 0, seen: false, dirty: true, live: false };
  scenes.push(s);
  return s;
}
// Seções soltas que só precisam saber quanto já passou pela tela (--p de 0 a 1)
const soltas = $$('[data-p]').map((el) => ({ el, p: 0, goal: 0 }));
const fala = $('.falar');
const corridas = $$('main > section:not(.preso):not(.roda), .insta');
function read() {
  const H = innerHeight;
  document.body.classList.toggle('form', fala.getBoundingClientRect().top < 90);
  document.body.classList.toggle('livre', corridas.some((e) => { const r = e.getBoundingClientRect(); return r.top < 60 && r.bottom > 60; }));
  for (const s of scenes) {
    const r = s.el.getBoundingClientRect(), h = s.stage.offsetHeight;
    s.seen = r.top < H * 1.1 && r.bottom > 0;
    s.goal = clamp(-r.top / Math.max(1, r.height - h * (s.el.classList.contains('fica') ? 2 : 1))) * s.len;
  }
  for (const s of soltas) { const r = s.el.getBoundingClientRect(); s.goal = clamp((H - r.top) / (H + r.height)); }
}
let last = 0, lento = 0, nit = 1;
function tick(t) {
  const raw = t - last, dt = Math.min(0.05, raw / 1000 || 0.016);
  last = t;
  for (const s of scenes) {
    if (!s.seen) { if (s.troca) s.u = s.troca(0, true); else s.u = s.goal; continue; }
    const before = s.u;
    if (s.troca) { s.u = s.troca(dt); if (s.dirty || s.u !== before || s.live) { s.dirty = false; s.draw(s.u, t / 1000); } continue; }
    s.u = Math.abs(s.goal - s.u) < 0.0006 ? s.goal : mix(s.u, s.goal, 1 - Math.exp(-dt * 9));
    // com limite de velocidade, uma rolagem forte não atropela a cena
    if (s.vel && !calm) { const lim = s.vel * dt * Math.max(1, Math.abs(s.goal - before)); s.u = clamp(s.u, before - lim, before + lim); }
    if (s.dirty || s.u !== before || s.live) { s.dirty = false; s.draw(s.u, t / 1000); }
  }
  for (const q of rodas) q.passo(t / 1000, dt, raw / 1000 || 0.016);
  for (const s of soltas) {
    if (s.p === s.goal) continue;
    s.p = Math.abs(s.goal - s.p) < 0.0008 ? s.goal : mix(s.p, s.goal, 1 - Math.exp(-dt * 10));
    s.el.style.setProperty('--p', s.p.toFixed(4));
  }
  // Aparelho lento: as vitrines baixam a resolução em vez de engasgar
  if (raw < 250 && (vitrines.some((v) => v.s.seen) || rodas.some((v) => v.visto) || Object.values(filmes).some((f) => f.s.seen))) { lento = mix(lento, t < 4000 ? 16 : Math.min(raw, 60), 0.02); if (lento > 28 && nit > 0.75) { nit *= 0.85; lento = 0; vitrines.forEach((v) => v.lay()); rodas.forEach((v) => v.lay()); Object.values(filmes).forEach((f) => f.lay()); } }
  requestAnimationFrame(tick);
}
function show(el, a, up = 26) { el.style.opacity = a.toFixed(3); el.style.visibility = a < 0.02 ? 'hidden' : 'visible'; el.style.marginTop = ((1 - a) * up).toFixed(1) + 'px'; }

// ---------- 1. Vitrine: a foto vira a letra e o produto sobe ----------
// tipo mão: ice/top/cx dizem onde o gelado começa, quanto ocupa e onde fica o centro dele no recorte
// tipo mesa: itens posicionados numa caixa de largura 1 (asp = largura / altura da caixa)
const PASSO = 1.02, CAP = 0.862;
const RECHEIOS = [
  { c: '#12a09b', t: '#fff4e2', foto: 'f9', pic: 'p-paleta', ice: 0.7324, top: 0.001, cx: 0.5753, nome: ['PALE', 'TA'], extra: ['MEXICANA'], sabor: ['Morango', 'com creme', 'de avelã'] },
  { c: '#64270f', t: '#ffd94a', foto: 'f28', pic: 'p-banana', ice: 0.828, top: 0.001, cx: 0.585, nome: ['BANA', 'NA'], chama: [[0.5, 0.235, -1, ['Recheio de', 'Chocotella'], -1, 't']] },
  { c: '#b0162a', t: '#fff1d6', foto: 'f23', pic: 'p-ninhotruf', ice: 0.865, top: 0.001, cx: 0.36, ra: 0.7183, nome: ['NINHO', 'TRUFADO'], linhas: true, borda: true, chama: [[0.36, 0.265, 1, ['Recheio', 'de trufa']]] },
  { c: '#3b1a5e', t: '#fff1d6', foto: 'f19', pic: 'p-brigadeiro', ice: 0.6541, top: 0.001, cx: 0.2521, ra: 0.5379, nome: ['BRIGA', 'DEIRO', 'BRANCO'], borda: true, junto: true },
  { c: '#2f9ad6', t: '#ffffff', foto: 'f14', pic: 'p-kicoco', ice: 0.7232, top: 0.001, cx: 0.5017, corpo: 0.55, nome: ['KI', 'COCO'], antes: 'MINI PALETA', chama: [[0.36, 0.25, -1, ['Coco'], 1, 't'], [0.8, 0.34, 1, ['Chocolate'], 1, 'b']] },
];
const imgs = {}, vitrines = [];
function img(n) {
  if (imgs[n] === undefined) {
    imgs[n] = null;
    const im = new Image();
    im.onload = () => (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { imgs[n] = im; vitrines.forEach((v) => v.suja()); rodas.forEach((v) => v.suja()); });
    im.src = `img/${n}.webp`;
  }
  return imgs[n];
}
// celular desenha na nitidez total da tela; no computador o limite evita telas de 5K pesadas
const nitidez = (w) => Math.min(devicePixelRatio || 1, 3, Math.max(1, 2560 / w));
const lado = () => (desk() ? 'w' : 't');
const arq = (f) => (/\d$/.test(f.foto) ? f.foto + lado() : f.foto);
const larg = (c, t) => { c.font = '100px Anton'; return c.measureText(t).width / 100; };
// ponto mais "gordo" das letras: é por ele que a câmera entra na palavra
function miolo(runs, W, H) {
  const k = 360 / Math.max(W, H), w = Math.ceil(W * k), h = Math.ceil(H * k), c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.scale(k, k); runs.forEach((r) => { x.font = `${r.fs}px Anton`; x.fillText(r.t, r.x, r.b); });
  const a = x.getImageData(0, 0, w, h).data, D = new Float32Array(w * h);
  for (let j = 1; j < h; j++) for (let i = 1; i < w - 1; i++) { const p = j * w + i; D[p] = a[p * 4 + 3] < 128 ? 0 : Math.min(D[p - 1] + 1, D[p - w] + 1, D[p - w - 1] + 1.41, D[p - w + 1] + 1.41); }
  let m = 0, at = 0;
  for (let j = h - 2; j > 0; j--) for (let i = w - 2; i > 0; i--) { const p = j * w + i; if (!D[p]) continue; D[p] = Math.min(D[p], D[p + 1] + 1, D[p + w] + 1, D[p + w + 1] + 1.41, D[p + w - 1] + 1.41); if (D[p] > m) { m = D[p]; at = p; } }
  const px = (at % w) / k, py = Math.floor(at / w) / k, r = Math.max(1, m - 0.8) / k;
  return { px, py, max: (Math.hypot(Math.max(px, W - px), Math.max(py, H - py)) / r) * 1.04 };
}
// a foto cobre só o retângulo pedido (x, y, w, h); fy escolhe a faixa vertical que aparece
function cover(c, im, x, y, w, h, z, fy) { const s = Math.max(w / im.width, h / im.height) * z, a = im.width * s, b = im.height * s; c.drawImage(im, x + (w - a) / 2, y + (h - b) * fy, a, b); }
function vitrine(sel, lista, t0, fim, abre) {
  const el = $(sel), st = $('.stage', el), cv = $('canvas', el), fx = cv.getContext('2d', { alpha: false }), n = lista.length, T = (i) => t0 + i * PASSO;
  let V = { W: 0, H: 0, k: 1 }, camada = [], born = calm || !abre ? 1 : 0, longe = false;
  function lay() {
    const W = st.clientWidth, H = innerHeight, HH = st.clientHeight, d = desk(), dpr = nitidez(W) * nit;
    cv.width = Math.round(W * dpr); cv.height = Math.round(HH * dpr);
    V = { W, H: HH, k: dpr }; longe = false;
    camada.forEach((L) => { L.cv.width = cv.width; L.cv.height = cv.height; L.key = ''; });
    const g = Math.min(64, Math.max(20, W * 0.04));
    lista.forEach((f, i) => {
      f.runs = []; f.small = null;
      if (f.itens) mesa(f, W, H, HH, d, g); else mao(f, i, W, H, HH, d, g);
      const fsm = Math.max(...f.runs.map((q) => q.fs)), xs = f.runs.map((q) => q.x), bs = f.runs.map((q) => q.b);
      f.area = [Math.min(...xs) - 2, Math.min(...f.runs.map((q) => { fx.font = `${q.fs}px Anton`; return q.b - fx.measureText(q.t).actualBoundingBoxAscent; })) - 3, Math.max(...f.runs.map((q) => q.x + larg(fx, q.t) * q.fs)) + 2, Math.max(...bs) + fsm * 0.03];
      f.foco = miolo(f.runs, W, HH);
    });
    s.dirty = true;
  }
  // Produto apoiado embaixo do nome, cobrindo um pedaço das letras
  function mesa(f, W, H, HH, d, g) {
    const ln = d ? f.nomeD || [f.nome.join('')] : f.nome, wm = Math.max(...ln.map((t) => larg(fx, t)));
    const fs = d ? Math.min((W - 2 * g) / wm, H * 0.5) : Math.min((W - 28) / wm, H * (ln.length > 1 ? 0.2 : 0.27)), cap = fs * CAP, bloco = ln.length * cap + (ln.length - 1) * fs * 0.09;
    const t0 = d ? 106 : 100, chao = H - (d ? 70 : 64), sobre = cap * (d ? 0.42 : 0.3), asp = (d && f.aspD) || f.asp;
    const ph = Math.min((d ? W * (f.largD || 0.5) : W * f.larg) / asp, chao - (t0 + bloco - sobre), d ? H * 0.62 : H), pw = ph * asp;
    const off = Math.max(0, (chao - t0 - bloco + sobre - ph) / 2), y0 = t0 + off;
    f.runs = ln.map((t, j) => ({ t, x: (W - larg(fx, t) * fs) / 2, b: y0 + cap + j * (cap + fs * 0.09), fs }));
    const x0 = (W - pw) / 2, py = y0 + bloco - sobre;
    f.cx0 = W / 2; f.meio = py + ph * 0.5; f.pecas = ((d && f.itensD) || f.itens).map((p) => ({ ...p, X: x0 + p.x * pw, Y: py + p.y * pw, L: p.w * pw }));
    const fundo = f.pecas.length > 1 ? Math.max(...f.pecas.map((p) => p.Y + p.L * 0.68)) : py + ph;
    f.pe = { y: Math.min(fundo + (d ? 40 : 38), H - 18), fs: d ? 21 : 18 };
  }
  // Picolé na mão: a mão sempre sai da borda de baixo
  function mao(f, i, W, H, HH, d, g) {
    const ws = f.nome.map((t) => larg(fx, t)); let iceH, iceTop, x;
    const cresce = (h0, topo, px) => {
      const min = (k) => Math.max(h0, ((HH * 1.05 - topo) * k) / (1 - f.top));
      return min(f.iceC && (f.cx * f.asp * min(f.ice)) / f.ice < px ? f.iceC : f.ice);
    };
    if (f.cima) {
      const ls = d ? [f.nome.join(' ')] : f.nome, L = W - (d ? 2 * g : 28), alt = ls.map((t) => Math.min(L / larg(fx, t), H * (d ? 0.42 : 0.24)));
      let b = H - (d ? 88 : 78); f.pe = { y: b + (d ? 46 : 40), fs: d ? 21 : 18 };
      f.runs = ls.map((t, j) => ({ t, j, fs: alt[j] })).reverse().map((q) => { const o = { t: q.t, x: (W - larg(fx, q.t) * q.fs) / 2, b, fs: q.fs }; b -= q.fs * CAP + (d ? 0 : 15); return o; }).reverse();
      const y1 = f.runs[0].b - f.runs[0].fs * CAP * (d ? 0.66 : 0.62), w = (d ? H * 0.6 : Math.min(W * 0.76, H * 0.4)) / 0.746, h = w / f.asp;
      Object.assign(f, { h, cx0: W / 2, y: y1 - h, meio: y1 - h * 0.17 });
      return;
    }
    if (f.nome.length === 3) {
      const w = Math.max(...ws), fs = d ? Math.min((W * 0.56) / w, H * 0.232) : Math.min((W - 40) / w, H * 0.15);
      const nt = d ? (H - fs * 3.12) / 2 - 8 : 92, b0 = nt + fs * 0.93, bs = [b0, b0 + fs * 0.97, b0 + fs * (f.junto ? 1.94 : 2.09)];
      f.runs = f.nome.map((t, j) => ({ t, x: g, b: bs[j], fs }));
      if (d) { iceH = H * 0.7; iceTop = H * 0.12; x = W * 0.69; }
      else { iceTop = bs[2] - fs * (f.junto ? 0.34 : 0.16); iceH = Math.max(H * 0.36, Math.min(H * 0.47, H * (f.junto ? 0.88 : 0.92) - iceTop)); x = W * 0.66; }
      if (abre) abre.style.top = d ? nt + fs * 3.12 + 26 + 'px' : '';
    } else if (f.linhas && (f.borda || !d)) {
      // duas linhas: no computador à esquerda, no celular em cima do produto
      const w = Math.max(...ws), fs = d ? Math.min((W * 0.5) / w, H * (f.agudo ? 0.31 : 0.36)) : Math.min((W - 28) / w, H * 0.17), cap = fs * CAP, ps = f.agudo ? 1.3 : 1.1, y0 = d ? (H - cap * (1 + ps)) / 2 + 24 : f.antes ? 104 + fs * 0.26 : 100;
      f.runs = f.nome.map((t, j) => ({ t, x: d ? g : (W - ws[j] * fs) / 2, b: y0 + cap * (1 + j * ps), fs }));
      if (f.antes) f.small = { t: [f.antes], x: f.runs[0].x + fs * 0.02, b: y0 - fs * 0.07, fs: fs * 0.2 };
      if (d) { iceH = H * 0.6; iceTop = H * 0.14; x = W * 0.7; }
      else { iceTop = y0 + cap * (0.7 + ps); iceH = Math.min(H * 0.6, H * 0.87 - iceTop); x = W / 2; }
    } else if (d) {
      const w = ws[0] + ws[1]; iceTop = H * 0.15; iceH = cresce(H * 0.6, iceTop, W / 2);
      const pw = iceH * (f.corpo || 0.385) * 1.24, fs = Math.min((W - 2 * g - pw) / w, H * 0.62), x0 = (W - w * fs - pw) / 2, b = iceTop + iceH * 0.5 + fs * CAP * 0.5 + (f.antes ? fs * 0.1 : 0);
      if (f.antes) f.small = { t: [f.antes], x: x0 + fs * 0.02, b: b - fs * 0.95, fs: fs * 0.15 };
      f.runs = [{ t: f.nome[0], x: x0, b, fs }, { t: f.nome[1], x: x0 + ws[0] * fs + pw, b, fs }];
      x = x0 + ws[0] * fs + pw / 2;
      if (f.extra) f.small = { t: [f.extra.join(' ')], r: x0 + w * fs + pw, b: b + fs * 0.27, fs: fs * 0.19 };
      if (f.sabor) f.dito = { t: [f.sabor.join(' ')], r: x0 + w * fs + pw, b: b + fs * 0.27 + Math.max(32, fs * 0.095), fs: Math.max(20, Math.min(30, W * 0.0165)) };
    } else {
      const t = f.nome.join(''), w = larg(fx, t), fs = Math.min((W - 28) / w, H * 0.34), tp = f.antes ? 104 + fs * 0.3 : 104, b = tp + fs * CAP;
      if (f.antes) f.small = { t: [f.antes], x: (W - w * fs) / 2 + fs * 0.02, b: b - fs * 0.93, fs: fs * 0.2 };
      f.runs = [{ t, x: (W - w * fs) / 2, b, fs }];
      if (f.extra) f.small = { t: f.extra, r: (W + w * fs) / 2, b: b + fs * 0.3, fs: fs * 0.21 };
      if (f.sabor) f.dito = { t: f.sabor, r: (W + w * fs) / 2, b: f.small.b + Math.max(27, fs * 0.17), fs: Math.max(18, Math.min(24, W * 0.047)) };
      iceTop = tp + fs * CAP * (f.extra ? 1.06 : 0.62);
      iceH = Math.min(H * 0.6, H * 0.87 - iceTop, W * 1.5);
      iceTop = Math.max(iceTop, H * 0.87 - iceH - H * 0.04);
      x = W / 2 - (f.extra ? W * 0.08 : 0);
    }
    iceH = cresce(iceH, iceTop, x); // passa da borda mesmo balançando
    const h = iceH / f.ice;
    if (f.borda) x = Math.max(x, W + 6 - (1 - f.cx) * f.ra * h); // a foto do braço termina na borda da tela
    Object.assign(f, { h, cx0: x, y: iceTop - h * f.top, meio: iceTop + iceH * 0.5 });
  }
  // uma camada pronta por cena: cor cheia + palavra recortada na foto
  function palavra(i, pull) {
    const f = lista[i], foto = img(arq(f)), key = `${i}:${pull.toFixed(4)}:${foto ? 1 : 0}`, slot = i % 2;
    let L = camada[slot];
    if (L && L.key === key) return L.cv;
    if (!L) { L = camada[slot] = { cv: document.createElement('canvas') }; L.cv.width = cv.width; L.cv.height = cv.height; L.x = L.cv.getContext('2d'); }
    L.key = key;
    const c = L.x, { W, H, k } = V, za = (desk() && f.zoomD) || f.zoom || [1.22, 1.03], z = mix(za[0], za[1], pull), S = Math.exp(Math.log(f.foco.max) * (1 - pull)), pinta1 = (x, y, w, h) => cover(c, foto, x, y, w, h, z, 0.5);
    c.setTransform(k, 0, 0, k, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
    if (foto && pull <= 0) { pinta1(0, 0, W, H); return L.cv; }
    const { px, py } = f.foco;
    c.save(); c.translate(px, py); c.scale(S, S); c.translate(-px, -py); c.fillStyle = f.t;
    for (const r of f.runs) { c.font = `${r.fs}px Anton`; c.fillText(r.t, r.x, r.b); }
    c.restore();
    if (foto) {
      // a foto encolhe junto com a palavra: cobre só o trecho das letras que está na tela
      const b = f.area, x0 = Math.max(0, px + (b[0] - px) * S), y0 = Math.max(0, py + (b[1] - py) * S), x1 = Math.min(W, px + (b[2] - px) * S), y1 = Math.min(H, py + (b[3] - py) * S);
      c.globalCompositeOperation = 'source-in'; pinta1(x0, y0, x1 - x0, y1 - y0);
    }
    c.globalCompositeOperation = 'destination-over';
    const lz = c.createRadialGradient(f.cx0, f.meio, 0, f.cx0, f.meio, Math.hypot(W, H) * 0.62);
    lz.addColorStop(0, 'rgba(255,255,255,.2)'); lz.addColorStop(0.5, 'rgba(255,255,255,0)'); lz.addColorStop(0.51, 'rgba(0,0,0,0)'); lz.addColorStop(1, 'rgba(0,0,0,.13)');
    c.fillStyle = lz; c.fillRect(0, 0, W, H); c.fillStyle = f.c; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
    return L.cv;
  }
  function sobe(i, rise, u, t) {
    const f = lista[i], { H } = V;
    if (f.pecas) {
      f.pecas.forEach((p, j) => {
        const im = img(p.pic), r = calm ? rise : out(T(i) - 0.46 + j * 0.05, T(i) + j * 0.05, u);
        if (!im || r <= 0) return;
        const h = (p.L * im.height) / im.width, y = p.Y + (1 - r) * (H - p.Y + 40);
        const a = ((p.r || 0) + (1 - r) * (j % 2 ? -14 : 14) + (f.gira || 0) * clamp(u - T(i), -1, 1)) * Math.PI / 180;
        fx.save(); fx.translate(p.X + p.L / 2, y + h / 2); fx.rotate(a); fx.drawImage(im, -p.L / 2, -h / 2, p.L, h); fx.restore();
      });
      const a = ease(0.93, 1, calm ? rise : out(T(i) - 0.46, T(i) + (f.pecas.length - 1) * 0.05, u));
      if (a) { fx.globalAlpha = a; fx.fillStyle = f.lc || '#fff'; fx.font = `650 ${f.pe.fs}px Figtree, sans-serif`; fx.textAlign = 'center'; fx.fillText(f.leg, V.W / 2, f.pe.y); fx.textAlign = 'left'; fx.globalAlpha = 1; }
      return;
    }
    const im = img(f.pic);
    if (!im || rise <= 0) return;
    const w = (f.h * im.width) / im.height, sway = calm ? 0 : Math.sin(t * 0.9 + i) * 0.7;
    const rot = ((1 - rise) * (i % 2 ? 16 : -16) + clamp(u - T(i), -1, 1) * (i % 2 ? -4 : 4) * (f.borda ? 0 : 1) + (f.borda ? 0 : sway)) * Math.PI / 180;
    const y = f.cima ? f.y - (1 - rise) * (f.y + f.h) : f.y + (1 - rise) * (H - f.y + 40);
    fx.save();
    if (f.cima) { fx.translate(f.cx0 + (0.9 - f.cx) * w, y); fx.rotate(rot * 0.4); fx.translate(-0.9 * w, 0); }
    else { fx.translate(f.cx0 - f.cx * w + w / 2, y + f.h); fx.rotate(rot); fx.translate(-w / 2, -f.h); }
    // a sombra é o próprio recorte, pequeno e borrado, caindo para baixo e para a direita
    const so = img('s' + f.pic.slice(1)), m = f.h * 0.09;
    if (so) { const v = f.h * f.ice; fx.globalAlpha = 0.42 * rise; fx.drawImage(so, v * 0.05 - m, v * 0.045 - m, w + 2 * m, f.h + 2 * m); fx.globalAlpha = 1; }
    fx.drawImage(im, 0, 0, w, f.h);
    const mt = f.chama && fx.getTransform(); fx.restore();
    if (mt) f.chama.forEach(([px, py, lp, tx, ld, onde], j) => {
      const lado = desk() && ld ? ld : lp, rb = f.runs[0];
      const a = ease(0.9, 1, rise) * clamp((u - T(i) + 0.16 - j * 0.05) * 9) * (1 - ease(0.24, 0.36, u - T(i))), k = V.k, q = mt.transformPoint({ x: px * w, y: py * f.h }), X = q.x / k, Y = q.y / k; if (a <= 0) return;
      const fs = desk() ? 24 : 19, g = Math.min(64, Math.max(16, V.W * 0.04)); fx.font = `700 ${fs}px Figtree, sans-serif`; const lt = Math.max(...tx.map((l) => fx.measureText(l).width)), alc = desk() ? f.h * 0.2 : V.W, fim = lado < 0 ? Math.max(g + lt + 8, X - alc) : Math.min(V.W - g - lt - 8, X + alc), xf = mix(X, fim, a), y0 = desk() && onde ? (onde === 't' ? rb.b - rb.fs * CAP - 46 : rb.b + 48) : Y;
      fx.globalAlpha = Math.min(1, a * 1.6); fx.strokeStyle = fx.fillStyle = '#fff'; fx.lineWidth = 2.5; fx.beginPath(); fx.moveTo(X, Y); fx.lineTo(xf, mix(Y, y0, a)); fx.stroke(); fx.beginPath(); fx.arc(X, Y, 5.5, 0, 7); fx.fill();
      fx.globalAlpha = ease(0.6, 1, a); fx.textAlign = lado < 0 ? 'right' : 'left'; tx.forEach((l, z) => fx.fillText(l, fim + lado * 8, y0 + fs * 0.34 + (z - (tx.length - 1) / 2) * fs * 1.16)); fx.textAlign = 'left'; fx.globalAlpha = 1;
    });
    if (f.leg) { const a = ease(0.9, 1, rise); fx.globalAlpha = a; fx.fillStyle = f.lc || '#fff'; fx.font = `650 ${f.pe.fs}px Figtree, sans-serif`; fx.textAlign = 'center'; fx.fillText(f.leg, V.W / 2, f.pe.y); fx.textAlign = 'left'; fx.globalAlpha = 1; }
  }
  function draw(u, t) {
    const { W, H, k } = V;
    if (!W || longe) return;
    const f0 = imgs[arq(lista[0])];
    if (born < 1 && f0 && pronto) born = Math.min(1, born + 0.0105);
    let i = 0;
    while (i < n - 1 && u >= T(i + 1) - 0.34) i++;
    const cena = (j) => {
      const f = lista[j], nasce = abre && j === 0;
      const pull = nasce ? (f0 ? ease(0.1, 0.74, born) : 1) : ease(T(j) - 0.62, T(j) - 0.08, u);
      const rise = nasce ? out(0.55, 1, born) : out(T(j) - 0.4, T(j) + 0.02, u);
      fx.setTransform(1, 0, 0, 1, 0, 0); fx.drawImage(palavra(j, pull), 0, 0);
      fx.setTransform(k, 0, 0, k, 0, 0);
      if (f.small) { const a = ease(0.9, 1, pull); if (a) { fx.globalAlpha = a; fx.fillStyle = f.t; fx.font = `${f.small.fs}px Anton`; fx.textAlign = f.small.r ? 'right' : 'left'; f.small.t.forEach((l, m) => fx.fillText(l, f.small.r || f.small.x, f.small.b + m * f.small.fs * 1.06)); fx.textAlign = 'left'; fx.globalAlpha = 1; } }
      if (f.dito) { const a = ease(0.6, 1, rise); if (a) { fx.globalAlpha = a; fx.fillStyle = f.t; fx.font = `650 ${f.dito.fs}px Figtree, sans-serif`; fx.textAlign = 'right'; f.dito.t.forEach((l, m) => fx.fillText(l, f.dito.r, f.dito.b + m * f.dito.fs * 1.22)); fx.textAlign = 'left'; fx.globalAlpha = 1; } }
      sobe(j, rise, u, t);
    };
    cena(i);
    // A próxima cena abre a partir do meio do produto
    const nx = i + 1;
    if (nx < n) {
      const open = ease(T(nx) - 0.84, T(nx) - 0.36, u);
      if (open > 0) {
        const f = lista[i], R = open * (Math.hypot(Math.max(f.cx0, W - f.cx0), Math.max(f.meio, H - f.meio)) + 20);
        fx.save(); fx.setTransform(k, 0, 0, k, 0, 0); fx.beginPath(); fx.arc(f.cx0, f.meio, R, 0, 7); fx.clip(); cena(nx); fx.restore();
      }
    }
    if (abre) show(abre, ease(0.86, 1, born) * (1 - ease(0.12, 0.36, u)), 0);
  }
  const s = pin(sel, 0.25 + n, draw);
  s.live = !calm;
  // DURA: segundos da troca; PAUSA: tempo mínimo de cada produto parado antes da próxima
  const DURA = 1.25, PAUSA = 0.9, U = (i) => (i < 0 ? 0 : T(i) + 0.08);
  let de = -1, para = -1, p = 1, pausa = 0;
  s.troca = (dt, ja) => {
    const alvo = Math.min(n - 1, Math.floor(s.goal - 0.12));
    if (ja) { de = para = alvo; p = 1; pausa = 0; return U(alvo); }
    if (p < 1) { p = Math.min(1, p + dt / (calm ? 0.01 : DURA)); if (p === 1) { de = para; pausa = de < 0 ? 0 : PAUSA; } }
    else if (pausa > 0) pausa -= dt;
    else if (alvo !== de) { para = de + Math.sign(alvo - de); p = 0; }
    return mix(U(de), U(para), p < 1 ? mix(p, ease(0, 1, p), 0.5) : 1);
  };
  const v = {
    s, lay, suja() { s.dirty = true; },
    // longe da tela devolve a memória das camadas; perto, volta ao tamanho certo
    perto(b) {
      if (b === !longe || !V.W) return;
      longe = !b;
      [cv, ...camada.map((L) => L.cv)].forEach((c) => { c.width = b ? Math.round(V.W * V.k) : 1; c.height = b ? Math.round(V.H * V.k) : 1; });
      camada.forEach((L) => (L.key = '')); s.dirty = true;
    },
    load(so) {
      if (so) { img(arq(lista[0])); if (lista[0].pic) { img(lista[0].pic); img('s' + lista[0].pic.slice(1)); } return; }
      // na ordem em que aparecem, para a próxima cena chegar primeiro
      lista.forEach((f, i) => setTimeout(() => { img(arq(f)); if (f.pic) { img(f.pic); img('s' + f.pic.slice(1)); } (f.itens || []).forEach((p) => img(p.pic)); }, i * 180));
    },
  };
  vitrines.push(v);
  return v;
}

// ---------- 2. Filmes: ensaios quadro a quadro da marca, com o nome passando por trás do sorvete ----------
// cada quadro é uma foto só da frente (tigela, sorvete e calda), sem o fundo: [x, y, altura, x do fio, largura do fio]
const NAPO = [[0,674,656,0,0],[0,574,756,708,60],[0,574,756,739,42],[0,574,756,492,56],[0,574,756,293,41],[0,574,756,306,26],[0,574,756,578,39],[0,574,756,858,47],[0,574,756,754,46],[0,574,756,505,49],[0,574,756,609,23],[0,574,756,787,33],[0,574,756,780,69],[0,574,756,468,40],[0,574,756,250,29],[0,574,756,325,21],[0,574,756,250,29],[0,664,666,0,0]];
// flocos de granola recortados da foto: [sx, sy, w, h, x final, y final]
const FLOCOS = [[412,148,131,65,594,1127],[719,148,75,48,670,1098],[107,224,57,45,946,1067],[298,148,112,66,457,1020],[660,148,57,51,618,1029],[248,2,199,143,627,935],[260,224,31,27,887,1017],[2,148,81,74,486,940],[660,2,157,80,266,925],[585,2,73,83,575,921],[256,148,40,67,442,935],[611,148,47,53,678,916],[189,148,65,72,498,844],[2,2,244,144,313,760],[2,224,103,46,622,830],[166,224,41,42,547,833],[293,224,55,27,526,819],[449,2,134,110,555,730],[85,148,102,74,363,762],[209,224,49,38,558,790],[796,148,70,47,418,747],[545,148,64,54,508,726]];
function quadros(lista, done) {
  let q = [], on = false;
  return {
    load() {
      if (on) return;
      on = true;
      const N = lista.length, ord = [0, N - 1], meu = (q = []); for (let s = N >> 1; s; s >>= 1) for (let i = s; i < N - 1; i += s) if (!ord.includes(i)) ord.push(i);
      ord.forEach((i) => { const im = new Image(); im.decoding = 'async'; im.onload = () => (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { meu[i] = im; done(); }); im.src = `img/${lista[i]}.webp`; });
    },
    solta() { on = false; q = []; },
    // quadro mais próximo já carregado, entre os n primeiros
    ver(i, n) { for (let k = 0; k < n; k++) { if (q[i - k]) return i - k; if (i + k < n && q[i + k]) return i + k; } return -1; },
    im: (i) => q[i],
  };
}
const nums = (p, n) => Array.from({ length: n }, (_, i) => p + String(i).padStart(2, '0'));
function filme(sel, o) {
  const el = $(sel), st = $('.stage', el), cv = $('canvas', el), fx = cv.getContext('2d', { alpha: false }), N = o.pos.length;
  const q = quadros([...nums(o.pre, N), o.pre + 'p', o.pre + 'e', ...(o.flocos ? [o.pre + 'g'] : [])], () => { Object.values(guarda).forEach((g) => (g.key = '')); s.dirty = true; });
  let V = {}, guarda = {}, perto = false;
  function lay() {
    const W = st.clientWidth, H = innerHeight, HH = st.clientHeight, d = desk(), k = nitidez(W) * nit;
    if (!W || !perto) return;
    cv.width = Math.round(W * k); cv.height = Math.round(HH * k);
    // celular: o filme ocupa a largura toda; computador: fica à direita e o nome atravessa os dois lados
    const Pw = d ? W * 0.58 : W, e = Pw / 1080, X = W - Pw, Y = d ? H * o.alto - o.topo * e : Math.max(H - o.H * e, Math.min(0.45 * H - o.topo * e, W < 600 ? HH - o.H * e + 60 : 1e4)), topo = Y + o.topo * e;
    const ln = d ? o.nomeD || [o.nome.join('')] : W < 600 ? o.nome : o.nomeT || o.nome, wm = Math.max(...ln.map((t) => larg(fx, t))), g = Math.min(64, Math.max(14, W * 0.04)), n = ln.length, t0 = d ? 100 : 124, sobra = d ? 0.34 : 0.26;
    const fs = Math.min((W - 2 * g) / wm, (topo - t0) / (n + 0.1 * (n - 1) + (o.acento ? 0.34 : 0) - sobra) / CAP), cap = fs * CAP;
    V = { W, H: HH, k, d, e, X, Y, Pw, topo, cap, runs: ln.map((t, j) => ({ t, x: d ? g : (W - larg(fx, t) * fs) / 2, b: topo + cap * sobra - (n - 1 - j) * cap * 1.1, fs })) };
    Object.values(guarda).forEach((g) => { g.cv.width = cv.width; g.cv.height = cv.height; g.key = ''; });
    s.dirty = true;
  }
  function frente(c, i) {
    const im = q.im(i), [x, y, h, xf, wf] = o.pos[i];
    if (!im) return;
    c.drawImage(im, 0, 0, im.width, h, x, y, im.width, h);
    // o fio da calda vem deitado embaixo do quadro: põe de pé
    if (wf) { c.save(); c.transform(0, 1, -1, 0, xf + wf, 0); c.drawImage(im, 0, h, y + 2, wf, 0, 0, y + 2, wf); if (V.Y > 0) c.drawImage(im, 0, h, 40, wf, -V.Y / V.e - 6, 0, V.Y / V.e + 7, wf); c.restore(); }
  }
  function base(c, sobe) {
    const { W, H, k, d, e, X, Y, Pw } = V, p = q.im(N), ex = q.im(N + 1);
    c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.fillStyle = o.campo; c.fillRect(0, 0, W, H);
    if (p) c.drawImage(p, X, Y, Pw, p.height * e);
    if (ex && Y > 0) c.drawImage(ex, X, Y + 60 * e - ex.height * 2 * e, Pw, ex.height * 2 * e);
    // o nome sobe de trás do sorvete
    c.fillStyle = o.cor;
    if (sobe < 1) { c.save(); c.beginPath(); c.rect(0, 0, W, V.topo + V.cap * 0.4); c.clip(); }
    V.runs.forEach((r) => { c.font = `${r.fs}px Anton`; c.fillText(r.t, r.x, r.b + (1 - sobe) * V.cap * (V.runs.length + 0.6)); });
    if (sobe < 1) c.restore();
    c.setTransform(k * e, 0, 0, k * e, X * k, Y * k);
  }
  // quadro pronto (fundo + nome + frente), guardado para não remontar a cada passo
  function pronta(i, sobe) {
    const slot = i % 2, key = `${i}:${sobe.toFixed(3)}`; let g = guarda[slot];
    if (g && g.key === key) return g.cv;
    if (!g) { g = guarda[slot] = { cv: document.createElement('canvas') }; g.cv.width = cv.width; g.cv.height = cv.height; g.x = g.cv.getContext('2d', { alpha: false }); }
    g.key = key; base(g.x, sobe); frente(g.x, i); return g.cv;
  }
  function draw(u) {
    if (!V.W) return;
    const { W, k, e, X, Y } = V, sobe = calm ? 1 : out(-0.02, 0.3, u), Z = 1 + 0.06 * ramp(0, o.len, u), zx = (X + V.Pw / 2) * k, zy = V.topo * k;
    const lente = () => fx.setTransform(Z, 0, 0, Z, zx * (1 - Z), zy * (1 - Z));
    if (q.ver(0, N) < 0 && !q.im(N)) return;
    if (o.flocos) {
      base(fx, sobe); const cheio = ease(0.98, 1.1, u), ga = q.im(N + 2);
      frente(fx, 0);
      if (ga && !calm) FLOCOS.forEach(([sx, sy, w, h, x, y], j) => {
        const p = ramp(0.2 + (j / FLOCOS.length) * 0.52, 0.44 + (j / FLOCOS.length) * 0.52, u); if (!p) return;
        const cai = p * p, gira = (1 - cai) * (j % 2 ? 260 : -220) * Math.PI / 180, de = -h - 80 - Y / e;
        fx.save(); fx.translate(x + w / 2 + (1 - cai) * (j % 3 - 1) * 70, mix(de, y, cai) + h / 2); fx.rotate(gira); fx.drawImage(ga, sx, sy, w, h, -w / 2, -h / 2, w, h); fx.restore();
      });
      if (cheio || calm) { fx.globalAlpha = calm ? 1 : cheio; frente(fx, 1); fx.globalAlpha = 1; }
    } else {
      const x = ramp(0.16, o.len - 0.12, u) * (N - 1), i = Math.min(N - 1, Math.floor(x + 1e-6)), a = q.ver(i, N), b = q.ver(Math.min(N - 1, i + 1), N), resto = x - i, f = Math.abs(s.goal - u) < 0.002 ? (resto > 0.92 ? 1 : 0) : ease(0.8, 1, resto); // parado, mostra sempre um quadro inteiro
      if (a < 0) return;
      lente(); fx.globalAlpha = 1; fx.drawImage(pronta(a, sobe), 0, 0);
      if (f > 0 && b !== a) { fx.globalAlpha = f; fx.drawImage(pronta(b, sobe), 0, 0); fx.globalAlpha = 1; }
    }
    // a legenda acompanha a aproximação do nome
    if (o.flocos) fx.setTransform(k, 0, 0, k, 0, 0); else { lente(); fx.scale(k, k); }
    const l = ease(0.22, 0.4, u);
    if (l) { fx.globalAlpha = l; fx.fillStyle = o.cor; fx.font = `650 ${V.d ? 22 : 18}px Figtree, sans-serif`; const r0 = V.runs[0]; fx.fillText(o.leg, r0.x + r0.fs * 0.03, V.d ? r0.b + 48 : r0.b - V.cap * (o.acento ? 1.3 : 1) - 18); fx.globalAlpha = 1; }
    $('.tela', el).classList.add('on');
  }
  const s = pin(sel, o.len, draw);
  return {
    s, lay,
    load() { if (!perto) { perto = true; lay(); } q.load(); },
    // longe da tela: devolve a memória das imagens e dos quadros prontos
    solta() { if (!perto) return; perto = false; q.solta(); Object.values(guarda).forEach((g) => { g.cv.width = g.cv.height = 1; }); guarda = {}; V = {}; cv.width = cv.height = 1; $('.tela', el).classList.remove('on'); },
  };
}
// ---------- Roda de sabores: arrasta e o próximo produto entra girando ----------
const PICOLES = [
  {"linha":"Natural do Brasil","n":"acerola","nome":"Acerola","tipo":"Picolé de fruta","c":"#f5c81e","t":"#a60f1d","foto":"f18","ing":[["aca2",-0.52,0.2,0.25,-18,1],["aca4",0.42,-0.36,0.17,24,0],["aca1",0.47,0.3,0.2,12,0]],"frase":["ONDE A","FRUTA","É FRUTA"],"veu":0.15},
  {"linha":"Natural do Brasil","n":"abacate","nome":"Abacate","tipo":"Picolé de abacate ao leite","c":"#5b2a1c","t":"#dbe8a0","ing":[["abt1",-0.38,-0.06,0.36,-14,1],["abt2",0.4,0.2,0.32,16,1],["abt2",0.38,-0.24,0.2,120,0],["abt1",-0.34,0.28,0.17,70,1]]},
  {"linha":"Natural do Brasil","n":"acai","nome":"Açaí","tipo":"Picolé de fruta","c":"#cfe04a","t":"#3b1030","foto":"f24","ing":[["aco2",-0.42,0.02,0.17,0,1],["aco1",0.4,-0.26,0.11,60,0],["aco3",0.43,0.26,0.15,-40,1],["aco3",-0.4,-0.25,0.09,120,0]]},
  {"linha":"Natural do Brasil","n":"acaib","nome":"Açaí com banana","tipo":"Picolé de fruta","c":"#ffd94a","t":"#4a1840","foto":"f24","par":["AÇAÍ","BANANA"],"ing":[["ban2",-0.43,0.02,0.22,-14,1],["aco2",0.42,0.24,0.15,20,1],["aco1",0.4,-0.25,0.1,60,0],["ban2",-0.4,-0.24,0.14,40,0]]},
  {"linha":"Natural do Brasil","n":"banana","nome":"Banana","tipo":"Picolé de fruta","c":"#0f6b4a","t":"#ffe37a","foto":"f28","ing":[["ban1",-0.42,0.02,0.38,-12,1],["ban2",0.43,-0.22,0.17,30,0],["ban2",0.42,0.25,0.22,-20,1]]},
  {"linha":"Natural do Brasil","n":"cupuacu","nome":"Cupuaçu","tipo":"Picolé de fruta","c":"#7a3b1d","t":"#fff1cf","par":["CUPU","AÇU"]},
  {"linha":"Natural do Brasil","n":"graviola","nome":"Graviola","tipo":"Picolé de fruta","c":"#ffe08a","t":"#1f7a3a","foto":"f38","par":["GRAVI","OLA"],"ing":[["gra1",0.42,0.24,0.36,8,1],["gra1",-0.43,-0.16,0.22,150,0]],"veu":0.45},
  {"linha":"Natural do Brasil","n":"jabuticaba","nome":"Jabuticaba","tipo":"Picolé de fruta","c":"#bfe3d2","t":"#3a0f1f","foto":"f35","par":["JABUTI","CABA"],"ing":[["jab1",-0.43,0.02,0.21,0,1],["jab2",0.42,-0.25,0.14,40,0],["jab1",0.43,0.27,0.16,120,1]],"veu":0.25},
  {"linha":"Natural do Brasil","n":"melancia","nome":"Melancia com limão","tipo":"Picolé de fruta","c":"#1c6b3c","t":"#ff8d7d","foto":"f33","par":["MELANCIA","LIMÃO"],"ing":[["mel1",-0.43,0.02,0.36,-10,1],["lin3",0.42,-0.24,0.18,20,0],["lin2",0.43,0.27,0.17,0,1]],"veu":0.1},
  {"linha":"Frutas","n":"abacaxi","nome":"Abacaxi","tipo":"Picolé de fruta","c":"#1f49b6","t":"#ffd94a","foto":"f27","ing":[["abx1",-0.39,0.0,0.6,-10,1],["abx2",0.41,0.16,0.28,12,1],["abx2",0.38,-0.25,0.16,60,0]],"veu":0.3},
  {"linha":"Frutas","n":"abacaxih","nome":"Abacaxi com hortelã","tipo":"Picolé de fruta","c":"#c9ecd6","t":"#0f5c3b","foto":"f42","par":["ABACAXI","HORTELÃ"],"ing":[["abx1",-0.38,-0.11,0.56,-10,1],["abx2",0.4,0.18,0.28,12,1],["hor1",0.38,-0.2,0.24,-12,1],["hor1",-0.24,0.13,0.13,24,1]]},
  {"linha":"Frutas","n":"coco","nome":"Coco","tipo":"Picolé de fruta","c":"#3b1a5e","t":"#ffffff","foto":"f14","ing":[["coc1",-0.42,0.02,0.32,-16,1],["coc1",0.42,-0.24,0.24,160,0]],"veu":0.1},
  {"linha":"Frutas","n":"goiaba","nome":"Goiaba","tipo":"Picolé de fruta","c":"#14613a","t":"#ff9aa8","foto":"f17","ing":[["goi2",0.44,0.24,0.33,14,1],["goi1",-0.43,-0.12,0.25,-24,0]]},
  {"linha":"Frutas","n":"limao","nome":"Limão","tipo":"Picolé de fruta","c":"#ffd9c2","t":"#2c7a1f","foto":"f31","ing":[["lin2",-0.43,0.02,0.24,0,1],["lin3",0.42,-0.24,0.2,24,0],["lin2",0.43,0.28,0.17,90,1]],"veu":0.45},
  {"linha":"Frutas","n":"manga","nome":"Manga","tipo":"Picolé de fruta","c":"#1f49b6","t":"#ffc25a","foto":"f1","ing":[["man1",-0.44,0.22,0.34,-14,1],["man1",0.45,-0.2,0.25,150,0]]},
  {"linha":"Frutas","n":"maracuja","nome":"Maracujá","tipo":"Picolé de fruta","c":"#5b2a86","t":"#ffd23c","foto":"f32","par":["MARA","CUJÁ"],"ing":[["mar1",-0.43,0.02,0.32,-10,1],["mar1",0.44,-0.2,0.21,130,0]],"veu":0.1},
  {"linha":"Frutas","n":"uva","nome":"Uva","tipo":"Picolé de fruta","c":"#cfe08a","t":"#3a1a5e","foto":"f44","ing":[["uvf1",-0.3,-0.32,0.32,-40,0],["uvc2",-0.38,0.02,0.6,8,1],["uvc2",0.42,0.1,0.5,-14,1],["uvf1",0.36,-0.26,0.24,30,0]]},
  {"linha":"Sabores Reais","n":"queijo","nome":"Queijo minas","tipo":"Doce mineiro no palito","c":"#2457a6","t":"#fff3d0","par":["QUEIJO","MINAS"],"ing":[["aleit",0,-0.055,0.92,0,0,1],["aleif",0,-0.055,0.92,0,1,1],["qmi1",-0.38,-0.31,0.2,-10,1],["qmi4",0.4,0.35,0.21,14,1],["qmi3",0.41,-0.34,0.13,20,0]]},
  {"linha":"Sabores Reais","n":"queijo","nome":"Queijo com goiabada","tipo":"Recheio de goiabada","c":"#f3c9a0","t":"#8c1420","par":["QUEIJO","GOIABADA"],"ing":[["gba4",-0.38,-0.22,0.21,-12,1],["qmi1",-0.36,0.08,0.23,8,1],["gba2",0.39,0.03,0.22,18,1],["qmi4",0.38,-0.26,0.18,-10,0],["gba1",0.38,0.33,0.18,-14,1]]},
  {"linha":"Sabores Reais","n":"queijo","nome":"Queijo com doce de leite","tipo":"Recheio de doce de leite","c":"#5a2412","t":"#e9b06a","foto":"f12","par":["QUEIJO","DOCE DE LEITE"],"ing":[["aqdot",0,-0.04,0.92,0,0,1],["aqdof",0,-0.04,0.92,0,1,1],["qmi1",-0.38,-0.3,0.2,-10,1],["qmi4",0.41,-0.36,0.13,14,0],["qmi2",-0.36,0.16,0.17,20,1],["qmi4",0.4,0.37,0.18,14,1]],"veu":0.1},
  {"linha":"Sabores Reais","n":"moleque","nome":"Pé de moleque","tipo":"Doce mineiro no palito","c":"#3b1a5e","t":"#ffc46b","foto":"f36","par":["PÉ DE","MOLEQUE"],"ing":[["pmq1",-0.4,0.02,0.36,-8,1],["ame2",0.42,-0.24,0.14,30,0],["ame3",0.43,0.26,0.15,-20,1]],"veu":0.15},
  {"linha":"Sabores Reais","n":"pacoca","nome":"Paçoquinha","tipo":"Doce mineiro no palito","c":"#a8281f","t":"#ffd9a0","par":["PAÇO","QUINHA"],"ing":[["pow2",0,0.08,1.02,6,0,1],["ame1",-0.38,0.04,0.3,-22,1],["ame2",0.39,-0.2,0.15,20,1],["ame3",0.4,0.12,0.17,60,1],["ame2",-0.36,-0.24,0.12,100,0],["ame1",0.36,0.34,0.22,30,1]]},
  {"linha":"Sabores Reais","n":"mmaracuja","nome":"Mousse de maracujá","tipo":"Picolé cremoso","c":"#0c5a4a","t":"#ffdc5a","foto":"f32","par":["MOUSSE","MARACUJÁ"],"ing":[["mar1",0.43,0.22,0.3,12,1],["mar1",-0.43,-0.2,0.2,-130,0]],"veu":0.2},
  {"linha":"Sabores Reais","n":"mlimao","nome":"Mousse de limão","tipo":"Picolé cremoso","c":"#2036a0","t":"#dfec7a","foto":"f31","par":["MOUSSE","DE LIMÃO"],"ing":[["lin3",-0.43,0.02,0.24,-14,1],["lin2",0.43,-0.22,0.16,0,0],["lin2",0.42,0.28,0.19,70,1]],"veu":0.2},
  {"linha":"Sabores Reais","n":"milho","nome":"Mingau de milho verde","tipo":"Picolé cremoso","c":"#1f49b6","t":"#ffd94a","foto":"f21","par":["MILHO","VERDE"],"ing":[["mil1",0.42,0.2,0.46,16,1],["mil1",-0.44,0.02,0.34,-72,0]]},
  {"linha":"Sabores Reais","n":"docleite","nome":"Doce de leite","tipo":"Doce mineiro no palito","c":"#4a1411","t":"#e3a45f","foto":"f12","par":["DOCE","DE LEITE"],"ing":[["cdoct",0,0.44,0.54,0,0,1],["cdocf",0,0.44,0.54,0,1,1],["dgo1",-0.38,-0.12,0.25,-14,1],["dgo1",0.39,-0.22,0.17,24,0],["dgo1",0.4,0.12,0.21,8,1]]},
  {"linha":"Sabores Reais","n":"cocada","nome":"Cocada","tipo":"Doce mineiro no palito","c":"#2036a0","t":"#ffffff","foto":"f14","ing":[["coc1",0.42,0.22,0.32,12,1],["coc1",-0.42,-0.22,0.22,190,0]],"veu":0.25},
  {"linha":"Especiarias","n":"chococo","nome":"Choco Coco","tipo":"Coco coberto com chocolate","c":"#8ec9ee","t":"#4a1c12","foto":"f29","par":["CHOCO","COCO"],"ing":[["coc1",-0.42,0.02,0.32,-14,1],["cho2",0.42,-0.24,0.18,30,0],["cho1",0.43,0.26,0.22,170,1]],"veu":0.3},
  {"linha":"Especiarias","n":"chocolate","nome":"Chocolate ao leite","tipo":"Picolé cremoso","c":"#8fd6c8","t":"#5a2412","foto":"f22","par":["CHOCO","LATE"],"ing":[["cho1",-0.43,-0.12,0.27,-10,1],["cho2",0.43,-0.24,0.2,30,0],["cho3",0.44,0.24,0.24,200,1]]},
  {"linha":"Especiarias","n":"cbranco","nome":"Chocolate branco","tipo":"Picolé cremoso","c":"#a3213f","t":"#fff0d8","par":["CHOCOLATE","BRANCO"],"ing":[["cbrct",0,0.44,0.47,0,0,1],["cbrcf",0,0.44,0.47,0,1,1],["rap2",-0.38,-0.1,0.26,-14,1],["rap2",0.4,-0.24,0.18,60,0],["chb1",0.38,0.06,0.26,-18,1],["chb1",-0.38,0.2,0.16,30,1]]},
  {"linha":"Especiarias","n":"flocos","nome":"Flocos","tipo":"Picolé cremoso","c":"#5b2a86","t":"#fff6e6","foto":"f23","ing":[["cho3",-0.42,0.22,0.19,20,1],["cho2",0.4,-0.24,0.12,-30,0],["cho1",0.42,0.26,0.17,160,1],["cho2",-0.4,-0.22,0.09,80,0]]},
  {"linha":"Especiarias","n":"condensado","nome":"Leite condensado","tipo":"Picolé cremoso","c":"#1f5fa8","t":"#ffeec2","par":["LEITE","CONDENSADO"],"ing":[["ccont",0,0.44,0.47,0,0,1],["cconf",0,0.44,0.47,0,1,1],["dgc1",-0.38,-0.14,0.23,-14,1],["dgc1",0.39,-0.24,0.16,20,0],["pow1",0,0.06,0.9,10,0,1],["dgc1",0.4,0.1,0.2,10,1]]},
  {"linha":"Especiarias","n":"minisaia","nome":"Mini saia","tipo":"Chocolate preto e branco","c":"#c9ecd6","t":"#4a1c12","foto":"f29","par":["MINI","SAIA"],"ing":[["cchot",0,0.44,0.54,0,0,1],["cchof",0,0.44,0.54,0,1,1],["rap3",-0.38,-0.1,0.25,-16,1],["rap2",0.39,-0.2,0.25,30,0],["chb1",0.39,0.07,0.21,-24,1],["cho2",-0.36,-0.34,0.11,40,0],["rap2",-0.4,0.16,0.13,60,1]],"veu":0.1},
  {"linha":"Especiarias","n":"ninho","nome":"Ninho trufado","tipo":"Recheio de trufa","c":"#b0162a","t":"#fff1d6","par":["NINHO","TRUFADO"],"ing":[["pow1",0,-0.04,0.98,-8,0,1],["aleit",0,-0.055,0.92,0,0,1],["aleif",0,-0.055,0.92,0,1,1],["avc1",-0.37,-0.33,0.18,-10,1],["ave1",0.41,-0.33,0.115,20,1],["ave3",0.31,-0.42,0.08,-30,0],["rap3",0.4,0.3,0.2,24,1]]},
  {"linha":"Especiarias","n":"morangoc","nome":"Morango com leite condensado","tipo":"Picolé cremoso","c":"#ffd9c2","t":"#c1122c","foto":"f20","curto":"MORANGO","ing":[["mor1",-0.44,-0.07,0.3,-12,1],["mor3",0.42,-0.24,0.17,20,0],["mor4",0.45,0.3,0.24,10,1]],"veu":0.2},
  {"linha":"Premium","n":"chocotella","nome":"Banana com Chocotella","tipo":"Recheio de Chocotella","c":"#64270f","t":"#ffd94a","foto":"f28","par":["BANANA","CHOCOTELLA"],"ing":[["ban1",-0.42,-0.07,0.36,-12,1],["cho2",0.42,-0.24,0.16,30,0],["ban2",0.43,0.26,0.2,20,1]]},
  {"linha":"Premium","n":"black","nome":"Ninho Black","tipo":"Chocolate com recheio de Ninho","c":"#f3d9a4","t":"#3a1610","foto":"f29","par":["NINHO","BLACK"],"ing":[["cho3",-0.42,0.02,0.24,14,1],["cho1",0.42,-0.24,0.2,150,0]],"veu":0.1},
  {"linha":"Premium","n":"torta","nome":"Torta de limão","tipo":"Picolé cremoso","c":"#6b1430","t":"#e6f0a0","foto":"f31","par":["TORTA","DE LIMÃO"],"ing":[["lin2",-0.43,0.02,0.24,0,1],["lin3",0.43,-0.23,0.2,20,0]],"veu":0.1},
  {"linha":"Prime","n":"brigleite","nome":"Brigadeiro ao leite","tipo":"Com granulado de chocolate","c":"#f4a7b9","t":"#4a1c12","foto":"f22","par":["BRIGA","DEIRO"],"ing":[["bri1",-0.42,-0.07,0.22,-8,1],["bri1",0.42,-0.22,0.16,20,0],["bri1",0.43,0.27,0.18,8,1]],"veu":0.05},
  {"linha":"Prime","n":"brigbranco","nome":"Brigadeiro branco","tipo":"Com pedaços crocantes","c":"#3b1a5e","t":"#fff1d6","foto":"f19","par":["BRIGADEIRO","BRANCO"]},
  {"linha":"Prime","n":"chocoblito","nome":"Chocoblito","tipo":"Com pedaços crocantes","c":"#0f6a70","t":"#fff1d6","foto":"f19","par":["CHOCO","BLITO"]},
  {"linha":"Fit, zero açúcar","n":"chocz","nome":"Chocolate","tipo":"Zero adição de açúcares","c":"#d9c3ec","t":"#4a1c12","foto":"f29","par":["CHOCO","LATE"],"ing":[["cho3",-0.43,0.02,0.24,-10,1],["cho2",0.43,-0.24,0.18,30,0]],"veu":0.25},
  {"linha":"Fit, zero açúcar","n":"coco","nome":"Coco","tipo":"Zero adição de açúcares","c":"#17456e","t":"#ffffff","foto":"f14","ing":[["coc1",0.42,0.2,0.32,12,1],["coc1",-0.42,-0.24,0.22,190,0]],"veu":0.25},
  {"linha":"Fit, zero açúcar","n":"morango","nome":"Morango","tipo":"Zero adição de açúcares e zero lactose","c":"#ffb9c6","t":"#c1122c","foto":"f20","ing":[["mor1",-0.44,0.02,0.3,-12,1],["mor3",0.42,-0.24,0.17,20,0],["mor4",0.45,0.3,0.24,10,1],["mor2",-0.4,-0.26,0.2,-30,0]],"veu":0.35},
  {"linha":"Fit, zero açúcar","n":"maraz","nome":"Maracujá","tipo":"Zero adição de açúcares, gorduras e leite","c":"#7a1f3d","t":"#ffd23c","foto":"f32","par":["MARA","CUJÁ"],"ing":[["mar1",0.43,0.22,0.3,12,1],["mar1",-0.43,-0.2,0.2,-130,0]],"veu":0.1},
  {"linha":"Fit, zero açúcar","n":"acai","nome":"Açaí","tipo":"Zero adição de açúcares e zero lactose","c":"#e8a7c4","t":"#3b1030","foto":"f24","ing":[["aco2",-0.42,0.02,0.17,0,1],["aco1",0.4,-0.26,0.11,60,0],["aco3",0.43,0.26,0.15,-40,1]]},
  {"linha":"Mini paletas","n":"pmorango","nome":"Morango com creme de avelã","tipo":"Mini paleta mexicana","c":"#7d0c14","t":"#fff4e2","foto":"f9","par":["MORANGO","AVELÃ"],"ing":[["mor1",-0.45,-0.07,0.3,-12,1],["mor3",0.45,-0.24,0.17,20,0]],"veu":0.3},
  {"linha":"Mini paletas","n":"pmaracuja","nome":"Maracujá com leite condensado","tipo":"Mini paleta mexicana","c":"#5b2a86","t":"#ffd23c","foto":"f32","par":["MARA","CUJÁ"],"ing":[["mar1",0.45,0.22,0.3,12,1],["mar1",-0.45,-0.2,0.2,-130,0]],"veu":0.1},
  {"linha":"Mini paletas","n":"pninho","nome":"Ninho trufado","tipo":"Mini paleta mexicana","c":"#7d0c14","t":"#fff1d6","par":["NINHO","TRUFADO"],"ing":[["cho2",-0.45,0.02,0.18,20,1],["cho1",0.45,-0.24,0.2,150,0]]},
  {"linha":"Mini paletas","n":"pninho","nome":"Ninho com creme de avelã","tipo":"Mini paleta mexicana","c":"#8a4a1f","t":"#fff4d8","par":["NINHO","AVELÃ"]},
  {"linha":"Mini paletas","n":"pkicoco","nome":"Kicoco","tipo":"Mini paleta de chocolate com coco","c":"#17456e","t":"#ffffff","foto":"f14","ing":[["coc1",-0.45,0.02,0.32,-14,1],["cho2",0.45,-0.24,0.18,30,0]],"veu":0.25},
];
const SORVETES = [
  {"nome":"Mega trufa","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#3b1a5e","t":"#fff1d6","pic":"b-gdmega","asp":1.2195,"w":0.94,"foto":"f25","par":["MEGA","TRUFA"],"linha":"200 ml","veu":0.2},
  {"nome":"Morango","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#ffd94a","t":"#c1122c","pic":"b-gdmora","asp":1.1709,"w":0.94,"foto":"f20","linha":"200 ml","veu":0.25},
  {"nome":"Flocos","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#a3213f","t":"#fff6e6","pic":"b-gdfloc","asp":1.1709,"w":0.94,"foto":"f23","linha":"200 ml","veu":0.15},
  {"nome":"Napolitano","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#8fd6c8","t":"#7a1f2b","pic":"b-gd28np","asp":1.1288,"w":0.94,"par":["NAPO","LITANO"],"um":true,"linha":"200 ml"},
  {"nome":"Chocolate ao leite","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#f0a53a","t":"#4a1c12","pic":"b-gdchoc","asp":1.1709,"w":0.94,"foto":"f22","par":["CHOCO","LATE"],"um":true,"linha":"200 ml","veu":0.1},
  {"nome":"Coco","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#6b1430","t":"#ffffff","pic":"b-gdcoco","asp":1.1709,"w":0.94,"foto":"f14","linha":"200 ml","veu":0.15},
  {"nome":"Açaí com banana","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#cfe04a","t":"#3b1030","pic":"b-gdacaib","asp":1.1709,"w":0.94,"foto":"f24","par":["AÇAÍ","BANANA"],"linha":"200 ml"},
  {"nome":"Creme","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#d5382c","t":"#fff0b8","pic":"b-gdcreme","asp":1.1709,"w":0.94,"linha":"200 ml"},
  {"nome":"Doce de leite","tipo":"Também em 1,7 litro e 10 litros","antes":"200 ML","c":"#3b1a5e","t":"#f0c48a","pic":"b-gddoce","asp":1.5101,"w":0.94,"foto":"f12","par":["DOCE","DE LEITE"],"linha":"200 ml","veu":0.05},
  {"nome":"Mousse de limão","tipo":"Também em 2 e 10 litros","antes":"200 ML, MOUSSE DE","c":"#ffe08a","t":"#1f6b1c","pic":"b-gdmlim","asp":1.1709,"w":0.94,"foto":"f11w","par":["LI","MÃO"],"um":true,"linha":"200 ml","veu":0.4},
  {"nome":"Mousse de maracujá","tipo":"Também em 1,7 litro","antes":"200 ML, MOUSSE DE","c":"#5b2a86","t":"#ffd23c","pic":"b-gdmmara","asp":1.1709,"w":0.94,"foto":"f8w","par":["MARA","CUJÁ"],"um":true,"linha":"200 ml"},
  {"nome":"Amendoim","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#ffcf6b","t":"#8a2415","pic":"b-gdamen","asp":1.1709,"w":0.94,"linha":"200 ml"},
  {"nome":"Choco Coco","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#0f7f7a","t":"#ffe9c9","pic":"b-gd27cc","asp":1.1811,"w":0.94,"par":["CHOCO","COCO"],"linha":"200 ml"},
  {"nome":"Leite condensado","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#c23a6b","t":"#ffeec2","pic":"b-gdcond","asp":1.1709,"w":0.94,"par":["LEITE","CONDENSADO"],"linha":"200 ml"},
  {"nome":"Chocolate branco","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#2036a0","t":"#fff0d8","pic":"b-gdcbra","asp":1.1709,"w":0.94,"par":["CHOCOLATE","BRANCO"],"linha":"200 ml"},
  {"nome":"Queijo com doce de leite","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#6b1430","t":"#f0c48a","pic":"b-gdqdoce","asp":1.5101,"w":0.94,"foto":"f12","par":["QUEIJO","DOCE DE LEITE"],"linha":"200 ml","veu":0.15},
  {"nome":"Queijo com goiabada","tipo":"Também em 2 e 10 litros","antes":"200 ML","c":"#14613a","t":"#ffb3ae","pic":"b-gdqgoi","asp":1.5101,"w":0.94,"foto":"f17","par":["QUEIJO","GOIABADA"],"linha":"200 ml"},
  {"linha":"1 litro","nome":"Pistache","tipo":"Sorvete, pote de 1 litro","antes":"1 LITRO","c":"#8e1450","t":"#cdd18f","pic":"b-ge1pist","asp":1.4675,"w":1.0,"foto":"f5","par":["PIS","TACHE"],"um":true,"veu":0.15},
  {"linha":"1,7 litro","nome":"Iogurte grego com morango","tipo":"Sorvete, pote de 1,7 litro","antes":"1,7 LITRO","c":"#2036a0","t":"#ffe3e2","pic":"b-h17gre","asp":1.6447,"w":1.0,"foto":"f26","par":["IOGURTE","GREGO"],"veu":0.2},
  {"linha":"1,7 litro","nome":"Doce de leite","tipo":"Também em 200 ml e 10 litros","antes":"1,7 LITRO","c":"#c9ecd6","t":"#8a3a12","pic":"b-h17doce","asp":1.1637,"w":0.94,"foto":"f12","par":["DOCE","DE LEITE"],"veu":0.4},
  {"linha":"1,7 litro","nome":"Mousse de maracujá","tipo":"Também em 200 ml","antes":"1,7 LITRO, MOUSSE DE","c":"#5b2a86","t":"#ffd23c","pic":"b-gemm26","asp":1.3345,"w":0.98,"foto":"f8w","par":["MARA","CUJÁ"],"um":true},
  {"linha":"1,7 litro","nome":"Ninho trufado","tipo":"Sorvete, pote de 1,7 litro","antes":"1,7 LITRO","c":"#b0162a","t":"#fff1d6","pic":"b-h17nin","asp":1.5576,"w":1.0,"par":["NINHO","TRUFADO"]},
  {"linha":"1,7 litro","nome":"Caramelo crocante","tipo":"Sorvete, pote de 1,7 litro","antes":"1,7 LITRO","c":"#8fd6c8","t":"#3a1610","pic":"b-h17cara","asp":1.1253,"w":0.94,"foto":"f29","par":["CARAMELO","CROCANTE"],"veu":0.25},
  {"linha":"2 litros","nome":"Mega trufa","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#f2b632","t":"#5a2412","pic":"b-ge2mega","asp":1.1966,"w":0.96,"foto":"f25","par":["MEGA","TRUFA"],"veu":0.15},
  {"linha":"2 litros","nome":"Açaí com banana","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#cfe04a","t":"#3b1030","pic":"b-ge2acaib","asp":1.1686,"w":0.96,"foto":"f24","par":["AÇAÍ","BANANA"]},
  {"linha":"2 litros","nome":"Amendoim","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#0f7f7a","t":"#ffd9a0","pic":"b-ge2amen","asp":1.1657,"w":0.96},
  {"linha":"2 litros","nome":"Chocolate ao leite","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#8fd6c8","t":"#5a2412","pic":"b-ge2choc","asp":1.1657,"w":0.96,"foto":"f22","par":["CHOCO","LATE"],"um":true},
  {"linha":"2 litros","nome":"Chocolate branco","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#a3213f","t":"#fff0d8","pic":"b-ge2cbra","asp":1.1686,"w":0.96,"par":["CHOCOLATE","BRANCO"]},
  {"linha":"2 litros","nome":"Choco Coco","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#f0a53a","t":"#4a1c12","pic":"b-ge27cc","asp":1.1864,"w":0.96,"foto":"f29","par":["CHOCO","COCO"],"veu":0.35},
  {"linha":"2 litros","nome":"Coco","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#7d0c14","t":"#ffffff","pic":"b-ge2coco","asp":1.1657,"w":0.96,"foto":"f14","veu":0.2},
  {"linha":"2 litros","nome":"Creme","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#c23a6b","t":"#fff0b8","pic":"b-ge2creme","asp":1.1686,"w":0.96},
  {"linha":"2 litros","nome":"Flocos","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#5b2a86","t":"#fff6e6","pic":"b-ge2floc","asp":1.1657,"w":0.96,"foto":"f23"},
  {"linha":"2 litros","nome":"Leite condensado","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#1f5fa8","t":"#ffeec2","pic":"b-ge2cond","asp":1.1657,"w":0.96,"par":["LEITE","CONDENSADO"]},
  {"linha":"2 litros","nome":"Morango","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#ffd9c2","t":"#c1122c","pic":"b-ge2mora","asp":1.1657,"w":0.96,"foto":"f20","veu":0.2},
  {"linha":"2 litros","nome":"Mousse de limão","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS, MOUSSE DE","c":"#2036a0","t":"#c9dc4b","pic":"b-ge2mlim","asp":1.1657,"w":0.96,"foto":"f11w","par":["LI","MÃO"],"um":true},
  {"linha":"2 litros","nome":"Napolitano","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#12a09b","t":"#fff1d6","pic":"b-ge28np","asp":1.1382,"w":0.96,"par":["NAPO","LITANO"],"um":true},
  {"linha":"2 litros","nome":"Queijo com doce de leite","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#7a1f3d","t":"#f0c48a","pic":"b-ge2qdoce","asp":1.1686,"w":0.96,"foto":"f12","par":["QUEIJO","DOCE DE LEITE"],"veu":0.25},
  {"linha":"2 litros","nome":"Queijo com goiabada","tipo":"Também em 200 ml e 10 litros","antes":"2 LITROS","c":"#ffcf6b","t":"#a3142a","pic":"b-ge2qgoi","asp":1.1686,"w":0.96,"foto":"f17","par":["QUEIJO","GOIABADA"],"veu":0.1},
  {"linha":"10 litros","nome":"Mega trufa","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#ffcf3d","t":"#5a2412","pic":"b-gkmega","asp":0.9315,"w":0.8,"foto":"f25","par":["MEGA","TRUFA"]},
  {"linha":"10 litros","nome":"Morango","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#7a3b1d","t":"#fff0f2","pic":"b-gkmora","asp":0.9315,"w":0.8,"foto":"f20","veu":0.4},
  {"linha":"10 litros","nome":"Flocos","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#5b2a86","t":"#fff6e6","pic":"b-gkfloc","asp":0.9315,"w":0.8,"foto":"f23"},
  {"linha":"10 litros","nome":"Napolitano","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#cfe04a","t":"#7a1f2b","pic":"b-gk28np","asp":0.8915,"w":0.8,"par":["NAPO","LITANO"],"um":true},
  {"linha":"10 litros","nome":"Chocolate ao leite","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#8fd6c8","t":"#4a1c12","pic":"b-gkchoc","asp":0.9315,"w":0.8,"foto":"f22","par":["CHOCO","LATE"],"um":true},
  {"linha":"10 litros","nome":"Coco","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#17456e","t":"#ffffff","pic":"b-gkcoco","asp":0.9315,"w":0.8,"foto":"f14","veu":0.25},
  {"linha":"10 litros","nome":"Açaí com banana","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#ff9ab0","t":"#3b1030","pic":"b-gkacaib","asp":0.9315,"w":0.8,"foto":"f24","par":["AÇAÍ","BANANA"]},
  {"linha":"10 litros","nome":"Creme","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#c23a6b","t":"#fff0b8","pic":"b-gkcreme","asp":0.9315,"w":0.8},
  {"linha":"10 litros","nome":"Doce de leite","tipo":"Também em 200 ml e 1,7 litro","antes":"10 LITROS","c":"#6b1430","t":"#f0c48a","pic":"b-gkdoce","asp":0.9315,"w":0.8,"foto":"f12","par":["DOCE","DE LEITE"],"veu":0.15},
  {"linha":"10 litros","nome":"Mousse de limão","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS, MOUSSE DE","c":"#2036a0","t":"#c9dc4b","pic":"b-gkmlim","asp":0.9315,"w":0.8,"foto":"f11w","par":["LI","MÃO"],"um":true},
  {"linha":"10 litros","nome":"Amendoim","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#ffd9c2","t":"#8a2415","pic":"b-gkamen","asp":0.9315,"w":0.8},
  {"linha":"10 litros","nome":"Choco Coco","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#5b2a86","t":"#ffe9c9","pic":"b-gk27cc","asp":0.9315,"w":0.8,"foto":"f29","par":["CHOCO","COCO"],"veu":0.3},
  {"linha":"10 litros","nome":"Leite condensado","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#a3213f","t":"#ffeec2","pic":"b-gkcond","asp":0.9315,"w":0.8,"par":["LEITE","CONDENSADO"]},
  {"linha":"10 litros","nome":"Chocolate branco","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#2f9ad6","t":"#fff6e2","pic":"b-gkcbra","asp":0.9315,"w":0.8,"par":["CHOCOLATE","BRANCO"]},
  {"linha":"10 litros","nome":"Queijo com doce de leite","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#6b1430","t":"#f0c48a","pic":"b-gkqdoce","asp":0.9315,"w":0.8,"foto":"f12","par":["QUEIJO","DOCE DE LEITE"],"veu":0.15},
  {"linha":"10 litros","nome":"Queijo com goiabada","tipo":"Também em 200 ml e 2 litros","antes":"10 LITROS","c":"#ffe08a","t":"#a3142a","pic":"b-gkqgoi","asp":0.9315,"w":0.8,"foto":"f17","par":["QUEIJO","GOIABADA"]},
];
const CREMES = [
  {"linha":"Açaí","nome":"Creme de açaí","tipo":"2 e 10 litros","c":"#cfe04a","t":"#3b1030","pic":"b-gcac2","asp":1.2048,"w":0.88,"par":["AÇ","AÍ"],"foto":"f24","um":true,"antes":"CREME DE","ing":[["aco2",-0.44,-0.36,0.13,0,1],["aco3",0.46,0.3,0.12,40,1]]},
  {"linha":"Açaí","nome":"Açaí zero açúcar","tipo":"1 e 10 litros","c":"#f4a6c0","t":"#3b1030","pic":"b-gcazero","asp":1.5366,"w":1.0,"par":["AÇAÍ","ZERO"],"foto":"f24","ing":[["aco2",-0.42,-0.36,0.12,0,1],["aco1",0.44,-0.38,0.1,60,1]]},
  {"linha":"Açaí","nome":"Açaí com Ninho","tipo":"1 e 10 litros","c":"#12a09b","t":"#fff1d6","pic":"b-gcninho","asp":1.5366,"w":1.0,"par":["AÇAÍ","NINHO"],"ing":[["aco2",0.44,-0.38,0.11,40,1]]},
  {"linha":"Açaí","nome":"Caixas de 10 litros","tipo":"Tradicional, zero ou Ninho","c":"#ff9a3d","t":"#3b1030","pic":"b-gcx3c","asp":1.0359,"w":0.98,"foto":"f24","par":["AÇAÍ","10 LITROS"],"veu":0.05},
  {"linha":"Cremes de fruta","nome":"Creme de cupuaçu","tipo":"Pote de 1 litro","c":"#7a3b1d","t":"#fff0b8","pic":"b-gccupu","asp":1.5366,"w":0.93,"par":["CUPU","AÇU"],"um":true,"antes":"CREME DE"},
  {"linha":"Cremes de fruta","nome":"Creme de graviola","tipo":"Pote de 1 litro","c":"#5b2a86","t":"#d7f08a","pic":"b-gcgrav","asp":1.5366,"w":0.93,"par":["GRAVI","OLA"],"foto":"f38","um":true,"antes":"CREME DE","ing":[["gra1",-0.42,-0.4,0.2,-12,1]],"veu":0.1},
  {"linha":"Cremes de fruta","nome":"Creme de manga","tipo":"Pote de 1 litro","c":"#1f5fa8","t":"#ffb81e","pic":"b-gcmanga","asp":1.5366,"w":0.93,"par":["MAN","GA"],"foto":"f1","um":true,"antes":"CREME DE","ing":[["man1",0.42,-0.4,0.2,14,1]],"veu":0.3},
];
const ZERO = [
  {"linha":"Zero lactose","nome":"Uva","tipo":"Zero lactose, 2 e 10 litros","c":"#cfe08a","t":"#3a1a5e","pic":"b-gtuva","asp":1.2,"w":0.93,"foto":"f43","antes":"ZERO LACTOSE","veu":0.1},
  {"linha":"Zero lactose","nome":"Limão","tipo":"Zero lactose, 2 e 10 litros","c":"#ffd94a","t":"#2c7a1f","pic":"b-gzlim","asp":0.9513,"w":0.86,"foto":"f31","antes":"ZERO LACTOSE","veu":0.45},
  {"linha":"Zero lactose","nome":"Abacaxi","tipo":"Zero lactose, 2 e 10 litros","c":"#1f49b6","t":"#ffd94a","pic":"b-gtabac","asp":1.1338,"w":0.94,"foto":"f27","antes":"ZERO LACTOSE","veu":0.3},
  {"linha":"Zero lactose","nome":"Chocolate com morango","tipo":"Zero lactose, 2 e 10 litros","c":"#ffb9c8","t":"#7a1420","pic":"b-gtcmor","asp":1.17,"w":0.94,"foto":"f22","antes":"ZERO LACTOSE","par":["CHOCOLATE","MORANGO"]},
  {"linha":"Zero açúcar","nome":"Chocolate","tipo":"Zero açúcar, 2 e 10 litros","c":"#8fd6c8","t":"#4a1c12","pic":"b-gtchoc","asp":1.1468,"w":0.94,"foto":"f22","antes":"ZERO AÇÚCAR","par":["CHOCO","LATE"],"um":true},
  {"linha":"Zero açúcar","nome":"Maracujá","tipo":"Zero açúcar, 2 e 10 litros","c":"#5b2a86","t":"#ffd23c","pic":"b-gtmara","asp":1.1468,"w":0.94,"foto":"f32","antes":"ZERO AÇÚCAR","par":["MARA","CUJÁ"],"um":true,"veu":0.1},
  {"linha":"Zero açúcar","nome":"Morango","tipo":"Zero açúcar, 2 e 10 litros","c":"#ffe08a","t":"#c1122c","pic":"b-gtmora","asp":1.1468,"w":0.94,"foto":"f20","antes":"ZERO AÇÚCAR","veu":0.2},
];
const POLPAS = [
  {"nome":"Acerola","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#bfe3d2","t":"#a60f1d","pic":"b-polace","asp":0.99,"w":0.86,"foto":"f18","ing":[["aca2",-0.36,-0.28,0.17,-14,0],["aca4",0.43,0.38,0.13,20,1]],"veu":0.05},
  {"nome":"Abacaxi","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#3b1a5e","t":"#ffd94a","pic":"b-polaba","asp":0.9171,"w":0.81,"foto":"f27"},
  {"nome":"Abacaxi com hortelã","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#c9ecd6","t":"#0f5c3b","pic":"b-pabacaxih","asp":0.9393,"w":0.82,"foto":"f42","par":["ABACAXI","HORTELÃ"]},
  {"nome":"Acerola com laranja","tipo":"Polpa de fruta, 100 g","antes":"POLPA DE","c":"#5b2a86","t":"#ffb04a","pic":"b-pacerolal","asp":0.9393,"w":0.82,"foto":"f40","ing":[["lar1",-0.36,-0.28,0.17,0,0],["aca4",0.43,0.38,0.13,20,1]],"par":["ACEROLA","LARANJA"]},
  {"nome":"Açaí","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#cfe04a","t":"#3b1030","pic":"b-pacai","asp":0.9393,"w":0.82,"foto":"f24","ing":[["aco2",-0.36,-0.28,0.12,0,0],["aco3",0.43,0.38,0.09,40,1]]},
  {"nome":"Caju","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#0f7f7a","t":"#ffe45c","pic":"b-pcaju","asp":0.9393,"w":0.82,"foto":"f41","ing":[["caj1",-0.36,-0.26,0.24,-14,0]]},
  {"nome":"Goiaba","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#14613a","t":"#ff9aa8","pic":"b-pgoiaba","asp":0.9393,"w":0.82,"foto":"f17","ing":[["goi2",-0.36,-0.28,0.19,-12,0]]},
  {"nome":"Graviola","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#c9ecd6","t":"#1f7a3a","pic":"b-pgraviola","asp":0.9393,"w":0.82,"foto":"f38","ing":[["gra1",-0.35,-0.28,0.22,-8,0]],"veu":0.45},
  {"nome":"Limão","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#ffe08a","t":"#2c7a1f","pic":"b-plimao","asp":0.9393,"w":0.82,"foto":"f31","ing":[["lin2",-0.36,-0.28,0.16,0,0],["lin3",0.43,0.39,0.12,20,1]],"veu":0.45},
  {"nome":"Mamão","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#0f6a70","t":"#ffa35c","pic":"b-pmamao","asp":0.9393,"w":0.82},
  {"nome":"Mamão com laranja","tipo":"Polpa de fruta, 100 g","antes":"POLPA DE","c":"#a3213f","t":"#ffc078","pic":"b-pmamaol","asp":0.9393,"w":0.82,"foto":"f40","ing":[["lar1",-0.36,-0.28,0.17,0,0]],"par":["MAMÃO","LARANJA"]},
  {"nome":"Manga","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#1f49b6","t":"#ffc25a","pic":"b-pmanga","asp":0.9393,"w":0.82,"foto":"f1","ing":[["man1",-0.35,-0.28,0.2,-14,0]]},
  {"nome":"Maracujá","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#3b1a5e","t":"#ffd23c","pic":"b-pmaracuja","asp":0.9393,"w":0.82,"foto":"f32","ing":[["mar1",-0.36,-0.28,0.18,-10,0]]},
  {"nome":"Morango","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#ffd94a","t":"#c1122c","pic":"b-polmor","asp":0.9524,"w":0.84,"foto":"f20","ing":[["mor1",-0.36,-0.28,0.2,-14,0],["mor3",0.43,0.38,0.13,20,1]],"veu":0.25},
  {"nome":"Uva","tipo":"Polpa de fruta, 100 g e 1 kg","antes":"POLPA DE","c":"#cfe08a","t":"#3a1a5e","pic":"b-puva","asp":0.9393,"w":0.82,"foto":"f30"},
];
const SUCOS = [
  {"nome":"Maracujá","tipo":"Suco natural, 300 ml","antes":"SUCO DE","c":"#5b2a86","t":"#ffd23c","pic":"b-smaracuja","asp":0.4375,"w":0.56,"foto":"f32","ing":[["mar1",-0.78,0.0,0.62,-12,1],["mar1",0.8,-0.3,0.36,130,0],["mar1",0.78,0.3,0.44,20,1]],"veu":0.1},
  {"nome":"Uva","tipo":"Suco natural, 300 ml","antes":"SUCO DE","c":"#ffd23c","t":"#4a1a5e","pic":"b-suva","asp":0.4375,"w":0.56,"foto":"f43","ing":[["cac1",-0.74,0.0,1.05,-8,1],["uvf1",0.8,-0.28,0.42,20,0],["cac1",0.8,0.24,0.72,14,1]]},
  {"nome":"Limão","tipo":"Suco natural, 300 ml","antes":"SUCO DE","c":"#1f49b6","t":"#d9f06a","pic":"b-slimao","asp":0.4375,"w":0.56,"foto":"f31","ing":[["lin2",-0.78,0.0,0.5,0,1],["lin3",0.8,-0.3,0.4,20,0],["lin2",0.8,0.3,0.42,90,1]],"veu":0.3},
  {"nome":"Goiaba","tipo":"Suco natural, 300 ml","antes":"SUCO DE","c":"#cfe04a","t":"#b3243f","pic":"b-sgoiaba","asp":0.4375,"w":0.56,"foto":"f17","ing":[["goi1",-0.76,0,0.62,-14,1],["goi2",0.8,-0.3,0.42,20,0],["goi1",0.8,0.3,0.46,120,1]],"veu":0.15},
  {"nome":"Acerola","tipo":"Suco natural, 300 ml","antes":"SUCO DE","c":"#8fd6c8","t":"#a60f1d","pic":"b-sacerola","asp":0.4375,"w":0.56,"foto":"f18","ing":[["aca2",-0.78,0.0,0.5,-14,1],["aca4",0.8,-0.3,0.32,20,0],["aca1",0.8,0.3,0.42,12,1]],"veu":0.2},
  {"nome":"Manga","tipo":"Suco natural, 300 ml","antes":"SUCO DE","c":"#3b1a5e","t":"#ffc25a","pic":"b-smanga","asp":0.4375,"w":0.56,"foto":"f1","ing":[["man1",-0.76,0.0,0.66,-14,1],["man1",0.8,0.28,0.48,150,1]]},
  {"nome":"Caju","tipo":"Suco natural, 300 ml","antes":"SUCO DE","c":"#a3213f","t":"#ffe45c","pic":"b-scaju","asp":0.4375,"w":0.56,"foto":"f41","ing":[["caj1",-0.76,0.0,0.8,-14,1],["caj1",0.8,-0.26,0.48,24,0],["caj1",0.8,0.28,0.56,160,1]]},
];
const rodas = [];
function roda(sel, lista, o) {
  const el = $(sel), palco = $('.palco', el), cv = $('.letras', el), fx = cv.getContext('2d', { alpha: false }), n = lista.length, m = (i) => ((i % n) + n) % n;
  const tras = $('.tras', el), frente = $('.frente', el), tipo = $('.tipo', el), conta = $('.conta-s', el), pe = $('.ficha', el), faixa = $('.linhas-n', el), nomes = [...new Set(lista.map((f) => f.linha))], ini = nomes.map((q) => lista.findIndex((f) => f.linha === q));
  let V = {}, p = o.ini || 0, alvo = p, nasc = o.abre && !calm ? 0 : 1, suja = true, camada = [], mostra = -1, longe = true, G = null, tG = null, sem = false, mexeu = calm, dica = 0, vira = 0, ult = 0, ptx = 0, pt = 0;
  const pecas = {};
  // ---------- medidas ----------
  function lay() {
    const W = palco.clientWidth, H = palco.clientHeight, d = desk(), g = Math.min(64, Math.max(20, W * 0.04)), k = nitidez(W) * nit;
    if (!W || longe) return;
    cv.width = Math.round(W * k); cv.height = Math.round(H * k); camada = [];
    V = { W, H, d, g, k };
    if (tG) { const kg = Math.min(k, 2.5); tG.width = Math.round(W * kg); tG.height = Math.round(H * kg); }
    lista.forEach((f) => { f.runs = []; f.small = null; if (o.gelo) medeP(f); else medeS(f); f.foco = miolo(f.runs, W, H); const b = f.runs.map((r) => [r.x, r.b - r.fs * 1.12, r.x + larg(fx, r.t) * r.fs, r.b + r.fs * 0.2]); f.area = [Math.min(...b.map((q) => q[0])) - 2, Math.min(...b.map((q) => q[1])), Math.max(...b.map((q) => q[2])) + 2, Math.max(...b.map((q) => q[3]))]; });
    suja = true;
  }
  const alto = (t) => /[ÁÉÍÓÚÃÕÂÊÔ]/.test(t);
  function medeP(f) {
    const { W, H, d, g } = V, um = (f.curto || f.nome).toUpperCase();
    if (f.frase) {
      const w = Math.max(...f.frase.map((t) => larg(fx, t))), fs = d ? Math.min((W * 0.56) / w, (H - 300) / 3.12) : Math.min((W - 40) / w, H * 0.138), nt = d ? 98 : 126, b0 = nt + fs * 0.93;
      f.runs = f.frase.map((t, j) => ({ t, x: g, b: b0 + fs * [0, 0.97, 2.09][j], fs }));
      const top = d ? H * 0.12 : f.runs[2].b - fs * 0.2; f.h = d ? H * 0.64 : Math.min(H * 0.47, H - 88 - top); f.x = d ? W * 0.72 : W * 0.6; f.y = top + f.h / 2; return;
    }
    if (d) {
      const [a, b] = f.par || [um.slice(0, Math.ceil(um.length / 2)), um.slice(Math.ceil(um.length / 2))], wa = larg(fx, a), wb = larg(fx, b);
      f.h = H * 0.64; f.y = H * 0.12 + f.h / 2; const vao = f.h * 0.52, fs = Math.min((W - 2 * g - vao) / (wa + wb), H * 0.6), x0 = (W - (wa + wb) * fs - vao) / 2, bs = f.y + (fs * CAP) / 2 + fs * 0.03;
      f.runs = [{ t: a, x: x0, b: bs, fs }, { t: b, x: x0 + wa * fs + vao, b: bs, fs }]; f.x = x0 + wa * fs + vao / 2; return;
    }
    const ln = f.par || [um]; let y = 132;
    ln.forEach((t) => { const w = larg(fx, t), fs = Math.min((W - 28) / w, H * (ln.length > 1 ? 0.17 : 0.25)); y += fs * CAP + (alto(t) ? fs * 0.2 : 0); f.runs.push({ t, x: (W - w * fs) / 2, b: y, fs }); y += 14 + (/Ç/.test(t) ? fs * 0.27 : 0); });
    const r = f.runs[f.runs.length - 1], top = Math.min(r.b - r.fs * CAP * 0.34, H * 0.47); f.h = Math.min(H * 0.52, (H + 6 - top) / 1.24); f.x = W / 2; f.y = top + f.h / 2;
  }
  function medeS(f) {
    const { W, H, d } = V, um = (f.um || !f.par ? (f.par || [f.nome.toUpperCase()]).join('') : ''), ln = d ? [um || f.par.join(' ')] : um ? [um] : f.par, pe = d ? 46 : 152; let y = d ? 100 : faixa ? (/zero|sorvetes|dez/.test(el.className) ? 146 : 130) : 104;
    if (f.antes) y += d ? 50 : 22;
    ln.forEach((t) => { const w = larg(fx, t), fs = Math.min((W - (d ? 2 * V.g : 28)) / w, H * (d ? 0.46 : ln.length > 1 ? (/zero|sorvetes|dez|potinhos/.test(el.className) ? 0.138 : 0.19) : 0.26)); y += fs * CAP + (alto(t) ? fs * 0.2 : 0); f.runs.push({ t, x: (W - w * fs) / 2, b: y, fs }); y += 14; });
    if (f.antes) { const r = f.runs[0], s = d ? 30 : 25; f.small = { t: [f.antes], x: r.x + r.fs * 0.02, b: r.b - r.fs * CAP - (alto(r.t) ? r.fs * 0.2 : 0) - 9, fs: s }; }
    const r = f.runs[f.runs.length - 1], cap = r.fs * CAP, top = r.b - cap * (d ? (f.asp < 0.45 && f.w > 0.55 ? 0.62 : 0.4) : 0.22), sobra = H - pe - top;
    f.h = Math.min(sobra, ((d ? Math.min(W * 0.46, H * 0.95) : W) * f.w) / f.asp); f.x = W / 2; f.y = top + f.h / 2 + Math.max(0, (sobra - f.h) * (d ? 0.3 : 0.36));
  }
  // ---------- fundo: cor, foto dentro das letras ----------
  function palavra(i, pull) {
    const f = lista[i], foto = f.foto ? img(arq(f)) : null, key = `${i}:${pull.toFixed(4)}:${foto ? 1 : 0}`; let L = camada.find((q) => q && q.key === key);
    if (L) return L.cv;
    L = camada[i % 2]; if (!L) { L = camada[i % 2] = { cv: document.createElement('canvas') }; L.cv.width = cv.width; L.cv.height = cv.height; L.x = L.cv.getContext('2d'); }
    L.key = key; const c = L.x, { W, H, k } = V, z = mix(1.18, 1.03, pull), S = Math.exp(Math.log(f.foco.max) * (1 - pull)), { px, py } = f.foco;
    c.setTransform(k, 0, 0, k, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
    if (foto && pull <= 0) { cover(c, foto, 0, 0, W, H, z, 0.5); return L.cv; }
    c.save(); c.translate(px, py); c.scale(S, S); c.translate(-px, -py); c.fillStyle = f.t; f.runs.forEach((r) => { c.font = `${r.fs}px Anton`; c.fillText(r.t, r.x, r.b); }); c.restore();
    if (foto) { const b = f.area, x0 = Math.max(0, px + (b[0] - px) * S), y0 = Math.max(0, py + (b[1] - py) * S), x1 = Math.min(W, px + (b[2] - px) * S), y1 = Math.min(H, py + (b[3] - py) * S); c.globalCompositeOperation = 'source-in'; cover(c, foto, x0, y0, x1 - x0, y1 - y0, z, 0.5); if (f.veu) { c.globalCompositeOperation = 'source-atop'; c.globalAlpha = f.veu * pull; c.fillStyle = f.t; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.globalAlpha = 1; } }
    c.globalCompositeOperation = 'destination-over';
    // a roda: um disco claro atrás, por onde os palitos passam
    const R = o.gelo ? V.d ? H * 0.95 : W * 0.95 : V.d ? H * 0.62 : W * 0.6, cy = o.gelo ? f.y + f.h * 0.5 + R * 0.62 : f.y + f.h * 0.12, lz = c.createRadialGradient(f.x, cy, R * 0.2, f.x, cy, R);
    lz.addColorStop(0, 'rgba(255,255,255,.26)'); lz.addColorStop(0.985, 'rgba(255,255,255,.09)'); lz.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = lz; c.fillRect(0, 0, W, H);
    const s2 = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, Math.hypot(W, H) * 0.62); s2.addColorStop(0.5, 'rgba(0,0,0,0)'); s2.addColorStop(1, 'rgba(0,0,0,.14)'); c.fillStyle = s2; c.fillRect(0, 0, W, H); c.fillStyle = f.c; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
    return L.cv;
  }
  function fundo(q) {
    const { k, W, H } = V, a = Math.floor(q + 1e-4), f = clamp(q - a), A = m(a), cena = (i, pull) => {
      fx.setTransform(1, 0, 0, 1, 0, 0); fx.drawImage(palavra(i, pull), 0, 0); fx.setTransform(k, 0, 0, k, 0, 0);
      const s = lista[i].small, al = s && ease(0.9, 1, pull); if (al) { fx.globalAlpha = al; fx.fillStyle = lista[i].t; fx.font = `${s.fs}px Anton`; fx.fillText(s.t[0], s.x, s.b); fx.globalAlpha = 1; }
    };
    const f0 = nasc < 1 ? imgs[arq(lista[0])] : 1; cena(A, nasc < 1 ? (f0 ? ease(0.1, 0.74, nasc) : 1) : 1);
    if (f > 0.02) { const B = m(a + 1), s = lista[A], ab = ease(0.06, 0.5, f), R = ab * (Math.hypot(Math.max(s.x, W - s.x), Math.max(s.y, H - s.y)) + 20); if (ab > 0) { fx.save(); fx.setTransform(k, 0, 0, k, 0, 0); fx.beginPath(); fx.arc(s.x, s.y, R, 0, 7); fx.clip(); cena(B, ease(0.36, 1, f)); fx.restore(); } }
  }
  // ---------- produtos e ingredientes ----------
  function lugar(i, d) { // posição do produto a "d" casas do centro
    const { W, H, d: D } = V, a = Math.floor(p + 1e-4), f = clamp(p - a), s = lista[m(a)], t = lista[m(a + 1)], e = ease(0.1, 0.9, f), x = mix(s.x, t.x, e), y = mix(s.y, t.y, e), h = mix(s.h, t.h, e), f1 = lista[i];
    if (o.gelo) { const an = d * (D ? 1.08 : 0.6), ro = D ? H * 0.78 : Math.max(W * 1.22, h * 1.25); return { x: x + Math.sin(an) * ro, y: y + (1 - Math.cos(an)) * ro, h: h * (1 - 0.16 * Math.min(1, Math.abs(d))), a: an }; }
    const an = d * (D ? 0.62 : 0.8), ro = D ? W * 0.78 : W * 1.3; return { x: x + Math.sin(an) * ro, y: mix(y, f1.y, 1 - Math.min(1, Math.abs(d))) + (1 - Math.cos(an)) * ro * 0.55, h: f1.h * (1 - 0.22 * Math.min(1, Math.abs(d))), a: an * 0.9 };
  }
  function peca(id, url, pai, cls) { let q = pecas[id]; if (!q) { q = pecas[id] = document.createElement('img'); q.src = `img/${url}.webp`; q.alt = ''; q.decoding = 'async'; q.draggable = false; if (cls) q.className = cls; pai.append(q); } return q; }
  function poe(e, x, y, w, h, r, a) { e.style.width = w.toFixed(1) + 'px'; e.style.height = h.toFixed(1) + 'px'; e.style.transform = `translate3d(${(x - w / 2).toFixed(1)}px,${(y - h / 2).toFixed(1)}px,0) rotate(${r.toFixed(2)}deg)`; e.style.opacity = a.toFixed(3); e.style.visibility = a < 0.01 ? 'hidden' : 'visible'; }
  const ASP = { aca1: 1.043, aca2: 1.038, aca3: 0.924, aca4: 0.932, man1: 1.125, goi1: 1.022, goi2: 1.095, mor1: 0.835, mor2: 0.578, mor3: 1.014, mor4: 0.74, cho1: 1.586, cho2: 1.06, cho3: 1.314, aco1: 1.106, aco2: 1.104, aco3: 1.105, mil1: 0.91, cac1: 0.49, uvf1: 0.912, caj1: 0.642, lar1: 1, mar1: 1.095, mel1: 0.700, lin2: 0.968, lin3: 1.228, aba1: 0.577, coc1: 1.620, jab1: 1.000, jab2: 0.986, gra1: 1.300, ban1: 1.279, ban2: 1.720, gbd1: 3.333, ame1: 2.176, ame2: 1.551, ame3: 1.219, pmq1: 1.722, bri1: 1.129, abt1: 0.858, abt2: 0.813, abx1: 0.38, abx2: 1.018, ave1: 0.842, ave2: 0.919, ave3: 1.135, chb1: 3.358, qmi1: 1.515, qmi2: 1.316, qmi3: 0.88, qmi4: 1.333, gba1: 1.515, gba2: 1.316, gba4: 1.333, uvc2: 0.645, rap1: 0.871, rap2: 0.871, rap3: 0.871, avc1: 0.968, dgo1: 0.968, dgc1: 0.968, ziz1: 1.625, pow1: 1.588, pow2: 1.588, aleif: 1.524, aleit: 1.524, aconf: 1.524, acont: 1.524, adolf: 1.524, adolt: 1.524, abraf: 1.524, abrat: 1.524, aqdof: 1.524, aqdot: 1.524, cchof: 1.727, cchot: 1.727, cdocf: 1.727, cdoct: 1.727, cconf: 1.727, ccont: 1.727, cbrcf: 1.727, cbrct: 1.727, hor1: 1.55 };
  function produtos(t) {
    const { W, H, d: D } = V, c0 = Math.round(p), sobe = nasc < 1 ? out(0.5, 1, nasc) : 1;
    const vai = [];
    for (let j = c0 - 2; j <= c0 + 2; j++) { const d = j - p; if (Math.abs(d) > 1.75) continue; const i = m(j), f = lista[i], q = lugar(i, d); vai.push({ j, i, f, d, q }); }
    vai.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    if (o.gelo && G && G.ok) {
      G.limpa(W, H);
      vai.forEach(({ f, d, q }) => { const lado = D ? 1 - ease(0.45, 0.95, -d) : 1; if (lado < 0.02) return; const v = calm ? 0 : Math.sin(t * 0.7 + 0.6) * 0.32 + ptx * 0.35; G.desenha({ n: f.n, x: q.x, y: q.y + (1 - sobe) * H * 0.9 + (calm ? 0 : Math.sin(t * 1.1) * 4), h: q.h, rz: -q.a - (1 - sobe) * 0.5, ry: d * 5.55 + v * (1 - Math.min(1, Math.abs(d)) * 0.5) + 0.22 - (1 - sobe) * 5 + vira, rx: calm ? 0 : Math.sin(t * 0.53) * 0.07, z: -Math.abs(d) * q.h * 0.5, alfa: lado, sombra: 0.25, corte: D ? null : [H - 262, H - 150, ease(0.35, 0.8, Math.abs(d))], t }); });
    } else vai.forEach(({ i, f, d, q }) => {
      const pic = o.gelo ? 'q-' + f.n : f.pic, asp = o.gelo ? 0.32 : f.asp, h = o.gelo ? q.h * 1.4 : q.h, y = (o.gelo ? q.y + q.h * 0.18 : q.y) + (1 - sobe) * H + (calm ? 0 : Math.sin(t * 1.0 + i) * 5 * (1 - Math.min(1, Math.abs(d)))), r = (q.a * 180) / Math.PI + (calm ? 0 : Math.sin(t * 0.6 + i) * 1.2), a = (1 - ease(1.05, 1.5, Math.abs(d))) * (D || o.gelo ? 1 - ease(0.45, 0.95, -d) : 1);
      if (!o.gelo) { const s = peca('s' + i, f.som || 'z-' + f.pic.slice(2), tras, 'som'), mg = (h * 20) / 220; poe(s, q.x + h * 0.045, y + h * 0.06, h * asp + 2 * mg, h + 2 * mg, r, a * 0.42); }
      const e = peca('p' + i, pic, tras); poe(e, q.x, y, h * asp, h, r, a); e.style.zIndex = Math.abs(d) < 0.5 ? 2 : 1;
    });
    // ingredientes: chegam com o sabor e saem para fora
    vai.forEach(({ i, f, d, q }) => { const ad = Math.abs(d), a = 1 - ease(0.1, 0.42, ad); if (!f.ing) return; f.ing.forEach(([nm, x, y, tam, r, fr, un], z) => {
      if (a <= 0 && !pecas[`i${i}-${z}`]) return;
      const e = peca(`i${i}-${z}`, 'i-' + nm, fr ? frente : tras), base = o.gelo ? (V.d ? f.h : Math.min(f.h, W * 1.02)) : Math.min(f.h * f.asp, W), sx = o.gelo ? (V.d ? (f.frase ? 1 : 0.74) : 1) : 1.02, an = V.d && un && nm[0] === 'a', yy = o.gelo && V.d && !f.frase && !un ? Math.sign(y) * Math.max(0.36, Math.abs(y) * 1.55) : an ? 0.33 : y, L = base * tam * (an ? 0.82 : 1) * (o.gelo ? 1 : 0.95), asp = ASP[nm], w = asp >= 1 ? L : L * asp, h = w / asp, ab = 1 + ease(0, 0.42, ad) * 1.5 + (1 - sobe) * 1.4, fl = calm ? 0 : un ? Math.sin(t * 0.8) * 0.35 : Math.sin(t * (0.7 + z * 0.13) + z * 2.1);
      let X = f.x + x * base * sx * ab + ptx * (un ? 0 : fr ? -16 : 10), Y = f.y + (o.gelo ? yy * f.h : y * f.h * 1.05) * ab + fl * 7; if (!V.d) X = clamp(X, w * (a < 1 ? -1 : 0.18), W - w * (a < 1 ? -1 : 0.18));
      poe(e, X, Y, w, h, r + fl * 5 + d * 120 + (1 - sobe) * 90, a * ease(0.62, 0.9, nasc)); }); });
    Object.keys(pecas).forEach((id) => { const i = +id.slice(1).split('-')[0]; if (!vai.some((v) => v.i === i) && pecas[id].style.visibility !== 'hidden') pecas[id].style.visibility = 'hidden'; });
  }
  function ficha() {
    const i = m(Math.round(p)); if (i === mostra) return; mostra = i; const f = lista[i];
    tipo.innerHTML = ''; const b = document.createElement('b'); b.textContent = f.nome; tipo.append(b, document.createElement('br'), f.tipo); if (faixa) { const l = nomes.indexOf(f.linha), q = lista.filter((g) => g.linha === f.linha).length; conta.textContent = `${i - ini[l] + 1} de ${q}`; $$('button', faixa).forEach((b, z) => { b.setAttribute('aria-pressed', z === l); if (z === l && +faixa.dataset.l !== l) { faixa.dataset.l = l; faixa.scrollTo({ left: b.offsetLeft - (faixa.clientWidth - b.offsetWidth) / 2, behavior: calm || nasc < 1 ? 'auto' : 'smooth' }); } }); } else conta.textContent = `${i + 1} de ${n}`;
    const cl = parseInt(f.c.slice(1), 16), lum = ((cl >> 16) * 299 + ((cl >> 8) & 255) * 587 + (cl & 255) * 114) / 1000; el.style.setProperty('--tf', lum > 140 ? f.t : '#fff'); el.style.setProperty('--ff', lum > 140 ? '#fff' : f.c);
    if (nasc >= 1) [i, i + 1, i - 1, i + 2].forEach((j) => { const g = lista[m(j)]; if (g.foto) img(arq(g)); if (G) G.sabor(g.n); if (g.pic) img(g.pic); });
  }
  // ---------- quadro a quadro ----------
  let vis = false;
  function adianta() { if (adiantou) return; adiantou = true; if (o.abre) loadIf(); }
  let adiantou = false;
  function passo(t, dt, dr) {
    if (!vis || longe || !V.W) return;
    const f0 = imgs[arq(lista[0])];
    if (nasc < 1 && pronto && f0) { nasc = Math.min(1, nasc + Math.min(dr, 0.12) * 0.62); suja = true; }
    if (nasc >= 1) adianta();
    if (o.abre && pe.dataset.a !== String(nasc)) { pe.dataset.a = nasc; pe.style.opacity = ease(0.72, 1, nasc).toFixed(3); }
    const de = p; let e = p;
    if (!pega) { const v = (alvo - p) * 6.2; p += clamp(v, -1.75, 1.75) * dt; if (Math.abs(alvo - p) < 0.0008) p = alvo; }
    if (calm) p = alvo;
    // uma vez só, a roda dá uma puxadinha para mostrar que arrasta
    if (!mexeu && nasc >= 1 && o.abre) { dica += dt; if (dica > 1.1) { const x = (dica - 1.1) / 1.5; if (x >= 1) mexeu = true; else p = alvo + Math.sin(x * Math.PI) ** 2 * 0.13; } }
    pt = mix(pt, ptx, 1); e = p; if (e !== de || suja) { suja = false; fundo(p); ficha(); }
    produtos(t);
  }
  // pula para outro sabor: espera o picolé carregar e entra girando
  let pulo = 0;
  const salta = (i) => {
    const t = ++pulo, a = m(Math.round(alvo)); if (i === a) return; mexeu = true; const d = Math.abs(i - a) === 1 ? i - a : i > a ? 1 : -1, f = lista[i]; if (f.foto) img(arq(f)); if (f.pic) img(f.pic); if (G) G.sabor(f.n); const t0 = performance.now();
    const vem = () => { if (t !== pulo) return; if ((G && !G.pronto(f.n) || f.foto && !imgs[arq(f)] || f.pic && !imgs[f.pic]) && performance.now() - t0 < 1500) return setTimeout(vem, 50); if (Math.abs(i - a) > 1) p = i - d; alvo = i; if (n > 9 && Math.abs(p - i) > 2) p = i - d; suja = true; mostra = -1; };
    vem();
  };
  const vai = (d) => { mexeu = true; pulo++; alvo = Math.round(alvo) + d; suja = true; };
  // ---------- toque ----------
  let pega = null;
  palco.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('a,button,.linhas-n')) return; pega = { x: e.clientX, y: e.clientY, p, id: e.pointerId, v: 0, t: e.timeStamp, solto: true }; });
  palco.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !pega) ptx = (e.clientX / innerWidth - 0.5) * 2;
    if (!pega || e.pointerId !== pega.id) return;
    const dx = e.clientX - pega.x, dy = e.clientY - pega.y;
    if (pega.solto) { if (Math.abs(dx) < 7) return; if (Math.abs(dy) > Math.abs(dx) * 1.3) { pega = null; return; } pega.solto = false; mexeu = true; pega.x = e.clientX; try { palco.setPointerCapture(e.pointerId); } catch (x) {} palco.classList.add('pegou'); return; }
    const novo = pega.p - dx / (V.W * (V.d ? 0.42 : 0.72)), dt = Math.max(1, e.timeStamp - pega.t); pega.v = mix(pega.v, ((novo - p) / dt) * 1000, 0.35); pega.t = e.timeStamp; p = clamp(novo, pega.p - 1.25, pega.p + 1.25); suja = true;
  });
  const solta = (e) => { if (!pega || (e && e.pointerId !== pega.id)) return; const q = pega; pega = null; palco.classList.remove('pegou'); if (q.solto) return; const b = Math.round(q.p); alvo = clamp(Math.round(p + clamp(q.v * 0.22, -0.55, 0.55)), b - 1, b + 1); };
  palco.addEventListener('pointerup', solta); palco.addEventListener('pointercancel', solta); palco.addEventListener('dragstart', (e) => e.preventDefault());
  $$('.passa button', el).forEach((b) => b.addEventListener('click', () => vai(+b.value)));
  el.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); vai(d); } });
  if (faixa) $$('button', faixa).forEach((b, l) => b.addEventListener('click', () => {
    // nos sorvetes, trocar o tamanho mantém o sabor quando ele existe
    const at = lista[m(Math.round(alvo))], i = o.tamanho ? lista.findIndex((f) => f.linha === nomes[l] && f.nome === at.nome) : -1;
    if (at.linha !== nomes[l]) salta(i < 0 ? ini[l] : i);
  }));
  const r = {
    el, lay, passo, salta, suja() { suja = true; }, vis(b) { vis = b; if (b) suja = true; }, get visto() { return vis; },
    perto(b) {
      if (b === !longe) return; longe = !b;
      if (b) {
        if (o.gelo && !tG && !sem) { tG = $('.gelo', el); try { G = new Gelo(tG, () => { suja = true; }); if (!G.ok) G = null; } catch (x) { G = null; } if (!G) { tG.remove(); tG = null; sem = true; } }
        lay(); const f = lista[m(Math.round(alvo))]; if (f.foto) img(arq(f)); if (G) G.sabor(f.n);
      } else { cv.width = cv.height = 1; camada = []; if (tG) tG.width = tG.height = 1; }
    },
    estado: (q) => { if (q !== undefined) { p = alvo = q; nasc = 1; mexeu = true; suja = true; } return { p, alvo, nasc, gl: !!G }; },
  };
  rodas.push(r); return r;
}

// ---------- Montagem: a fruta entra, a forma enche, o picolé fica pronto ----------
function forma(sel) {
  const el = $(sel), st = $('.stage', el), cv = $('canvas', el), fr = $('.frutinhas', el), t1 = $('.t1', el), t2 = $('.t2', el), t3 = $('.t3', el), verde = $('.verde', el), li = $$('.linhas p', el), sv = $('svg', el);
  const F = [['mor1', 0.1, 0.62, 0.34, 1], ['mor3', 1.05, 0.72, 0.2, 0], ['mor4', 1.9, 0.6, 0.28, 1], ['mor2', 2.75, 0.74, 0.24, 0], ['mor1', 3.6, 0.7, 0.24, 0], ['mor4', 4.4, 0.62, 0.32, 1], ['mor3', 5.2, 0.76, 0.24, 1], ['mor2', 5.85, 0.66, 0.2, 0]];
  const AS = { mor1: 0.835, mor2: 0.578, mor3: 1.014, mor4: 0.74 };
  let V = {}, G = null, perto = false, im = [];
  function lay() {
    if (!perto) return; const W = st.clientWidth, H = innerHeight, d = desk(), k = Math.min(nitidez(W) * nit, 2.5); cv.width = Math.round(W * k); cv.height = Math.round(st.clientHeight * k);
    const h = d ? H * 0.58 : Math.min(H * 0.5, W * 1.02); V = { W, H, HH: st.clientHeight, d, h, x: W / 2, y: d ? H * 0.56 : H * 0.57 }; sv.setAttribute('viewBox', `0 0 ${W} ${V.HH}`);
    // cada linha sai do picolé e termina no texto
    const w = h * 0.2, pts = d ? [[-1, -0.06], [1, 0.1], [-1, 0.27]] : [[-1, -0.3], [1, -0.02], [-1, 0.26]];
    li.forEach((q, i) => { const [s, y] = pts[i], x0 = V.x + s * w * 0.62, y0 = V.y + y * h, L = d ? W * 0.12 : 20, x1 = V.x + s * (w + L), a = $$('path', sv)[i], c = $$('circle', sv)[i]; a.setAttribute('d', `M${x0} ${y0}L${x1} ${y0}`); a.style.strokeDasharray = Math.abs(x1 - x0); a.dataset.l = Math.abs(x1 - x0); c.setAttribute('cx', x0); c.setAttribute('cy', y0); q.style.top = y0 + 'px'; q.style.left = s > 0 ? x1 + 8 + 'px' : ''; q.style.right = s < 0 ? W - x1 + 8 + 'px' : ''; q.style.textAlign = s > 0 ? 'left' : 'right'; q.style.width = d ? '' : W / 2 - w - L - 8 - 12 + 'px'; });
    s.dirty = true;
  }
  function draw(u, t) {
    if (!V.W) return; const { W, H, h, x, y, d } = V, tt = calm ? 0 : t, nv = calm ? 1 : ease(0.95, 1.75, u), gira = calm ? 0 : u * 2.1;
    if (calm) u = 2.75;
    show(t1, 1 - ease(0.62, 0.86, u), -20); show(t2, ease(0.92, 1.12, u) * (1 - ease(1.62, 1.8, u)), 24); show(t3, ease(1.98, 2.2, u), 24);
    const ab = ease(1.62, 2.02, u) * (Math.hypot(W, V.HH) / 2 + 40); verde.style.clipPath = `circle(${ab.toFixed(0)}px at ${x}px ${y}px)`;
    F.forEach(([nm, a0, r0, tam, frente], i) => {
      const e = im[i] || (im[i] = (() => { const q = new Image(); q.src = `img/i-${nm}.webp`; q.alt = ''; fr.append(q); q.style.zIndex = frente ? 3 : 1; return q; })());
      const en = calm ? 0 : ease(0.8 + i * 0.075, 1.24 + i * 0.075, u), a = a0 + gira + en * 2.4, R = r0 * (1 - en) * (0.86 + 0.14 * Math.sin(tt * 0.5 + i)), L = Math.min(h, W * 0.98) * tam * (1 - en * 0.72), w = AS[nm] >= 1 ? L : L * AS[nm], hh = w / AS[nm], X = x + Math.cos(a) * R * (d ? W * 0.58 : W * 0.6), Y = y + Math.sin(a) * R * h * (Math.sin(a) < 0 ? (d ? 0.8 : 0.56) : 0.9) - en * (1 - en) * h * 0.5 - en * h * 0.12;
      e.style.width = w + 'px'; e.style.transform = `translate3d(${(X - w / 2).toFixed(1)}px,${(Y - hh / 2).toFixed(1)}px,0) rotate(${((a * 40 + i * 50 + Math.sin(tt * 0.6 + i) * 8) % 360).toFixed(1)}deg)`; const o = calm ? 0 : 1 - ease(0.5, 0.82, en); e.style.opacity = o.toFixed(2); e.style.visibility = o < 0.01 ? 'hidden' : 'visible';
    });
    if (!G) cv.style.opacity = nv.toFixed(2);
    if (G && G.ok) { G.limpa(W, V.HH); const vd = ease(0.55, 0.85, u) * (1 - ease(1.7, 1.95, u)), po = calm ? 1 : ease(1.5, 1.85, u); if (vd > 0.01 || nv > 0) G.desenha({ n: 'morango', x, y: y + Math.sin(tt * 1.1) * 4, h: h * (1 + 0.05 * ease(1.8, 2.3, u)), ry: 0.2 + Math.sin(tt * 0.7) * 0.3 + (1 - ease(0.9, 2.05, u)) * -6.28, rz: Math.sin(tt * 0.5) * 0.03, nivel: nv, vidro: vd * 0.95, palito: po < 0.02 ? 0 : po, sombra: 0.24 * nv, t: tt }); }
    li.forEach((q, i) => { const a = ease(2.02 + i * 0.14, 2.26 + i * 0.14, u), l = $$('path', sv)[i], c = $$('circle', sv)[i]; q.style.opacity = a.toFixed(2); l.style.strokeDashoffset = (1 - a) * l.dataset.l; c.style.opacity = a > 0.02 ? 1 : 0; });
  }
  const s = pin(sel, 2.75, draw); s.live = !calm; s.vel = 0.9;
  return {
    s, lay, load() { if (perto) return; perto = true; if (!G) { try { G = new Gelo(cv, () => { s.dirty = true; }); } catch (e) { G = null; } if (!G || !G.ok) { G = null; el.classList.add('sem3d'); } else G.sabor('morango'); } lay(); },
    solta() { if (!perto) return; perto = false; cv.width = cv.height = 1; V = {}; },
  };
}
// ---------- Liga tudo ----------
document.documentElement.classList.add('js');
let pronto = false;
const R1 = roda('.picoles', PICOLES, { gelo: true, abre: true });
const R2 = roda('.sorvetes', SORVETES, { ini: 23, tamanho: true });
const R3 = roda('.polpas', POLPAS, { });
const R4 = roda('.sucos', SUCOS, { });
const R5 = roda('.cremes', CREMES, { });
const R6 = roda('.zero', ZERO, { });
const RD = { zero: R6, cremes: R5, picoles: R1, sorvetes: R2, polpas: R3, sucos: R4 };
const filmes = {
  forma: forma('.forma'),
  napo: filme('.napo', { pre: 'u', pos: NAPO, H: 1885, topo: 674, alto: 0.44, len: 1.3, nome: ['NAPO', 'LITANO'], nomeT: ['NAPOLITANO'], cor: '#ffd9e4', campo: '#2c0a12', leg: 'Sorvete, 2 litros' }),
  acai: filme('.acai', { pre: 'a', pos: [[0, 764, 566, 0, 0], [0, 724, 606, 0, 0]], flocos: true, H: 1900, topo: 764, alto: 0.44, len: 1.3, nome: ['AÇAÍ'], cor: '#e4f06a', campo: '#22101f', leg: 'Creme de açaí', acento: true }),
};
const vM = vitrine('.recheios', RECHEIOS, 0.72, 0.9, null);
const near = new Set();
let visto = false;
function loadIf() {
  // carrega o filme que está chegando e solta os que ficaram longe, para não pesar no celular
  const livre = R1.estado().nasc >= 1 || scrollY > 60; // a abertura vem primeiro
  Object.entries(filmes).forEach(([n, f]) => (near.has(n) ? livre && f.load() : f.solta()));
  if (near.has('recheios') && pronto) vM.load();
  if (visto && pronto) { vM.perto(near.has('recheios')); Object.entries(RD).forEach(([n, q]) => q.perto(near.has(n))); }
}
function layout() { vM.lay(); rodas.forEach((q) => q.lay()); Object.values(filmes).forEach((f) => f.lay()); loadIf(); read(); scenes.forEach((s) => (s.dirty = true)); }
const io = new IntersectionObserver((es) => { visto = true; es.forEach((e) => near[e.isIntersecting ? 'add' : 'delete'](e.target.classList[0])); loadIf(); }, { rootMargin: '180% 0%' });
['.picoles', '.forma', '.recheios', '.napo', '.sorvetes', '.zero', '.acai', '.cremes', '.polpas', '.sucos'].forEach((s) => io.observe($(s)));
const iv = new IntersectionObserver((es) => es.forEach((e) => RD[e.target.classList[0]].vis(e.isIntersecting)), { rootMargin: '4% 0%' });
rodas.forEach((q) => iv.observe(q.el));
addEventListener('scroll', read, { passive: true });
const espia = () => { if (scrollY > 60) { removeEventListener('scroll', espia); loadIf(); } };
addEventListener('scroll', espia, { passive: true });
let lw = innerWidth, lh = innerHeight;
addEventListener('resize', () => { if (innerWidth === lw && Math.abs(innerHeight - lh) < 120 && innerWidth < 900) return read(); lw = innerWidth; lh = innerHeight; layout(); });
// Primeiro a fonte, depois a primeira cena, depois o resto do bloco
(document.fonts ? Promise.all([document.fonts.load('100px Anton', 'Éç'), document.fonts.load('650 18px Figtree', 'ç')]) : Promise.resolve()).catch(() => {}).then(() => {
  pronto = true; layout();
  R1.perto(true); setTimeout(loadIf, 350);
});
addEventListener('load', () => pronto && layout());
read();
requestAnimationFrame(tick);

// ---------- Formulários ----------
const abas = $$('[role="tab"]');
function aba(id, foco) {
  const b = abas.find((x) => x.getAttribute('aria-controls') === id);
  if (!b) return false;
  abas.forEach((x) => { const s = x === b; x.setAttribute('aria-selected', s); x.tabIndex = s ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !s; });
  fala.dataset.aba = id;
  if (foco) b.focus();
  return true;
}
abas.forEach((b, i) => {
  b.addEventListener('click', () => aba(b.getAttribute('aria-controls')));
  b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); aba(abas[(i + d + abas.length) % abas.length].getAttribute('aria-controls'), true); } });
});
// Links como "Leve o freezer" abrem o formulário certo e vão direto até ele
$$('a[data-aba]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); aba(a.dataset.aba); if (a.dataset.aba === 'revenda') { const so = a.dataset.freezer === 'acai'; $$('#revenda [name=Freezer]').forEach((x) => { x.checked = /açaí/.test(x.value) === so; }); } fala.scrollIntoView({ behavior: 'instant', block: 'start' }); }));
// Endereços como /#revenda e /#festa abrem o formulário certo
const vaiForm = () => { const id = { '#revenda': 'revenda', '#festa': 'festa', '#contato': 'contato-f' }[location.hash]; if (id && aba(id)) fala.scrollIntoView({ behavior: 'instant', block: 'start' }); };
addEventListener('hashchange', vaiForm); if (location.hash) { vaiForm(); addEventListener('load', () => { vaiForm(); setTimeout(vaiForm, 400); }); }
$$('input[type="date"]').forEach((i) => { const d = new Date(); i.min = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); });
$$('input[type="tel"]').forEach((i) => i.addEventListener('input', () => i.setCustomValidity('')));
const EMAIL = 'filipenoman@gmail.com';
$$('.falar form').forEach((f) => f.addEventListener('submit', async (e) => {
  e.preventDefault();
  const tel = $('input[type="tel"]', f), ok = $('.ok', f), bt = $('button[type="submit"]', f);
  if (bt.disabled) return;
  if (tel.value.replace(/\D/g, '').length < 10) { tel.setCustomValidity('Coloque o telefone com DDD.'); tel.reportValidity(); return; }
  const dados = { _subject: `${f.dataset.assunto}: ${$('[name="Nome"]', f).value.trim()}`, _template: 'table', _captcha: 'false' }, vistos = new Set();
  [...f.elements].forEach((c) => {
    if (!c.name || vistos.has(c.name)) return;
    vistos.add(c.name);
    let v = c.type === 'checkbox' ? $$(`[name="${c.name}"]:checked`, f).map((x) => x.value).join(', ') : c.value.trim();
    if (c.type === 'date' && v) v = v.split('-').reverse().join('/');
    if (v) dados[c.name] = v;
  });
  if (dados['E-mail']) { dados.email = dados['E-mail']; delete dados['E-mail']; }
  const nome = bt.textContent; bt.disabled = true; bt.textContent = 'Enviando...'; ok.hidden = true;
  let foi = false;
  try {
    const r = await fetch(`https://formsubmit.co/ajax/${EMAIL}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(dados) }), j = await r.json();
    foi = r.ok && String(j.success) === 'true';
  } catch (x) {}
  bt.disabled = false; bt.textContent = nome; ok.hidden = false;
  ok.textContent = foi ? 'Mensagem enviada. A gente responde em breve.' : 'Não deu para enviar agora. Tente de novo ou chame a gente no Instagram, @boachaoficial.';
  if (foi) f.reset();
}));

// ---------- Catálogo: setas do computador ----------
const folhas = $('.folhas');
$$('.grade button').forEach((b) => b.addEventListener('click', () => { const s = $('.picoles'); s.scrollIntoView({ behavior: 'auto' }); R1.salta(+b.dataset.p); }));
$$('.setas button').forEach((b) => b.addEventListener('click', () => folhas.scrollBy({ left: +b.value * (folhas.firstElementChild.offsetWidth + 20), behavior: calm ? 'auto' : 'smooth' })));

// "Ver todos" abre o catálogo já na linha certa
$$('a[data-folha]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const l = folhas.children[+a.dataset.folha]; $('.catalogo').scrollIntoView({ behavior: 'instant', block: 'start' }); folhas.scrollTo({ left: l.offsetLeft - folhas.firstElementChild.offsetLeft, behavior: 'instant' }); }));
// Linhas que não cabem na tela: a ponta esmaece e uma seta mostra que tem mais
$$('.linhas-n').forEach((f) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'mais-l'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<span>→</span>'; f.after(b);
  const ve = () => { const tem = f.scrollWidth - f.clientWidth - f.scrollLeft > 12; f.classList.toggle('corta', tem); b.hidden = !tem; };
  b.addEventListener('click', () => f.scrollBy({ left: f.clientWidth * 0.6, behavior: calm ? 'auto' : 'smooth' }));
  f.addEventListener('scroll', ve, { passive: true }); addEventListener('resize', ve); if (document.fonts) document.fonts.ready.then(ve); ve();
});
