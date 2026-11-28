// Turkey Dash: Barnyard Breakout — a side-scrolling escape runner.
// A turkey dashes right across the farmyard: jump fences and crates, duck under hanging signs,
// grab corn for points, and stay ahead of the farmer's net. Three feathers (lives); speed rises
// with distance. Title screen, pause, game over and restart. Plain canvas 2D, no assets, no network.
// Screenshot scenes: ?shot=start|play|end&seed=N renders one deterministic frame.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const GROUND = H - 92;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 1) >>> 0;

// Seeded RNG (mulberry32) so screenshot scenes and spawns are reproducible.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GRAVITY = 0.62;
const JUMP_V = -13.4;

let state;
function reset(seed) {
  state = {
    mode: 'title', // title | run | over
    paused: false,
    rng: mulberry32(seed),
    t: 0,
    distance: 0,
    corn: 0,
    feathers: 3,
    speed: 5.2,
    turkey: { x: 150, y: GROUND, vy: 0, duck: false, runPhase: 0, hurt: 0 },
    obstacles: [], // {kind:'fence'|'crate'|'sign'|'net', x, w, h, hit}
    pickups: [],   // {x, y, taken}
    nextSpawn: 420,
    clouds: [],
    hills: [],
  };
  for (let i = 0; i < 7; i++) state.clouds.push({ x: state.rng() * W, y: 30 + state.rng() * 110, s: 0.6 + state.rng() * 0.9 });
  for (let i = 0; i < 5; i++) state.hills.push({ x: i * 260 + state.rng() * 80, w: 240 + state.rng() * 160, h: 40 + state.rng() * 46 });
}
reset(SEED);

function spawn() {
  const r = state.rng();
  const x = W + 60;
  if (r < 0.34) state.obstacles.push({ kind: 'fence', x, w: 54, h: 58, hit: false });
  else if (r < 0.58) state.obstacles.push({ kind: 'crate', x, w: 46, h: 46, hit: false });
  else if (r < 0.8) state.obstacles.push({ kind: 'sign', x, w: 66, h: 44, hit: false });
  else state.obstacles.push({ kind: 'net', x, w: 58, h: 52, hit: false });
  // A short corn arc, sometimes over the obstacle.
  const baseY = state.rng() < 0.5 ? GROUND - 96 : GROUND - 44;
  const n = 3 + Math.floor(state.rng() * 3);
  for (let i = 0; i < n; i++) state.pickups.push({ x: x + 90 + i * 34, y: baseY - Math.sin((i / Math.max(1, n - 1)) * Math.PI) * 26, taken: false });
  state.nextSpawn = 300 + state.rng() * 260 - Math.min(120, state.distance / 90);
}

function jump() {
  const tk = state.turkey;
  if (state.mode === 'title') { state.mode = 'run'; return; }
  if (state.mode === 'over') { reset(SEED); state.mode = 'run'; return; }
  if (tk.y >= GROUND - 0.5) { tk.vy = JUMP_V; tk.duck = false; }
}

function step() {
  const tk = state.turkey;
  if (state.mode !== 'run' || state.paused) return;
  state.t++;
  state.distance += state.speed;
  state.speed = 5.2 + Math.min(4.6, state.distance / 2600);
  // Turkey physics.
  tk.vy += GRAVITY;
  tk.y += tk.vy;
  if (tk.y > GROUND) { tk.y = GROUND; tk.vy = 0; }
  if (tk.y >= GROUND - 0.5) tk.runPhase += state.speed * 0.045;
  if (tk.hurt > 0) tk.hurt--;
  // Spawns.
  state.nextSpawn -= state.speed;
  if (state.nextSpawn <= 0) spawn();
  // Move world.
  for (const o of state.obstacles) o.x -= state.speed;
  for (const p of state.pickups) p.x -= state.speed;
  for (const c of state.clouds) { c.x -= state.speed * 0.12 * c.s; if (c.x < -160) { c.x = W + 40; c.y = 30 + state.rng() * 110; } }
  for (const h of state.hills) { h.x -= state.speed * 0.3; if (h.x + h.w < 0) h.x = W + state.rng() * 60; }
  state.obstacles = state.obstacles.filter((o) => o.x + o.w > -40);
  state.pickups = state.pickups.filter((p) => p.x > -40 && !p.taken);
  // Collisions. Turkey box shrinks when ducking.
  const tw = tk.duck ? 56 : 44;
  const th = tk.duck ? 34 : 52;
  const tx = tk.x - tw / 2;
  const ty = tk.y - th;
  for (const o of state.obstacles) {
    if (o.hit) continue;
    const oy = o.kind === 'sign' ? GROUND - 118 : GROUND - o.h;
    const oh = o.kind === 'sign' ? 52 : o.h;
    if (tx < o.x + o.w - 6 && tx + tw > o.x + 6 && ty < oy + oh - 4 && ty + th > oy + 4) {
      o.hit = true;
      if (tk.hurt === 0) {
        state.feathers--;
        tk.hurt = 70;
        if (state.feathers <= 0) state.mode = 'over';
      }
    }
  }
  for (const p of state.pickups) {
    if (!p.taken && Math.abs(p.x - tk.x) < 34 && Math.abs(p.y - (tk.y - th / 2)) < 40) {
      p.taken = true;
      state.corn++;
    }
  }
}

function score() {
  return Math.floor(state.distance / 12) + state.corn * 25;
}

// ---------- drawing ----------
function drawSky() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#7fb6e6');
  grad.addColorStop(0.55, '#a8d3f0');
  grad.addColorStop(1, '#dff2d8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Sun.
  ctx.fillStyle = '#ffd75e';
  ctx.beginPath(); ctx.arc(W - 120, 84, 38, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,215,94,.35)';
  ctx.beginPath(); ctx.arc(W - 120, 84, 56, 0, Math.PI * 2); ctx.fill();
  // Clouds.
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  for (const c of state.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 52 * c.s, 17 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 30 * c.s, c.y + 6 * c.s, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 32 * c.s, c.y + 5 * c.s, 36 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hills.
  ctx.fillStyle = '#8fc97e';
  for (const h of state.hills) {
    ctx.beginPath();
    ctx.ellipse(h.x + h.w / 2, GROUND + 8, h.w / 2, h.h, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  // Barn silhouette on the horizon.
  const bx = W * 0.68 - (state.distance * 0.06 % (W + 300));
  ctx.fillStyle = '#b0483e';
  ctx.fillRect(bx, GROUND - 96, 120, 96);
  ctx.fillStyle = '#8a352d';
  ctx.beginPath(); ctx.moveTo(bx - 8, GROUND - 96); ctx.lineTo(bx + 60, GROUND - 138); ctx.lineTo(bx + 128, GROUND - 96); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3e2c7';
  ctx.fillRect(bx + 42, GROUND - 62, 36, 62);
  ctx.strokeStyle = '#8a352d'; ctx.lineWidth = 3;
  ctx.strokeRect(bx + 42, GROUND - 62, 36, 62);
  ctx.beginPath(); ctx.moveTo(bx + 42, GROUND - 62); ctx.lineTo(bx + 78, GROUND); ctx.moveTo(bx + 78, GROUND - 62); ctx.lineTo(bx + 42, GROUND); ctx.stroke();
}

function drawGround() {
  ctx.fillStyle = '#6fae4e';
  ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.fillStyle = '#5d9a40';
  ctx.fillRect(0, GROUND, W, 8);
  // Dirt track.
  ctx.fillStyle = '#c9a06b';
  ctx.fillRect(0, GROUND + 26, W, 30);
  ctx.fillStyle = '#b98f55';
  const off = -(state.distance % 64);
  for (let x = off; x < W; x += 64) ctx.fillRect(x, GROUND + 38, 30, 5);
  // Grass tufts.
  ctx.strokeStyle = '#4e8a34';
  ctx.lineWidth = 2;
  const goff = -(state.distance % 47);
  for (let x = goff; x < W; x += 47) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND + 16); ctx.lineTo(x - 4, GROUND + 4);
    ctx.moveTo(x + 5, GROUND + 16); ctx.lineTo(x + 6, GROUND + 2);
    ctx.moveTo(x + 10, GROUND + 16); ctx.lineTo(x + 15, GROUND + 5);
    ctx.stroke();
  }
}

function drawTurkey() {
  const tk = state.turkey;
  const x = tk.x;
  const y = tk.y;
  const duck = tk.duck && y >= GROUND - 0.5;
  const bodyY = y - (duck ? 20 : 30);
  ctx.save();
  if (tk.hurt > 0 && Math.floor(state.t / 4) % 2 === 0) ctx.globalAlpha = 0.45;
  // Legs (running).
  ctx.strokeStyle = '#e08a2e';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const airborne = y < GROUND - 0.5;
  const swing = airborne ? 0.5 : Math.sin(tk.runPhase) * 12;
  ctx.beginPath();
  ctx.moveTo(x - 4, bodyY + 12); ctx.lineTo(x - 4 - swing, y - 2);
  ctx.moveTo(x + 8, bodyY + 12); ctx.lineTo(x + 8 + swing, y - 2);
  ctx.stroke();
  // Tail fan.
  const fanCols = ['#7a4a21', '#96602c', '#7a4a21', '#96602c', '#7a4a21'];
  for (let i = 0; i < 5; i++) {
    const ang = Math.PI * (0.78 + i * 0.11) + (duck ? 0.25 : 0);
    const fx = x - 16 + Math.cos(ang) * 30;
    const fy = bodyY - 4 + Math.sin(ang) * 30;
    ctx.strokeStyle = fanCols[i];
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(x - 14, bodyY - 2); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = '#d9b26a';
    ctx.beginPath(); ctx.arc(fx, fy, 5, 0, Math.PI * 2); ctx.fill();
  }
  // Body.
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath(); ctx.ellipse(x, bodyY, duck ? 30 : 26, duck ? 17 : 20, duck ? 0.08 : -0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a06a33';
  ctx.beginPath(); ctx.ellipse(x + 4, bodyY - 3, 18, 13, -0.15, 0, Math.PI * 2); ctx.fill();
  // Wing.
  ctx.fillStyle = '#6f4520';
  ctx.beginPath(); ctx.ellipse(x - 2, bodyY + 2, 14, 9, 0.4, 0, Math.PI * 2); ctx.fill();
  // Neck and head.
  const hx = x + (duck ? 30 : 24);
  const hy = bodyY - (duck ? 8 : 24);
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(x + 16, bodyY - 6); ctx.lineTo(hx - 4, hy + 6); ctx.stroke();
  ctx.fillStyle = '#9c6a35';
  ctx.beginPath(); ctx.arc(hx, hy, 10, 0, Math.PI * 2); ctx.fill();
  // Wattle and beak.
  ctx.fillStyle = '#d64541';
  ctx.beginPath(); ctx.ellipse(hx + 6, hy + 8, 4, 7, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2a93b';
  ctx.beginPath(); ctx.moveTo(hx + 8, hy - 2); ctx.lineTo(hx + 19, hy + 1); ctx.lineTo(hx + 8, hy + 4); ctx.closePath(); ctx.fill();
  // Eye.
  ctx.fillStyle = '#241a10';
  ctx.beginPath(); ctx.arc(hx + 3, hy - 3, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawObstacle(o) {
  if (o.kind === 'fence') {
    ctx.fillStyle = '#a9743f';
    for (let i = 0; i < 3; i++) ctx.fillRect(o.x + i * 20, GROUND - o.h, 9, o.h);
    ctx.fillStyle = '#8f5f30';
    ctx.fillRect(o.x - 3, GROUND - o.h + 10, o.w + 6, 8);
    ctx.fillRect(o.x - 3, GROUND - 22, o.w + 6, 8);
  } else if (o.kind === 'crate') {
    ctx.fillStyle = '#c08b4d';
    ctx.fillRect(o.x, GROUND - o.h, o.w, o.h);
    ctx.strokeStyle = '#8f5f30'; ctx.lineWidth = 4;
    ctx.strokeRect(o.x + 2, GROUND - o.h + 2, o.w - 4, o.h - 4);
    ctx.beginPath();
    ctx.moveTo(o.x + 2, GROUND - o.h + 2); ctx.lineTo(o.x + o.w - 2, GROUND - 2);
    ctx.moveTo(o.x + o.w - 2, GROUND - o.h + 2); ctx.lineTo(o.x + 2, GROUND - 2);
    ctx.stroke();
  } else if (o.kind === 'sign') {
    // Hanging farm sign: duck under it.
    ctx.strokeStyle = '#6b4a26'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(o.x + o.w / 2, 0); ctx.lineTo(o.x + o.w / 2, GROUND - 118); ctx.stroke();
    ctx.fillStyle = '#e8dcc0';
    ctx.fillRect(o.x, GROUND - 118, o.w, 52);
    ctx.strokeStyle = '#8f5f30'; ctx.lineWidth = 3;
    ctx.strokeRect(o.x, GROUND - 118, o.w, 52);
    ctx.fillStyle = '#7a3b2e';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('FRESH', o.x + o.w / 2, GROUND - 96);
    ctx.fillText('EGGS →', o.x + o.w / 2, GROUND - 76);
  } else {
    // The farmer's net trap.
    ctx.fillStyle = '#5b6b7a';
    ctx.beginPath(); ctx.ellipse(o.x + o.w / 2, GROUND - 8, o.w / 2, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#cfd8e0'; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(o.x + o.w / 2 + i * 11, GROUND - 52);
      ctx.quadraticCurveTo(o.x + o.w / 2 + i * 16, GROUND - 26, o.x + o.w / 2 + i * 11, GROUND - 6);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(o.x + 4, GROUND - 30); ctx.quadraticCurveTo(o.x + o.w / 2, GROUND - 44, o.x + o.w - 4, GROUND - 30);
    ctx.stroke();
    ctx.fillStyle = '#d64541';
    ctx.beginPath(); ctx.arc(o.x + o.w / 2, GROUND - 54, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCorn(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(0.5);
  ctx.fillStyle = '#f6c945';
  ctx.beginPath(); ctx.ellipse(0, 0, 8, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e0a92e';
  for (let r = -2; r <= 2; r++) for (let c = -1; c <= 1; c++) ctx.fillRect(c * 5 - 2, r * 5 - 2, 3, 3);
  ctx.fillStyle = '#5d9a40';
  ctx.beginPath(); ctx.ellipse(-7, 10, 5, 9, 0.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(7, 10, 5, 9, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawHud() {
  ctx.fillStyle = 'rgba(29,43,31,.72)';
  ctx.fillRect(14, 12, 250, 64);
  ctx.fillStyle = '#f3e2c7';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${score()}`, 26, 38);
  ctx.font = '15px Georgia, serif';
  ctx.fillText(`Corn ${state.corn} · ${Math.floor(state.distance / 48)} m`, 26, 62);
  // Feathers.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < state.feathers ? '#d9b26a' : 'rgba(217,178,106,.25)';
    ctx.beginPath(); ctx.ellipse(200 + i * 20, 30, 6, 11, 0.5, 0, Math.PI * 2); ctx.fill();
  }
  if (state.paused) {
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, H / 2);
  }
}

function panel(lines) {
  ctx.fillStyle = 'rgba(29,43,31,.78)';
  const w = 560;
  const h = 70 + lines.length * 34;
  ctx.fillRect((W - w) / 2, (H - h) / 2 - 20, w, h);
  ctx.strokeStyle = '#d9b26a'; ctx.lineWidth = 3;
  ctx.strokeRect((W - w) / 2, (H - h) / 2 - 20, w, h);
  ctx.textAlign = 'center';
  lines.forEach(([text, size, color, bold], i) => {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
    ctx.fillText(text, W / 2, (H - h) / 2 + 34 + i * 34);
  });
}

function draw() {
  drawSky();
  drawGround();
  for (const p of state.pickups) drawCorn(p);
  for (const o of state.obstacles) drawObstacle(o);
  drawTurkey();
  if (state.mode === 'run') drawHud();
  if (state.mode === 'title') {
    panel([
      ['TURKEY DASH', 46, '#ffd75e', true],
      ['Barnyard Breakout', 24, '#f3e2c7', false],
      ['Thanksgiving is coming — run!', 17, '#d9e6cf', false],
      ['Space / click to start · ↓ to duck', 16, '#d9e6cf', false],
    ]);
  }
  if (state.mode === 'over') {
    panel([
      ['CAUGHT!', 44, '#ff8a7a', true],
      [`Score ${score()} · Corn ${state.corn} · ${Math.floor(state.distance / 48)} m`, 19, '#f3e2c7', false],
      ['Space / click to run again', 16, '#d9e6cf', false],
    ]);
  }
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); jump(); }
  if (e.code === 'ArrowDown') { e.preventDefault(); state.turkey.duck = true; }
  if (e.code === 'KeyP' && state.mode === 'run') state.paused = !state.paused;
});
addEventListener('keyup', (e) => {
  if (e.code === 'ArrowDown') state.turkey.duck = false;
});
canvas.addEventListener('pointerdown', () => jump());

// ---------- main loop / screenshot scenes ----------
if (SHOT === 'start') {
  state.mode = 'title';
  draw();
} else if (SHOT === 'play') {
  state.mode = 'run';
  for (let i = 0; i < 260; i++) step();
  state.turkey.vy = JUMP_V * 0.55;
  for (let i = 0; i < 7; i++) step();
  state.turkey.hurt = 0;
  state.feathers = 3;
  draw();
} else if (SHOT === 'end') {
  state.mode = 'run';
  for (let i = 0; i < 420; i++) step();
  state.feathers = 0;
  state.mode = 'over';
  draw();
} else {
  let last = 0;
  const frame = (now) => {
    if (now - last > 1000 / 60) { step(); draw(); last = now; }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
