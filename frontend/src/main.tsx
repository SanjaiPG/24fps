import { useState, useEffect } from "react";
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
import { Movie, Picker } from "./components/Movie";
import { Tile } from "./components/Tile";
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
  const peer = r?.participants.find((x) => x.id !== s.me),
    host = r?.host === s.me;
  function close() {
    open("");
    if (diag) {
      history.replaceState({}, "", id ? "/room/" + id : "/");
      diagnose(false);
    }
  }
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
      <header>
        <Brand />
        <span className="connection">
          <i className={s.status === "Connected" ? "online" : ""} />
          {id ? s.status : "Offline"}
        </span>
        <div className="grow" />
        {id && (
          <>
            <button
              onClick={async () => {
                const url = location.origin + "/room/" + id;
                try {
                  await navigator.clipboard.writeText(url);
                  notify("Invite link copied");
                } catch {
                  window.prompt("Copy invitation", url);
                }
              }}
            >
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
        <>
          <div className={"stage layout" + layout}>
            <Movie session={s} choose={() => open("media")} quality={quality} />
            <aside>
              <Tile
                stream={c.local}
                local
                name={
                  sessionStorage.displayName +
                  " · You" +
                  (host ? " · Host" : "")
                }
                online={s.status === "Connected"}
              />
              <Tile
                stream={c.remote}
                name={
                  peer
                    ? peer.name + (!host ? " · Host" : "")
                    : "Waiting for guest"
                }
                online={!!peer?.online}
              />
              <small>Call · {c.pc?.connectionState ?? "waiting"}</small>
            </aside>
          </div>
          <nav className="row wrap">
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
          </nav>
        </>
      ) : (
        id && <p>{s.status}</p>
      )}
      {(modal || diag) && (
        <div className="backdrop" onClick={close}>
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ y: 14 }}
            animate={{ y: 0 }}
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
            ) : modal === "media" && r ? (
              <Picker session={s} close={close} />
            ) : (
              <>
                <h2>Settings</h2>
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
                <label>
                  Camera quality
                  <select
                    value={height}
                    onChange={(e) => {
                      resize(+e.target.value);
                      if (video)
                        device("video", true, selected.video, +e.target.value);
                    }}
                  >
                    {[240, 360, 480, 720].map((x) => (
                      <option value={x} key={x}>
                        {x}p
                      </option>
                    ))}
                  </select>
                </label>
                <label>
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
                <label className="row">
                  <input
                    type="checkbox"
                    disabled={!host}
                    checked={!!r?.shared}
                    onChange={(e) =>
                      s.send({ type: "CONTROLS", shared: e.target.checked })
                    }
                  />
                  Both can control playback
                </label>
                {toggle}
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
