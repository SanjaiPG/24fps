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

const SEATS = [
  { id: "01", role: "Host · First chair" },
  { id: "02", role: "Guest · Invite link" },
  { id: "03", role: "Guest · Invite link" },
  { id: "04", role: "Guest · Invite link" },
  { id: "05", role: "Guest · Invite link" },
  { id: "06", role: "Guest · Invite link" },
];

export function Brand() {
  return (
    <a href="/" className="brand" aria-label="us — Private Screening Room">
      <img src="/us.svg" alt="" className="brandMark" />
      <span className="brandWord">us</span>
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
    [joining, change] = useState(!!invite),
    [hoveredSeat, setHoveredSeat] = useState(0),
    [clockText, setClockText] = useState("");

  useEffect(() => {
    const test = () =>
      fetch(api + "/health")
        .then((r) => set(r.ok))
        .catch(() => set(false));
    test();
    const i = setInterval(test, 20000);
    return () => clearInterval(i);
  }, []);

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClockText(
        d.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }),
      );
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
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
      <div className="heroBeamShimmer" aria-hidden="true" />

      <header className="landingHeader">
        <Brand />
        <div className="grow" />
        <span className="headerClock" aria-hidden="true">
          <span>24.00 FPS</span>
          <span>·</span>
          <strong>{clockText || "--:--:--"}</strong>
          <span>·</span>
          <span>Admit Six</span>
        </span>
        <div className="grow" />
        <span className="connection">
          <i className={online ? "online" : ""} />
          {online ? "Connected" : "Connecting"}
        </span>
        <a
          className="health"
          href="/diagnostics"
          title="Connection diagnostics"
          aria-label="Connection diagnostics"
        >
          <Activity />
        </a>
      </header>

      <div className="landingStage">
        <motion.div
          className="posterBlock"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="eyebrow">Private Screening Room · P2P Video</div>
          <h1 className="heroTitle">
            Six Seats<span className="heroDot">.</span>
            <br />
            One Screen<span className="heroDot">.</span>
          </h1>
          <p className="heroLead">
            Movies, YouTube, Vimeo, and local files in lockstep—with direct
            browser-to-browser cameras and zero accounts.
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
                  <span>
                    {joining ? "Redeem Invite" : "Private Screening"}
                  </span>
                  <strong>Admit 06</strong>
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
                      transition={{ duration: 0.2 }}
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
                    {error ? "" : "NO. 01—06 · INVITE ONLY"}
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
                    {busy ? "Opening…" : "Enter House"}
                    <ArrowRight size={11} />
                  </span>
                </button>
                <div className="ticketBarcode" aria-hidden="true" />
              </div>
            </div>
          </form>
        </motion.div>

        <motion.div
          className="auditoriumPanel"
          aria-label="Six seat house layout"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="auditoriumLabel">
            <span>House Seating</span>
            <strong>06 Max</strong>
          </div>
          <div className="arcScreen" aria-hidden="true">
            <svg viewBox="0 0 260 18" fill="none">
              <path
                d="M6 15 Q130 1 254 15"
                stroke="#F4EEE3"
                strokeOpacity="0.6"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="velvetRow">
            {SEATS.map((seat, idx) => (
              <button
                key={seat.id}
                type="button"
                className={
                  "velvetSeat" +
                  (idx === 0 ? " isHost" : "") +
                  (hoveredSeat === idx ? " isActive" : "")
                }
                onMouseEnter={() => setHoveredSeat(idx)}
                onFocus={() => setHoveredSeat(idx)}
                onClick={() => setHoveredSeat(idx)}
              >
                <svg viewBox="0 0 36 30" fill="none" aria-hidden="true">
                  <path
                    className="cushion"
                    d="M5 10C5 6.7 7.7 4 11 4H25C28.3 4 31 6.7 31 10V21H5V10Z"
                    fill="rgba(244,238,227,0.06)"
                    stroke="rgba(244,238,227,0.34)"
                    strokeWidth="1.4"
                  />
                  <rect
                    x="3"
                    y="19"
                    width="30"
                    height="6"
                    rx="2"
                    fill="rgba(244,238,227,0.12)"
                    stroke="rgba(244,238,227,0.3)"
                    strokeWidth="1.2"
                  />
                </svg>
                <span>{seat.id}</span>
              </button>
            ))}
          </div>
          <div className="velvetCaption">
            Seat {SEATS[hoveredSeat].id} · {SEATS[hoveredSeat].role}
          </div>
        </motion.div>
      </div>

      <div className="marqueeBar" aria-hidden="true">
        <div className="marqueeLabel">
          <i className="led live" />
          Now Ready
        </div>
        <div className="marqueeViewport">
          <div className="marqueeTrack">
            {[...REEL_TITLES, ...REEL_TITLES].map(([title, year], i) => (
              <span className="marqueeItem" key={title + i}>
                {title} <em>{year}</em>
                <span className="marqueeSep" />
              </span>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
