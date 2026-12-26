import { useState, useEffect, type CSSProperties } from "react";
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
} from "lucide-react";
import { motion } from "framer-motion";
import { useRoom } from "./hooks/useRoom";
import { Home, Brand } from "./pages/Home";
import { Diagnostics } from "./pages/Diagnostics";
import { Picker } from "./components/Movie";
import { Stage } from "./components/Stage";
import "./style.css";

const invite =
  location.pathname.match(/^\/room\/([a-f0-9-]{36})\/?$/i)?.[1] ?? "";

function App() {
  const [diag, diagnose] = useState(location.pathname === "/diagnostics");
  const [id, join] = useState(
    (diag
      ? sessionStorage.room
      : invite && sessionStorage.getItem(invite)
        ? invite
        : "") || "",
  );
  const [note, notify] = useState("");
  const s = useRoom(id, sessionStorage.displayName || "Guest", notify);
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
  const audio = !!c.local.getAudioTracks().length,
    video = !!c.local.getVideoTracks().length;

  useEffect(() => {
    if (note) {
      const t = setTimeout(() => notify(""), 4500);
      return () => clearTimeout(t);
    }
  }, [note]);

  useEffect(() => {
    const pop = () => diagnose(location.pathname === "/diagnostics");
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

  if (!id && !diag)
    return (
      <Home
        invite={invite}
        enter={(key, name) => {
          sessionStorage.displayName = name;
          history.replaceState({}, "", "/room/" + key);
          join(key);
        }}
      />
    );

  const host = r?.host === s.me;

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
        checked={s.only}
        onChange={(e) => s.stun(e.target.checked)}
      />
      STUN only (restarts call)
    </label>
  );

  return (
    <main className={"watch " + (wide ? "wide" : "")}>
      <header className="watchHeader">
        <Brand />
        <span className="connection">
          <i className={s.status === "Connected" ? "online" : ""} />
          {id ? s.status : "Offline"}
        </span>
        {id && <span className="roomCode">RM · {id.slice(0, 8)}</span>}
        <div className="grow" />
        {id && (
          <>
            <button onClick={copyInvite}>
              <Link2 />
              Invite
            </button>
            <button className="leave" onClick={s.leave}>
              <PhoneOff />
              Leave
            </button>
          </>
        )}
      </header>

      {r ? (
        <div className="stageWrap">
          <Stage
            s={s}
            layout={layout}
            quality={quality}
            choose={open}
            invite={copyInvite}
            file={file}
            setFile={setFile}
          />
          <nav
            className="deckBar row wrap"
            style={{ fontSize: scale / 100 + "rem" }}
          >
            <button
              title={audio ? "Mute" : "Enable microphone"}
              aria-pressed={audio}
              onClick={() => device("audio", !audio)}
            >
              {audio ? <Mic /> : <MicOff />}
              <span className="deckCap">{audio ? "On" : "Mic"}</span>
            </button>
            <button
              title={video ? "Camera off" : "Camera on"}
              aria-pressed={video}
              onClick={() => device("video", !video)}
            >
              {video ? <Video /> : <VideoOff />}
              <span className="deckCap">{video ? "Live" : "Cam"}</span>
            </button>
            <span className="separator" />
            <button
              title="Move cameras"
              onClick={() => move(layout === 1 ? 0 : 1)}
            >
              <Columns2 />
              <span className="deckCap">Flip</span>
            </button>
            <button
              title="Collapse or expand cameras"
              onClick={() => move(layout === 2 ? 0 : 2)}
            >
              <PanelRightClose />
              <span className="deckCap">Rail</span>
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
              <span className="deckCap">Wide</span>
            </button>
            <span className="separator" />
            <button title="Settings" onClick={() => open("settings")}>
              <Settings />
              <span className="deckCap">Gear</span>
            </button>
          </nav>
        </div>
      ) : (
        id && (
          <div style={{ padding: "48px 24px", fontFamily: "var(--font-mono)" }}>
            {s.status}
          </div>
        )
      )}

      {(modal || diag) && (
        <div className="backdrop" onClick={close}>
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="panel"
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
                <div className="panelHead">
                  <h2>Settings</h2>
                  <span className="panelTag">Console</span>
                </div>

                <div className="settingGroup">
                  <span className="settingGroupTitle">Display & Toolbar</span>
                  <label>
                    Toolbar size · {scale}%
                    <input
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
                  </label>
                </div>

                <div className="settingGroup">
                  <span className="settingGroupTitle">Media Inputs</span>
                  {(["video", "audio"] as const).map((k) => (
                    <label key={k}>
                      {k === "video" ? "Camera" : "Microphone"}
                      <select
                        value={selected[k]}
                        onChange={(e) => {
                          const v = e.target.value;
                          select({ ...selected, [k]: v });
                          if (k === "video" ? video : audio) device(k, true, v);
                        }}
                      >
                        <option value="">System default</option>
                        {devices
                          .filter((d) => d.kind === k + "input" && d.deviceId)
                          .map((d, i) => (
                            <option key={d.deviceId} value={d.deviceId}>
                              {d.label || k + " " + (i + 1)}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                  <div className="row">
                    <label className="grow">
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
                    <label className="grow">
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

                <div className="settingGroup">
                  <span className="settingGroupTitle">Room & Network</span>
                  <label className="row">
                    <input
                      type="checkbox"
                      disabled={!host}
                      checked={!!r?.shared}
                      onChange={(e) =>
                        s.send({ type: "CONTROLS", shared: e.target.checked })
                      }
                    />
                    Everyone can control playback
                  </label>
                  {toggle}
                </div>

                <button
                  onClick={() => {
                    open("");
                    history.pushState({}, "", "/diagnostics");
                    diagnose(true);
                  }}
                >
                  <Activity />
                  Connection diagnostics
                </button>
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

createRoot(document.getElementById("root")!).render(<App />);
