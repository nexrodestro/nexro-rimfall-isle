// The island itself: one grid of blocks, grown from a seed, with sunstones buried in it.
// Nothing here knows about rendering, time or the player; it only answers questions about blocks.

import { BLOCK, ISLE, WORLD_H, WORLD_W, PHYS } from './config.js';
import { makeRng, noise1 } from './random.js';

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.w = WORLD_W;
    this.h = WORLD_H;
    this.cells = new Uint8Array(this.w * this.h);
    this.sunstones = [];
    this.core = { x: ISLE.cx, y: ISLE.cy + Math.round(ISLE.depth * 0.42) };
    this.generate();
    this.initialSolid = this.countSolid();
    this.spawn = this.findSpawn();
  }

  idx(x, y) {
    return y * this.w + x;
  }

  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return BLOCK.AIR;
    return this.cells[this.idx(x, y)];
  }

  set(x, y, id) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.cells[this.idx(x, y)] = id;
  }

  isSolid(x, y) {
    return this.get(x, y) !== BLOCK.AIR;
  }

  countSolid() {
    let n = 0;
    for (let i = 0; i < this.cells.length; i += 1) if (this.cells[i] !== BLOCK.AIR) n += 1;
    return n;
  }

  // Topmost solid tile in a column, or world bottom when the column is empty sky.
  topSolid(x) {
    for (let y = 0; y < this.h; y += 1) if (this.isSolid(x, y)) return y;
    return this.h;
  }

  generate() {
    const rng = makeRng(this.seed ^ 0x51ed27);
    const { cx, cy, rx, ryTop, depth } = ISLE;

    // 1. The body: an ellipse on top, a tapering point underneath.
    for (let x = 0; x < this.w; x += 1) {
      const t = (x - cx) / rx;
      if (Math.abs(t) >= 1) continue;
      const bulge = Math.sqrt(1 - t * t);
      const hill = (noise1(x * 0.1, this.seed) - 0.5) * 2.8 + (noise1(x * 0.27, this.seed + 91) - 0.5) * 1.1;
      const top = Math.round(cy - ryTop * bulge + hill * (0.35 + bulge * 0.65));
      const ragged = (noise1(x * 0.19, this.seed + 33) - 0.5) * 5 * bulge;
      const bottom = Math.round(cy + depth * Math.pow(bulge, 0.72) + ragged);
      if (bottom - top < 2) continue;
      const sandy = Math.abs(t) > 0.62;
      for (let y = top; y <= bottom; y += 1) {
        const d = y - top;
        let id = BLOCK.STONE;
        if (d === 0) id = sandy ? BLOCK.SAND : BLOCK.TURF;
        else if (d <= 2) id = sandy ? BLOCK.SAND : BLOCK.SOIL;
        this.set(x, y, id);
      }
    }

    // 2. Caves: round hollows kept away from the crust and the heart.
    for (let i = 0; i < 34; i += 1) {
      const x = Math.round(rng.range(cx - rx * 0.82, cx + rx * 0.82));
      const surface = this.topSolid(x);
      if (surface >= this.h) continue;
      const y = Math.round(rng.range(surface + 5, Math.min(this.h - 4, surface + depth + 6)));
      if (Math.abs(x - this.core.x) < 5 && Math.abs(y - this.core.y) < 5) continue;
      const rad = rng.range(1.3, 3.4);
      const ry = rad * rng.range(0.55, 1.1);
      for (let yy = Math.floor(y - ry); yy <= Math.ceil(y + ry); yy += 1) {
        for (let xx = Math.floor(x - rad); xx <= Math.ceil(x + rad); xx += 1) {
          const dx = (xx - x) / rad;
          const dy = (yy - y) / ry;
          if (dx * dx + dy * dy <= 1) this.set(xx, yy, BLOCK.AIR);
        }
      }
    }

    // 3. Ore pockets in the deep stone.
    for (let i = 0; i < 220; i += 1) {
      const x = rng.int(0, this.w - 1);
      const y = rng.int(0, this.h - 1);
      if (this.get(x, y) !== BLOCK.STONE) continue;
      if (y < this.topSolid(x) + 4) continue;
      this.set(x, y, BLOCK.ORE);
      if (rng.chance(0.5) && this.get(x + 1, y) === BLOCK.STONE) this.set(x + 1, y, BLOCK.ORE);
    }

    // 4. Heart-stone at the core: unbreakable, and where rescued sunstones go.
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = 0; dy <= 1; dy += 1) this.set(this.core.x + dx, this.core.y + dy, BLOCK.HEART);
    }

    // 5. Trees on the flat parts of the crown.
    for (let x = cx - rx + 6; x < cx + rx - 6; x += 5) {
      if (!rng.chance(0.34)) continue;
      const gy = this.topSolid(x);
      if (gy >= this.h - 1) continue;
      if (this.get(x, gy) !== BLOCK.TURF) continue;
      if (this.topSolid(x - 1) !== gy || this.topSolid(x + 1) !== gy) continue;
      const height = rng.int(3, 5);
      for (let i = 1; i <= height; i += 1) this.set(x, gy - i, BLOCK.TRUNK);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          if (Math.abs(dx) === 2 && dy !== 0) continue;
          const yy = gy - height + dy;
          const xx = x + dx;
          if (this.get(xx, yy) === BLOCK.AIR) this.set(xx, yy, BLOCK.LEAF);
        }
      }
      this.set(x, gy - height - 1, BLOCK.LEAF);
    }

    // 6. Six sunstones, spread wide and buried deep enough to need a dig.
    const offsets = [-31, -20, -8, 8, 20, 31];
    for (const off of offsets) {
      const x = cx + off;
      const surface = this.topSolid(x);
      if (surface >= this.h) continue;
      let placed = false;
      for (let d = 9; d <= 22 && !placed; d += 1) {
        const y = surface + d;
        if (y >= this.h - 3) break;
        if (this.get(x, y) === BLOCK.STONE) {
          this.set(x, y, BLOCK.SUNSTONE);
          this.sunstones.push([x, y]);
          placed = true;
        }
      }
      if (!placed) {
        // Fallback: drop it straight onto the deepest solid cell in the column.
        for (let y = this.h - 3; y > surface; y -= 1) {
          if (this.get(x, y) === BLOCK.STONE) {
            this.set(x, y, BLOCK.SUNSTONE);
            this.sunstones.push([x, y]);
            break;
          }
        }
      }
    }
  }

  // A clean, flat landing patch: no trunk or canopy inside the player's first steps.
  findSpawn() {
    const sx = ISLE.cx - 9;
    const left = sx - 6;
    const right = sx + 6;
    for (let x = left; x <= right; x += 1) {
      for (let y = 0; y < this.h; y += 1) {
        const id = this.get(x, y);
        if (id === BLOCK.TRUNK || id === BLOCK.LEAF) this.set(x, y, BLOCK.AIR);
      }
    }
    const ground = this.topSolid(sx);
    for (let x = left; x <= right; x += 1) {
      for (let y = ground - 9; y < ground; y += 1) this.set(x, y, BLOCK.AIR);
    }
    return {
      x: sx + 0.5 - PHYS.width / 2,
      ground: ground,
      y: ground - PHYS.height,
    };
  }

  // Returns what the player just pulled out of the island.
  dig(x, y) {
    const id = this.get(x, y);
    if (id === BLOCK.AIR) return { id: BLOCK.AIR, removed: false, sunstone: false };
    if (id === BLOCK.HEART) return { id, removed: false, sunstone: false, locked: true };
    this.set(x, y, BLOCK.AIR);
    if (id === BLOCK.SUNSTONE) {
      const at = this.sunstones.findIndex(([sx, sy]) => sx === x && sy === y);
      if (at !== -1) this.sunstones.splice(at, 1);
      return { id, removed: true, sunstone: true };
    }
    return { id, removed: true, sunstone: false };
  }

  // Before a crumbling block falls, any sunstone in it is carried to the core.
  relocateSunstone(x, y) {
    const entry = this.sunstones.find(([sx, sy]) => sx === x && sy === y);
    if (!entry) return null;
    for (let r = 0; r <= 44; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = this.core.x + dx;
          const ny = this.core.y + dy;
          const id = this.get(nx, ny);
          if (id !== BLOCK.AIR && id !== BLOCK.HEART && id !== BLOCK.SUNSTONE) {
            this.set(nx, ny, BLOCK.SUNSTONE);
            entry[0] = nx;
            entry[1] = ny;
            return [nx, ny];
          }
        }
      }
    }
    return null;
  }

  // Does an axis-aligned box overlap any solid tile?
  boxHits(x, y, w, h) {
    const x0 = Math.floor(x);
    const x1 = Math.floor(x + w - 1e-6);
    const y0 = Math.floor(y);
    const y1 = Math.floor(y + h - 1e-6);
    for (let ty = y0; ty <= y1; ty += 1) {
      for (let tx = x0; tx <= x1; tx += 1) {
        if (this.isSolid(tx, ty)) return true;
      }
    }
    return false;
  }
}
