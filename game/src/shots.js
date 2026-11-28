// Staged scenes for real screenshots: ?shot=start|play|build|end&seed=N
// Each scene is produced by the actual game, then the page raises window.__shotReady.

import { BLOCK, TILE, VIEW_H, VIEW_W } from './config.js';

function cameraOnPlayer(game, offsetX = 0) {
  const b = game.player.body;
  game.camera.x = b.x * TILE + (b.w * TILE) / 2 - VIEW_W / 2 + offsetX;
  game.camera.y = b.y * TILE + (b.h * TILE) / 2 - VIEW_H / 2;
  game.camera.sx = 0;
  game.camera.sy = 0;
}

function carve(world, x, y) {
  if (world.get(x, y) === BLOCK.AIR || world.get(x, y) === BLOCK.HEART) return false;
  world.set(x, y, BLOCK.AIR);
  return true;
}

function stagePlay(game) {
  const w = game.world;
  const p = game.player;
  const px = Math.floor(p.body.x + p.body.w / 2);
  const ground = Math.floor(p.body.y + p.body.h);

  // A dug shaft, a small stone ledge, and a couple of fresh blocks: a run in progress.
  let dug = 0;
  for (let d = 0; d < 3; d += 1) {
    for (let i = 0; i < 2; i += 1) if (carve(w, px + 4 + i, ground + d)) dug += 1;
  }
  for (let i = 1; i < 4; i += 1) if (carve(w, px - 5 - i, ground - 1 - i)) dug += 1;
  w.set(px - 3, ground - 1, BLOCK.STONE);
  w.set(px - 2, ground - 1, BLOCK.STONE);
  w.set(px - 2, ground - 2, BLOCK.TURF);
  game.run.dug = 11;
  game.run.placed = 3;
  game.run.sunstones = 2;
  game.run.integrity = 93;
  game.crumble.nextIn = 6.4;

  for (let i = 0; i < 7; i += 1) {
    const side = i % 2 === 0 ? 1 : -1;
    const bx = Math.floor(w.core.x + side * (38 + i));
    const by = w.topSolid(bx);
    if (by < world_h(w)) game.addDebris(bx, by - 1 - (i % 3), w.get(bx, by) || BLOCK.STONE);
  }
  game.addParticles(px + 4.6, ground + 1.2, '#8b92a6', 16, 1.3);
  game.addParticles(px - 4.5, ground - 2.4, '#7ac466', 10, 1.1);
  game.camera.shake = 0.35;
  cameraOnPlayer(game, 70);
  game.toast('The rim is breaking — grab what you can');
  game.flash = 0.25;
}

function world_h(world) {
  return world.h;
}

function stageBuild(game) {
  const w = game.world;
  const p = game.player;

  // Stand on the eastern crown and push the rim back out with seeds.
  let rimX = Math.floor(w.core.x) + 30;
  for (let i = 0; i < 16 && (w.topSolid(rimX) > 58 || w.topSolid(rimX) < 22); i += 1) rimX -= 1;
  const top = w.topSolid(rimX);
  const standTop = w.topSolid(rimX - 5);
  p.body.x = rimX - 5;
  p.body.y = standTop - p.body.h;
  p.body.vx = 0;
  p.body.vy = 0;
  p.onGround = true;
  p.facing = 1;

  if (game.crumble.canPlant(w, p, rimX + 1, top)) {
    game.crumble.plantSeed(game, rimX + 1, top);
    game.crumble.advanceSeeds(4.5, game);
    if (game.crumble.canPlant(w, p, rimX + 1, top - 1)) {
      game.crumble.plantSeed(game, rimX + 1, top - 1);
    }
    game.crumble.advanceSeeds(9, game);
  }
  // A little built stair so the shot shows placing as well as growing.
  for (let i = 0; i < 3; i += 1) {
    const gx = rimX - 8 - i;
    const gy = w.topSolid(gx) - 1 - i;
    if (w.get(gx, gy) === BLOCK.AIR) {
      w.set(gx, gy, BLOCK.STONE);
      game.run.placed += 1;
    }
  }
  game.run.dug = 23;
  game.run.sunstones = 1;
  game.crumble.nextIn = 9.2;
  game.invalidateSolid();
  game.camera.shake = 0;
  cameraOnPlayer(game, 70);
  game.toast('Seeds take root and the rim grows back');
  game.addParticles(p.cx + 2, p.cy, '#8ed36a', 14, 1.2);
}

function stageEnd(game) {
  game.run.sunstones = 6;
  game.run.time = 226;
  game.run.dug = 94;
  game.run.placed = 37;
  game.run.integrity = 61;
  game.solidCache = game.world.countSolid();
  if (game.debugWin) game.debugWin();
}

export function stageShot(game, name, { seed, startRun }) {
  const seedShow = document.getElementById('seed-show');
  if (seedShow) seedShow.textContent = String(seed);

  requestAnimationFrame(() => {
    if (name === 'play' || name === 'build' || name === 'end') {
      startRun(seed);
      if (name === 'play') stagePlay(game);
      else if (name === 'build') stageBuild(game);
      else stageEnd(game);
      if (name === 'end' && game.setOverlays) game.setOverlays();
    } else {
      game.run.mode = 'title';
      if (game.setOverlays) game.setOverlays();
    }

    let frames = 0;
    const wait = () => {
      frames += 1;
      if (frames >= 14) {
        window.__shotReady = true;
        return;
      }
      requestAnimationFrame(wait);
    };
    requestAnimationFrame(wait);
  });
}
