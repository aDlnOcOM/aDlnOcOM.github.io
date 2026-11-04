/** Monotonic elapsed-time clock: background tab throttling cannot grant extra time. */
export class BlitzClock {
  constructor(now = () => performance.now(), initial = 180000, increment = 2000) {
    this.now = now; this.initial = initial; this.increment = increment; this.reset();
  }
  reset() {
    this.remaining = { w: this.initial, b: this.initial };
    this.active = null; this.at = this.now(); this.history = [{ ...this.remaining }];
  }
  read() {
    const values = { ...this.remaining };
    if (this.active) values[this.active] = Math.max(0, values[this.active] - (this.now() - this.at));
    return values;
  }
  flag() {
    return this.active && this.read()[this.active] <= 0 ? this.active : null;
  }
  move(color, next) {
    const flagged = this.flag();
    this.remaining = this.read();
    if (flagged) return flagged;
    this.remaining[color] += this.increment;
    this.active = next; this.at = this.now();
    this.history.push({ ...this.remaining });
    return null;
  }
  undo(count, turn) {
    this.remaining = { ...this.history[count] };
    this.history = this.history.slice(0, count + 1);
    this.active = count ? turn : null; this.at = this.now();
  }
  stop() { this.remaining = this.read(); this.active = null; }
}

export function clockText(milliseconds) {
  const seconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
