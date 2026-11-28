// All the drawing: sky, island blocks, the explorer, falling rubble, motes, and the
// tints that make a run feel like dusk on a floating rock.

import { BLOCK, BLOCK_INFO, GOAL_SUNSTONES, ISLE, SKY, TILE, VIEW_H, VIEW_W } from './config.js';
import { makeRng } from './random.js';

const hash = (x, y) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export class Renderer {
  constructor(canvas, seed) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    const rng = makeRng(seed ^ 0xabcdef);
    this.stars = [];
    for (let i = 0; i < 110; i += 1) {
      this.stars.push({ x: rng.next(), y: rng.next() * 0.72, r: rng.range(0.5, 1.8), phase: rng.range(0, 6.28), depth: rng.range(0.15, 0.5) });
    }
    this.clouds = [];
    for (let i = 0; i < 9; i += 1) {
      this.clouds.push({ x: rng.range(-300, 1800), y: rng.range(40, 640), w: rng.range(120, 320), h: rng.range(18, 44), depth: rng.range(0.2, 0.65), alpha: rng.range(0.05, 0.14) });
    }
    this.scale = 1;
  }

  draw(game, dt, view) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawSky(game, view);
    this.drawIsland(game, view);
    this.drawDebris(game, view);
    this.drawSeeds(game, view);
    this.drawPlayer(game, view);
    this.drawParticles(game, view);
    this.drawHover(game, view);
    this.drawAtmosphere(game, view, dt);
  }

  drawSky(game, view) {
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, SKY.top);
    g.addColorStop(0.5, SKY.mid);
    g.addColorStop(0.82, SKY.low);
    g.addColorStop(1, SKY.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Stars drift a little with the camera; the low ones are dimmer.
    const driftX = view.x * 0.03;
    const driftY = view.y * 0.02;
    for (const s of this.stars) {
      const x = ((s.x * VIEW_W - driftX) % VIEW_W + VIEW_W) % VIEW_W;
      const y = s.y * VIEW_H - driftY;
      const tw = 0.55 + 0.45 * Math.sin(game.time * 1.6 + s.phase);
      ctx.globalAlpha = (0.25 + s.depth) * tw;
      ctx.fillStyle = SKY.star;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // A low sun and its haze.
    const sunX = VIEW_W * 0.78 - view.x * 0.02;
    const sunY = VIEW_H * 0.66 - view.y * 0.01;
    const sun = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 230);
    sun.addColorStop(0, 'rgba(255, 214, 168, 0.5)');
    sun.addColorStop(0.35, 'rgba(255, 168, 130, 0.16)');
    sun.addColorStop(1, 'rgba(255, 168, 130, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(sunX - 240, sunY - 240, 480, 480);
    ctx.fillStyle = 'rgba(255, 236, 197, 0.9)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 27, 0, Math.PI * 2);
    ctx.fill();

    for (const cloud of this.clouds) {
      const x = ((cloud.x - view.x * cloud.depth + game.time * 4) % 2200 + 2400) % 2200 - 300;
      const y = cloud.y - view.y * cloud.depth * 0.5;
      ctx.fillStyle = `rgba(226, 214, 236, ${cloud.alpha})`;
      this.roundBlob(x, y, cloud.w, cloud.h);
    }
  }

  roundBlob(x, y, w, h) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.22, y - h * 0.35, w * 0.28, h * 0.5, 0, 0, Math.PI * 2);
    ctx.ellipse(x - w * 0.25, y - h * 0.18, w * 0.22, h * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawIsland(game, view) {
    const ctx = this.ctx;
    const world = game.world;
    const x0 = Math.max(0, Math.floor(view.x / TILE) - 1);
    const x1 = Math.min(world.w - 1, Math.ceil((view.x + VIEW_W) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(view.y / TILE) - 1);
    const y1 = Math.min(world.h - 1, Math.ceil((view.y + VIEW_H) / TILE) + 2);

    // Soft aura under the island so the rock reads as floating.
    const cx = ISLE.cx * TILE - view.x;
    const cy = ISLE.cy * TILE - view.y;
    const aura = ctx.createRadialGradient(cx, cy + 180, 60, cx, cy + 180, 520);
    aura.addColorStop(0, 'rgba(255, 178, 128, 0.10)');
    aura.addColorStop(1, 'rgba(255, 178, 128, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(cx - 560, cy - 320, 1120, 1000);

    // Hollow interior: air pockets below the ground line read as dark cave, never as sky.
    // Trees sit on the ground rather than extending it, so their canopies stay open air.
    for (let x = x0; x <= x1; x += 1) {
      let top = -1;
      let bottom = -1;
      for (let y = y0; y <= y1; y += 1) {
        const id = world.get(x, y);
        if (id === BLOCK.AIR || id === BLOCK.LEAF || id === BLOCK.TRUNK) continue;
        if (top === -1) top = y;
        bottom = y;
      }
      if (top === -1 || bottom <= top) continue;
      const gx = x * TILE - view.x;
      const gy = top * TILE - view.y;
      const gh = (bottom - top + 1) * TILE;
      const cave = ctx.createLinearGradient(0, gy, 0, gy + gh);
      cave.addColorStop(0, '#2c2030');
      cave.addColorStop(1, '#17121f');
      ctx.fillStyle = cave;
      ctx.fillRect(gx, gy, TILE, gh);
    }

    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = world.get(x, y);
        if (id === BLOCK.AIR) continue;
        this.drawBlock(game, world, x, y, id, x * TILE - view.x, y * TILE - view.y);
      }
    }
  }

  drawBlock(game, world, x, y, id, px, py) {
    const ctx = this.ctx;
    const info = BLOCK_INFO[id] ?? BLOCK_INFO[BLOCK.STONE];
    const up = world.get(x, y - 1) === BLOCK.AIR;
    const down = world.get(x, y + 1) === BLOCK.AIR;
    const left = world.get(x - 1, y) === BLOCK.AIR;
    const right = world.get(x + 1, y) === BLOCK.AIR;

    if (id === BLOCK.SUNSTONE) {
      this.drawSunstone(game, px, py);
      return;
    }
    if (id === BLOCK.HEART) {
      this.drawHeart(game, px, py);
      return;
    }

    ctx.fillStyle = info.color;
    ctx.fillRect(px, py, TILE, TILE);

    // Deterministic speckle: the same block keeps its face from frame to frame.
    const r = hash(x, y);
    if (id === BLOCK.LEAF) {
      ctx.fillStyle = info.light;
      ctx.beginPath();
      ctx.ellipse(px + TILE * 0.32, py + TILE * 0.4, TILE * 0.28, TILE * 0.2, -0.5, 0, Math.PI * 2);
      ctx.ellipse(px + TILE * 0.7, py + TILE * 0.62, TILE * 0.24, TILE * 0.18, 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (r > 0.55) {
      ctx.fillStyle = info.shade;
      ctx.globalAlpha = 0.4;
      const n = id === BLOCK.SAND ? 5 : 3;
      for (let i = 0; i < n; i += 1) {
        const hx = hash(x * 7 + i, y * 13 + 5);
        const hy = hash(x * 11 + 3, y * 5 + i);
        ctx.fillRect(px + 3 + hx * (TILE - 7), py + 3 + hy * (TILE - 7), 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    if (id === BLOCK.TRUNK) {
      ctx.fillStyle = info.shade;
      ctx.fillRect(px + 5, py, 2, TILE);
      ctx.fillRect(px + TILE - 8, py, 2, TILE);
    }
    if (id === BLOCK.ORE) {
      for (let i = 0; i < 3; i += 1) {
        const hx = hash(x + i * 3, y + 9);
        const hy = hash(x + 4, y + i * 7);
        const ex = px + 4 + hx * (TILE - 10);
        const ey = py + 4 + hy * (TILE - 10);
        ctx.fillStyle = '#f0a63e';
        ctx.fillRect(ex, ey, 3, 3);
        ctx.fillStyle = 'rgba(255, 200, 120, 0.35)';
        ctx.fillRect(ex - 2, ey - 2, 7, 7);
      }
    }

    if (up) {
      ctx.fillStyle = id === BLOCK.TURF ? info.light : info.light;
      ctx.fillRect(px, py, TILE, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(px, py, TILE, 1.5);
      if (id === BLOCK.TURF) {
        ctx.fillStyle = info.light;
        for (let i = 0; i < 3; i += 1) {
          const hx = hash(x * 3 + i, y);
          ctx.fillRect(px + 3 + hx * (TILE - 6), py - 3, 2, 3);
        }
      }
    }
    if (down) {
      ctx.fillStyle = info.shade;
      ctx.fillRect(px, py + TILE - 5, TILE, 5);
    }
    if (left) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(px, py, 2, TILE);
    }
    if (right) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(px + TILE - 2, py, 2, TILE);
    }
  }

  drawSunstone(game, px, py) {
    const ctx = this.ctx;
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    const pulse = 0.65 + 0.35 * Math.sin(game.time * 3 + px * 0.01);
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, TILE * 2.1);
    glow.addColorStop(0, `rgba(255, 226, 128, ${0.55 * pulse})`);
    glow.addColorStop(0.45, `rgba(255, 186, 74, ${0.2 * pulse})`);
    glow.addColorStop(1, 'rgba(255, 186, 74, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - TILE * 2.2, cy - TILE * 2.2, TILE * 4.4, TILE * 4.4);

    ctx.fillStyle = '#5b4a33';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(game.time * 1.2 + px) * 0.22);
    const size = TILE * 0.36 + pulse * 4;
    ctx.fillStyle = '#ffe07a';
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.78, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.78, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff8d6';
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.62);
    ctx.lineTo(size * 0.36, 0);
    ctx.lineTo(0, size * 0.2);
    ctx.lineTo(-size * 0.22, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawHeart(game, px, py) {
    const ctx = this.ctx;
    const pulse = 0.6 + 0.4 * Math.sin(game.time * 2.2);
    ctx.fillStyle = '#3a2233';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = `rgba(217, 79, 154, ${0.35 + pulse * 0.35})`;
    ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
    ctx.fillStyle = '#ff9acb';
    const s = 4 + pulse * 3;
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + TILE / 2 + s);
    ctx.lineTo(px + TILE / 2 - s, py + TILE / 2 - s * 0.2);
    ctx.lineTo(px + TILE / 2, py + TILE / 2 - s);
    ctx.lineTo(px + TILE / 2 + s, py + TILE / 2 - s * 0.2);
    ctx.closePath();
    ctx.fill();
  }

  drawDebris(game, view) {
    const ctx = this.ctx;
    for (const d of game.debris) {
      const info = BLOCK_INFO[d.id] ?? BLOCK_INFO[BLOCK.STONE];
      const x = d.x * TILE - view.x;
      const y = d.y * TILE - view.y;
      const alpha = Math.min(1, d.life * 1.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x + TILE / 2, y + TILE / 2);
      ctx.rotate(d.rot);
      ctx.fillStyle = info.color;
      ctx.fillRect(-TILE / 2, -TILE / 2, TILE, TILE);
      ctx.fillStyle = info.light;
      ctx.fillRect(-TILE / 2, -TILE / 2, TILE, 4);
      ctx.fillStyle = info.shade;
      ctx.fillRect(-TILE / 2, TILE / 2 - 4, TILE, 4);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawSeeds(game, view) {
    const ctx = this.ctx;
    for (const s of game.seeds) {
      if (s.rooted) continue;
      const x = s.x * TILE - view.x + TILE / 2;
      const y = s.y * TILE - view.y + TILE - 4;
      const sway = Math.sin(game.time * 4 + s.x) * 2;
      ctx.strokeStyle = '#68b85a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + sway, y - 10, x + sway * 1.4, y - 18);
      ctx.stroke();
      ctx.fillStyle = '#8ed36a';
      ctx.beginPath();
      ctx.ellipse(x + sway * 1.4 - 5, y - 17, 6, 3, -0.5, 0, Math.PI * 2);
      ctx.ellipse(x + sway * 1.4 + 5, y - 21, 6, 3, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPlayer(game, view) {
    const ctx = this.ctx;
    const p = game.player;
    const b = p.body;
    const x = b.x * TILE - view.x;
    const y = b.y * TILE - view.y;
    const w = b.w * TILE;
    const h = b.h * TILE;
    const face = p.facing;

    if (p.onGround) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h + 2, w * 0.65, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const step = Math.sin(p.walkPhase * 10) * 3 * (Math.abs(b.vx) > 0.4 ? 1 : 0);
    ctx.fillStyle = '#2a2f42';
    ctx.fillRect(x + 2, y + h - 9 + step * 0.3, 7, 9);
    ctx.fillRect(x + w - 9, y + h - 9 - step * 0.3, 7, 9);
    ctx.fillStyle = '#c8853f';
    ctx.fillRect(x + 1, y + h - 3 + step * 0.3, 9, 3);
    ctx.fillRect(x + w - 10, y + h - 3 - step * 0.3, 9, 3);

    // Backpack behind the torso.
    ctx.fillStyle = '#7a5137';
    ctx.fillRect(x + (face > 0 ? -1 : w - 5), y + 17, 6, 13);

    ctx.fillStyle = '#2f8f86';
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 14, w - 2, h - 23, 4);
    ctx.fill();
    ctx.fillStyle = '#3fb3a6';
    ctx.fillRect(x + 3, y + 15, w - 6, 3);

    // Scarf trails opposite the facing direction.
    ctx.strokeStyle = '#e8a33c';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y + 15);
    ctx.quadraticCurveTo(x + w / 2 - face * 10, y + 16 - Math.sin(game.time * 5) * 3, x + w / 2 - face * 18, y + 20);
    ctx.stroke();

    // Head and helmet.
    const hx = x + w / 2;
    const hy = y + 9;
    ctx.fillStyle = '#f0c9a2';
    ctx.beginPath();
    ctx.arc(hx, hy, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d4761';
    ctx.beginPath();
    ctx.arc(hx, hy - 2, 9, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(hx - 9, hy - 3, 18, 3);
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(hx + face * 5.5, hy - 4, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#26304a';
    ctx.fillRect(hx + face * 2.2 - 1, hy + 2, 2, 2);
    ctx.fillRect(hx + face * 6 - 1, hy + 2, 2, 2);

    if (p.mineCool > 0.06) {
      // A quick pick swing towards the pointer.
      const swing = Math.sin((0.17 - p.mineCool) / 0.17 * Math.PI) * 0.8;
      ctx.save();
      ctx.translate(hx + face * 8, y + 24);
      ctx.rotate(face * (0.7 - swing));
      ctx.fillStyle = '#8a6447';
      ctx.fillRect(0, -2, 16, 4);
      ctx.fillStyle = '#b9c2d4';
      ctx.beginPath();
      ctx.moveTo(14, -2);
      ctx.lineTo(24, -7);
      ctx.lineTo(22, 2);
      ctx.lineTo(14, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawParticles(game, view) {
    const ctx = this.ctx;
    for (const p of game.particles) {
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const size = p.size * (0.5 + a * 0.5);
      ctx.fillRect(p.x * TILE - view.x - size / 2, p.y * TILE - view.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  drawHover(game, view) {
    if (game.mode !== 'play' || !game.hover || !game.showHover) return;
    const ctx = this.ctx;
    const { tx, ty } = game.hover;
    const p = game.player;
    if (!p.canReach(tx, ty)) return;
    const id = game.world.get(tx, ty);
    const px = tx * TILE - view.x;
    const py = ty * TILE - view.y;
    const slot = p.slot();
    const valid = id !== BLOCK.AIR ? id !== BLOCK.HEART : slot.kind === 'seed' || p.count(slot.id) > 0;
    ctx.strokeStyle = valid ? 'rgba(255, 246, 210, 0.85)' : 'rgba(255, 130, 130, 0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
    ctx.fillStyle = valid ? 'rgba(255, 246, 210, 0.08)' : 'rgba(255, 100, 100, 0.06)';
    ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  }

  drawAtmosphere(game, view, dt) {
    const ctx = this.ctx;

    // Dusk tint deepens as the run goes on.
    const cycle = 0.5 + 0.5 * Math.sin(game.time * 0.02 - 1.2);
    ctx.fillStyle = `rgba(28, 18, 62, ${0.06 + cycle * 0.07})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Crumble warning: the edges breathe red as the clock runs down.
    if (game.mode === 'play' && game.crumble.nextIn < 4.5) {
      const urgency = 1 - game.crumble.nextIn / 4.5;
      const pulse = 0.5 + 0.5 * Math.sin(game.time * 9);
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.85);
      g.addColorStop(0, 'rgba(255, 60, 60, 0)');
      g.addColorStop(1, `rgba(255, 60, 60, ${0.10 + urgency * 0.22 * pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // Screen flash for pickups and big beats.
    if (game.flash > 0.001) {
      ctx.fillStyle = `rgba(255, 238, 190, ${game.flash * 0.45})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    const vignette = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(4, 6, 16, 0.55)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (game.sunFlash > 0) {
      ctx.fillStyle = `rgba(255, 214, 110, ${game.sunFlash * 0.12})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    void GOAL_SUNSTONES;
  }
}
