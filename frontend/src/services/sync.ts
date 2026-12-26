import type { Playback, Send, Media } from "../types";
import type { Player } from "./player";
import type { Clock } from "../utils/clock";
export class Sync {
  p?: Playback;
  player: Player;
  clock: Clock;
  send: Send;
  status: (s: string) => void;
  quality = "720p";
  allowed = false;
  host = false;
  running = false;
  pos = 0;
  sampled = 0;
  lastLoad = -Infinity;
  guard = 0;
  private awaitingState = false;
  strikes = 0;
  private attempts = 0;
  timer?: number;
  check?: number;
  correction?: number;
  threshold = Math.max(1, Number(import.meta.env.VITE_DRIFT_SECONDS) || 6);
  cooldown =
    Math.max(5, Number(import.meta.env.VITE_RELOAD_SECONDS) || 30) * 1000;
  constructor(
    player: Player,
    clock: Clock,
    send: Send,
    status: (s: string) => void,
  ) {
    this.player = player;
    this.clock = clock;
    this.send = send;
    this.status = status;
  }
  local() {
    return this.pos + (this.running ? (Date.now() - this.sampled) / 1000 : 0);
  }
  sample(t: number) {
    this.pos = t;
    this.sampled = Date.now();
  }
  destroy() {
    clearTimeout(this.correction);
    this.correction = undefined;
    clearTimeout(this.timer);
    clearTimeout(this.check);
  }
  private correctDrift() {
    if (this.correction !== undefined) return;
    if (this.attempts >= 2) {
      this.status("Still out of sync · use Resync");
      return;
    }
    const wait = this.cooldown - (Date.now() - this.lastLoad);
    if (wait > 0) {
      this.status("Drift detected · reload pending");
      this.correction = window.setTimeout(() => {
        this.correction = undefined;
        this.correctDrift();
      }, wait);
      return;
    }
    if (!this.p?.media) return;
    const expected = this.clock.expected(this.p);
    if (Math.abs(expected - this.local()) > this.threshold) {
      this.attempts++;
      this.load(this.p.media, expected);
    }
  }
  load(m: Media, t: number) {
    this.destroy();
    this.lastLoad = Date.now();
    this.guard = this.lastLoad + 2500;
    this.awaitingState = true;
    this.strikes = 0;
    this.running = false;
    this.sample(t);
    this.player.load(m, t);
    this.status("Loading at " + Math.floor(t) + "s");
  }
  ready() {
    this.player.quality(this.quality);
    this.command();
  }
  command() {
    if (!this.p) return;
    const playing = this.p.playing;
    this.guard = Date.now() + 1600;
    this.awaitingState = true;
    this.player.action(playing ? "play" : "pause");
    this.status(playing ? "Starting…" : "Paused");
    clearTimeout(this.check);
    if (playing)
      this.check = window.setTimeout(() => {
        if (!this.running) this.status("Press play in the player");
      }, 2500);
  }
  apply(p: Playback, self = false, seek = false, manual = false) {
    const before = this.p;
    this.p = p;
    if (!p.media) return;
    const t = this.clock.expected(p);
    if (
      !before ||
      JSON.stringify(before.media) !== JSON.stringify(p.media) ||
      manual
    ) {
      this.attempts = 0;
      this.load(p.media, t);
      return;
    }
    if (self && this.running === p.playing) {
      this.status(p.playing ? "In sync" : "Paused");
      return;
    }
    clearTimeout(this.timer);
    if (
      Math.abs(t - this.local()) > this.threshold &&
      (seek || before.revision !== p.revision)
    ) {
      const attempts = this.attempts;
      this.correctDrift();
      if (this.attempts !== attempts) return;
    }
    if (this.running !== p.playing) this.command();
  }
  event = (e: MessageEvent) => {
    const p = this.p;
    if (!p?.media) return;
    const data = this.player.receive(e, p.media);
    if (!data) return;
    const now = Date.now();
    if (data.type === "change") {
      if (JSON.stringify(data.media) === JSON.stringify(p.media)) return;
      if (this.allowed)
        this.send({
          type: "MEDIA_CHANGED",
          media: data.media,
          revision: p.revision,
        });
      else if (now - this.lastLoad > this.cooldown)
        this.load(p.media, this.clock.expected(p));
      return;
    }
    if (data.type === "exit") {
      this.status("Player closed · Resync to reopen");
      if (this.allowed && p.playing)
        this.send({
          type: "PLAYBACK_PAUSE",
          position: this.local(),
          revision: p.revision,
        });
      return;
    }
    if (data.type === "state") {
      this.sample(this.local());
      this.running = data.playing;
      clearTimeout(this.timer);
      if (this.running === p.playing) {
        this.awaitingState = false;
        this.status(this.running ? "In sync" : "Paused");
        return;
      }
      if (!this.allowed || (now < this.guard && this.awaitingState)) {
        if (!this.awaitingState || now >= this.guard) this.command();
        if (p.playing) this.status("Press play in the player");
        return;
      }
      this.timer = window.setTimeout(
        () =>
          this.send({
            type: this.running ? "PLAYBACK_PLAY" : "PLAYBACK_PAUSE",
            position: this.local(),
            revision: p.revision,
          }),
        150,
      );
      return;
    }
    const t = data.value.currentTime,
      jump = Math.abs(this.local() - t);
    this.sample(t);
    if (now < this.guard || this.running !== p.playing) return;
    const drift = Math.abs(this.clock.expected(p) - t);
    if (drift <= this.threshold) this.attempts = 0;
    if (this.allowed && (this.host || jump > this.threshold)) {
      this.send({
        type: "PLAYBACK_PROGRESS",
        position: t,
        revision: p.revision,
      });
      return;
    }
    this.strikes = drift > this.threshold ? this.strikes + 1 : 0;
    this.status(
      this.strikes
        ? "Drift " + Math.round(drift) + "s"
        : p.playing
          ? "In sync"
          : "Paused",
    );
    if (this.strikes >= 2 || (!p.playing && this.strikes)) this.correctDrift();
  };
}
