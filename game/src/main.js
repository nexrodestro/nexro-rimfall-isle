// Rimfall Isle: boot, the single game loop, screens and the glue between modules.

import { BLOCK, BLOCK_INFO, GOAL_SUNSTONES, HOTBAR, ISLE, PHYS, TILE, TIMING, VIEW_H, VIEW_W } from './config.js';
import { seedFromQuery } from './random.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Crumble } from './crumble.js';
import { Renderer } from './render.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { stepSand } from './physics.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const startSeed = seedFromQuery(location.search, 7);

const dom = {
  hud: document.getElementById('hud'),
  sun: document.getElementById('sun-count'),
  sunIcons: document.getElementById('sun-icons'),
  integrityBar: document.getElementById('integrity-bar'),
  integrityVal: document.getElementById('integrity-val'),
  crumbleIn: document.getElementById('crumble-in'),
  crumbleLabel: document.getElementById('crumble-label'),
  hotbar: document.getElementById('hotbar'),
  toast: document.getElementById('toast'),
  title: document.getElementById('overlay-title'),
  pause: document.getElementById('overlay-pause'),
  win: document.getElementById('overlay-win'),
  lose: document.getElementById('overlay-lose'),
  winStats: document.getElementById('win-stats'),
  loseStats: document.getElementById('lose-stats'),
  loseReason: document.getElementById('lose-reason'),
  muteBtn: document.getElementById('mute-btn'),
};

const game = {
  seed: startSeed,
  time: 0,
  world: null,
  player: null,
  crumble: null,
  renderer: null,
  audio: new AudioEngine(),
  input: new Input(canvas),
  camera: { x: 0, y: 0, sx: 0, sy: 0, shake: 0 },
  debris: [],
  particles: [],
  seeds: [],
  hover: null,
  flash: 0,
  sunFlash: 0,
  message: '',
  messageT: 0,
  sandTimer: 0,
  integrityTimer: 0,
  solidCache: 0,
  run: {
    mode: 'title',
    time: 0,
    sunstones: 0,
    integrity: 100,
    dug: 0,
    placed: 0,
    loseReason: '',
    seed: startSeed,
  },
  get mode() {
    return this.run.mode;
  },
  get inv() {
    return this.player ? this.player.inv : {};
  },
  cam() {
    return { x: this.camera.x + this.camera.sx, y: this.camera.y + this.camera.sy };
  },
};

// ---------------------------------------------------------------------------
// world lifecycle

function snapCamera() {
  const b = game.player.body;
  game.camera.x = b.x * TILE + (b.w * TILE) / 2 - VIEW_W / 2;
  game.camera.y = b.y * TILE + (b.h * TILE) / 2 - VIEW_H / 2;
  clampCamera();
}

function clampCamera() {
  const maxX = game.world.w * TILE - VIEW_W;
  const maxY = game.world.h * TILE - VIEW_H + 160;
  game.camera.x = Math.max(-40, Math.min(maxX, game.camera.x));
  game.camera.y = Math.max(-80, Math.min(maxY, game.camera.y));
}

function newIsle(seedValue) {
  game.seed = seedValue >>> 0;
  const seedLabel = document.getElementById('seed-show');
  if (seedLabel) seedLabel.textContent = String(game.seed);
  game.world = new World(game.seed);
  game.player = new Player(game.world);
  game.crumble = new Crumble(game.world);
  game.seeds = game.crumble.seeds;
  game.renderer = new Renderer(canvas, game.seed);
  game.debris.length = 0;
  game.particles.length = 0;
  game.hover = null;
  game.flash = 0;
  game.sunFlash = 0;
  game.sandTimer = 0;
  game.integrityTimer = 0;
  game.solidCache = game.world.initialSolid;
  game.run = {
    mode: 'play',
    time: 0,
    sunstones: 0,
    integrity: 100,
    dug: 0,
    placed: 0,
    loseReason: '',
    seed: game.seed,
  };
  snapCamera();
}

function startRun(seedValue = startSeed) {
  game.audio.unlock();
  newIsle(seedValue);
  game.input.just.clear();
  game.camera.shake = 0;
  game.run.mode = 'play';
  setOverlays();
  toast('Find all six sunstones before the rim gives way');
}

function setOverlays() {
  const mode = game.run.mode;
  dom.title.hidden = mode !== 'title';
  dom.pause.hidden = mode !== 'paused';
  dom.win.hidden = mode !== 'win';
  dom.lose.hidden = mode !== 'lose';
  dom.hud.hidden = mode === 'title';
}

function win() {
  if (game.run.mode !== 'play') return;
  game.run.mode = 'win';
  game.audio.win();
  game.flash = 1;
  game.messageT = 0;
  dom.toast.classList.remove('show');
  dom.winStats.textContent = statsLine();
  setOverlays();
}

function lose(reason) {
  if (game.run.mode !== 'play') return;
  game.run.mode = 'lose';
  game.run.loseReason = reason;
  game.audio.lose();
  game.messageT = 0;
  dom.toast.classList.remove('show');
  game.camera.shake = 1;
  dom.loseReason.textContent = reason;
  dom.loseStats.textContent = statsLine();
  setOverlays();
}

function statsLine() {
  const t = game.run.time;
  const mins = Math.floor(t / 60);
  const secs = Math.floor(t % 60).toString().padStart(2, '0');
  return `${mins}:${secs} · ${game.run.dug} blocks dug · ${game.run.placed} placed · ${Math.round(game.run.integrity)}% isle left · ${game.crumble.seeds.filter((s) => s.rooted).length} seeds rooted`;
}

function togglePause() {
  if (game.run.mode === 'play') {
    game.run.mode = 'paused';
    setOverlays();
  } else if (game.run.mode === 'paused') {
    game.run.mode = 'play';
    setOverlays();
  }
}

// ---------------------------------------------------------------------------
// actions

function toast(text) {
  game.message = text;
  game.messageT = 2.6;
  dom.toast.textContent = text;
  dom.toast.classList.add('show');
}

function invalidateSolid() {
  game.solidCache = game.world.countSolid();
  game.run.integrity = Math.max(0, Math.min(100, (game.solidCache / game.world.initialSolid) * 100));
}

function addParticles(x, y, color, count = 6, power = 1) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.8 + Math.random() * 3.2) * power;
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.2,
      life: 0.35 + Math.random() * 0.55,
      max: 0.9,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

function addDebris(x, y, id) {
  game.debris.push({
    x,
    y,
    id,
    vx: (Math.random() - 0.5) * 3.5,
    vy: -1 - Math.random() * 2,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 6,
    life: 2.6,
  });
}

function digAt(tx, ty) {
  const res = game.world.dig(tx, ty);
  if (!res.removed) {
    if (res.locked) toast('The heart-stone will not break');
    return false;
  }
  game.run.dug += 1;
  game.audio.dig(res.id);
  const info = BLOCK_INFO[res.id];
  addParticles(tx + 0.5, ty + 0.5, info ? info.light : '#cccccc', 6, 1);

  if (res.id === BLOCK.TURF) {
    game.player.add(BLOCK.TURF, 1);
    if (Math.random() < 0.65) game.player.add(10, 1);
  } else if (res.id === BLOCK.SOIL) {
    game.player.add(BLOCK.SOIL, 1);
  } else if (res.id === BLOCK.STONE) {
    game.player.add(BLOCK.STONE, 1);
  } else if (res.id === BLOCK.SAND) {
    game.player.add(BLOCK.SAND, 1);
  } else if (res.id === BLOCK.ORE) {
    game.player.add(BLOCK.STONE, 1);
    game.player.add(10, 1);
    game.flash = Math.max(game.flash, 0.35);
  } else if (res.id === BLOCK.TRUNK) {
    game.player.add(BLOCK.TURF, 1);
  }

  if (res.sunstone) {
    game.run.sunstones += 1;
    game.flash = 1;
    game.sunFlash = 1;
    game.audio.chime();
    addParticles(tx + 0.5, ty + 0.5, '#ffe07a', 22, 1.8);
    toast(`Sunstone ${game.run.sunstones}/${GOAL_SUNSTONES} recovered`);
    if (game.run.sunstones >= GOAL_SUNSTONES) win();
  }
  invalidateSolid();
  return true;
}

function placeBlock(tx, ty, id) {
  if (game.mode !== 'play') return false;
  if (game.world.get(tx, ty) !== BLOCK.AIR) return false;
  if (game.player.overlaps(tx, ty)) return false;
  const supported =
    game.world.isSolid(tx - 1, ty) || game.world.isSolid(tx + 1, ty) || game.world.isSolid(tx, ty - 1) || game.world.isSolid(tx, ty + 1);
  if (!supported) return false;
  if (!game.player.take(id, 1)) {
    toast(`No ${BLOCK_INFO[id]?.name ?? 'blocks'} left`);
    return false;
  }
  game.world.set(tx, ty, id);
  game.run.placed += 1;
  game.audio.place();
  addParticles(tx + 0.5, ty + 0.5, BLOCK_INFO[id]?.light ?? '#eeeeee', 5, 0.7);
  invalidateSolid();
  return true;
}

function plantSeed(tx, ty) {
  if (game.mode !== 'play') return false;
  const ok = game.crumble.plantSeed(game, tx, ty);
  if (ok) invalidateSolid();
  return ok;
}

function onCrumble(removed) {
  game.camera.shake = 1;
  game.audio.crumble();
  toast(`The rim gives way — ${removed} blocks fall`);
  invalidateSolid();
}

// ---------------------------------------------------------------------------
// loop

function update(dt) {
  game.time += dt;
  game.flash = Math.max(0, game.flash - dt * 2.4);
  game.sunFlash = Math.max(0, game.sunFlash - dt * 1.2);
  const cam = game.camera;

  if (game.run.mode === 'title') {
    cam.x = ISLE.cx * TILE - VIEW_W / 2 + Math.sin(game.time * 0.12) * 120;
    cam.y = ISLE.cy * TILE - VIEW_H * 0.98 + Math.sin(game.time * 0.17) * 26;
    cam.sx = 0;
    cam.sy = 0;
    return;
  }

  if (game.run.mode === 'paused') return;

  if (game.run.mode === 'play') {
    game.run.time += dt;
    game.integrityTimer += dt;
    game.player.update(dt, game.world, game.input, game);

    const view = game.cam();
    game.hover = game.input.tile(view);
    game.showHover = game.input.mouseSeen;
    const target = game.hover;

    if (game.input.mouse.left && game.player.canReach(target.tx, target.ty)) {
      game.player.mine(game, target.tx, target.ty);
    }
    if ((game.input.mouseJust.right || (game.input.mouse.right && game.player.placeCool <= 0)) && game.player.canReach(target.tx, target.ty)) {
      game.player.place(game, target.tx, target.ty);
    }

    if (game.input.pressed('KeyR')) {
      startRun(game.seed);
      return;
    }

    game.crumble.update(dt, game);

    game.sandTimer += dt;
    if (game.sandTimer >= TIMING.sandTick) {
      game.sandTimer = 0;
      if (stepSand(game.world, dt, { x: game.player.cx })) invalidateSolid();
    }

    if (game.integrityTimer > 0.25) {
      game.integrityTimer = 0;
      invalidateSolid();
    }
    if (game.solidCache / game.world.initialSolid < 0.045) {
      lose('The isle crumbled away beneath you');
    }
    if (game.player.body.y > game.world.h + 6) {
      lose('You fell into the open sky');
    }
  }

  // camera follow with a little look-ahead; shake is added into the drawn view only
  if (game.run.mode !== 'lose') {
    const b = game.player.body;
    const targetX = b.x * TILE + (b.w * TILE) / 2 - VIEW_W / 2 + game.player.facing * 55;
    const targetY = b.y * TILE + (b.h * TILE) / 2 - VIEW_H / 2;
    const k = 1 - Math.exp(-dt * 5.5);
    cam.x += (targetX - cam.x) * k;
    cam.y += (targetY - cam.y) * k;
    clampCamera();
  }
  cam.shake = Math.max(0, cam.shake - dt * 1.3);
  const amp = cam.shake * cam.shake * 16;
  cam.sx = (Math.random() - 0.5) * amp;
  cam.sy = (Math.random() - 0.5) * amp;

  // trial runs out of view
  for (let i = game.debris.length - 1; i >= 0; i -= 1) {
    const d = game.debris[i];
    d.life -= dt;
    d.vy += 34 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.rot += d.vr * dt;
    if (d.life <= 0) game.debris.splice(i, 1);
  }
  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const p = game.particles[i];
    p.life -= dt;
    p.vy += 26 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) game.particles.splice(i, 1);
  }

  if (game.messageT > 0) {
    game.messageT -= dt;
    if (game.messageT <= 0) dom.toast.classList.remove('show');
  }
}

function drawHud() {
  const run = game.run;
  dom.sun.textContent = `${run.sunstones} / ${GOAL_SUNSTONES}`;
  dom.sunIcons.innerHTML = '';
  for (let i = 0; i < GOAL_SUNSTONES; i += 1) {
    const span = document.createElement('span');
    span.className = i < run.sunstones ? 'sun on' : 'sun';
    span.textContent = '◆';
    dom.sunIcons.appendChild(span);
  }
  const pct = Math.max(0, run.integrity);
  dom.integrityVal.textContent = `${Math.round(pct)}%`;
  dom.integrityBar.style.width = `${pct}%`;
  dom.integrityBar.style.background = pct > 55 ? 'linear-gradient(90deg,#57c78a,#9fe08a)' : pct > 25 ? 'linear-gradient(90deg,#e8b45a,#f3d27a)' : 'linear-gradient(90deg,#e06a5a,#f19b7c)';
  const next = Math.max(0, Math.ceil(game.crumble.nextIn));
  dom.crumbleIn.textContent = game.mode === 'play' ? `${next}s` : '—';
  dom.crumbleLabel.textContent = game.crumble.count === 0 ? 'next rim break' : `rim break #${game.crumble.count}`;

  const slots = dom.hotbar.children;
  for (let i = 0; i < slots.length; i += 1) {
    const slot = HOTBAR[i];
    const el = slots[i];
    const count = slot.kind === 'seed' ? game.player.count(10) : game.player.count(slot.id);
    el.classList.toggle('selected', i === game.player.selected);
    el.querySelector('.count').textContent = count;
  }
}

const input = game.input;
input.onSelect = (index) => {
  if (!game.player) return;
  const n = HOTBAR.length;
  if (index === -1) game.player.selected = (game.player.selected + n - 1) % n;
  else if (index === -2) game.player.selected = (game.player.selected + 1) % n;
  else if (index >= 0) game.player.selected = Math.min(n - 1, index);
};
input.onAction = (code) => {
  game.audio.unlock();
  if (code === 'KeyM') {
    const muted = game.audio.toggleMute();
    toast(muted ? 'Sound muted' : 'Sound on');
    return;
  }
  if (game.run.mode === 'title') {
    if (code === 'Space' || code === 'Enter') startRun(game.seed);
    return;
  }
  if (code === 'KeyP' || code === 'Escape') togglePause();
  else if (code === 'KeyR' && game.run.mode !== 'play') startRun(game.seed);
};

// Build the hotbar once.
for (let i = 0; i < HOTBAR.length; i += 1) {
  const slot = HOTBAR[i];
  const el = document.createElement('div');
  el.className = 'slot';
  el.dataset.index = String(i);
  const swatch = document.createElement('span');
  swatch.className = 'swatch';
  swatch.style.background = slot.kind === 'seed' ? '#8ed36a' : BLOCK_INFO[slot.id].color;
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = slot.kind === 'seed' ? 'Seed' : BLOCK_INFO[slot.id].name;
  const key = document.createElement('span');
  key.className = 'key';
  key.textContent = slot.key;
  const count = document.createElement('span');
  count.className = 'count';
  count.textContent = '0';
  el.append(swatch, label, key, count);
  el.addEventListener('click', () => {
    game.player.selected = i;
  });
  dom.hotbar.appendChild(el);
}

document.getElementById('btn-start').addEventListener('click', () => startRun(game.seed));
document.getElementById('btn-retry-win').addEventListener('click', () => startRun(game.seed));
document.getElementById('btn-retry-lose').addEventListener('click', () => startRun(game.seed));
document.getElementById('btn-resume').addEventListener('click', togglePause);
document.getElementById('btn-restart-pause').addEventListener('click', () => startRun(game.seed));
document.getElementById('mute-btn').addEventListener('click', () => {
  game.audio.unlock();
  const muted = game.audio.toggleMute();
  dom.muteBtn.textContent = muted ? 'Sound off' : 'Sound on';
});

// ---------------------------------------------------------------------------
// boot

// A world exists behind the title screen too; it is simply not running.
game.world = new World(startSeed);
game.player = new Player(game.world);
game.crumble = new Crumble(game.world);
game.seeds = game.crumble.seeds;
game.renderer = new Renderer(canvas, startSeed);
game.solidCache = game.world.initialSolid;
setOverlays();
drawHud();

// Debug handle used by the local play-test and screenshot helpers.
game.digAt = digAt;
game.placeBlock = placeBlock;
game.plantSeed = plantSeed;
game.startRun = startRun;
game.addParticles = addParticles;
game.addDebris = addDebris;
game.onCrumble = onCrumble;
game.toast = toast;
game.invalidateSolid = invalidateSolid;
game.debugWin = win;
game.debugLose = lose;
game.setOverlays = setOverlays;
window.__rimfall = game;
const seedShow = document.getElementById('seed-show');
if (seedShow) seedShow.textContent = String(startSeed);

const shotName = params.get('shot');
if (shotName) stageShot(game, shotName, { seed: startSeed, startRun, drawHud });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  game.renderer.draw(game, dt, game.cam());
  if (game.run.mode !== 'title') drawHud();
  game.input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
