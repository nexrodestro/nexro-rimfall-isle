// The two rules of motion on the isle: the player is a box that must not enter stone,
// and loose sand falls until something holds it up.

import { BLOCK, PHYS, TIMING, WORLD_H, WORLD_W } from './config.js';

const SKIN = 1e-4;

// Move one axis in small steps so a fast fall never tunnels through a thin ledge.
function sweep(world, body, dx, dy, grounded) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.07));
  const sx = dx / steps;
  const sy = dy / steps;
  let hitX = false;
  let hitY = false;
  let landed = false;

  for (let i = 0; i < steps; i += 1) {
    if (sx !== 0) {
      const nx = body.x + sx;
      if (!world.boxHits(nx, body.y, body.w, body.h)) {
        body.x = nx;
      } else {
        // A one-tile ledge is a step, not a wall: nudge up, but never touch vy.
        const up = world.boxHits(nx, body.y - 1, body.w, body.h) === false && world.boxHits(nx, body.y - 1 + SKIN, body.w, body.h) === false;
        if (grounded && up) {
          body.y -= 1;
          body.x = nx;
        } else {
          hitX = true;
          break;
        }
      }
    }
    if (sy !== 0) {
      const ny = body.y + sy;
      if (!world.boxHits(body.x, ny, body.w, body.h)) {
        body.y = ny;
      } else {
        hitY = true;
        if (sy > 0) landed = true;
        break;
      }
    }
  }
  return { hitX, hitY, landed };
}

// Player body in tile units; vx is set by intent, vy by gravity and jumps.
export function moveBody(world, body, dt, grounded) {
  body.vy = Math.min(body.vy + PHYS.gravity * dt, PHYS.maxFall);
  const dx = body.vx * dt;
  const dy = body.vy * dt;
  const res = sweep(world, body, dx, dy, grounded);

  if (res.hitX) body.vx = 0;
  if (res.hitY) {
    if (body.vy > 0) {
      body.y = Math.floor(body.y + body.h) - body.h - SKIN;
      body.vy = 0;
    } else {
      body.y = Math.ceil(body.y) + SKIN;
      body.vy = 0;
    }
  }

  // Keep the body inside the world's horizontal edges so the camera never loses it early.
  if (body.x < 0) {
    body.x = 0;
    body.vx = 0;
  }
  const maxX = WORLD_W - body.w;
  if (body.x > maxX) {
    body.x = maxX;
    body.vx = 0;
  }

  const onGround = res.landed || (body.vy >= 0 && world.boxHits(body.x, body.y + 0.02, body.w, body.h));
  return { onGround, hitCeiling: res.hitY && body.vy === 0 && dy < 0 };
}

// One sand step: bottom-up scan so a stack moves as a column instead of teleporting.
export function stepSand(world, dt, cameraHint) {
  if (dt <= 0) return 0;
  let moved = 0;
  const maxY = WORLD_H - 2;
  for (let y = maxY; y >= 0; y -= 1) {
    for (let x = 1; x < WORLD_W - 1; x += 1) {
      if (world.get(x, y) !== BLOCK.SAND) continue;
      if (cameraHint && Math.abs(x - cameraHint.x) > 60) continue;
      if (world.get(x, y + 1) !== BLOCK.AIR) continue;
      world.set(x, y, BLOCK.AIR);
      world.set(x, y + 1, BLOCK.SAND);
      moved += 1;
    }
  }
  return moved;
}

export const SAND_STEP = TIMING.sandTick;
