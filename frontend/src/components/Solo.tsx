import { useEffect, useRef, useState, useCallback, type CSSProperties } from "react";
import {
  Search,
  Link2,
  FolderOpen,
  Play,
  Pause,
  Plus,
  Users,
  Settings,
  ArrowLeft,
  X,
  Film,
  ArrowRight,
  Upload,
} from "lucide-react";
import { motion } from "framer-motion";
import {
  Brand,
  GitHubIcon,
  DISCLAIMER,
  GITHUB_PROFILE,
  GITHUB_REPO,
} from "../pages/Home";
import { Deck, parseLink } from "../services/sources";
import {
  search,
  selection,
  suggestions,
  type Category,
  type Result,
} from "../services/search";
import type { Media } from "../types";

type Mode = "Search" | "Link" | "File";

export function Solo({
  onExit,
  onUpgrade,
}: {
  onExit: () => void;
  onUpgrade: (roomId: string, token: string, media: Media | null, file?: File) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const deckRef = useRef<Deck | null>(null);
  const [media, setMedia] = useState<Media | null>(null);
  const [file, setFile] = useState<File>();
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState("");
  const [modal, setModal] = useState("");
  const [quality, setQuality] = useState("720p");
  const [scale, setScale] = useState(Number(localStorage.scale) || 100);
  const [dockShown, setDockShown] = useState(true);
  const [dockHovered, setDockHovered] = useState(false);
  const [note, setNote] = useState("");
  const [upgrading, setUpgrading] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);

  const isPlaying = !!(media && playing);
  const keepBar = dockHovered || !!modal || !isPlaying;

  const scheduleHide = useCallback(() => {
    clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      setDockShown(false);
    }, 3000);
  }, []);

  const revealDock = useCallback(() => {
    setDockShown(true);
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => {
    if (keepBar) {
      clearTimeout(hideTimer.current);
      setDockShown(true);
      return;
    }
    scheduleHide();
    return () => clearTimeout(hideTimer.current);
  }, [keepBar, scheduleHide]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.clientY >= window.innerHeight - 108) revealDock();
      else setDockHovered(false);
    };
    const onBlur = () => setDockHovered(false);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("blur", onBlur);
    };
  }, [revealDock]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(""), 4000);
    return () => clearTimeout(t);
  }, [note]);

  useEffect(() => {
    if (!root.current) return;
    const deck = new Deck(root.current, {
      ready: () => {
        deck.quality(quality);
        setStatus("Ready");
      },
      emit: (e) => {
        if (e.type === "state") {
          setPlaying(e.playing);
          setStatus(e.playing ? "Playing" : "Paused");
        } else if (e.type === "exit") {
          setPlaying(false);
          setStatus("Closed");
        }
      },
      error: setStatus,
      file: () => file,
    });
    deckRef.current = deck;
    const onMessage = (e: MessageEvent) => {
      if (!media) return;
      const data = deck.receive(e, media);
      if (data?.type === "state") {
        setPlaying(data.playing);
        setStatus(data.playing ? "Playing" : "Paused");
      }
    };
    window.addEventListener("message", onMessage);
    if (media) deck.load(media, 0);
    return () => {
      window.removeEventListener("message", onMessage);
      deck.destroy();
      deckRef.current = null;
    };
  }, [media, file, quality]);

  async function watchWithFriends() {
    setUpgrading(true);
    try {
      const res = await fetch(
        (import.meta.env.VITE_API_ORIGIN || location.origin) + "/api/rooms",
        { method: "POST" },
      );
      if (!res.ok) throw Error("Could not create room. Start the server first.");
      const data = await res.json();
      onUpgrade(data.id, data.token, media, file);
    } catch (e) {
      setNote((e as Error).message);
      setUpgrading(false);
    }
  }

  function loadMedia(next: Media, nextFile?: File) {
    if (nextFile) setFile(nextFile);
    setPlaying(false);
    setStatus("Loading");
    setMedia(next);
    setModal("");
  }

  const sliderFill = ((scale - 75) / (145 - 75)) * 100 + "%";

  const barOpen = dockShown || keepBar;

  return (
    <main
      className={
        "watch soloWatch " +
        (media ? "hasMedia " : "") +
        (barOpen ? "dockOpen" : "")
      }
    >
      <Brand className="roomBrand" />

      <div className="stage layout2">
        <div className="cinema">
          <div className={"screen " + (!media ? "poster" : "")}>
            <div className="deck" ref={root} />
            {!media && (
              <div className="empty">
                <div className="soloTag">Solo screening</div>
                <h2>What’s playing?</h2>
                <p>No room, no accounts—just press play.</p>
                <div className="row wrap">
                  <button className="primary" onClick={() => setModal("Search")}>
                    <Search />
                    Find a movie
                  </button>
                  <button onClick={() => setModal("Link")}>
                    <Link2 />
                    Paste a link
                  </button>
                  <button onClick={() => setModal("File")} title="Open local file">
                    <FolderOpen />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        className="dockHotZone"
        aria-hidden="true"
        onPointerEnter={revealDock}
        onPointerMove={revealDock}
      />
      <button
        type="button"
        className={"dockHandle " + (dockShown || keepBar ? "isHidden" : "")}
        aria-label="Show controls"
        onPointerEnter={revealDock}
        onClick={revealDock}
      />

      <div
        className={"roomBar " + (dockShown || keepBar ? "isVisible" : "isHidden")}
        onPointerEnter={() => setDockHovered(true)}
        onPointerLeave={() => {
          setDockHovered(false);
          if (isPlaying) scheduleHide();
        }}
        onFocus={() => setDockShown(true)}
      >
        <div className="roomBarLeft">
          {media && (
            <>
              <Film className="mediaIcon" />
              <strong>
                {(media.title || media.kind.toUpperCase() + " #" + media.id) +
                  (media.kind === "tv" ? " · S" + media.season : "") +
                  (["tv", "anime"].includes(media.kind) ? " E" + media.episode : "")}
              </strong>
              <button className="barBtn" onClick={() => setModal("Search")}>
                <Plus />
                Change
              </button>
              <button
                className="barBtn"
                aria-label={playing ? "Pause" : "Play"}
                onClick={() => {
                  const nextPlay = !playing;
                  deckRef.current?.action(nextPlay ? "play" : "pause");
                  if (nextPlay) {
                    setDockHovered(false);
                    scheduleHide();
                  }
                }}
              >
                {playing ? <Pause /> : <Play />}
              </button>
              {status && (
                <small className="syncBadge" role="status">
                  <i className={"led " + (playing ? "sync" : "")} />
                  {status}
                </small>
              )}
            </>
          )}
        </div>

        <nav
          className="dock"
          aria-label="Solo controls"
          style={{ fontSize: scale / 100 + "rem" }}
        >
          <button title="Back to home" onClick={onExit}>
            <ArrowLeft />
          </button>
          <button
            title="Find a movie"
            onClick={() => setModal("Search")}
          >
            <Search />
          </button>
          <button title="Settings" onClick={() => setModal("settings")}>
            <Settings />
          </button>
          <span className="separator" />
          <button
            className="dockInvite"
            disabled={upgrading}
            onClick={watchWithFriends}
            title="Open this in a room with friends"
          >
            <Users />
            <span className="btnText">
              {upgrading ? "Opening…" : "Watch together"}
            </span>
          </button>
        </nav>

        <div className="roomBarRight">
          <a
            className="repoPill"
            href={GITHUB_REPO}
            target="_blank"
            rel="noreferrer"
            title="24fps source on GitHub"
          >
            <GitHubIcon size={15} />
            <span>24fps</span>
          </a>
        </div>
      </div>

      {modal && (
        <div className="backdrop" onClick={() => setModal("")}>
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={modal === "settings" ? "panel settingsPanel" : "panel"}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="close"
              aria-label="Close"
              onClick={() => setModal("")}
            >
              <X />
            </button>
            {modal === "settings" ? (
              <>
                <div className="settingsHeader">
                  <div>
                    <h2>Settings</h2>
                    <p>Solo playback and dock preferences</p>
                  </div>
                </div>
                <div className="settingsBody">
                  <div className="settingsSection">
                    <span className="settingsEyebrow">Playback & layout</span>
                    <div className="settingsRow">
                      <div className="settingsMeta">
                        <strong>Dock size</strong>
                        <small>Scale the floating bottom bar</small>
                      </div>
                      <div className="settingsSliderWrap">
                        <input
                          aria-label="Dock size"
                          type="range"
                          min="75"
                          max="145"
                          value={scale}
                          style={{ "--fill": sliderFill } as CSSProperties}
                          onChange={(e) => {
                            setScale(+e.target.value);
                            localStorage.scale = e.target.value;
                          }}
                        />
                        <span className="settingsValueChip">{scale}%</span>
                      </div>
                    </div>
                    <div className="settingsRow">
                      <div className="settingsMeta">
                        <strong>Movie starting quality</strong>
                        <small>Preferred resolution for embeds</small>
                      </div>
                      <select
                        aria-label="Movie starting quality"
                        className="settingsCompactSelect"
                        value={quality}
                        onChange={(e) => {
                          setQuality(e.target.value);
                          deckRef.current?.quality(e.target.value);
                        }}
                      >
                        {["480p", "720p", "1080p"].map((q) => (
                          <option key={q}>{q}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
                <div className="settingsFooter">
                  <div className="settingsLinks">
                    <a href={GITHUB_PROFILE} target="_blank" rel="noreferrer">
                      GitHub · SanjaiPG
                    </a>
                    <a href={GITHUB_REPO} target="_blank" rel="noreferrer">
                      <GitHubIcon size={13} />
                      Source on GitHub
                    </a>
                  </div>
                  <p className="settingsDisclaimer">
                    <strong>Disclaimer:</strong> {DISCLAIMER}
                  </p>
                </div>
              </>
            ) : (
              <SoloPicker initial={modal as Mode} onPick={loadMedia} />
            )}
          </motion.div>
        </div>
      )}

      {note && (
        <div className="toast" role="status">
          {note}
        </div>
      )}
    </main>
  );
}

function SoloPicker({
  initial,
  onPick,
}: {
  initial: Mode;
  onPick: (m: Media, file?: File) => void;
}) {
  const [mode, setMode] = useState<Mode>(initial);
  const [kind, setKind] = useState<Category>("movie");
  const [q, setQ] = useState("");
  const [link, setLink] = useState("");
  const [picked, setPicked] = useState<Result>();
  const [results, setResults] = useState<Result[]>([]);
  const [note, setNote] = useState("");
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const term = q.trim();

  useEffect(() => {
    setNote("");
    setResults([]);
    setPicked(undefined);
    if (term.length < 2 || mode !== "Search") return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setNote("Searching Wikidata…");
      try {
        const found = await search(kind, term, controller.signal);
        if (!controller.signal.aborted) {
          setResults(found);
          setNote("");
        }
      } catch {
        if (!controller.signal.aborted)
          setNote("Online search failed. Showing local matches.");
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

  return (
    <>
      <h2>Watch alone</h2>
      <div className="tabs">
        {(["Search", "Link", "File"] as const).map((t, i) => (
          <button key={t} aria-pressed={mode === t} onClick={() => setMode(t)}>
            {[<Search key="s" />, <Link2 key="l" />, <FolderOpen key="f" />][i]}
            {t}
            {mode === t && (
              <motion.span
                layoutId="soloTabInk"
                className="tabInk"
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              />
            )}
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
                onClick={() => setKind(k)}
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
            onChange={(e) => setQ(e.target.value)}
            maxLength={100}
          />
          <small style={{ color: "var(--muted)" }}>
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
                  if (kind === "movie") onPick(selection(kind, item, 1, 1));
                  else setPicked(item);
                }}
              >
                <div>
                  {item.title}
                  {item.description && !/^\d{4}$/.test(item.description) && (
                    <small>{item.description}</small>
                  )}
                </div>
                <span className="resultYear">
                  {/^\d{4}$/.test(item.description) ? item.description : ""}
                  <ArrowRight size={14} />
                </span>
              </button>
            ))}
          </div>
          {picked && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onPick(selection(kind, picked, season, episode));
              }}
            >
              <strong>{picked.title}</strong>
              <div className="row">
                {kind === "tv" && (
                  <label className="grow">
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
                <label className="grow">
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
              <button className="primary">Play now</button>
            </form>
          )}
        </>
      ) : mode === "Link" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              onPick(parseLink(link));
            } catch {
              setNote("Enter a valid YouTube, Vimeo or HTTPS video URL.");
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
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://youtu.be/…"
            />
          </label>
          <small style={{ color: "var(--muted)" }}>
            YouTube, Vimeo, MP4, WebM, HLS (.m3u8) or DASH (.mpd).
          </small>
          {note && (
            <small style={{ color: "#f87171" }} role="alert">
              {note}
            </small>
          )}
          <button className="primary">Play now</button>
        </form>
      ) : (
        <label className="dropzone">
          <Upload size={22} />
          <span>Local video</span>
          <input
            type="file"
            accept="video/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f)
                onPick(
                  { kind: "local", id: 1, title: f.name, season: 1, episode: 1 },
                  f,
                );
            }}
          />
          <small style={{ color: "var(--muted)" }}>
            Plays directly in your browser. Nothing is uploaded.
          </small>
        </label>
      )}
    </>
  );
}
