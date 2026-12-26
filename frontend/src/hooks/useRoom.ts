import { useEffect, useRef, useState } from "react";
import { Call } from "../services/call";
import { Clock } from "../utils/clock";
import type { Room, Server, Send } from "../types";
import type { Sync } from "../services/sync";
export const api = import.meta.env.VITE_API_ORIGIN || location.origin;
export function useRoom(id: string, name: string, error: (s: string) => void) {
  const [room, setRoom] = useState<Room>();
  const [me, identify] = useState("");
  const [status, setStatus] = useState("Connecting");
  const [, render] = useState(0);
  const sync = useRef<Sync | null>(null);
  const ws = useRef<WebSocket | null>(null);
  const [clock] = useState(() => new Clock());
  const [send] = useState<Send>(() => (m: Parameters<Send>[0]) => {
    if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(m));
  });
  const [call] = useState(
    () => new Call(send, () => render((i) => i + 1), error),
  );
  const [only, setOnly] = useState(localStorage.stun === "yes");
  call.only = only;
  function stun(value: boolean) {
    localStorage.stun = value ? "yes" : "no";
    setOnly(value);
    call.only = value;
    call.restart();
  }
  useEffect(() => {
    if (!id) return;
    let quit = false,
      attempt = 0,
      retry: number,
      heartbeat: number,
      self = "",
      last = 0,
      restoring = false;
    function connect() {
      const s = (ws.current = new WebSocket(
        api.replace(/^http/, "ws") + "/ws/" + id,
      ));
      s.onopen = () => {
        last = Date.now();
        s.send(
          JSON.stringify({
            type: "JOIN_ROOM",
            name,
            token: sessionStorage.getItem(id),
          }),
        );
        heartbeat = window.setInterval(() => {
          if (Date.now() - last > 30000) s.close();
          else send({ type: "PING", at: Date.now() });
        }, 10000);
      };
      s.onmessage = (e) => {
        if (quit) return;
        last = Date.now();
        const m: Server = JSON.parse(e.data);
        if ("now" in m)
          clock.observe(m.now, m.type === "PONG" ? m.at : undefined);
        switch (m.type) {
          case "JOINED":
            attempt = 0;
            self = m.id;
            identify(self);
            call.turn = m.turn;
            sessionStorage.setItem(id, m.token);
            sessionStorage.room = id;
            send({ type: "PING", at: last });
            setStatus("Connected");
            break;
          case "ROOM_STATE": {
            setRoom(m);
            call.reconcile(
              self,
              m.participants
                .filter((x) => x.online && x.id !== self)
                .map((x) => x.id),
            );
            if (sync.current) {
              sync.current.allowed = m.shared || m.host === self;
              sync.current.host = m.host === self;
              if (
                JSON.stringify(sync.current.p?.media) ===
                JSON.stringify(m.playback.media)
              )
                sync.current.apply(
                  m.playback,
                  false,
                  restoring,
                  restoring &&
                    Math.abs(
                      clock.expected(m.playback) - sync.current.local(),
                    ) > sync.current.threshold,
                );
            }
            restoring = false;
            break;
          }
          case "PARTICIPANT_JOINED":
          case "PARTICIPANT_LEFT":
            call.remove(m.id);
            break;
          case "PONG":
            break;
          case "PLAYBACK_SYNC":
            if (
              JSON.stringify(sync.current?.p?.media) ===
              JSON.stringify(m.playback.media)
            )
              sync.current?.apply(
                m.playback,
                m.actor === self,
                m.seek,
                m.actor === null && m.seek,
              );
            setRoom((r) => r && { ...r, playback: m.playback });
            break;
          case "ERROR":
            error(m.message);
            if (
              [
                "Room full",
                "Invalid session",
                "Room unavailable",
                "Room expired",
                "Invalid name",
              ].includes(m.message)
            ) {
              quit = true;
              setRoom(undefined);
              setStatus(m.message);
              s.close();
              call.dispose();
            }
            break;
          default:
            call.peers.get(m.peer)?.signal(m);
        }
      };
      s.onclose = () => {
        clearInterval(heartbeat);
        if (quit) return;

        call.disconnect();
        restoring = true;
        setStatus("Reconnecting");
        clock.best = Infinity;
        retry = window.setTimeout(
          connect,
          Math.min(15000, 800 * 2 ** attempt++),
        );
      };
    }
    connect();
    return () => {
      quit = true;
      clearTimeout(retry);
      clearInterval(heartbeat);
      ws.current?.close();
      call.dispose();
    };
  }, [id, name, call, clock, error, send, sync]);
  function leave() {
    send({ type: "LEAVE_ROOM" });
    sessionStorage.removeItem(id);
    sessionStorage.removeItem("room");
    call.dispose();
    location.assign("/");
  }
  return { room, me, status, send, call, clock, sync, leave, only, stun };
}
