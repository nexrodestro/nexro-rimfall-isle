// Keyboard and mouse, collected in one place. Screen point to world point conversion
// happens against the same camera the renderer used, shake included.

import { HOTBAR, TILE, VIEW_H, VIEW_W } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.just = new Set();
    this.mouse = { x: VIEW_W / 2, y: VIEW_H / 2, left: false, right: false };
    this.mouseSeen = false;
    this.mouseJust = { left: false, right: false };
    this.wheel = 0;
    this.onSelect = null;
    this.onAction = null;

    window.addEventListener('keydown', (event) => {
      const code = event.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) event.preventDefault();
      if (!this.keys.has(code)) this.just.add(code);
      this.keys.add(code);
      this.handleShortcut(code);
      if (this.onAction) this.onAction(code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.left = false;
      this.mouse.right = false;
    });

    const pointer = (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * VIEW_W;
      this.mouse.y = ((event.clientY - rect.top) / rect.height) * VIEW_H;
      this.mouseSeen = true;
    };
    canvas.addEventListener('mousemove', pointer);
    canvas.addEventListener('mousedown', (event) => {
      pointer(event);
      event.preventDefault();
      this.mouseJust[event.button === 2 ? 'right' : 'left'] = true;
      if (event.button === 2) this.mouse.right = true;
      else this.mouse.left = true;
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 2) this.mouse.right = false;
      else this.mouse.left = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.wheel += Math.sign(event.deltaY);
      },
      { passive: false },
    );
  }

  handleShortcut(code) {
    if (!this.onSelect) return;
    const digit = /^Digit([1-9])$/.exec(code);
    if (digit) this.onSelect(Number(digit[1]) - 1);
    else if (code === 'KeyQ') this.onSelect(-1);
    else if (code === 'KeyE') this.onSelect(-2);
  }

  held(code) {
    return this.keys.has(code);
  }

  pressed(code) {
    return this.just.has(code);
  }

  // Call once at the end of every frame.
  endFrame() {
    this.just.clear();
    this.mouseJust.left = false;
    this.mouseJust.right = false;
    if (this.wheel && this.onSelect) {
      for (let i = 0; i < Math.abs(this.wheel); i += 1) this.onSelect(this.wheel > 0 ? -2 : -1);
    }
    this.wheel = 0;
  }

  selectSlot(index) {
    const n = HOTBAR.length;
    this.selectedIndex = ((index % n) + n) % n;
  }

  // Tile under the pointer, using the camera the last frame was drawn with.
  tile(view) {
    return {
      tx: Math.floor((this.mouse.x + view.x) / TILE),
      ty: Math.floor((this.mouse.y + view.y) / TILE),
    };
  }
}
