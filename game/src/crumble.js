// The twist: the island's outer ring keeps breaking away, faster and faster.
// Seeds are the only thing that pushes the edge back out.

import { BLOCK, ISLE, TIMING, WORLD_H, WORLD_W } from './config.js';

export class Crumble {
  constructor(world) {
    this.world = world;
    this.nextIn = TIMING.crumbleWarmup;
    this.count = 0;
    this.seeds = [];
  }

  // Breaks come closer together as the run goes on, so the pressure never plateaus.
  interval() {
    return Math.max(TIMING.crumbleEvery * 0.42, TIMING.crumbleEvery - this.count * 0.85);
  }

  update(dt, game) {
    this.nextIn -= dt;
    if (this.nextIn <= 0) {
      this.breakRim(game);
      this.nextIn = this.interval();
    }
    this.updateSeeds(dt, game);
  }

  // Outermost solid block in each row on both sides: the current rim.
  findRim() {
    const rim = [];
    const seen = new Set();
    const w = this.world;
    for (let y = 0; y < WORLD_H; y += 1) {
      let left = -1;
      let right = -1;
      for (let x = 0; x < WORLD_W; x += 1) {
        if (w.get(x, y) !== BLOCK.AIR) {
          left = x;
          break;
        }
      }
      for (let x = WORLD_W - 1; x >= 0; x -= 1) {
        if (w.get(x, y) !== BLOCK.AIR) {
          right = x;
          break;
        }
      }
      if (left === -1) continue;
      for (const x of [left, right]) {
        const key = `${x},${y}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const id = w.get(x, y);
        if (id === BLOCK.HEART) continue;
        rim.push([x, y, id]);
      }
    }
    return rim;
  }

  breakRim(game) {
    const rim = this.findRim();
    this.count += 1;
    let removed = 0;
    for (const [x, y, id] of rim) {
      if (id === BLOCK.SUNSTONE) {
        // Never make the goal unreachable: carry the stone into the core first.
        this.world.relocateSunstone(x, y);
      }
      const current = this.world.get(x, y);
      if (current === BLOCK.AIR || current === BLOCK.HEART) continue;
      if (current === BLOCK.SUNSTONE) this.world.relocateSunstone(x, y);
      if (this.world.get(x, y) !== current) continue;
      this.world.set(x, y, BLOCK.AIR);
      removed += 1;
      game.addDebris(x, y, current);
    }
    game.onCrumble(removed, rim.length);
    return removed;
  }

  canPlant(world, player, tx, ty) {
    if (tx < 1 || ty < 1 || tx >= WORLD_W - 1 || ty >= WORLD_H - 1) return false;
    if (world.get(tx, ty) !== BLOCK.AIR) return false;
    const held =
      world.isSolid(tx - 1, ty) || world.isSolid(tx + 1, ty) || world.isSolid(tx, ty - 1) || world.isSolid(tx, ty + 1);
    if (!held) return false;
    const b = player.body;
    if (tx + 1 > b.x && tx < b.x + b.w && ty + 1 > b.y && ty < b.y + b.h) return false;
    return true;
  }

  plantSeed(game, tx, ty) {
    if (!this.canPlant(this.world, game.player, tx, ty)) return false;
    if (!game.player.take(10, 1)) {
      game.toast('No seeds left — dig turf to find more');
      return false;
    }
    this.seeds.push({ x: tx, y: ty, age: 0, rooted: false, grown: [], growT: TIMING.seedGrow, originX: tx, originY: ty });
    game.audio.plant();
    game.addParticles(tx + 0.5, ty + 0.5, '#8ed36a', 7, 0.6);
    game.toast('Seed planted — it will push the rim back');
    return true;
  }

  updateSeeds(dt, game) {
    const world = this.world;
    for (const seed of this.seeds) {
      seed.age += dt;
      if (!seed.rooted) {
        if (seed.age >= TIMING.seedRoot) {
          if (world.get(seed.x, seed.y) === BLOCK.AIR) {
            world.set(seed.x, seed.y, BLOCK.TURF);
            seed.rooted = true;
            seed.grown = [[seed.x, seed.y]];
            game.addParticles(seed.x + 0.5, seed.y + 0.5, '#7ac466', 12, 1.1);
            game.audio.sprout();
          }
        }
        continue;
      }
      if (seed.grown.length >= TIMING.seedMax) continue;
      seed.growT -= dt;
      if (seed.growT > 0) continue;
      seed.growT = TIMING.seedGrow;
      const cell = this.pickGrowth(seed, game);
      if (!cell) continue;
      world.set(cell[0], cell[1], BLOCK.TURF);
      seed.grown.push(cell);
      game.addParticles(cell[0] + 0.5, cell[1] + 0.5, '#7ac466', 6, 0.7);
      game.audio.grow();
      game.invalidateSolid();
    }
  }

  // Grow outward from the isle centre, then sideways, so a seed visibly extends the rim.
  pickGrowth(seed, game) {
    const world = this.world;
    const outward = Math.sign(seed.originX - ISLE.cx) || 1;
    const options = [];
    const seen = new Set();
    for (const [gx, gy] of seed.grown) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = gx + dx;
        const y = gy + dy;
        const key = `${x},${y}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!this.canPlant(world, game.player, x, y)) continue;
        if (Math.abs(x - seed.originX) > 4 || Math.abs(y - seed.originY) > 4) continue;
        const score = (x - ISLE.cx) * outward + Math.random() * 1.6 - Math.abs(y - seed.originY) * 0.15;
        options.push({ x, y, score });
      }
    }
    if (!options.length) return null;
    options.sort((a, b) => b.score - a.score);
    return [options[0].x, options[0].y];
  }

  // Used by screenshot staging to fast-forward growth without touching the clock.
  advanceSeeds(seconds, game) {
    for (let t = 0; t < seconds; t += 0.1) this.updateSeeds(0.1, game);
  }
}
