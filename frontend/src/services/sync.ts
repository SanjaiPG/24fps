import type { Playback, Send, Media } from "../types";
import type { Player, EventData } from "./player";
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
  private resume?: number;
  private lastReady = 0;
  private startingRevision?: number;
  private progressAt = -Infinity;
  private lastJump = -Infinity;
  private lastCorrection = -Infinity;
  private loadReported = false;
  private lastRequest = -Infinity;
  private loadSeconds = 1;
  private cancelHold() {
    clearTimeout(this.resume);
    this.resume = undefined;
  }
  private align(manual: boolean) {
    const p = this.p;
    if (!p?.media) return;
    const measured = this.player.position?.();
    if (measured !== undefined && Number.isFinite(measured))
      this.sample(measured);
    const target = this.clock.expected(p),
      delta = this.local() - target;
    if (this.player.seek) {
      if (Math.abs(delta) > 0.35) {
        this.guard = Date.now() + 1000;
        this.lastCorrection = Date.now();
        this.player.seek(target);
        this.sample(target);
      }
    } else if (Math.abs(delta) > 0.9) {
      if (p.playing && delta > 0 && delta < 30) {
        this.cancelHold();
        this.resume = window.setTimeout(() => {
          this.resume = undefined;
          this.command();
        }, delta * 1000);
        this.player.action("pause");
        this.status("Waiting for room · " + Math.ceil(delta) + "s");
        return;
      }
      if (manual) {
        // Never discard a loading player based on a projected timestamp alone.
        const fresh =
          this.progressAt >= this.lastLoad &&
          (!this.running || Date.now() - this.progressAt < 8000);
        if (
          fresh &&
          Math.abs(delta) >= 2 &&
          Date.now() - this.lastJump >= this.cooldown
        ) {
          this.jump();
        } else {
          if (this.running !== p.playing) this.command();
          this.status(
            !fresh
              ? "Waiting for player · Jump to reload"
              : "Offset " + delta.toFixed(1) + "s · Jump to reload",
          );
        }
        return;
      }
      this.correctDrift();
      return;
    }
    if (this.running !== p.playing) this.command();
    else this.status(p.playing ? "In sync" : "Paused");
  }
  requestSync() {
    const p = this.p;
    const now = Date.now();
    if (!p?.media || now - this.lastRequest < 1000) return;
    this.lastRequest = now;
    // Ordered WebSocket delivery lets the server incorporate a fresh host
    // sample before distributing the authoritative timeline to the room.
    if (
      this.host &&
      this.running === p.playing &&
      now >= this.guard &&
      this.resume === undefined
    ) {
      const time = this.player.position?.();
      if (
        (time !== undefined && Number.isFinite(time)) ||
        now - this.progressAt < 8000
      ) {
        this.send({
          type: "PLAYBACK_PROGRESS",
          revision: p.revision,
          position:
            time !== undefined && Number.isFinite(time) ? time : this.local(),
        });
      }
    }
    this.status("Checking timing…");
    this.send({ type: "PLAYBACK_SYNC" });
  }
  jump() {
    if (!this.p?.media) return;
    if (Date.now() - this.lastJump < 2500) return;
    const t = this.clock.expected(this.p);
    this.load(this.p.media, t + (this.p.playing ? this.loadSeconds : 0));
    this.lastJump = this.lastLoad;
  }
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
    this.cancelHold();
    clearTimeout(this.correction);
    this.correction = undefined;
    clearTimeout(this.timer);
    clearTimeout(this.check);
  }
  private correctDrift() {
    if (this.player.seek) {
      if (Date.now() - this.lastCorrection < 2000) return;
      this.align(false);
      return;
    }
    // An ahead CineLite client can wait without reloading or changing room state.
    if (this.p?.playing && this.resume === undefined) {
      const lead = this.local() - this.clock.expected(this.p);
      if (lead > 0.9 && lead < 30) {
        this.align(false);
        return;
      }
    }
    if (this.correction !== undefined) return;
    if (this.attempts >= 2) {
      this.status("Still out of sync · use Jump");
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
      this.jump();
    }
  }
  load(m: Media, t: number) {
    this.destroy();
    this.startingRevision = undefined;
    this.lastLoad = Date.now();
    this.progressAt = -Infinity;
    this.loadReported = false;
    this.lastReady = 0;
    this.guard = this.lastLoad + 2500;
    this.awaitingState = true;
    this.strikes = 0;
    this.running = false;
    this.sample(t);
    this.player.load(m, t);
    this.status("Loading at " + Math.floor(t) + "s");
  }
  ready() {
    this.lastReady = Date.now();
    this.loadSeconds = Math.min(
      6,
      Math.max(0.3, (this.lastReady - this.lastLoad) / 1000),
    );
    if (this.player.seek && this.p) {
      const t = this.clock.expected(this.p);
      this.player.seek(t);
      this.sample(t);
    }
    this.player.quality(this.quality);
    if (this.startingRevision !== undefined && this.running) return;
    this.command();
  }
  command() {
    if (!this.p) return;
    const playing =
      this.p.playing ||
      (this.allowed && this.startingRevision === this.p.revision);
    this.guard = Date.now() + (this.player.seek ? 400 : 1600);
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
    if (
      manual &&
      this.resume !== undefined &&
      p.playing &&
      before?.revision === p.revision
    )
      return;
    if (manual || seek || !p.playing) this.cancelHold();
    const t = this.clock.expected(p);
    if (!before || JSON.stringify(before.media) !== JSON.stringify(p.media)) {
      this.attempts = 0;
      this.lastJump = -Infinity;
      this.lastCorrection = -Infinity;
      this.lastRequest = -Infinity;
      this.load(p.media, t);
      // Only a newly selected movie starts locally. Guests and reconnects
      // follow the room, whose clock stays stopped during initial buffering.
      if (self && this.allowed && !p.playing)
        this.startingRevision = p.revision;
      return;
    }
    if (this.startingRevision !== p.revision || !this.allowed)
      this.startingRevision = undefined;
    if (this.startingRevision !== undefined) return;
    if (manual) {
      clearTimeout(this.timer);
      clearTimeout(this.correction);
      this.correction = undefined;
      this.strikes = 0;
      this.align(true);
      return;
    }
    if (this.resume !== undefined) return;
    if (
      !self &&
      this.player.seek &&
      (seek || Math.abs(t - this.local()) > 1.5)
    ) {
      this.align(false);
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
      if (this.attempts !== attempts || this.resume !== undefined) return;
    }
    if (this.running !== p.playing) this.command();
  }
  event = (e: MessageEvent) => {
    const p = this.p;
    if (!p?.media) return;
    const data = this.player.receive(e, p.media);
    if (!data) return;
    this.accept(data);
  };
  accept(data: EventData) {
    const p = this.p;
    if (!p?.media) return;
    const now = Date.now();
    if (data.type === "change") {
      if (
        data.media.id === p.media.id &&
        data.media.kind === p.media.kind &&
        data.media.season === p.media.season &&
        data.media.episode === p.media.episode
      )
        return;
      if (this.allowed)
        this.send({
          type: "MEDIA_CHANGED",
          media: {
            ...data.media,
            title: data.media.id === p.media.id ? p.media.title : undefined,
          },
          revision: p.revision,
        });
      else if (now - this.lastLoad > this.cooldown)
        this.load(p.media, this.clock.expected(p));
      return;
    }
    if (data.type === "exit") {
      this.status("Player closed · Jump to reopen");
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
      if (this.startingRevision === p.revision && this.allowed) {
        // The provider can report playing while it is still resolving a
        // source at 0:00. Don't start the shared timeline on intent alone.
        if (data.playing) this.status("Starting…");
        return;
      }
      if (this.resume !== undefined) return;
      clearTimeout(this.timer);
      if (this.running === p.playing) {
        this.awaitingState = false;
        const drift = Math.abs(this.clock.expected(p) - this.local());
        this.status(
          drift > 1.5
            ? "Checking timing…"
            : this.running
              ? "In sync"
              : "Paused",
        );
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
    this.progressAt = now;
    if (this.startingRevision === p.revision && this.allowed) {
      if (this.running && t > 0 && !data.value.completed) {
        clearTimeout(this.check);
        this.startingRevision = undefined;
        this.send({ type: "PLAYBACK_PLAY", position: t, revision: p.revision });
      }
      return;
    }
    if (
      !this.loadReported &&
      this.lastReady &&
      p.playing &&
      !this.player.seek
    ) {
      this.loadReported = true;
      // Only learn from a recent jump. A user seek must not inflate startup cost.
      const lag = this.clock.expected(p) - t;
      if (
        this.lastJump === this.lastLoad &&
        Math.abs(lag) < 15 &&
        now - this.lastLoad < 15000
      )
        this.loadSeconds = Math.max(
          0.3,
          Math.min(12, (now - this.lastLoad) / 1000, this.loadSeconds + lag),
        );
    }
    if (this.resume !== undefined) return;
    if (now < this.guard || this.running !== p.playing) return;
    const drift = Math.abs(this.clock.expected(p) - t);
    if (drift <= this.threshold) {
      this.attempts = 0;
      clearTimeout(this.correction);
      this.correction = undefined;
    }
    if (
      this.allowed &&
      (this.host || jump > (this.player.seek ? 1.5 : this.threshold))
    ) {
      this.send({
        type: "PLAYBACK_PROGRESS",
        position: t,
        revision: p.revision,
      });
      return;
    }
    this.strikes =
      drift > (this.player.seek ? 1.5 : this.threshold) ? this.strikes + 1 : 0;
    this.status(
      this.strikes
        ? "Drift " + Math.round(drift) + "s"
        : p.playing
          ? "In sync"
          : "Paused",
    );
    if (this.strikes >= 2 || (!p.playing && this.strikes)) this.correctDrift();
  }
}
