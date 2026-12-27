import { useEffect, useRef, useState } from "react";
import { useChatSound } from "./useChatSound";
import { Call } from "../services/call";
import { Clock } from "../utils/clock";
import type { ChatMessage, Room, Server, Send } from "../types";
import type { Sync } from "../services/sync";

export const api = import.meta.env.VITE_API_ORIGIN || location.origin;

export function useRoom(id: string, name: string, error: (s: string) => void) {
  const {enabled: soundEnabled, toggleSound, notify} = useChatSound();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [room, setRoom] = useState<Room>();
  const [me, identify] = useState("");
  const [status, setStatus] = useState("Connecting");
  const [, render] = useState(0);
  const sync = useRef<Sync | null>(null);
  const selectedRevision = useRef<number | null>(null);
  const ws = useRef<WebSocket | null>(null);
  const nameRef = useRef(name);
  const [clock] = useState(() => new Clock());
  const [send] = useState<Send>(() => (m: Parameters<Send>[0]) => {
    if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(m));
  });
  const [call] = useState(
    () => new Call(send, () => render((i) => i + 1), error),
  );
  const microphone = call.local.getAudioTracks()[0];
  useEffect(() => {
    if (status !== "Connected") return;
    if (!microphone) {
      send({type:"MIC_STATE",enabled:false});
      return;
    }
    const publish = () => send({
      type: "MIC_STATE",
      enabled: microphone.enabled && !microphone.muted && microphone.readyState === "live",
    });
    publish();
    microphone.addEventListener("mute", publish);
    microphone.addEventListener("unmute", publish);
    return () => {
      microphone.removeEventListener("mute", publish);
      microphone.removeEventListener("unmute", publish);
    };
  }, [microphone, status, send]);
  const [only, setOnly] = useState(localStorage.stun === "yes");
  call.only = only;

  function stun(value: boolean) {
    localStorage.stun = value ? "yes" : "no";
    setOnly(value);
    call.only = value;
    call.restart();
  }

  useEffect(() => {
    nameRef.current = name;
  }, [name]);

  useEffect(() => {
    if (!id) return;
    selectedRevision.current = null;
    let quit = false,
      attempt = 0,
      retry: number,
      heartbeat: number,
      self = "",
      last = 0,
      restoring = false;

    function connect() {
      const s = new WebSocket(api.replace(/^http/, "ws") + "/ws/" + id);
      ws.current = s;
      s.onopen = () => {
        if (quit || s !== ws.current) {
          s.close();
          return;
        }
        last = Date.now();
        s.send(
          JSON.stringify({
            type: "JOIN_ROOM",
            name: nameRef.current,
            token: sessionStorage.getItem(id),
          }),
        );
        heartbeat = window.setInterval(() => {
          if (Date.now() - last > 30000) s.close();
          else send({ type: "PING", at: Date.now() });
        }, 10000);
      };

      s.onmessage = (e) => {
        if (quit || ws.current !== s) return;
        last = Date.now();
        const m: Server = JSON.parse(e.data);
        if ("now" in m)
          clock.observe(m.now, m.type === "PONG" ? m.at : undefined);
        switch (m.type) {
          case "MIC_STATE":
            setRoom((r) => r && {
              ...r,
              participants: r.participants.map((p) =>
                p.id === m.id ? {...p, mic: m.enabled} : p,
              ),
            });
            break;
          case "CHAT_REACTIONS":
            setMessages((previous) =>
              previous.map((message) =>
                message.id === m.message_id
                  ? { ...message, reactions: m.reactions }
                  : message,
              ),
            );
            break;
          case "CHAT_MESSAGE":
            if (m.message.sender !== self) notify();
            setMessages((previous) => [...previous.slice(-99), m.message]);
            break;
          case "JOINED":
            setMessages(m.history ?? []);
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
              sync.current.allowed = m.host === self;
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
              m.actor === self &&
              m.playback.media &&
              m.playback.position === 0 &&
              !m.playback.playing &&
              m.seek &&
              JSON.stringify(sync.current?.p?.media) !==
                JSON.stringify(m.playback.media)
            ) {
              selectedRevision.current = m.playback.revision;
            }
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
        if (ws.current !== s) return;
        clearInterval(heartbeat);
        if (quit) return;

        call.disconnect();
        restoring = true;
        setStatus("Reconnecting");
        clock.best = Infinity;
        retry = window.setTimeout(
          () => connect(),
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
  }, [id, call, clock, error, send, sync, notify]);

  function rename(next: string) {
    const clean = next.trim();
    if (!clean) {
      error("Name cannot be empty.");
      return false;
    }
    if (clean.length > 32 || /\p{Cc}/u.test(clean)) {
      error("Use up to 32 visible characters.");
      return false;
    }
    if (clean === nameRef.current) return true;
    nameRef.current = clean;
    sessionStorage.displayName = clean;
    send({ type: "RENAME", name: clean });
    return true;
  }

  function leave(redirect = true) {
    send({ type: "LEAVE_ROOM" });
    sessionStorage.removeItem(id);
    sessionStorage.removeItem("room");
    call.dispose();
    setMessages([]);
    setRoom(undefined);
    identify("");
    setStatus("Connecting");
    if (redirect) location.assign("/");
  }

  return {
    room,
    messages,
    soundEnabled,
    toggleSound,
    me,
    status,
    send,
    call,
    clock,
    sync,
    selectedRevision,
    leave,
    rename,
    only,
    stun,
  };
}
