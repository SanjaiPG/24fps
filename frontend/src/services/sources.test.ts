import { it, expect, vi } from "vitest";
import { parseLink } from "./sources";
import { Clock } from "../utils/clock";
import { Sync } from "./sync";
import type { Player } from "./player";
import type { Playback } from "../types";
it("routes supported links and rejects unsafe protocols", () => {
  for (const url of [
    "https://youtu.be/abcdefghijk?t=10",
    "https://www.youtube.com/watch?v=abcdefghijk",
    "https://youtube.com/shorts/abcdefghijk",
  ])
    expect(parseLink(url)).toMatchObject({
      kind: "youtube",
      source: "abcdefghijk",
    });
  expect(parseLink("https://vimeo.com/123456").kind).toBe("vimeo");
  for (const [ext, kind] of [
    ["mpd", "dash"],
    ["m3u8", "hls"],
    ["mp4", "video"],
    ["webm", "video"],
  ])
    expect(parseLink("https://media.example/movie." + ext + "?x=1").kind).toBe(
      kind,
    );
  for (const url of [
    "javascript:alert(1)",
    "https://youtube.com/watch?v=bad",
    "file:///video.mp4",
    "http://example.com/movie.mp4",
  ])
    expect(() => parseLink(url)).toThrow();
});
function setup(seekable: boolean) {
  const player: Player = {
    action: vi.fn(),
    load: vi.fn(),
    quality: vi.fn(),
    receive: () => undefined,
    seek: seekable ? vi.fn() : undefined,
  };
  const p: Playback = {
    media: { kind: "movie", id: 12, season: 1, episode: 1 },
    playing: true,
    timestamp: Date.now(),
    position: 50,
    revision: 1,
  };
  const send = vi.fn(),
    status = vi.fn(),
    sync = new Sync(player, new Clock(), send, status);
  sync.apply(p);
  sync.accept({ type: "state", playing: true });
  return { sync, p, send, status, player };
}
it("resync never reloads CineLite and can hold an ahead participant locally", () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  try {
    const { sync, p, player, send, status } = setup(false);
    sync.apply(p, false, true, true);
    sync.sample(42);
    sync.apply(p, false, true, true);
    expect(status).toHaveBeenLastCalledWith(expect.stringContaining("Jump"));
    sync.sample(54);
    sync.apply(p, false, true, true);
    expect(player.action).toHaveBeenCalledWith("pause");
    sync.accept({ type: "state", playing: false });
    vi.advanceTimersByTime(4000);
    expect(player.action).toHaveBeenLastCalledWith("play");
    expect(send).not.toHaveBeenCalled();
    expect(player.load).toHaveBeenCalledTimes(1);
    sync.destroy();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
it("uses a live seek on supported players and preserves the mounted instance", () => {
  vi.useFakeTimers();
  try {
    const { sync, p, player } = setup(true);
    sync.sample(20);
    sync.apply(p, false, true, true);
    expect(player.seek).toHaveBeenCalledWith(50);
    expect(player.load).toHaveBeenCalledTimes(1);
    sync.destroy();
  } finally {
    vi.useRealTimers();
  }
});
