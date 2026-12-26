import { useEffect, useRef, useState } from "react";
import {
  RefreshCw,
  Plus,
  Play,
  Pause,
  Search,
  Link2,
  FolderOpen,
  ArrowRight,
  Film,
  Clapperboard,
} from "lucide-react";
import { Sync } from "../services/sync";
import { Deck, parseLink, cine } from "../services/sources";
import {
  search,
  selection,
  suggestions,
  type Category,
  type Result,
} from "../services/search";
import type { useRoom } from "../hooks/useRoom";
import type { Media } from "../types";
export type Session = ReturnType<typeof useRoom>;
type Mode = "Search" | "Link" | "File";
export function Movie({
  session: s,
  choose,
  quality,
  file,
  setFile,
}: {
  session: Session;
  choose: (m: Mode) => void;
  quality: string;
  file?: File;
  setFile: (f: File) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [status, set] = useState("Waiting"),
    [trusted, approve] = useState("");
  const r = s.room!,
    p = r.playback,
    m = p.media,
    allowed = r.shared || r.host === s.me;
  const external =
    m && ["video", "hls", "dash"].includes(m.kind) && m.source !== trusted;
  const local = m?.kind === "local" && file?.name !== m.title;
  useEffect(() => {
    const sync = s.sync.current!;
    if (sync) sync.quality = quality;
  }, [quality, s.sync]);
  useEffect(() => {
    if (external || local) return;
    const player = new Deck(root.current!, {
      ready: () => sync.ready(),
      emit: (data) => sync.accept(data),
      error: set,
      file: () => file,
    });
    const sync: Sync = new Sync(player, s.clock, s.send, set);
    s.sync.current = sync;
    window.addEventListener("message", sync.event);
    return () => {
      sync.destroy();
      player.destroy();
      window.removeEventListener("message", sync.event);
      s.sync.current = null;
    };
  }, [s.clock, s.send, s.sync, file, external, local]);
  useEffect(() => {
    const sync = s.sync.current;
    if (!sync) return;
    sync.allowed = allowed;
    sync.host = r.host === s.me;
    sync.quality = quality;
    if (sync.p !== p) sync.apply(p);
  }, [s.sync, allowed, r.host, s.me, quality, p, file, external, local]);
  return (
    <section className="movie">
      <div className={"screen " + (!m ? "poster" : "")}>
        <div className="deck" ref={root} />
        {!m && (
          <div className="empty">
            <div className="eyebrow">
              <Clapperboard /> MOVIE NIGHT
            </div>
            <h2>{allowed ? "What’s playing?" : "Waiting for the host"}</h2>
            {allowed ? (
              <>
                <p>Find a title or bring your own video.</p>
                <div className="row wrap">
                  <button className="primary" onClick={() => choose("Search")}>
                    <Search />
                    Find a movie
                  </button>
                  <button onClick={() => choose("Link")}>
                    <Link2 />
                    Paste a link
                  </button>
                  <button
                    onClick={() => choose("File")}
                    title="Open local file"
                  >
                    <FolderOpen />
                  </button>
                </div>
              </>
            ) : (
              <p>The video will appear here when your host selects it.</p>
            )}
          </div>
        )}
        {external && (
          <div className="consent">
            <p>
              Connect to{" "}
              {URL.canParse(m.source!)
                ? new URL(m.source!).hostname
                : "an external provider"}{" "}
              to watch this video?
            </p>
            <button onClick={() => approve(m.source!)}>Load video</button>
          </div>
        )}
        {local && (
          <label className="consent">
            Open your copy of {m.title}
            <small>{status}</small>
            <input
              type="file"
              accept="video/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f && f.name === m.title) setFile(f);
                else set("Choose a file with the same name");
              }}
            />
          </label>
        )}
      </div>
      <div className="row wrap details">
        <Film />
        <strong>
          {m
            ? (m.title || m.kind.toUpperCase() + " #" + m.id) +
              (m.kind === "tv" ? " · S" + m.season : "") +
              (["tv", "anime"].includes(m.kind) ? " E" + m.episode : "")
            : "Ready for movie night"}
        </strong>
        {m && allowed && (
          <button onClick={() => choose("Search")}>
            <Plus />
            Change
          </button>
        )}
        <span className="grow" />
        {m && !external && !local && (
          <>
            <small role="status">{status}</small>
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
              title="Align with room"
              onClick={() => s.send({ type: "PLAYBACK_SYNC" })}
            >
              <RefreshCw />
              Resync
            </button>
            {cine(m) && (
              <button
                title="Reload CineLite at the room time"
                onClick={() => s.sync.current?.jump()}
              >
                Jump ↗
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
export function Picker({
  session: s,
  close,
  initial,
  setFile,
}: {
  session: Session;
  close: () => void;
  initial: string;
  setFile: (f: File) => void;
}) {
  const [mode, tab] = useState(initial),
    [kind, category] = useState<Category>("movie"),
    [q, type] = useState(""),
    [link, paste] = useState(""),
    [picked, pick] = useState<Result>(),
    [results, list] = useState<Result[]>([]),
    [note, warn] = useState("");
  const [season, setSeason] = useState(1),
    [episode, setEpisode] = useState(1);
  const term = q.trim();
  useEffect(() => {
    warn("");
    list([]);
    pick(undefined);
    if (term.length < 2 || mode !== "Search") return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      warn("Searching Wikidata…");
      try {
        const found = await search(kind, term, controller.signal);
        if (!controller.signal.aborted) {
          list(found);
          warn("");
        }
      } catch {
        if (!controller.signal.aborted)
          warn("Online search failed. Showing local matches.");
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, kind, mode]);
  const matches = [
    ...new Map(
      [...suggestions(kind, term), ...results].map((x) => [x.id, x]),
    ).values(),
  ].slice(0, 12);
  function load(media: Media) {
    s.send({
      type: "MEDIA_CHANGED",
      media,
      revision: s.room!.playback.revision,
    });
    close();
  }
  return (
    <>
      <h2>Add to room</h2>
      <div className="tabs">
        {["Search", "Link", "File"].map((t, i) => (
          <button key={t} aria-pressed={mode === t} onClick={() => tab(t)}>
            {[<Search key="s" />, <Link2 key="l" />, <FolderOpen key="f" />][i]}
            {t}
          </button>
        ))}
      </div>
      {mode === "Search" ? (
        <>
          <div className="row">
            {(["movie", "tv", "anime"] as const).map((k, i) => (
              <button
                key={k}
                className="chip"
                aria-pressed={kind === k}
                onClick={() => category(k)}
              >
                {["Movies", "TV shows", "Anime"][i]}
              </button>
            ))}
          </div>
          <input
            autoFocus
            placeholder="Search by title"
            aria-label="Search by title"
            value={q}
            onChange={(e) => type(e.target.value)}
            maxLength={100}
          />
          <small>
            {note ||
              (term
                ? matches.length
                  ? "Results"
                  : "No matches. Try another title."
                : "Quick picks")}
          </small>
          <div className="results">
            {matches.map((item) => (
              <button
                key={item.id}
                aria-pressed={picked?.id === item.id}
                onClick={() => {
                  if (kind === "movie") load(selection(kind, item, 1, 1));
                  else pick(item);
                }}
              >
                <Film />
                <div>
                  {item.title}
                  <small>{item.description}</small>
                </div>
                <ArrowRight />
              </button>
            ))}
          </div>
          {picked && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                load(selection(kind, picked, season, episode));
              }}
            >
              <strong>{picked.title}</strong>
              <div className="row">
                {kind === "tv" && (
                  <label>
                    Season
                    <input
                      type="number"
                      required
                      value={season}
                      min={1}
                      max={65535}
                      onChange={(e) => setSeason(+e.target.value)}
                    />
                  </label>
                )}
                <label>
                  Episode
                  <input
                    type="number"
                    required
                    value={episode}
                    min={1}
                    max={65535}
                    onChange={(e) => setEpisode(+e.target.value)}
                  />
                </label>
              </div>
              <button className="primary">Play in room</button>
            </form>
          )}
        </>
      ) : mode === "Link" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              load(parseLink(link));
            } catch {
              warn("Enter a valid YouTube, Vimeo or HTTPS video URL.");
            }
          }}
        >
          <label>
            Video link
            <input
              autoFocus
              type="url"
              value={link}
              required
              onChange={(e) => paste(e.target.value)}
              placeholder="https://youtu.be/…"
            />
          </label>
          <small>
            YouTube, Vimeo, MP4, WebM, HLS (.m3u8) or DASH (.mpd). Use a public
            link without private tokens. Everyone in the room receives the link.
          </small>
          {note && <small role="alert">{note}</small>}
          <button className="primary">Load in room</button>
        </form>
      ) : (
        <label>
          Local video
          <input
            type="file"
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setFile(f);
                load({
                  kind: "local",
                  id: 1,
                  title: f.name,
                  season: 1,
                  episode: 1,
                });
              }
            }}
          />
          <small>
            Everyone opens their own copy with the same filename. Only the name
            and timing are shared.
          </small>
        </label>
      )}
      <small>Choose only videos authorized for shared viewing.</small>
    </>
  );
}
