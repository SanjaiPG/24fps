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
    if (call.pc) {
      call.start(call.host);
      if (call.host) call.signal({ type: "CALL_READY" });
    }
  }
  useEffect(() => {
    if (!id) return;
    let quit = false,
      attempt = 0,
      retry: number,
      heartbeat: number,
      self = "",
      peer = "",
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
            const other =
              m.participants.find((x) => x.id !== self && x.online)?.id ?? "";
            if (
              other &&
              (!call.pc || peer !== other || call.host !== (m.host === self))
            )
              call.start(m.host === self);
            if (!other && call.pc) call.disconnect();
            peer = other;
            if (sync.current) {
              sync.current.allowed = m.shared || m.host === self;
              sync.current.host = m.host === self;
              sync.current.apply(
                m.playback,
                false,
                restoring,
                restoring &&
                  Math.abs(clock.expected(m.playback) - sync.current.local()) >
                    sync.current.threshold,
              );
            }
            restoring = false;
            break;
          }
          case "PARTICIPANT_JOINED":
          case "PARTICIPANT_LEFT":
            peer = "";
            call.disconnect();
            break;
          case "PONG":
            break;
          case "PLAYBACK_SYNC":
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
            call.signal(m);
        }
      };
      s.onclose = () => {
        clearInterval(heartbeat);
        if (quit) return;
        peer = "";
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
