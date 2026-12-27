import { useState, useEffect, useRef } from "react";
import { ArrowRight, Link2, Users, User } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { api } from "../hooks/useRoom";

export const GITHUB_PROFILE = "https://github.com/SanjaiPG";
export const GITHUB_REPO = "https://github.com/SanjaiPG/us";

export function GitHubIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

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
    <a href="/" className={"brand " + className} aria-label="24fps">
      <img src="/24fps.svg" alt="" className="brandMark" />
      <span className="brandWord">fps</span>
    </a>
  );
}

export function Home({
  invite,
  enter,
  enterSolo,
}: {
  invite: string;
  enter: (id: string, name: string) => void;
  enterSolo: () => void;
}) {
  const [checked, setChecked] = useState(false),
    [online, set] = useState(true),
    [code, edit] = useState(invite),
    [name, rename] = useState(sessionStorage.displayName || ""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [joining, change] = useState(!!invite),
    [solo, setSolo] = useState(false);
  const bodyInnerRef = useRef<HTMLDivElement>(null);
  const [bodyHeight, setBodyHeight] = useState<number>();

  useEffect(() => {
    const el = bodyInnerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setBodyHeight(el.offsetHeight);
    });
    ro.observe(el);
    setBodyHeight(el.offsetHeight);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const test = () =>
      fetch(api + "/health")
        .then((r) => {
          set(r.ok);
          setChecked(true);
        })
        .catch(() => {
          set(false);
          setChecked(true);
        });
    test();
    const i = setInterval(test, 20000);
    return () => clearInterval(i);
  }, []);

  async function start(create: boolean) {
    if (solo) {
      enterSolo();
      return;
    }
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

      {checked && !online && !solo && (
        <div className="floatingStatus">
          <a
            className="statusPill connection isOffline"
            href="/diagnostics"
            title="Server unreachable — open diagnostics"
          >
            <i />
            Offline
          </a>
        </div>
      )}

      <div className="landingBody">
        <motion.div
          className="homeContent"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <h1 className="homeTitle">
            {solo ? "Just press play." : "Watch together."}
          </h1>
          <p className="homeLead">
            {solo
              ? "Private solo screening for movies, YouTube, Vimeo, and local files—switch to a room anytime."
              : "Movies, YouTube, Vimeo, and local videos in sync—with live camera and mic."}
          </p>

          <form
            className="ticketWrap"
            onSubmit={(e) => {
              e.preventDefault();
              start(!joining);
            }}
          >
            <div className={"ticket " + (solo ? "isSolo" : "")}>
              <div className="ticketMain">
                <div className="ticketMeta">
                  <div className="modeSwitch" role="tablist" aria-label="Watch mode">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!solo}
                      className={!solo ? "active" : ""}
                      onClick={() => {
                        setSolo(false);
                        warn("");
                      }}
                    >
                      {!solo && (
                        <motion.span
                          layoutId="ticketModePill"
                          className="modePillBg"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        />
                      )}
                      <Users size={12} />
                      <span>Together</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={solo}
                      className={solo ? "active" : ""}
                      onClick={() => {
                        setSolo(true);
                        change(false);
                        warn("");
                      }}
                    >
                      {solo && (
                        <motion.span
                          layoutId="ticketModePill"
                          className="modePillBg"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                        />
                      )}
                      <User size={12} />
                      <span>Solo</span>
                    </button>
                  </div>
                  <strong>{solo ? "One seat" : "Invite only"}</strong>
                </div>

                <div
                  className="ticketBody"
                  style={
                    bodyHeight !== undefined ? { height: bodyHeight } : undefined
                  }
                >
                  <div ref={bodyInnerRef}>
                    <AnimatePresence mode="wait" initial={false}>
                      {solo ? (
                        <motion.div
                          key="solo-body"
                          className="soloTicketNote"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                        >
                          No room or camera needed. Bring friends in whenever you
                          like.
                        </motion.div>
                      ) : (
                        <motion.div
                          key="room-body"
                          className="ticketFields"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.16 }}
                        >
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
                                style={{ overflow: "clip" }}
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
                              {error ? "" : "No account needed"}
                            </span>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {error && (
                  <small className="ticketError" role="alert">
                    {error}
                  </small>
                )}
              </div>

              <div className="ticketStub">
                <button className="ticketAction" disabled={busy}>
                  <span>
                    {solo
                      ? "Watch Alone"
                      : joining
                        ? "Join Room"
                        : "Create Room"}
                  </span>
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

      <div className="homeCredits">
        <a
          className="creditPill"
          href={GITHUB_PROFILE}
          target="_blank"
          rel="noreferrer"
        >
          <span className="creditLabel">Made by</span>
          <strong>SanjaiPG</strong>
        </a>
        <a
          className="creditPill creditPrimary"
          href={GITHUB_REPO}
          target="_blank"
          rel="noreferrer"
        >
          <GitHubIcon size={16} />
          <strong>24fps · GitHub</strong>
        </a>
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
