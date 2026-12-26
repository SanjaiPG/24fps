import { expect, it, vi } from "vitest";
import { CineLite, url } from "./player";
import { Sync } from "./sync";
import { Clock } from "../utils/clock";
const media = { kind: "movie" as const, id: 157336, season: 1, episode: 1 };
const origin = "https://embed.cinelite.st";
function fixture() {
  const source = { postMessage: vi.fn() };
  const frame = {
    contentWindow: source,
    src: "",
  } as unknown as HTMLIFrameElement;
  const event = (data: unknown) =>
    ({ origin, source, data }) as unknown as MessageEvent;
  return { player: new CineLite(frame), source, event, frame };
}
it("formats all authorized paths and confines commands to CineLite", () => {
  const { player, source } = fixture();
  expect(url(media, 1.8)).toBe(origin + "/157336?ui=channel&t=1");
  expect(url({ ...media, kind: "tv" }, 0)).toContain(
    "/tv/157336/1/1?ui=channel&t=0",
  );
  expect(url({ ...media, kind: "anime" }, 5)).toContain(
    "/anime/157336/1?ui=channel&t=5",
  );
  player.action("pause");
  player.quality("720p");
  expect(source.postMessage.mock.calls).toEqual([
    [{ type: "CINELITE_CMD", action: "pause" }, origin],
    [{ type: "CINELITE_SYNC_SETTINGS", preferredQuality: "720p" }, origin],
  ]);
});
it("validates the sender and handles all five events", () => {
  const { player, event } = fixture();
  const e = event({ type: "CINELITE_PLAYER_STATE", playing: true });
  expect(player.receive(e, media)).toEqual({ type: "state", playing: true });
  expect(player.receive({ ...e, source: null }, media)).toBeUndefined();
  expect(
    player.receive({ ...e, origin: origin + ".example" }, media),
  ).toBeUndefined();
  const read = (type: string, payload: unknown) =>
    player.receive(event({ type: "CINELITE_" + type, payload }), {
      ...media,
      kind: "tv",
    });
  expect(
    read("PLAYBACK_PROGRESS", { mediaId: media.id, currentTime: 15 })?.type,
  ).toBe("progress");
  expect(
    read("PLAYBACK_PROGRESS", { mediaId: media.id, currentTime: -1 }),
  ).toBeUndefined();
  expect(read("EPISODE_CHANGED", { episode: 2 })?.type).toBe("change");
  expect(read("MEDIA_CHANGED", { mediaId: 8 })?.type).toBe("change");
  expect(read("EXIT_PLAYER", {})?.type).toBe("exit");
});
it("projects room time, suppresses remote echoes and rate limits reloads", () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  try {
    const { player, event, frame } = fixture(),
      send = vi.fn(),
      clock = new Clock();
    const sync = new Sync(player, clock, send, vi.fn());
    const now = Date.now();
    clock.observe(now + 900, now - 200);
    sync.apply({
      media,
      position: 20,
      timestamp: now - 1000,
      revision: 1,
      playing: true,
    });
    expect(frame.src).toContain("&t=22");
    sync.allowed = true;
    sync.ready();
    sync.event(event({ type: "CINELITE_PLAYER_STATE", playing: true }));
    vi.advanceTimersByTime(3000);
    expect(send).not.toHaveBeenCalled();
    sync.allowed = false;
    const progress = event({
      type: "CINELITE_PLAYBACK_PROGRESS",
      currentTime: 2,
      mediaId: media.id,
    });
    sync.event(progress);
    sync.event(progress);
    expect(frame.src).toContain("&t=22");
    vi.advanceTimersByTime(30000);
    sync.event(progress);
    expect(frame.src).toContain("&t=52");
    sync.destroy();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
