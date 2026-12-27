import type { Media } from "../types";
import { CineLite, type Player, type EventData } from "./player";
export function parseLink(value: string): Media {
  const url = new URL(value.trim());
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const base = { id: 1, episode: 1, season: 1 };
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error("Use a public HTTPS link");
  if (["youtu.be", "youtube.com", "youtube-nocookie.com"].includes(host)) {
    const source =
      host === "youtu.be"
        ? parts[0]
        : (url.searchParams.get("v") ??
          (["embed", "shorts", "live"].includes(parts[0]) ? parts[1] : ""));
    if (!source || !/^[\w-]{11}$/.test(source))
      throw Error("Paste a YouTube video or Shorts link");
    return { ...base, kind: "youtube", source, title: "YouTube" };
  }
  if (["vimeo.com", "player.vimeo.com"].includes(host)) {
    const source = parts.find((x) => /^\d{1,15}$/.test(x));
    if (!source) throw Error("Paste a public Vimeo video link");
    return { ...base, kind: "vimeo", source, title: "Vimeo" };
  }
  if (url.protocol !== "https:" || url.href.length > 4095)
    throw Error("Use a public HTTPS video URL");
  const path = url.pathname.toLowerCase();
  return {
    ...base,
    kind: path.endsWith(".m3u8")
      ? "hls"
      : path.endsWith(".mpd")
        ? "dash"
        : "video",
    source: url.href,
    title: parts.at(-1)?.slice(0, 100) || host,
  };
}
export function cine(m: Media) {
  return ["movie", "tv", "anime"].includes(m.kind);
}
let yt: Promise<void> | undefined;
function youtube() {
  if (window.YT?.Player) return Promise.resolve();
  return (yt ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    Object.assign(window, { onYouTubeIframeAPIReady: () => resolve() });
    script.onerror = () => {
      yt = undefined;
      reject(Error("YouTube unavailable"));
    };
    document.head.append(script);
  }));
}
type Hooks = {
  ready: () => void;
  emit: (e: EventData) => void;
  error: (s: string) => void;
  file: () => File | undefined;
};
export class Deck implements Player {
  root: HTMLElement;
  hooks: Hooks;
  private embedded?: CineLite;
  private version = 0;
  private release = () => {};
  private control?: (playing: boolean) => void;
  private playing = false;
  private waitingForPlay = false;
  private retried = false;
  private playerResponded = false;
  position?: () => number;
  seek?: (seconds: number) => void;
  constructor(el: HTMLElement, hooks: Hooks) {
    this.root = el;
    this.hooks = hooks;
  }
  destroy() {
    this.version++;
    this.release();
    this.release = () => {};
    this.root.replaceChildren();
    this.embedded = undefined;
    this.waitingForPlay = false;
    this.retried = false;
    this.playerResponded = false;
    this.control = undefined;
    this.position = undefined;
    this.seek = undefined;
    this.playing = false;
  }
  receive(event: MessageEvent, media: Media) {
    const message = this.embedded?.receive(event, media);
    // The iframe document can finish loading before the player listens for
    // commands. Retry once on its first state report, never on later pauses.
    if (message?.type === "state") {
      this.playing = message.playing;
      if (message.playing) this.waitingForPlay = false;
      else if (!this.playerResponded && this.waitingForPlay && !this.retried) {
        this.retried = true;
        this.embedded?.action("play");
      }
      this.playerResponded = true;
    }
    return message;
  }
  quality(q: string) {
    this.embedded?.quality(q);
  }
  action(a: "play" | "pause" | "toggle") {
    if (this.embedded) {
      this.waitingForPlay = a === "play";
      this.embedded.action(a);
    } else this.control?.(a === "toggle" ? !this.playing : a === "play");
  }
  load(m: Media, t: number) {
    this.destroy();
    const version = this.version;
    this.mount(m, t, version).catch(() => {
      if (this.version === version)
        this.hooks.error("Unable to load this source");
    });
  }
  private async mount(m: Media, t: number, version: number) {
    const active = () => version === this.version;
    const fail = () => {
      if (active())
        this.hooks.error(
          "Video unavailable · check link or embedding permissions",
        );
    };
    const ready = () => {
      if (active()) this.hooks.ready();
    };
    const state = (playing: boolean) => {
      if (active()) {
        this.playing = playing;
        this.hooks.emit({ type: "state", playing });
      }
    };
    const progress = (time: number) => {
      if (active() && Number.isFinite(time) && time >= 0)
        this.hooks.emit({
          type: "progress",
          value: {
            mediaId: m.id,
            currentTime: time,
            updatedAt: Date.now(),
            progress: 0,
            duration: 0,
            completed: false,
          },
        });
    };
    if (cine(m)) {
      const frame = document.createElement("iframe");
      frame.setAttribute("aria-label", m.title || "Video player");
      frame.allow =
        "autoplay; fullscreen; encrypted-media; picture-in-picture; presentation";
      frame.referrerPolicy = "no-referrer";
      frame.sandbox.add(
        "allow-scripts",
        "allow-same-origin",
        "allow-presentation",
      );
      frame.setAttribute("fetchpriority", "high");
      frame.onload = ready;
      this.embedded = new CineLite(frame);
      this.embedded.load(m, t);
      this.root.append(frame);
      return;
    }
    if (m.kind === "youtube") {
      await youtube();
      if (!active()) return;
      const holder = document.createElement("div");
      this.root.append(holder);
      let timer = 0;
      const player = new YT.Player(holder, {
        videoId: m.source,
        playerVars: {
          playsinline: 1,
          origin: location.origin,
          start: Math.floor(t),
        },
        events: {
          onReady: () => {
            if (!active()) return;
            this.control = (play) =>
              play ? player.playVideo() : player.pauseVideo();
            this.position = () => player.getCurrentTime();
            this.seek = (time) => player.seekTo(time, true);
            timer = window.setInterval(
              () => progress(player.getCurrentTime()),
              750,
            );
            ready();
          },
          onStateChange: (e) => {
            if ([0, 1, 2].includes(e.data)) {
              state(e.data === 1);
              progress(player.getCurrentTime());
            }
          },
          onError: fail,
        },
      });
      this.release = () => {
        clearInterval(timer);
        player.destroy();
      };
      return;
    }
    if (m.kind === "vimeo") {
      const { default: Vimeo } = await import("@vimeo/player");
      if (!active()) return;
      const holder = document.createElement("div");
      this.root.append(holder);
      const player = new Vimeo(holder, { id: Number(m.source), dnt: true });
      this.release = () => {
        void player.destroy().catch(() => {});
      };
      await player.ready();
      if (!active()) return;
      this.control = (play) => {
        void (play ? player.play() : player.pause()).catch(() =>
          this.hooks.error("Press play in the player"),
        );
      };
      this.seek = (time) => {
        void player.setCurrentTime(time).catch(fail);
      };
      player.on("play", () => state(true));
      player.on("pause", () => state(false));
      player.on("ended", () => state(false));
      player.on("timeupdate", (e) => progress(e.seconds));
      player.on("error", fail);
      ready();
      return;
    }
    const video = document.createElement("video");
    video.playsInline = true;
    video.controls = true;
    video.preload = "metadata";
    this.root.append(video);
    let release = () => {};
    this.release = () => {
      release();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
    video.onplay = () => state(true);
    video.onpause = () => state(false);
    video.onseeked = video.ontimeupdate = () => progress(video.currentTime);
    video.onerror = fail;
    video.onloadedmetadata = () => {
      if (!active()) return;
      this.control = (play) =>
        play
          ? void video
              .play()
              .catch(() => this.hooks.error("Press play in the player"))
          : video.pause();
      this.position = () => video.currentTime;
      this.seek = (time) => {
        if (Math.abs(video.currentTime - time) > 0.15) video.currentTime = time;
      };
      ready();
    };
    const src = m.source ?? "";
    if (m.kind === "local") {
      const file = this.hooks.file();
      if (!file || file.name !== m.title) {
        this.hooks.error("Open your copy of this file");
        return;
      }
      const url = URL.createObjectURL(file);
      release = () => URL.revokeObjectURL(url);
      video.src = url;
    } else if (
      m.kind === "hls" &&
      !video.canPlayType("application/vnd.apple.mpegurl")
    ) {
      const { default: Hls } = await import("hls.js");
      if (!active()) return;
      const hls = new Hls();
      release = () => hls.destroy();
      hls.on(Hls.Events.ERROR, (_, e) => {
        if (e.fatal) fail();
      });
      hls.attachMedia(video);
      hls.loadSource(src);
    } else if (m.kind === "dash") {
      const { MediaPlayer } = await import("dashjs");
      if (!active()) return;
      const player = MediaPlayer().create();
      release = () => player.reset();
      player.initialize(video, src, false);
    } else video.src = src;
  }
}
