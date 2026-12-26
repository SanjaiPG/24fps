import { useState, useEffect } from "react";
import {
  Plus,
  ArrowRight,
  Link2,
  LockKeyhole,
  Video,
  RefreshCw,
  Activity,
} from "lucide-react";
import { motion } from "framer-motion";
import { api } from "../hooks/useRoom";
import { Horizon } from "../components/Horizon";
export function Brand() {
  return (
    <a href="/" className="brand">
      <svg
        viewBox="0 0 38 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinejoin="round"
      >
        <path d="M4 5Q4 2 7 4L24 15Q26 16 24 17L7 28Q4 30 4 27Z" />
        <path d="M17 4L34 15Q36 16 34 17L17 28" />
      </svg>
      SyncFrame
    </a>
  );
}
export function Home({
  invite,
  enter,
}: {
  invite: string;
  enter: (id: string, name: string) => void;
}) {
  const [online, set] = useState(false),
    [code, edit] = useState(invite),
    [name, rename] = useState(sessionStorage.displayName || ""),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  useEffect(() => {
    const test = () =>
      fetch(api + "/health")
        .then((r) => set(r.ok))
        .catch(() => set(false));
    test();
    const i = setInterval(test, 20000);
    return () => clearInterval(i);
  }, []);
  async function start(create: boolean) {
    wait(true);
    warn("");
    try {
      let id = code
        .trim()
        .split(/[?#]/)[0]
        .replace(/\/$/, "")
        .split("/")
        .pop()!
        .toLowerCase();
      if (create) {
        const r = await fetch(api + "/api/rooms", { method: "POST" });
        if (!r.ok)
          throw Error("Could not create room. Check the server and try again.");
        const data = await r.json();
        id = data.id;
        sessionStorage.setItem(id, data.token);
      } else if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))
        throw Error("Paste a valid room code or invitation link.");
      enter(id, name.trim() || (create ? "Host" : "Guest"));
    } catch (e) {
      warn((e as Error).message);
      wait(false);
    }
  }
  return (
    <main className="landing">
      <header>
        <Brand />
        <span className="connection">
          <i className={online ? "online" : ""} />
          {online ? "Connected" : "Connecting"}
        </span>
      </header>
      <motion.section
        className="hero"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <Horizon />
        <div className="shade" />
        <div className="copy">
          <div className="eyebrow">
            <span /> PRIVATE WATCH PARTY
          </div>
          <h1>
            Watch together,
            <br />
            <em>wherever you are.</em>
          </h1>
          <p>
            One movie, two screens. Enjoy synced playback
            <br className="desktop" /> and live video chat in your own private
            room.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(false);
            }}
          >
            <input
              aria-label="Display name"
              placeholder="Your name (optional)"
              value={name}
              onChange={(e) => rename(e.target.value)}
              maxLength={32}
            />
            {!invite && (
              <>
                <button
                  className="primary"
                  type="button"
                  disabled={busy}
                  onClick={() => start(true)}
                >
                  <Plus />
                  Create Room
                </button>
                <div className="or">or</div>
              </>
            )}
            <div className="join">
              <Link2 />
              <input
                required
                aria-label="Room code"
                placeholder="Room code or link"
                value={code}
                onChange={(e) => edit(e.target.value)}
              />
              <button disabled={busy}>
                Join Room
                <ArrowRight />
              </button>
            </div>
            {error && <small role="alert">{error}</small>}
          </form>
        </div>
      </motion.section>
      <footer>
        <span>
          <RefreshCw />
          Synced playback
        </span>
        <span>
          <Video />
          Live video chat
        </span>
        <span>
          <LockKeyhole />
          Private for two
        </span>
        <a href="/diagnostics">
          <Activity />
          Diagnostics
        </a>
      </footer>
    </main>
  );
}
