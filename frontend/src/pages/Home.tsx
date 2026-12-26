import { useState, useEffect } from "react";
import {
  ArrowRight,
  Plus,
  Activity,
  Link2,
  LockKeyhole,
  Users,
  Video,
} from "lucide-react";
import { motion } from "framer-motion";
import { api } from "../hooks/useRoom";
export function Brand() {
  return (
    <a href="/" className="brand">
      <img src="/us.svg" alt="" />
      us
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
  const [joining, change] = useState(!!invite);
  return (
    <main className="landing">
      <header>
        <Brand />
        <div className="grow" />
        <span className="connection">
          <i className={online ? "online" : ""} />
          {online ? "Connected" : "Connecting"}
        </span>
        <a
          className="health"
          href="/diagnostics"
          title="Connection diagnostics"
        >
          <Activity />
        </a>
      </header>
      <motion.div
        className="copy"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="eyebrow">
          <span />
          PRIVATE WATCH PARTIES
        </div>
        <h1>
          Watch together,
          <br />
          <em>wherever you are.</em>
        </h1>
        <p>
          Movies, YouTube and your own videos, in sync.
          <br />
          See your friends and hear every reaction.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start(!joining);
          }}
        >
          <input
            aria-label="Display name"
            placeholder="Your display name"
            value={name}
            onChange={(e) => rename(e.target.value)}
            maxLength={32}
          />
          {joining && (
            <input
              required
              autoFocus
              aria-label="Room code"
              placeholder="Paste a room code or invite link"
              value={code}
              onChange={(e) => edit(e.target.value)}
            />
          )}
          <div className="actions row">
            <button className="primary" disabled={busy}>
              {joining ? (
                <>
                  <ArrowRight />
                  Join Room
                </>
              ) : (
                <>
                  <Plus />
                  Create Room
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                change(!joining);
                warn("");
              }}
            >
              {joining ? (
                "Back"
              ) : (
                <>
                  <Link2 />
                  Join Room
                </>
              )}
            </button>
          </div>
          {error && <small role="alert">{error}</small>}
        </form>
      </motion.div>
      <footer>
        <span>
          <Users />
          Up to 6 people
        </span>
        <span>
          <Video />
          Live video chat
        </span>
        <span>
          <LockKeyhole />
          Invite only
        </span>
      </footer>
    </main>
  );
}
