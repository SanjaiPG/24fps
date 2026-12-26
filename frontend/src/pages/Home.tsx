import { useState, useEffect } from "react";
import { ArrowRight, Activity, Link2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "../hooks/useRoom";

const REEL_TITLES: [string, string][] = [
  ["Interstellar", "2014"],
  ["Dune: Part Two", "2024"],
  ["Spirited Away", "2001"],
  ["Parasite", "2019"],
  ["Inception", "2010"],
  ["Oppenheimer", "2023"],
  ["The Matrix", "1999"],
  ["Pulp Fiction", "1994"],
  ["Breaking Bad", "2008"],
  ["Attack on Titan", "2013"],
  ["The Dark Knight", "2008"],
  ["Death Note", "2006"],
];

export function Brand({ className = "" }: { className?: string }) {
  return (
    <a href="/" className={"brand " + className} aria-label="us">
      <img src="/us.svg" alt="us" className="brandMark" />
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
    [error, warn] = useState(""),
    [joining, change] = useState(!!invite);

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
      <div className="heroBackdrop" aria-hidden="true" />
      <div className="heroScrim" aria-hidden="true" />

      <Brand className="floatingLogo" />

      <div className="floatingStatus">
        <span className="statusPill connection">
          <i className={online ? "online" : ""} />
          {online ? "Connected" : "Connecting"}
        </span>
        <a
          className="iconCircle"
          href="/diagnostics"
          title="Connection diagnostics"
          aria-label="Connection diagnostics"
        >
          <Activity size={15} />
        </a>
      </div>

      <div className="landingBody">
        <motion.div
          className="homeContent"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <h1 className="homeTitle">Watch together.</h1>
          <p className="homeLead">
            Movies, YouTube, Vimeo, and local videos in sync—with live camera
            and mic.
          </p>

          <form
            className="ticketWrap"
            onSubmit={(e) => {
              e.preventDefault();
              start(!joining);
            }}
          >
            <div className="ticket">
              <div className="ticketMain">
                <div className="ticketMeta">
                  <span>{joining ? "Join screening" : "Private room"}</span>
                  <strong>Invite only</strong>
                </div>

                <input
                  aria-label="Display name"
                  placeholder="Your display name"
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                  maxLength={32}
                />

                <AnimatePresence initial={false}>
                  {joining && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.18 }}
                    >
                      <input
                        required
                        autoFocus
                        aria-label="Room code"
                        placeholder="Paste a room code or invite link"
                        value={code}
                        onChange={(e) => edit(e.target.value)}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="ticketSecondaryRow">
                  <button
                    type="button"
                    className="ticketToggle"
                    onClick={() => {
                      change(!joining);
                      warn("");
                    }}
                  >
                    {joining ? (
                      "Back"
                    ) : (
                      <>
                        <Link2 size={13} />
                        Join Room
                      </>
                    )}
                  </button>
                  <span className="ticketSerial">
                    {error ? "" : "No account needed"}
                  </span>
                </div>

                {error && (
                  <small className="ticketError" role="alert">
                    {error}
                  </small>
                )}
              </div>

              <div className="ticketStub">
                <button className="ticketAction" disabled={busy}>
                  <span>{joining ? "Join Room" : "Create Room"}</span>
                  <span className="sub">
                    {busy ? "Opening…" : "Enter"}
                    <ArrowRight size={12} />
                  </span>
                </button>
                <div className="ticketBarcode" aria-hidden="true" />
              </div>
            </div>
          </form>
        </motion.div>
      </div>

      <div className="marqueeBar" aria-hidden="true">
        <div className="marqueeTrack">
          {[...REEL_TITLES, ...REEL_TITLES].map(([title, year], i) => (
            <span className="marqueeItem" key={title + i}>
              {title} <em>{year}</em>
              <span className="marqueeSep" />
            </span>
          ))}
        </div>
      </div>
    </main>
  );
}
