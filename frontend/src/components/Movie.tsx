import { useEffect, useRef, useState } from "react";
import { Clapperboard, RefreshCw, Plus, Play, Pause } from "lucide-react";
import { Sync } from "../services/sync";
import { CineLite } from "../services/player";
import type { useRoom } from "../hooks/useRoom";
import type { Media } from "../types";
export type Session = ReturnType<typeof useRoom>;
export function Movie({
  session: s,
  choose,
  quality,
}: {
  session: Session;
  choose: () => void;
  quality: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState("Waiting");
  const r = s.room!,
    p = r.playback,
    m = p.media,
    allowed = r.shared || r.host === s.me;
  useEffect(() => {
    const sync = (s.sync.current = new Sync(
      new CineLite(frame.current!),
      s.clock,
      s.send,
      setStatus,
    ));
    window.addEventListener("message", sync.event);
    return () => {
      sync.destroy();
      window.removeEventListener("message", sync.event);
      s.sync.current = null;
    };
  }, [s.clock, s.send, s.sync]);
  useEffect(() => {
    const sync = s.sync.current!;
    sync.allowed = allowed;
    sync.host = r.host === s.me;
    sync.quality = quality;
    if (sync.p !== p) sync.apply(p);
  }, [s.sync, allowed, r.host, s.me, quality, p]);
  return (
    <section className="movie">
      <div className="screen">
        <iframe
          title="CineLite player"
          hidden={!m}
          ref={frame}
          onLoad={() => {
            if (m) s.sync.current?.ready();
          }}
          referrerPolicy="no-referrer"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture; presentation"
          allowFullScreen
        />
        {!m && (
          <div className="empty">
            <Clapperboard size={44} />
            <h2>
              {allowed ? "What are we watching?" : "Waiting for your host"}
            </h2>
            {allowed && (
              <button className="primary" onClick={choose}>
                <Plus />
                Choose media
              </button>
            )}
          </div>
        )}
      </div>
      <div className="row wrap details">
        <strong>
          {m
            ? m.kind.toUpperCase() +
              " #" +
              m.id +
              (m.kind === "tv" ? " · S" + m.season : "") +
              (m.kind !== "movie" ? " E" + m.episode : "")
            : "Nothing selected"}
        </strong>
        {m && allowed && <button onClick={choose}>Change</button>}
        <span className="grow" />
        {m && (
          <>
            <small>{status}</small>
            {allowed && (
              <button
                aria-label={p.playing ? "Pause" : "Play"}
                onClick={() =>
                  s.send({
                    type: p.playing ? "PLAYBACK_PAUSE" : "PLAYBACK_PLAY",
                    position: s.clock.expected(p),
                    revision: p.revision,
                  })
                }
              >
                {p.playing ? <Pause /> : <Play />}
              </button>
            )}
            <button
              title="Reload at room time"
              onClick={() => s.send({ type: "PLAYBACK_SYNC" })}
            >
              <RefreshCw />
              Resync
            </button>
          </>
        )}
      </div>
    </section>
  );
}
export function Picker({
  session: s,
  close,
}: {
  session: Session;
  close: () => void;
}) {
  const [kind, set] = useState<Media["kind"]>(
    s.room!.playback.media?.kind ?? "movie",
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        s.send({
          type: "MEDIA_CHANGED",
          media: {
            kind,
            id: Number(data.get("id")),
            season: Number(data.get("season") || 1),
            episode: Number(data.get("episode") || 1),
          },
          revision: s.room!.playback.revision,
        });
        close();
      }}
    >
      <h2>Choose media</h2>
      <label>
        Format
        <select
          value={kind}
          onChange={(e) => set(e.target.value as Media["kind"])}
        >
          <option value="movie">Movie</option>
          <option value="tv">TV series</option>
          <option value="anime">Anime</option>
        </select>
      </label>
      <label>
        {kind === "anime" ? "AniList" : "TMDB"} ID
        <input
          name="id"
          type="number"
          min="1"
          max="4294967295"
          required
          defaultValue={s.room!.playback.media?.id}
        />
      </label>
      {kind === "tv" && (
        <label>
          Season
          <input
            name="season"
            type="number"
            min="1"
            max="65535"
            required
            defaultValue="1"
          />
        </label>
      )}
      {kind !== "movie" && (
        <label>
          Episode
          <input
            name="episode"
            type="number"
            min="1"
            max="65535"
            required
            defaultValue="1"
          />
        </label>
      )}
      <small>
        Only select content authorized for embedding and shared viewing. Resync
        reloads the player at room time.
      </small>
      <button className="primary">Load in room</button>
    </form>
  );
}
