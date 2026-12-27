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
it("resync avoids speculative CineLite reloads and waits locally when ahead", () => {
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

it("corrects a measured lag once and does not reload repeatedly while buffering", () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  try {
    const { sync, p, player } = setup(false);
    vi.advanceTimersByTime(1400);
    sync.ready();
    sync.accept({
      type: "progress",
      value: {
        mediaId: 12,
        currentTime: 40,
        updatedAt: Date.now(),
        duration: 100,
        progress: 40,
        completed: false,
      },
    });
    sync.apply(p, false, true, true);
    expect(player.load).toHaveBeenCalledTimes(2);
    expect(vi.mocked(player.load).mock.lastCall![1]).toBeGreaterThan(51);
    sync.apply(p, false, true, true);
    expect(player.load).toHaveBeenCalledTimes(2);
    sync.destroy();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
it("reads the live media clock when the last progress report is stale", () => {
  vi.useFakeTimers();
  try {
    const { sync, p, player } = setup(true);
    player.position = () => 10;
    sync.apply(p, false, true, true);
    expect(player.seek).toHaveBeenCalledWith(50);
    sync.destroy();
  } finally {
    vi.useRealTimers();
  }
});

it("sends the latest host sample before resync and debounces clicks", () => {
  vi.useFakeTimers();
  try {
    const { sync, player, send } = setup(true);
    sync.host = true;
    vi.advanceTimersByTime(3000);
    player.position = () => 72;
    sync.requestSync();
    sync.requestSync();
    expect(send.mock.calls).toEqual([
      [{ type: "PLAYBACK_PROGRESS", revision: 1, position: 72 }],
      [{ type: "PLAYBACK_SYNC" }],
    ]);
    sync.destroy();
  } finally {
    vi.useRealTimers();
  }
});

it("starts the selected movie without advancing the room during buffering", () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  try {
    const { sync, p, player, send } = setup(false);
    sync.allowed = true;
    const selected = {
      ...p,
      playing: false,
      position: 0,
      revision: 2,
      media: { ...p.media!, id: 13 },
    };
    sync.apply(selected, true);
    sync.ready();
    expect(player.action).toHaveBeenCalledWith("play");
    sync.accept({ type: "state", playing: true });
    const progress = (t: number) =>
      sync.accept({
        type: "progress",
        value: {
          mediaId: 13,
          currentTime: t,
          duration: 100,
          updatedAt: Date.now(),
          progress: t,
          completed: false,
        },
      });
    progress(0);
    vi.advanceTimersByTime(9000);
    expect(send).not.toHaveBeenCalled();
    progress(1.2);
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: "PLAYBACK_PLAY",
      position: 1.2,
      revision: 2,
    });
    sync.destroy();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
