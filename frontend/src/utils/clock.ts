import type { Playback } from "../types";
export class Clock {
  offset = 0;
  best = Infinity;
  observe(now: number, at?: number) {
    const arrival = Date.now();
    const delay = at === undefined ? Infinity : Math.max(0, arrival - at);
    if (delay <= this.best) {
      this.best = delay;
      this.offset = now - arrival + (Number.isFinite(delay) ? delay / 2 : 0);
    }
  }
  expected(p: Playback) {
    return (
      p.position +
      (p.playing
        ? Math.max(0, Date.now() + this.offset - p.timestamp) / 1000
        : 0)
    );
  }
}
