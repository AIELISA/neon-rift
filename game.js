'use strict';
// =====================================================
//  NEON RIFT — arcade arena shooter 2D (HTML5 Canvas)
// =====================================================

// ---------- Schermo / scala ----------
const AW = 1280, AH = 720;               // dimensione logica dell'arena
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, SCALE = 1, OX = 0, OY = 0;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
  SCALE = Math.min(W / AW, H / AH);
  OX = (W - AW * SCALE) / 2; OY = (H - AH * SCALE) / 2;
}
addEventListener('resize', resize);
resize();
const toWorld = (cx, cy) => ({ x: (cx - OX) / SCALE, y: (cy - OY) / SCALE });

// ---------- Utility ----------
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dist2 = (a, b) => { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; };
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const TAU = Math.PI * 2;

function loadBest() { try { return parseInt(localStorage.getItem('neonrift_best') || '0', 10) || 0; } catch (e) { return 0; } }
function saveBest(v) { try { localStorage.setItem('neonrift_best', String(v)); } catch (e) { /* ignora */ } }

// ---------- Audio (sintetizzato, nessun file esterno) ----------
const audio = {
  ctx: null, master: null, nbuf: null, muted: false,
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.master = this.ctx.createGain(); this.master.gain.value = 0.35;
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate;
        this.nbuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.nbuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(freq, dur, type = 'square', vol = 0.2, slide = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, vol = 0.3, freq = 1500) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.nbuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(60, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur);
  }
};
const sfx = {
  shoot() { audio.tone(900, 0.05, 'square', 0.035, 0.5); },
  hit() { audio.tone(260, 0.04, 'square', 0.05, 0.7); },
  boom(big) { audio.noise(big ? 0.7 : 0.25, big ? 0.6 : 0.25, big ? 1800 : 2600); if (big) audio.tone(90, 0.5, 'sine', 0.4, 0.4); },
  hurt() { audio.tone(160, 0.35, 'sawtooth', 0.25, 0.3); audio.noise(0.3, 0.3, 900); },
  dash() { audio.tone(280, 0.14, 'triangle', 0.15, 3); },
  eshoot() { audio.tone(330, 0.07, 'sawtooth', 0.035, 0.6); },
  power() { [523, 784, 1046].forEach((f, i) => setTimeout(() => audio.tone(f, 0.1, 'square', 0.1), i * 70)); },
  wave() { audio.tone(392, 0.15, 'triangle', 0.2); setTimeout(() => audio.tone(587, 0.25, 'triangle', 0.2), 120); },
  combo() { audio.tone(660, 0.08, 'triangle', 0.12, 1.5); }
};

// ---------- Input ----------
const keys = {};
const mouse = { x: AW / 2, y: AH / 2, down: false, right: false };

addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  audio.unlock();
  if (e.code === 'Enter') {
    if (state === 'menu' || (state === 'over' && G.overT > 0.8)) startGame();
    else if (state === 'paused') state = 'play';
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'play') state = 'paused'; else if (state === 'paused') state = 'play';
  }
  if (e.code === 'KeyM') audio.muted = !audio.muted;
});
addEventListener('keyup', e => { keys[e.code] = false; });
canvas.addEventListener('mousemove', e => { const p = toWorld(e.clientX, e.clientY); mouse.x = p.x; mouse.y = p.y; });
canvas.addEventListener('mousedown', e => {
  audio.unlock();
  if (e.button === 0) mouse.down = true;
  if (e.button === 2) mouse.right = true;
  if (state === 'menu') startGame();
  else if (state === 'over' && G.overT > 0.8) startGame();
  else if (state === 'paused') state = 'play';
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; if (e.button === 2) mouse.right = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  mouse.down = mouse.right = false;
  if (state === 'play') state = 'paused';
});

// ---------- Definizioni nemici ----------
const ETYPES = {
  chaser:   { r: 12, hp: 1,  speed: 125, score: 100,  color: '#ff3b6b' },
  dasher:   { r: 14, hp: 2,  speed: 70,  score: 200,  color: '#ffd23b' },
  shooter:  { r: 15, hp: 3,  speed: 85,  score: 300,  color: '#b45cff' },
  splitter: { r: 22, hp: 6,  speed: 55,  score: 400,  color: '#3bff8a' },
  mini:     { r: 8,  hp: 1,  speed: 175, score: 50,   color: '#3bff8a' },
  boss:     { r: 50, hp: 60, speed: 60,  score: 5000, color: '#ff7a1a' }
};
const PICKUPS = {
  spread: { color: '#3bf0ff', label: 'S', name: 'TRIPLO COLPO' },
  rapid:  { color: '#ffd23b', label: 'R', name: 'FUOCO RAPIDO' },
  heart:  { color: '#ff4fa3', label: '+', name: 'VITA' }
};

// ---------- Stato di gioco ----------
let state = 'menu';            // menu | play | paused | over
let G = null;
let best = loadBest();
let menuT = 0;

function newGame() {
  G = {
    t: 0, score: 0, combo: 1, chain: 0, comboTimer: 0, kills: 0,
    wave: 0, waveTimer: 1.2, waveActive: false, toSpawn: [], spawnTimer: 0,
    player: { x: AW / 2, y: AH / 2, vx: 0, vy: 0, r: 13, hp: 5, maxHp: 5, inv: 0, fireCd: 0,
              dashCd: 0, dashT: 0, dashDx: 0, dashDy: 0, dashHit: new Set(), angle: 0,
              spread: 0, rapid: 0, dead: false },
    bullets: [], ebullets: [], enemies: [], parts: [], rings: [], texts: [], pickups: [], warns: [],
    shake: 0, flash: 0, flashColor: '#ffffff', hitstop: 0, dying: 0, overT: 0, newBest: false, banner: null
  };
}
function startGame() { newGame(); state = 'play'; }
newGame();

// ---------- Ondate ----------
function buildWave(n) {
  const list = [];
  if (n % 5 === 0) {
    list.push('boss');
    for (let i = 0; i < Math.floor(n / 2); i++) list.push('chaser');
    return list;
  }
  let budget = 4 + n * 3;
  while (budget > 0) {
    const r = Math.random();
    let type = 'chaser', cost = 1;
    if (n >= 2 && r < 0.25) { type = 'dasher'; cost = 2; }
    else if (n >= 3 && r < 0.42) { type = 'shooter'; cost = 3; }
    else if (n >= 4 && r < 0.55) { type = 'splitter'; cost = 4; }
    list.push(type); budget -= cost;
  }
  return list;
}
function startWave(n) {
  G.wave = n; G.waveActive = true; G.toSpawn = buildWave(n); G.spawnTimer = 0.6;
  G.banner = { text: n % 5 === 0 ? `ONDATA ${n}  ·  BOSS` : `ONDATA ${n}`, t: 2, max: 2, boss: n % 5 === 0 };
  sfx.wave();
}
function spawnWarn(type) {
  const p = G.player;
  let x, y, tries = 0;
  if (type === 'boss') { x = AW / 2; y = p.y > AH / 2 ? 150 : AH - 150; }
  else {
    do { x = rand(40, AW - 40); y = rand(40, AH - 40); tries++; }
    while (Math.hypot(x - p.x, y - p.y) < 260 && tries < 30);
  }
  const dur = type === 'boss' ? 1.5 : 0.8;
  G.warns.push({ x, y, type, t: dur, max: dur });
}
function updateWaves(dt) {
  if (!G.waveActive) {
    G.waveTimer -= dt;
    if (G.waveTimer <= 0) startWave(G.wave + 1);
    return;
  }
  if (G.toSpawn.length > 0) {
    G.spawnTimer -= dt;
    if (G.spawnTimer <= 0) {
      const group = Math.min(G.toSpawn.length, 1 + Math.floor(G.wave / 3));
      for (let i = 0; i < group; i++) spawnWarn(G.toSpawn.shift());
      G.spawnTimer = Math.max(0.35, 1.1 - G.wave * 0.05);
    }
  } else if (G.enemies.length === 0 && G.warns.length === 0 && !G.player.dead) {
    G.waveActive = false; G.waveTimer = 2.2;
    const bonus = G.wave * 250;
    G.score += bonus;
    addText(AW / 2, AH / 2 + 50, `ONDATA SUPERATA  +${bonus}`, '#3bf0ff', 24);
  }
}

// ---------- Creazione entità ----------
function spawnEnemy(type, x, y) {
  const d = ETYPES[type], n = Math.max(1, G.wave);
  const hpMul = 1 + Math.floor((n - 1) / 5) * 0.5;
  const e = {
    type, x, y, vx: 0, vy: 0, r: d.r, hp: Math.ceil(d.hp * hpMul), color: d.color,
    speed: d.speed * (1 + Math.min(n, 20) * 0.02), score: d.score,
    flash: 0, rot: rand(0, TAU), t: rand(0, 2), state: 0, st: rand(0.8, 1.6), fire: rand(1, 2.5), aim: 0,
    tx: 0, ty: 0, pattern: 0, volley: 0, volleyT: 0
  };
  if (type === 'boss') { e.hp = 60 + n * 14; e.fire = 2; }
  e.maxHp = e.hp;
  G.enemies.push(e);
  burst(x, y, d.color, 12, 180);
  return e;
}
function fireE(x, y, a, sp) { G.ebullets.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 6, life: 6 }); }
function spawnPickup(x, y, kind) { G.pickups.push({ x, y, kind, life: 9, t: 0 }); }
function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), s = rand(0.2, 1) * speed, life = rand(0.3, 0.7);
    G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: rand(2, 4), color });
  }
  if (G.parts.length > 1500) G.parts.splice(0, G.parts.length - 1500);
}
function addText(x, y, str, color, size = 16) { G.texts.push({ x, y, str, color, size, life: 1, max: 1 }); }

// ---------- Update ----------
function update(dt) {
  if (state === 'menu') { menuT += dt; return; }
  if (state === 'paused') return;
  if (state === 'over') { G.overT += dt; updateParticles(dt); return; }

  if (G.hitstop > 0) { G.hitstop -= dt; return; }
  let sdt = dt;
  if (G.dying > 0) {
    G.dying -= dt; sdt = dt * 0.3;
    if (G.dying <= 0) endGame();
  }
  G.t += sdt;
  updatePlayer(sdt);
  updateWaves(sdt);
  updateEnemies(sdt);
  updateBullets(sdt);
  updatePickups(sdt);
  updateParticles(sdt);
  collisions();

  if (G.chain > 0) { G.comboTimer -= sdt; if (G.comboTimer <= 0) { G.chain = 0; G.combo = 1; } }
  G.shake = Math.max(0, G.shake - sdt * 40);
  G.flash = Math.max(0, G.flash - sdt * 2.5);
  if (G.banner) { G.banner.t -= sdt; if (G.banner.t <= 0) G.banner = null; }
}

function updatePlayer(dt) {
  const p = G.player;
  if (p.dead) return;
  let ix = 0, iy = 0;
  if (keys.KeyA || keys.ArrowLeft) ix -= 1;
  if (keys.KeyD || keys.ArrowRight) ix += 1;
  if (keys.KeyW || keys.ArrowUp) iy -= 1;
  if (keys.KeyS || keys.ArrowDown) iy += 1;
  const il = Math.hypot(ix, iy);
  if (il > 0) { ix /= il; iy /= il; }
  p.angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
  p.inv = Math.max(0, p.inv - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.fireCd -= dt;
  p.spread = Math.max(0, p.spread - dt);
  p.rapid = Math.max(0, p.rapid - dt);

  // Scatto
  const wantDash = keys.Space || keys.ShiftLeft || keys.ShiftRight || mouse.right;
  if (wantDash && p.dashCd <= 0 && p.dashT <= 0) {
    let dx = ix, dy = iy;
    if (il === 0) { dx = Math.cos(p.angle); dy = Math.sin(p.angle); }
    p.dashDx = dx; p.dashDy = dy; p.dashT = 0.16; p.dashCd = 0.85; p.dashHit = new Set();
    sfx.dash(); burst(p.x, p.y, '#3bf0ff', 10, 200);
  }
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.vx = p.dashDx * 1000; p.vy = p.dashDy * 1000;
    G.parts.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.22, max: 0.22, size: p.r, color: '#3bf0ff', ghost: true, angle: p.angle });
    if (p.dashT <= 0) p.inv = Math.max(p.inv, 0.2);
  } else {
    const sp = 290, k = Math.min(1, dt * 14);
    p.vx += (ix * sp - p.vx) * k; p.vy += (iy * sp - p.vy) * k;
  }
  p.x = clamp(p.x + p.vx * dt, p.r, AW - p.r);
  p.y = clamp(p.y + p.vy * dt, p.r, AH - p.r);

  // Fuoco
  if (mouse.down && p.fireCd <= 0) {
    p.fireCd = p.rapid > 0 ? 0.055 : 0.11;
    const angs = p.spread > 0 ? [-0.18, 0, 0.18] : [0];
    for (const a of angs) {
      const ang = p.angle + a + rand(-0.03, 0.03);
      G.bullets.push({ x: p.x + Math.cos(ang) * 16, y: p.y + Math.sin(ang) * 16, vx: Math.cos(ang) * 850, vy: Math.sin(ang) * 850, life: 0.9, r: 4 });
    }
    sfx.shoot();
    G.parts.push({ x: p.x + Math.cos(p.angle) * 18, y: p.y + Math.sin(p.angle) * 18, vx: 0, vy: 0, life: 0.05, max: 0.05, size: 7, color: '#ffffff' });
  }
}

function updateEnemies(dt) {
  for (let i = G.warns.length - 1; i >= 0; i--) {
    const w = G.warns[i]; w.t -= dt;
    if (w.t <= 0) { spawnEnemy(w.type, w.x, w.y); G.warns.splice(i, 1); }
  }
  const p = G.player;
  for (const e of G.enemies) {
    e.t += dt; e.flash = Math.max(0, e.flash - dt);
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    let tx = 0, ty = 0, steer = 4;
    switch (e.type) {
      case 'chaser': case 'mini': case 'splitter':
        tx = ux * e.speed; ty = uy * e.speed; e.rot += dt * 3;
        break;
      case 'dasher':
        e.st -= dt;
        if (e.state === 0) {                       // si avvicina
          tx = ux * e.speed; ty = uy * e.speed; e.rot += dt * 2;
          if (e.st <= 0) { e.state = 1; e.st = 0.55; }
        } else if (e.state === 1) {                // prende la mira (telegrafato)
          steer = 10; e.aim = Math.atan2(dy, dx); e.rot += dt * 20;
          if (e.st <= 0) { e.state = 2; e.st = 0.5; e.vx = Math.cos(e.aim) * 620; e.vy = Math.sin(e.aim) * 620; }
        } else {                                   // carica
          steer = 0; e.rot += dt * 25;
          if (Math.random() < 0.6) G.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.25, max: 0.25, size: 3, color: e.color });
          if (e.st <= 0) { e.state = 0; e.st = rand(1, 1.8); }
        }
        break;
      case 'shooter': {
        const side = (e.t % 6 < 3) ? 1 : -1;
        const fwd = d > 340 ? 1 : d < 240 ? -1 : 0;
        tx = (ux * fwd - uy * side * 0.6) * e.speed;
        ty = (uy * fwd + ux * side * 0.6) * e.speed;
        e.rot = Math.atan2(dy, dx);
        e.fire -= dt;
        if (e.fire <= 0 && !p.dead) {
          e.fire = rand(1.8, 2.6);
          const a = Math.atan2(dy, dx);
          const shots = G.wave >= 8 ? [-0.2, 0, 0.2] : [0];
          for (const s of shots) fireE(e.x, e.y, a + s, 240);
          sfx.eshoot();
        }
        break;
      }
      case 'boss':
        updateBoss(e, dt, ux, uy);
        tx = e.tx; ty = e.ty; steer = 2;
        break;
    }
    if (steer > 0) { const k = Math.min(1, dt * steer); e.vx += (tx - e.vx) * k; e.vy += (ty - e.vy) * k; }
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.x < e.r) { e.x = e.r; e.vx = Math.abs(e.vx); }
    if (e.x > AW - e.r) { e.x = AW - e.r; e.vx = -Math.abs(e.vx); }
    if (e.y < e.r) { e.y = e.r; e.vy = Math.abs(e.vy); }
    if (e.y > AH - e.r) { e.y = AH - e.r; e.vy = -Math.abs(e.vy); }
  }
  // Separazione: i nemici non si sovrappongono
  const es = G.enemies;
  for (let i = 0; i < es.length; i++) {
    for (let j = i + 1; j < es.length; j++) {
      const a = es[i], b = es[j];
      const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 0.01) {
        const wa = a.type === 'boss' ? 0 : 1, wb = b.type === 'boss' ? 0 : 1;
        if (wa + wb === 0) continue;
        const d = Math.sqrt(d2), o = rr - d, nx = dx / d, ny = dy / d, tot = wa + wb;
        a.x -= nx * o * wa / tot; a.y -= ny * o * wa / tot;
        b.x += nx * o * wb / tot; b.y += ny * o * wb / tot;
      }
    }
  }
}

function updateBoss(e, dt, ux, uy) {
  const cx = AW / 2 + Math.cos(e.t * 0.4) * 320, cy = AH / 2 + Math.sin(e.t * 0.6) * 170;
  const ddx = cx - e.x, ddy = cy - e.y, dd = Math.hypot(ddx, ddy) || 1;
  const m = e.speed * Math.min(1, dd / 50);
  e.tx = ddx / dd * m; e.ty = ddy / dd * m;
  e.rot += dt * 0.8;
  if (G.player.dead) return;
  const enraged = e.hp < e.maxHp * 0.5;
  e.fire -= dt;
  if (e.fire <= 0) {
    const pat = e.pattern % 3;
    if (pat === 0) {                               // anello di proiettili
      const n = enraged ? 24 : 16;
      for (let i = 0; i < n; i++) fireE(e.x, e.y, e.t + i / n * TAU, 200);
      e.fire = enraged ? 1.4 : 2;
    } else if (pat === 1) {                        // raffica mirata
      e.volley = enraged ? 7 : 5; e.volleyT = 0;
      e.fire = enraged ? 1.6 : 2.2;
    } else {                                       // evoca scagnozzi
      for (let i = 0; i < (enraged ? 4 : 3); i++) {
        const a = rand(0, TAU);
        G.warns.push({ x: clamp(e.x + Math.cos(a) * 130, 40, AW - 40), y: clamp(e.y + Math.sin(a) * 130, 40, AH - 40), type: 'chaser', t: 0.6, max: 0.6 });
      }
      e.fire = enraged ? 1.6 : 2.4;
    }
    e.pattern++;
    sfx.eshoot();
  }
  if (e.volley > 0) {
    e.volleyT -= dt;
    if (e.volleyT <= 0) {
      e.volleyT = 0.12; e.volley--;
      const a = Math.atan2(uy, ux);
      for (const s of [-0.25, 0, 0.25]) fireE(e.x, e.y, a + s, 320);
      sfx.eshoot();
    }
  }
}

function updateBullets(dt) {
  for (const list of [G.bullets, G.ebullets]) {
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > AW + 20 || b.y < -20 || b.y > AH + 20) list.splice(i, 1);
    }
  }
}

function updatePickups(dt) {
  const p = G.player;
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const k = G.pickups[i];
    k.life -= dt; k.t += dt;
    if (k.life <= 0) { G.pickups.splice(i, 1); continue; }
    if (p.dead) continue;
    const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy) || 1;
    if (d < 120) { k.x += dx / d * 420 * dt; k.y += dy / d * 420 * dt; }
    if (d < p.r + 14) {
      G.pickups.splice(i, 1);
      const def = PICKUPS[k.kind];
      if (k.kind === 'spread') p.spread = 10;
      else if (k.kind === 'rapid') p.rapid = 10;
      else if (k.kind === 'heart') {
        if (p.hp < p.maxHp) p.hp++; else { G.score += 1000; }
      }
      sfx.power();
      addText(p.x, p.y - 28, p.hp >= p.maxHp && k.kind === 'heart' ? '+1000' : def.name, def.color, 18);
      burst(k.x, k.y, def.color, 16, 200);
    }
  }
}

function updateParticles(dt) {
  const damp = Math.max(0, 1 - dt * 3);
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const q = G.parts[i];
    q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= damp; q.vy *= damp; q.life -= dt;
    if (q.life <= 0) G.parts.splice(i, 1);
  }
  for (let i = G.rings.length - 1; i >= 0; i--) {
    const r = G.rings[i]; r.life -= dt;
    if (r.life <= 0) G.rings.splice(i, 1);
  }
  for (let i = G.texts.length - 1; i >= 0; i--) {
    const t = G.texts[i]; t.y -= 35 * dt; t.life -= dt;
    if (t.life <= 0) G.texts.splice(i, 1);
  }
}

// ---------- Collisioni, danni, uccisioni ----------
function collisions() {
  const p = G.player;
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];
    for (const e of G.enemies) {
      if (e.hp <= 0) continue;
      const rr = e.r + b.r;
      if (dist2(b, e) < rr * rr) { damage(e, 1, b.vx, b.vy); G.bullets.splice(i, 1); break; }
    }
  }
  if (p.dashT > 0) {
    for (const e of G.enemies) {
      if (e.hp > 0 && !p.dashHit.has(e) && dist2(p, e) < (p.r + e.r) ** 2) {
        p.dashHit.add(e); damage(e, 3, p.dashDx * 600, p.dashDy * 600);
      }
    }
  }
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    if (G.enemies[i].hp <= 0) { const e = G.enemies[i]; G.enemies.splice(i, 1); onKill(e); }
  }
  if (p.dead) return;
  const vulnerable = () => p.inv <= 0 && p.dashT <= 0 && !p.dead;
  for (const e of G.enemies) {
    if (vulnerable() && dist2(p, e) < (p.r * 0.8 + e.r) ** 2) { hurt(); break; }
  }
  for (let i = G.ebullets.length - 1; i >= 0; i--) {
    const b = G.ebullets[i];
    if (vulnerable() && dist2(p, b) < (p.r * 0.7 + b.r) ** 2) { G.ebullets.splice(i, 1); hurt(); }
  }
}

function damage(e, dmg, kx, ky) {
  e.hp -= dmg; e.flash = 0.08;
  if (e.type !== 'boss') { e.vx += kx * 0.15; e.vy += ky * 0.15; }
  sfx.hit();
  burst(e.x, e.y, e.color, 3, 160);
}

function onKill(e) {
  G.chain++; G.comboTimer = 2.5;
  const newCombo = Math.min(8, 1 + Math.floor(G.chain / 5));
  if (newCombo > G.combo) { sfx.combo(); addText(G.player.x, G.player.y - 34, `COMBO x${newCombo}`, '#ffd23b', 22); }
  G.combo = newCombo;
  const pts = e.score * G.combo;
  G.score += pts; G.kills++;
  addText(e.x, e.y - e.r, `+${pts}`, G.combo > 1 ? '#ffd23b' : '#ffffff', e.type === 'boss' ? 34 : 15);
  const big = e.type === 'boss' || e.type === 'splitter';
  burst(e.x, e.y, e.color, e.type === 'boss' ? 120 : big ? 30 : 18, e.type === 'boss' ? 550 : 300);
  burst(e.x, e.y, '#ffffff', 6, 150);
  G.rings.push({ x: e.x, y: e.y, r0: e.r, r1: e.r * (e.type === 'boss' ? 7 : 3), life: 0.35, max: 0.35, color: e.color });
  G.shake = Math.max(G.shake, e.type === 'boss' ? 30 : big ? 10 : 5);
  sfx.boom(big);
  if (e.type === 'boss') {
    G.hitstop = 0.15; G.flash = 0.6; G.flashColor = '#ffffff';
    G.ebullets.length = 0;
    spawnPickup(e.x - 30, e.y, 'heart');
    spawnPickup(e.x + 30, e.y, pick(['spread', 'rapid']));
  } else if (e.type === 'splitter') {
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU;
      const m = spawnEnemy('mini', e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14);
      m.vx = Math.cos(a) * 250; m.vy = Math.sin(a) * 250;
    }
  }
  if (e.type !== 'mini' && e.type !== 'boss' && Math.random() < 0.07) {
    spawnPickup(e.x, e.y, pick(['spread', 'rapid', 'spread', 'rapid', 'heart']));
  }
}

function hurt() {
  const p = G.player;
  p.hp--; p.inv = 1.6;
  G.chain = 0; G.combo = 1; G.comboTimer = 0;
  G.shake = 18; G.flash = 0.5; G.flashColor = '#ff2050'; G.hitstop = 0.06;
  sfx.hurt();
  burst(p.x, p.y, '#3bf0ff', 25, 350);
  G.ebullets = G.ebullets.filter(b => Math.hypot(b.x - p.x, b.y - p.y) > 200);
  for (const e of G.enemies) {
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d < 220 && e.type !== 'boss') { e.vx += dx / d * 500; e.vy += dy / d * 500; }
  }
  if (p.hp <= 0) {
    p.dead = true; G.dying = 1.4;
    burst(p.x, p.y, '#3bf0ff', 90, 500); burst(p.x, p.y, '#ffffff', 40, 300);
    G.shake = 35; sfx.boom(true);
  }
}

function endGame() {
  state = 'over'; G.overT = 0;
  G.newBest = G.score > best;
  if (G.newBest) { best = G.score; saveBest(best); }
}

// ---------- Rendering ----------
function setView(shake) {
  let sx = 0, sy = 0;
  if (shake > 0) { sx = rand(-1, 1) * shake; sy = rand(-1, 1) * shake; }
  ctx.setTransform(DPR * SCALE, 0, 0, DPR * SCALE, DPR * (OX + sx * SCALE), DPR * (OY + sy * SCALE));
}
function poly(x, y, r, n, rot) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + i / n * TAU, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
function glow(color, blur) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
function noGlow() { ctx.shadowBlur = 0; }
function text(str, x, y, size, color, align = 'center', blur = 0, weight = 800) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  if (blur) glow(color, blur);
  ctx.fillText(str, x, y);
  noGlow();
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#05030c'; ctx.fillRect(0, 0, W, H);

  setView(state === 'play' ? G.shake : 0);
  ctx.save();
  ctx.beginPath(); ctx.rect(-40, -40, AW + 80, AH + 80); ctx.clip();
  drawArena();
  if (state !== 'menu') drawWorld();
  ctx.restore();

  setView(0);
  if (state === 'menu') drawMenu();
  else {
    drawHUD();
    if (G.flash > 0) { ctx.globalAlpha = G.flash * 0.35; ctx.fillStyle = G.flashColor; ctx.fillRect(0, 0, AW, AH); ctx.globalAlpha = 1; }
    if (state === 'paused') drawPause();
    if (state === 'over') drawOver();
  }
  drawCrosshair();
}

function drawArena() {
  ctx.fillStyle = '#0a0718'; ctx.fillRect(0, 0, AW, AH);
  const t = state === 'menu' ? menuT : G.t;
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(130, 90, 255, 0.09)';
  ctx.beginPath();
  const off = (t * 12) % 40;
  for (let x = off; x <= AW; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, AH); }
  for (let y = off; y <= AH; y += 40) { ctx.moveTo(0, y); ctx.lineTo(AW, y); }
  ctx.stroke();
  glow('#7a4dff', 18); ctx.strokeStyle = '#7a4dff'; ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, AW - 3, AH - 3); noGlow();
}

function drawWorld() {
  const p = G.player;
  // Avvisi di spawn
  for (const w of G.warns) {
    const k = 1 - w.t / w.max, col = ETYPES[w.type].color, r = ETYPES[w.type].r;
    ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(k * 18));
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(w.x, w.y, r + (1 - k) * 30, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w.x - 6, w.y - 6); ctx.lineTo(w.x + 6, w.y + 6); ctx.moveTo(w.x + 6, w.y - 6); ctx.lineTo(w.x - 6, w.y + 6); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Power-up
  for (const k of G.pickups) {
    if (k.life < 2 && Math.floor(k.t * 10) % 2) continue;
    const def = PICKUPS[k.kind], bob = Math.sin(k.t * 5) * 3;
    glow(def.color, 16); ctx.strokeStyle = def.color; ctx.lineWidth = 2.5;
    ctx.fillStyle = 'rgba(10,7,24,0.8)';
    poly(k.x, k.y + bob, 13, 4, k.t * 2); ctx.fill(); ctx.stroke(); noGlow();
    text(def.label, k.x, k.y + bob + 1, 14, def.color, 'center', 0, 900);
  }
  // Proiettili nemici
  for (const b of G.ebullets) {
    glow('#ff4f6a', 12); ctx.fillStyle = '#ff4f6a';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); noGlow();
    ctx.fillStyle = '#ffe0e6'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.45, 0, TAU); ctx.fill();
  }
  // Nemici
  for (const e of G.enemies) drawEnemy(e);
  // Proiettili giocatore
  ctx.lineCap = 'round';
  glow('#3bf0ff', 10); ctx.strokeStyle = '#c8fbff'; ctx.lineWidth = 4;
  ctx.beginPath();
  for (const b of G.bullets) { ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.018, b.y - b.vy * 0.018); }
  ctx.stroke(); noGlow();
  // Particelle
  ctx.globalCompositeOperation = 'lighter';
  for (const q of G.parts) {
    const a = q.life / q.max;
    ctx.globalAlpha = a;
    if (q.ghost) { ctx.strokeStyle = q.color; ctx.lineWidth = 2; shipPath(q.x, q.y, q.size, q.angle); ctx.stroke(); }
    else { ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); }
  }
  for (const r of G.rings) {
    const k = 1 - r.life / r.max;
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * k, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // Giocatore
  if (!p.dead) {
    const blink = p.inv > 0.25 && Math.floor(G.t * 14) % 2;
    if (!blink) {
      glow('#3bf0ff', 20); ctx.strokeStyle = '#3bf0ff'; ctx.fillStyle = 'rgba(59,240,255,0.18)'; ctx.lineWidth = 2.5;
      shipPath(p.x, p.y, p.r, p.angle); ctx.fill(); ctx.stroke(); noGlow();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, TAU); ctx.fill();
    }
    if (p.dashCd > 0) {
      ctx.strokeStyle = 'rgba(59,240,255,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 9, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - p.dashCd / 0.85)); ctx.stroke();
    }
  }
  // Testi fluttuanti
  for (const t of G.texts) {
    ctx.globalAlpha = Math.min(1, t.life / t.max * 2);
    text(t.str, t.x, t.y, t.size, t.color, 'center', 8);
  }
  ctx.globalAlpha = 1;
}

function shipPath(x, y, r, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const pts = [[r + 7, 0], [-r, -r * 0.85], [-r * 0.35, 0], [-r, r * 0.85]];
  ctx.beginPath();
  pts.forEach(([px, py], i) => {
    const X = x + px * c - py * s, Y = y + px * s + py * c;
    if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
  });
  ctx.closePath();
}

function drawEnemy(e) {
  const col = e.flash > 0 ? '#ffffff' : e.color;
  ctx.lineWidth = e.type === 'boss' ? 4 : 2.5;
  ctx.strokeStyle = col; ctx.fillStyle = e.flash > 0 ? 'rgba(255,255,255,0.6)' : 'rgba(10,7,24,0.75)';
  glow(e.color, e.type === 'boss' ? 30 : 14);
  switch (e.type) {
    case 'chaser': case 'mini':
      poly(e.x, e.y, e.r, 3, Math.atan2(e.vy, e.vx)); ctx.fill(); ctx.stroke(); break;
    case 'dasher':
      if (e.state === 1) {
        noGlow(); ctx.save(); ctx.setLineDash([8, 8]); ctx.globalAlpha = 0.6; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.aim) * 320, e.y + Math.sin(e.aim) * 320); ctx.stroke();
        ctx.restore(); glow(e.color, 14);
      }
      poly(e.x, e.y, e.r, 4, e.rot); ctx.fill(); ctx.stroke(); break;
    case 'shooter':
      poly(e.x, e.y, e.r, 4, e.rot + Math.PI / 4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(e.x + Math.cos(e.rot) * 6, e.y + Math.sin(e.rot) * 6, 4, 0, TAU); ctx.fillStyle = col; ctx.fill(); break;
    case 'splitter':
      poly(e.x, e.y, e.r, 6, e.rot); ctx.fill(); ctx.stroke();
      poly(e.x, e.y, e.r * 0.5, 6, -e.rot); ctx.stroke(); break;
    case 'boss': {
      poly(e.x, e.y, e.r, 8, e.rot); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -e.rot * 2 + i / 10 * TAU, rr = i % 2 ? e.r * 0.3 : e.r * 0.65;
        const X = e.x + Math.cos(a) * rr, Y = e.y + Math.sin(a) * rr;
        if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      }
      ctx.closePath(); ctx.stroke();
      const enraged = e.hp < e.maxHp * 0.5;
      ctx.fillStyle = enraged ? '#ff2050' : col;
      ctx.beginPath(); ctx.arc(e.x, e.y, 8 + Math.sin(e.t * (enraged ? 14 : 6)) * 3, 0, TAU); ctx.fill();
      break;
    }
  }
  noGlow();
}

function drawHUD() {
  const p = G.player;
  text('PUNTEGGIO', 24, 26, 12, 'rgba(200,190,255,0.6)', 'left', 0, 700);
  text(G.score.toLocaleString('it-IT'), 24, 52, 30, '#ffffff', 'left', 10);
  text(`RECORD ${Math.max(best, G.score).toLocaleString('it-IT')}`, 24, 80, 12, 'rgba(200,190,255,0.6)', 'left', 0, 700);
  if (G.combo > 1) {
    text(`x${G.combo}`, 24, 112, 26, '#ffd23b', 'left', 12);
    ctx.fillStyle = 'rgba(255,210,59,0.25)'; ctx.fillRect(70, 108, 90, 6);
    ctx.fillStyle = '#ffd23b'; ctx.fillRect(70, 108, 90 * Math.max(0, G.comboTimer / 2.5), 6);
  }
  if (G.wave > 0) text(`ONDATA ${G.wave}`, AW / 2, 28, 16, 'rgba(200,190,255,0.8)', 'center', 0, 800);
  // Vite
  for (let i = 0; i < p.maxHp; i++) {
    const x = AW - 30 - i * 30, y = 32, full = i < p.hp;
    ctx.lineWidth = 2; ctx.strokeStyle = '#ff4fa3'; ctx.fillStyle = full ? '#ff4fa3' : 'transparent';
    if (full) glow('#ff4fa3', 10);
    poly(x, y, 10, 4, 0); if (full) ctx.fill(); ctx.stroke(); noGlow();
  }
  // Timer power-up
  let by = AH - 30;
  for (const [key, val] of [['spread', p.spread], ['rapid', p.rapid]]) {
    if (val <= 0) continue;
    const def = PICKUPS[key];
    text(def.name, 24, by - 12, 12, def.color, 'left', 0, 800);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(24, by, 140, 5);
    ctx.fillStyle = def.color; ctx.fillRect(24, by, 140 * val / 10, 5);
    by -= 36;
  }
  // Barra boss
  const boss = G.enemies.find(e => e.type === 'boss');
  if (boss) {
    const w = 460, x = AW / 2 - w / 2, y = 50;
    ctx.fillStyle = 'rgba(255,122,26,0.15)'; ctx.fillRect(x, y, w, 10);
    glow('#ff7a1a', 12); ctx.fillStyle = '#ff7a1a'; ctx.fillRect(x, y, w * boss.hp / boss.maxHp, 10); noGlow();
    text('GUARDIANO DEL RIFT', AW / 2, y + 24, 11, '#ffb27a', 'center', 0, 800);
  }
  // Banner ondata
  if (G.banner) {
    const b = G.banner, k = b.t / b.max;
    ctx.globalAlpha = Math.min(1, k * 3, (1 - k) * 6 + 0.001);
    text(b.text, AW / 2, AH / 2 - 40, 56, b.boss ? '#ff7a1a' : '#3bf0ff', 'center', 25, 900);
    ctx.globalAlpha = 1;
  }
  if (audio.muted) text('AUDIO OFF (M)', AW - 24, AH - 20, 11, 'rgba(200,190,255,0.5)', 'right', 0, 700);
  // Vignetta a 1 vita
  if (p.hp === 1 && !p.dead) {
    const a = 0.25 + 0.15 * Math.sin(G.t * 6);
    const g = ctx.createRadialGradient(AW / 2, AH / 2, AH * 0.35, AW / 2, AH / 2, AW * 0.7);
    g.addColorStop(0, 'rgba(255,0,60,0)'); g.addColorStop(1, `rgba(255,0,60,${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, AW, AH);
  }
}

function overlay(a) { ctx.fillStyle = `rgba(5,3,12,${a})`; ctx.fillRect(0, 0, AW, AH); }

function drawMenu() {
  // forme decorative
  for (let i = 0; i < 14; i++) {
    const a = menuT * 0.15 + i * 0.9, col = ['#ff3b6b', '#ffd23b', '#b45cff', '#3bff8a'][i % 4];
    const x = AW / 2 + Math.cos(a) * (300 + (i % 3) * 120), y = AH / 2 + Math.sin(a * 1.3) * (200 + (i % 2) * 60);
    ctx.globalAlpha = 0.35; ctx.strokeStyle = col; ctx.lineWidth = 2;
    poly(x, y, 12 + (i % 3) * 5, 3 + (i % 4), menuT + i); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const pulse = 25 + Math.sin(menuT * 3) * 10;
  text('NEON RIFT', AW / 2, 190, 110, '#3bf0ff', 'center', pulse, 900);
  text('ARENA  ·  ARCADE  ·  SHOOTER', AW / 2, 268, 18, '#b45cff', 'center', 8, 700);

  const lines = [
    ['WASD / FRECCE', 'muoviti'],
    ['MOUSE', 'mira  ·  tieni premuto per sparare'],
    ['SPAZIO / TASTO DESTRO', 'scatto: invulnerabile e danneggia'],
    ['P / ESC', 'pausa      M  audio']
  ];
  lines.forEach(([k, v], i) => {
    text(k, AW / 2 - 16, 340 + i * 34, 16, '#ffd23b', 'right', 0, 800);
    text(v, AW / 2 + 16, 340 + i * 34, 16, 'rgba(230,225,255,0.85)', 'left', 0, 600);
  });
  if (Math.floor(menuT * 2) % 2 === 0) text('CLICCA O PREMI INVIO PER GIOCARE', AW / 2, 530, 22, '#ffffff', 'center', 14, 900);
  if (best > 0) text(`RECORD  ${best.toLocaleString('it-IT')}`, AW / 2, 580, 16, '#ff4fa3', 'center', 8, 800);
  text('Uccidi in fretta per alzare la COMBO. Ogni 5 ondate arriva un boss.', AW / 2, AH - 40, 14, 'rgba(200,190,255,0.5)', 'center', 0, 600);
}

function drawPause() {
  overlay(0.65);
  text('PAUSA', AW / 2, AH / 2 - 20, 72, '#3bf0ff', 'center', 20, 900);
  text('P / ESC / CLIC per continuare', AW / 2, AH / 2 + 40, 18, '#ffffff', 'center', 0, 700);
}

function drawOver() {
  overlay(Math.min(0.75, G.overT));
  if (G.overT < 0.3) return;
  text('GAME OVER', AW / 2, 210, 88, '#ff3b6b', 'center', 25, 900);
  text(G.score.toLocaleString('it-IT'), AW / 2, 310, 54, '#ffffff', 'center', 12, 900);
  text(`ONDATA ${G.wave}   ·   ${G.kills} NEMICI ABBATTUTI`, AW / 2, 365, 18, 'rgba(230,225,255,0.85)', 'center', 0, 700);
  if (G.newBest) text('NUOVO RECORD!', AW / 2, 415, 26, '#ffd23b', 'center', 16, 900);
  else text(`RECORD  ${best.toLocaleString('it-IT')}`, AW / 2, 415, 18, '#ff4fa3', 'center', 0, 800);
  if (G.overT > 0.8 && Math.floor(G.overT * 2) % 2 === 0) text('CLICCA O PREMI INVIO PER RIPROVARE', AW / 2, 500, 20, '#ffffff', 'center', 12, 900);
}

function drawCrosshair() {
  const x = mouse.x, y = mouse.y;
  glow('#ffffff', 8); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU);
  ctx.moveTo(x - 15, y); ctx.lineTo(x - 5, y); ctx.moveTo(x + 5, y); ctx.lineTo(x + 15, y);
  ctx.moveTo(x, y - 15); ctx.lineTo(x, y - 5); ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 15);
  ctx.stroke(); noGlow();
}

// ---------- Loop principale ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Hook di debug (console del browser)
window.__neon = { get G() { return G; }, get state() { return state; }, startGame };
