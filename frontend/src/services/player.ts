import type { Media } from "../types";
export type Progress = {
  mediaId: string | number;
  currentTime: number;
  duration: number;
  progress: number;
  completed: boolean;
  season?: number;
  episode?: number;
  updatedAt: string | number;
};
export type EventData =
  | { type: "progress"; value: Progress }
  | { type: "state"; playing: boolean }
  | { type: "change"; media: Media }
  | { type: "exit" };
export interface Player {
  position?(): number;
  seek?(seconds: number): void;
  load(media: Media, time: number): void;
  action(action: "play" | "pause" | "toggle"): void;
  quality(value: string): void;
  receive(event: MessageEvent, media: Media): EventData | undefined;
}
const origin = "https://embed.cinelite.st";
export function url(m: Media, t: number) {
  const path =
    m.kind === "movie"
      ? m.id
      : m.kind === "tv"
        ? ["tv", m.id, m.season, m.episode].join("/")
        : ["anime", m.id, m.episode].join("/");
  return origin + "/" + path + "?ui=channel&t=" + Math.max(0, Math.floor(t));
}
export class CineLite implements Player {
  frame: HTMLIFrameElement;
  constructor(frame: HTMLIFrameElement) {
    this.frame = frame;
  }
  load(media: Media, time: number) {
    this.frame.src = url(media, time);
  }
  action(action: "play" | "pause" | "toggle") {
    this.frame.contentWindow?.postMessage(
      { type: "CINELITE_CMD", action },
      origin,
    );
  }
  quality(preferredQuality: string) {
    this.frame.contentWindow?.postMessage(
      { type: "CINELITE_SYNC_SETTINGS", preferredQuality },
      origin,
    );
  }
  receive(event: MessageEvent, m: Media): EventData | undefined {
    if (
      event.origin !== origin ||
      !event.source ||
      event.source !== this.frame.contentWindow
    )
      return;
    const data = event.data;
    if (!data || typeof data !== "object") return;
    const p = data.payload ?? data.data ?? data;
    if (!p || typeof p !== "object") return;
    switch (data.type) {
      case "CINELITE_PLAYBACK_PROGRESS":
        if (
          Number.isFinite(p.currentTime) &&
          p.currentTime >= 0 &&
          p.currentTime <= 604800 &&
          String(p.mediaId) === String(m.id) &&
          (m.kind === "movie" ||
            ((!p.episode || p.episode === m.episode) &&
              (m.kind !== "tv" || !p.season || p.season === m.season)))
        )
          return { type: "progress", value: p };
        break;
      case "CINELITE_PLAYER_STATE":
        if (typeof p.playing === "boolean")
          return { type: "state", playing: p.playing };
        break;
      case "CINELITE_EXIT_PLAYER":
        return { type: "exit" };
      case "CINELITE_EPISODE_CHANGED":
      case "CINELITE_MEDIA_CHANGED": {
        const kind = p.mediaType ?? p.kind ?? m.kind;
        const id = Number(p.mediaId ?? p.id ?? m.id),
          season = kind === "tv" ? Number(p.season ?? m.season) : 1,
          episode = kind === "movie" ? 1 : Number(p.episode ?? m.episode);
        if (
          ["movie", "tv", "anime"].includes(kind) &&
          [id, season, episode].every((n) => Number.isInteger(n) && n > 0) &&
          id <= 4294967295 &&
          season <= 65535 &&
          episode <= 65535
        )
          return { type: "change", media: { kind, id, season, episode } };
      }
    }
  }
}
