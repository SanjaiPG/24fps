import { useState, useEffect, useRef, useCallback, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  Settings,
  Columns2,
  PanelRightClose,
  Maximize,
  Link2,
  PhoneOff,
  X,
  Activity,
  ChevronRight,
  Film,
  Plus,
  Play,
  Pause,
  RefreshCw,
} from "lucide-react";
import { motion } from "framer-motion";
import { useRoom } from "./hooks/useRoom";
import {
  Home,
  Brand,
  GitHubIcon,
  DISCLAIMER,
  GITHUB_PROFILE,
  GITHUB_REPO,
} from "./pages/Home";
import { Diagnostics } from "./pages/Diagnostics";
import { Picker } from "./components/Movie";
import { Stage } from "./components/Stage";
import { Solo } from "./components/Solo";
import { MaskTransition } from "./components/MaskTransition";
import { cine } from "./services/sources";
import type { Media } from "./types";
import "./style.css";

const initialInvite =
  location.pathname.match(/^\/room\/([a-f0-9-]{36})\/?$/i)?.[1] ?? "";

function App() {
  const [diag, diagnose] = useState(location.pathname === "/diagnostics");
  const [solo, setSolo] = useState(location.pathname === "/solo");
  const [id, join] = useState(
    (diag
      ? sessionStorage.room
      : initialInvite && sessionStorage.getItem(initialInvite)
        ? initialInvite
        : "") || "",
  );
  const currentInvite =
    location.pathname.match(/^\/room\/([a-f0-9-]{36})\/?$/i)?.[1] ?? "";
  const [defaultName, setDefaultName] = useState("Guest");
  const [note, notify] = useState("");
  const s = useRoom(id, sessionStorage.displayName || defaultName, notify);
  const { room: r, call: c } = s;
  const [modal, open] = useState(""),
    [layout, move] = useState(0),
    [wide, theatre] = useState(false);
  const [file, setFile] = useState<File>();
  const [scale, scaleTo] = useState(Number(localStorage.scale) || 100);
  const [devices, list] = useState<MediaDeviceInfo[]>([]);
  const [selected, select] = useState({ audio: "", video: "" });
  const [quality, setQuality] = useState("720p"),
    [height, resize] = useState(360);
  const [playerStatus, setPlayerStatus] = useState("");
  const [nameDraft, setNameDraft] = useState(
    sessionStorage.displayName || "Guest",
  );
  const [dockShown, setDockShown] = useState(true);
  const [dockHovered, setDockHovered] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const pendingSwap = useRef<(() => void) | null>(null);
  const pendingMedia = useRef<Media | null>(null);
  const [maskActive, setMaskActive] = useState(false);
  const audio = !!c.local.getAudioTracks().length,
    video = !!c.local.getVideoTracks().length;

  const myName =
    r?.participants.find((p) => p.id === s.me)?.name ||
    sessionStorage.displayName ||
    defaultName;

  const p = r?.playback;
  const m = p?.media ?? null;
  const isPlaying = !!(m && p?.playing);
  const keepBar = dockHovered || !!modal || diag || !isPlaying;

  const triggerMask = useCallback((swap: () => void) => {
    pendingSwap.current = swap;
    setMaskActive(true);
  }, []);

  const handleMaskSwap = useCallback(() => {
    pendingSwap.current?.();
    pendingSwap.current = null;
  }, []);

  const handleMaskDone = useCallback(() => {
    setMaskActive(false);
  }, []);

  const scheduleHide = useCallback(() => {
    clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      setDockShown(false);
    }, 3000);
  }, []);

  const revealDock = useCallback(() => {
    setDockShown(true);
    if (isPlaying) scheduleHide();
  }, [isPlaying, scheduleHide]);

  useEffect(() => {
    if (!id) return;
    if (keepBar) {
      clearTimeout(hideTimer.current);
      setDockShown(true);
      return;
    }
    scheduleHide();
    return () => clearTimeout(hideTimer.current);
  }, [id, keepBar, scheduleHide]);

  useEffect(() => {
    if (!id) return;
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
  }, [id, revealDock]);

  // Carry over media if upgrading from Solo mode into a room.
  useEffect(() => {
    if (r && pendingMedia.current && r.host === s.me) {
      const media = pendingMedia.current;
      pendingMedia.current = null;
      s.send({
        type: "MEDIA_CHANGED",
        media,
        revision: r.playback.revision,
      });
    }
  }, [r, s]);

  useEffect(() => {
    if (modal === "settings") setNameDraft(myName);
  }, [modal, myName]);

  useEffect(() => {
    if (note) {
      const t = setTimeout(() => notify(""), 4500);
      return () => clearTimeout(t);
    }
  }, [note]);

  useEffect(() => {
    const pop = () => {
      diagnose(location.pathname === "/diagnostics");
      setSolo(location.pathname === "/solo");
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);

  useEffect(() => {
    const update = () =>
      navigator.mediaDevices
        ?.enumerateDevices()
        .then(list)
        .catch(() => {});
    update();
    navigator.mediaDevices?.addEventListener("devicechange", update);
    return () =>
      navigator.mediaDevices?.removeEventListener("devicechange", update);
  }, [audio, video, modal]);

  function device(
    kind: "audio" | "video",
    on: boolean,
    value = selected[kind],
    h = height,
  ) {
    c.device(kind, on, value, h).catch(() =>
      notify(
        "Device unavailable. Check permissions and use HTTPS or localhost.",
      ),
    );
  }

  const mask = (
    <MaskTransition
      active={maskActive}
      onSwap={handleMaskSwap}
      onDone={handleMaskDone}
    />
  );

  let content;
  if (solo && !id) {
    content = (
      <Solo
        onExit={() =>
          triggerMask(() => {
            history.pushState({}, "", "/");
            setSolo(false);
          })
        }
        onUpgrade={(roomId, token, media, soloFile) => {
          sessionStorage.setItem(roomId, token);
          setDefaultName("Host");
          pendingMedia.current = media;
          if (soloFile) setFile(soloFile);
          triggerMask(() => {
            history.replaceState({}, "", "/room/" + roomId);
            setSolo(false);
            join(roomId);
          });
        }}
      />
    );
  } else if (!id && !diag) {
    content = (
      <Home
        invite={currentInvite}
        enter={(key, name, create) =>
          triggerMask(() => {
            setDefaultName(create ? "Host" : "Guest");
            if (name) sessionStorage.displayName = name;
            else sessionStorage.removeItem("displayName");
            history.replaceState({}, "", "/room/" + key);
            join(key);
          })
        }
        enterSolo={() =>
          triggerMask(() => {
            history.pushState({}, "", "/solo");
            setSolo(true);
          })
        }
      />
    );
  } else {
    const host = r?.host === s.me;
    const allowed = !!(r && (r.shared || r.host === s.me));
    const hasMedia = !!m;

    const ledClass =
      playerStatus === "In sync"
        ? "led sync"
        : /Drift|Loading|Starting|Waiting/i.test(playerStatus)
          ? "led warn"
          : "led";

    async function copyInvite() {
      const url = location.origin + "/room/" + id;
      try {
        await navigator.clipboard.writeText(url);
        notify("Invite link copied");
      } catch {
        window.prompt("Copy invitation", url);
      }
    }

    function close() {
      open("");
      if (diag) {
        history.replaceState({}, "", id ? "/room/" + id : "/");
        diagnose(false);
      }
    }

    const sliderFill = ((scale - 75) / (145 - 75)) * 100 + "%";

    const toggle = (
      <label className="row">
        <input
          type="checkbox"
          className="switch"
          checked={s.only}
          onChange={(e) => s.stun(e.target.checked)}
        />
        STUN only (restarts call)
      </label>
    );

    const barOpen = !!(id && (dockShown || keepBar));

    content = (
      <main
        className={
          "watch " +
          (wide ? "wide " : "") +
          (hasMedia ? "hasMedia " : "") +
          (barOpen ? "dockOpen" : "")
        }
      >
      <Brand className="roomBrand" />

      {r ? (
        <Stage
          s={s}
          layout={layout}
          quality={quality}
          choose={open}
          invite={copyInvite}
          file={file}
          setFile={setFile}
          onStatus={setPlayerStatus}
        />
      ) : (
        id && (
          <div style={{ margin: "auto", color: "var(--muted)" }}>{s.status}</div>
        )
      )}

      {id && (
        <>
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
              {m && (
                <>
                  <Film className="mediaIcon" />
                  <strong
                    title={
                      (m.title || m.kind.toUpperCase() + " #" + m.id) +
                      (m.kind === "tv" ? " · S" + m.season : "") +
                      (["tv", "anime"].includes(m.kind) ? " E" + m.episode : "")
                    }
                  >
                    {(m.title || m.kind.toUpperCase() + " #" + m.id) +
                      (m.kind === "tv" ? " · S" + m.season : "") +
                      (["tv", "anime"].includes(m.kind) ? " E" + m.episode : "")}
                  </strong>
                  {allowed && (
                    <button
                      className="barBtn"
                      onClick={() => open("Search")}
                    >
                      <Plus />
                      Change
                    </button>
                  )}
                  {playerStatus && p && (
                    <>
                      <small className="syncBadge" role="status">
                        <i className={ledClass} />
                        {playerStatus}
                      </small>
                      {allowed && (
                        <button
                          className="barBtn"
                          aria-label={p.playing ? "Pause" : "Play"}
                          onClick={() => {
                            const nextPlay = !p.playing;
                            s.send({
                              type: nextPlay ? "PLAYBACK_PLAY" : "PLAYBACK_PAUSE",
                              position: s.clock.expected(p),
                              revision: p.revision,
                            });
                            if (nextPlay) {
                              setDockHovered(false);
                              scheduleHide();
                            }
                          }}
                        >
                          {p.playing ? <Pause /> : <Play />}
                        </button>
                      )}
                      <button
                        className="barBtn"
                        title={host?"Align everyone with your playback":"Align with room"}
                        disabled={s.status!=="Connected"}
                        onClick={() => s.sync.current?.requestSync()}
                      >
                        <RefreshCw />
                        Resync
                      </button>
                      {cine(m) && (
                        <button
                          className="barBtn"
                          title="Reload player at the room time"
                          onClick={() => s.sync.current?.jump()}
                        >
                          Jump ↗
                        </button>
                      )}
                    </>
                  )}
                </>
              )}
            </div>

            <nav
              className="dock"
              aria-label="Room controls"
              style={{ fontSize: scale / 100 + "rem" }}
            >
              <span
                className={
                  "dockStatusDot " + (s.status === "Connected" ? "online" : "")
                }
                title={s.status}
              />
              <button
                title={audio ? "Mute" : "Enable microphone"}
                aria-pressed={audio}
                onClick={() => device("audio", !audio)}
              >
                {audio ? <Mic /> : <MicOff />}
              </button>
              <button
                title={video ? "Camera off" : "Camera on"}
                aria-pressed={video}
                onClick={() => device("video", !video)}
              >
                {video ? <Video /> : <VideoOff />}
              </button>
              <span className="separator" />
              <button
                title="Move cameras"
                onClick={() => move(layout === 1 ? 0 : 1)}
              >
                <Columns2 />
              </button>
              <button
                title="Collapse or expand cameras"
                onClick={() => move(layout === 2 ? 0 : 2)}
              >
                <PanelRightClose />
              </button>
              <button
                title="Theatre mode"
                aria-pressed={wide}
                onClick={() => {
                  theatre(!wide);
                  move(0);
                }}
              >
                <Maximize />
              </button>
              <button title="Settings" onClick={() => open("settings")}>
                <Settings />
              </button>
              <span className="separator" />
              <button className="dockInvite" onClick={copyInvite} title="Invite">
                <Link2 />
                <span className="btnText">Invite</span>
              </button>
              <button
                className="dockLeave"
                onClick={() =>
                  triggerMask(() => {
                    s.leave(false);
                    history.replaceState({}, "", "/");
                    setFile(undefined);
                    open("");
                    setPlayerStatus("");
                    diagnose(false);
                    setSolo(false);
                    setDockHovered(false);
                    join("");
                  })
                }
                title="Leave"
              >
                <PhoneOff />
                <span className="btnText">Leave</span>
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
        </>
      )}

      {(modal || diag) && (
        <div className="backdrop" onClick={close}>
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={
              !diag && modal === "settings" ? "panel settingsPanel" : "panel"
            }
            onClick={(e) => e.stopPropagation()}
          >
            <button className="close" aria-label="Close" onClick={close}>
              <X />
            </button>
            {diag ? (
              <>
                <Diagnostics
                  call={c}
                  status={id ? s.status : "Not connected"}
                />
                {toggle}
              </>
            ) : modal !== "settings" && r ? (
              <Picker
                session={s}
                initial={modal}
                close={close}
                setFile={setFile}
              />
            ) : (
              <>
                <div className="settingsHeader">
                  <div>
                    <h2>Settings</h2>
                    <p>Profile, devices, and room preferences</p>
                  </div>
                </div>

                <div className="settingsBody">
                  <div className="settingsSection">
                    <span className="settingsEyebrow">Profile & layout</span>
                    <div className="settingsRow">
                      <div className="settingsMeta">
                        <strong>Display name</strong>
                        <small>Shown to everyone in the room</small>
                      </div>
                      <form
                        className="settingsNameForm"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (s.rename(nameDraft))
                            notify("Display name updated");
                        }}
                      >
                        <input
                          aria-label="Display name"
                          value={nameDraft}
                          maxLength={32}
                          onChange={(e) => setNameDraft(e.target.value)}
                          placeholder="Your display name"
                        />
                        <button
                          type="submit"
                          disabled={
                            !nameDraft.trim() || nameDraft.trim() === myName
                          }
                        >
                          Save
                        </button>
                      </form>
                    </div>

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
                            scaleTo(+e.target.value);
                            localStorage.scale = e.target.value;
                          }}
                        />
                        <span className="settingsValueChip">{scale}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="settingsSection">
                    <span className="settingsEyebrow">Audio & video</span>
                    <div className="settingsGrid">
                      {(["video", "audio"] as const).map((k) => (
                        <label className="settingsField" key={k}>
                          {k === "video" ? "Camera" : "Microphone"}
                          <select
                            value={selected[k]}
                            onChange={(e) => {
                              const v = e.target.value;
                              select({ ...selected, [k]: v });
                              if (k === "video" ? video : audio)
                                device(k, true, v);
                            }}
                          >
                            <option value="">System default</option>
                            {devices
                              .filter(
                                (d) => d.kind === k + "input" && d.deviceId,
                              )
                              .map((d, i) => (
                                <option key={d.deviceId} value={d.deviceId}>
                                  {d.label || k + " " + (i + 1)}
                                </option>
                              ))}
                          </select>
                        </label>
                      ))}
                      <label className="settingsField">
                        Camera quality
                        <select
                          value={height}
                          onChange={(e) => {
                            resize(+e.target.value);
                            if (video)
                              device(
                                "video",
                                true,
                                selected.video,
                                +e.target.value,
                              );
                          }}
                        >
                          {[240, 360, 480, 720].map((x) => (
                            <option value={x} key={x}>
                              {x}p
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="settingsField">
                        Movie starting quality
                        <select
                          value={quality}
                          onChange={(e) => {
                            setQuality(e.target.value);
                            s.sync.current?.player.quality(e.target.value);
                          }}
                        >
                          {["480p", "720p", "1080p"].map((q) => (
                            <option key={q}>{q}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  <div className="settingsSection">
                    <span className="settingsEyebrow">Room & network</span>
                    <label
                      className={
                        "settingsRow settingsToggleRow " +
                        (!host ? "isDisabled" : "")
                      }
                    >
                      <div className="settingsMeta">
                        <strong>
                          Everyone can control playback
                          {!host && (
                            <span className="settingsBadge">Host only</span>
                          )}
                        </strong>
                        <small>Allow guests to play, pause, and seek</small>
                      </div>
                      <input
                        type="checkbox"
                        className="switch"
                        disabled={!host}
                        checked={!!r?.shared}
                        onChange={(e) =>
                          s.send({ type: "CONTROLS", shared: e.target.checked })
                        }
                      />
                    </label>

                    <label className="settingsRow settingsToggleRow">
                      <div className="settingsMeta">
                        <strong>STUN only</strong>
                        <small>
                          Force direct P2P instead of relay (restarts call)
                        </small>
                      </div>
                      <input
                        type="checkbox"
                        className="switch"
                        checked={s.only}
                        onChange={(e) => s.stun(e.target.checked)}
                      />
                    </label>

                    <button
                      className="settingsActionRow"
                      onClick={() => {
                        open("");
                        history.pushState({}, "", "/diagnostics");
                        diagnose(true);
                      }}
                    >
                      <span className="settingsActionLeft">
                        <span className="settingsActionIcon">
                          <Activity size={15} />
                        </span>
                        <span className="settingsMeta">
                          <strong>Connection diagnostics</strong>
                          <small>Live WebRTC route, signal, and latency</small>
                        </span>
                      </span>
                      <ChevronRight size={16} className="settingsChevron" />
                    </button>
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

  return (
    <>
      {content}
      {mask}
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
