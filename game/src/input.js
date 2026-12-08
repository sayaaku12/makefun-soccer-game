// Input: keyboard + mouse, one job. Exposes a frame-stable snapshot the sim reads.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered keys, held until consumed (a quick tap between frames must not be lost)
    this.mouse = { x: 0, y: 0, down: false, clicked: false, clickedX: 0, clickedY: 0 };
    this.spaceHeld = false;
    this.spaceReleased = false;
    this.slidePressed = false;
    this._canvas = canvas;
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys.add(key);
      this.pressed.add(key);
      if (e.key === ' ') this.spaceHeld = true;
      if (e.key.toLowerCase() === 's' || e.key === 'ArrowDown') this.slidePressed = true;
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      if (e.key === ' ') { this.spaceHeld = false; this.spaceReleased = true; }
    };
    this._onMouseMove = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
    };
    this._onMouseDown = (e) => {
      this._onMouseMove(e);
      this.mouse.down = true;
      this.mouse.clicked = true;
      this.mouse.clickedX = this.mouse.x;
      this.mouse.clickedY = this.mouse.y;
    };
    this._onMouseUp = () => { this.mouse.down = false; };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    canvas.addEventListener('mousemove', this._onMouseMove);
    canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
  }

  /** Movement vector from WASD / arrows, normalised. */
  moveVector() {
    let x = 0, y = 0;
    if (this.keys.has('a') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('w') || this.keys.has('ArrowUp')) y -= 1;
    // 's' is slide tackle; down-arrow still moves down.
    if (this.keys.has('ArrowDown')) y += 1;
    if (x === 0 && y === 0) return { x: 0, y: 0 };
    const len = Math.hypot(x, y);
    return { x: x / len, y: y / len };
  }

  get sprint() { return this.keys.has('Shift'); }
  get curlDir() { // hold A / D while a shot flies to bend it
    let c = 0;
    if (this.keys.has('a')) c -= 1;
    if (this.keys.has('d')) c += 1;
    return c;
  }

  /** Edge-triggered key: true once per physical press, even a between-frames tap. */
  consumeKey(k) {
    if (!this.pressed.has(k)) return false;
    this.pressed.delete(k);
    return true;
  }

  /** Edge-triggered flags, consumed once per frame by the sim. */
  consumeClick() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    return { x: this.mouse.clickedX, y: this.mouse.clickedY };
  }
  consumeSpaceRelease() {
    const r = this.spaceReleased;
    this.spaceReleased = false;
    return r;
  }
  consumeSlide() {
    const s = this.slidePressed;
    this.slidePressed = false;
    return s;
  }
  endFrame() { /* clicks are consumed explicitly; nothing else to clear */ }
}
