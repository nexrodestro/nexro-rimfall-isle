// The explorer: movement feel, reach, and what they carry.
// Collision lives in physics.js; this file decides intent, not geometry.

import { BLOCK, HOTBAR, PHYS, START_INVENTORY, TILE } from './config.js';
import { moveBody } from './physics.js';

export class Player {
  constructor(world) {
    const spawn = world.spawn;
    this.body = {
      x: spawn.x,
      y: spawn.y,
      w: PHYS.width,
      h: PHYS.height,
      vx: 0,
      vy: 0,
    };
    this.onGround = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.facing = 1;
    this.walkPhase = 0;
    this.mineCool = 0;
    this.placeCool = 0;
    this.selected = 0;
    this.inv = {};
    for (const [key, value] of Object.entries(START_INVENTORY)) {
      const id = key === 'seed' ? 10 : Number(key);
      this.inv[id] = value;
    }
  }

  get cx() {
    return this.body.x + this.body.w / 2;
  }

  get cy() {
    return this.body.y + this.body.h / 2;
  }

  slot() {
    return HOTBAR[this.selected];
  }

  count(id) {
    return this.inv[id] ?? 0;
  }

  add(id, n = 1) {
    this.inv[id] = this.count(id) + n;
  }

  take(id, n = 1) {
    if (this.count(id) < n) return false;
    this.inv[id] -= n;
    return true;
  }

  canReach(tx, ty) {
    const dx = tx + 0.5 - this.cx;
    const dy = ty + 0.5 - this.cy;
    return dx * dx + dy * dy <= PHYS.reach * PHYS.reach;
  }

  update(dt, world, input, game) {
    const b = this.body;
    const left = input.held('KeyA') || input.held('ArrowLeft');
    const right = input.held('KeyD') || input.held('ArrowRight');
    const dir = (right ? 1 : 0) - (left ? 1 : 0);

    if (dir !== 0) {
      b.vx += dir * PHYS.accel * dt;
      b.vx = Math.max(-PHYS.moveSpeed, Math.min(PHYS.moveSpeed, b.vx));
      this.facing = dir;
    } else {
      b.vx *= Math.max(0, 1 - dt * 14);
      if (Math.abs(b.vx) < 0.15) b.vx = 0;
    }
    this.walkPhase += Math.abs(b.vx) * dt * 2.4;

    // Buffer a jump pressed just before landing; allow it just after leaving a ledge.
    if (input.pressed('Space') || input.pressed('KeyW') || input.pressed('ArrowUp')) this.jumpBuffer = 0.14;
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.onGround ? 0.09 : Math.max(0, this.coyote - dt);
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      b.vy = -PHYS.jump;
      this.jumpBuffer = 0;
      this.coyote = 0;
      game.audio.jump();
    }
    // Releasing early cuts the arc, so taps stay short and holds reach the high ledges.
    if (b.vy < -4 && !(input.held('Space') || input.held('KeyW') || input.held('ArrowUp'))) b.vy += PHYS.gravity * 1.1 * dt;

    const res = moveBody(world, b, dt, this.onGround);
    this.onGround = res.onGround;

    this.mineCool = Math.max(0, this.mineCool - dt);
    this.placeCool = Math.max(0, this.placeCool - dt);
  }

  // Hovered tile in tile coordinates, or null when the pointer is far away.
  hoverTile(input, view) {
    const wx = (input.mouse.x + view.x) / TILE;
    const wy = (input.mouse.y + view.y) / TILE;
    return { tx: Math.floor(wx), ty: Math.floor(wy) };
  }

  mine(game, tx, ty) {
    if (this.mineCool > 0) return false;
    if (!this.canReach(tx, ty)) return false;
    const id = game.world.get(tx, ty);
    if (id === BLOCK.AIR) return false;
    this.mineCool = 0.17;
    game.digAt(tx, ty);
    return true;
  }

  place(game, tx, ty) {
    if (this.placeCool > 0) return false;
    if (!this.canReach(tx, ty)) return false;
    this.placeCool = 0.16;
    const slot = this.slot();
    if (slot.kind === 'seed') return game.plantSeed(tx, ty);
    return game.placeBlock(tx, ty, slot.id);
  }

  // Would a block at this tile overlap the explorer? Used before placing.
  overlaps(tx, ty) {
    const b = this.body;
    return tx + 1 > b.x && tx < b.x + b.w && ty + 1 > b.y && ty < b.y + b.h;
  }
}
