import { useRef, useEffect, useState } from "react";
import { useSpeaking } from "../hooks/useSpeaking";
import {
  Mic,
  MicOff,
  Volume2,
  GripHorizontal,
  Pencil,
  Check,
} from "lucide-react";

function initials(raw: string) {
  const clean = raw.trim();
  if (!clean) return "U";
  const parts = clean.split(/\s+/);
  return (
    (parts[0][0] || "") + (parts.length > 1 ? parts[1][0] : "")
  ).toUpperCase();
}

export function Tile({
  stream,
  local = false,
  name,
  label,
  tone = 0,
  online,
  mic,
  onRename,
}: {
  stream: MediaStream;
  local?: boolean;
  name: string;
  label?: string;
  tone?: number;
  online: boolean;
  mic: boolean;
  onRename?: (next: string) => boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [height, resize] = useState<number>();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  function setHeight(value: number) {
    resize(Math.max(104, Math.min(innerHeight * 0.8, value)));
  }
  const [blocked, set] = useState(false),
    [visible, show] = useState(false);
  const video = stream.getVideoTracks()[0],
    audio = stream.getAudioTracks()[0];
  const speaking = useSpeaking(mic ? audio : undefined);
  const micLabel = speaking
    ? "Speaking"
    : mic
      ? "Microphone on"
      : "Microphone muted";

  useEffect(() => {
    const el = ref.current!;
    let active = true;
    el.muted = local;
    el.srcObject = stream;
    const update = () =>
      show(Boolean(video && !video.muted && video.readyState === "live"));
    update();
    video?.addEventListener("mute", update);
    video?.addEventListener("unmute", update);
    if (video || audio)
      el.play()
        .then(() => {
          if (active) set(false);
        })
        .catch(async () => {
          if (!active || local) return;
          set(true);
          el.muted = true;
          await el.play().catch(() => {});
        });
    else set(false);
    return () => {
      active = false;
      video?.removeEventListener("mute", update);
      video?.removeEventListener("unmute", update);
      el.srcObject = null;
    };
  }, [stream, video, audio, local]);

  function startEdit() {
    setDraft(label || "");
    setEditing(true);
  }

  function submitEdit() {
    if (onRename?.(draft)) setEditing(false);
  }

  return (
    <div className={speaking ? "tile isSpeaking" : "tile"} style={{ height }}>
      <div className={`tileAvatar tone${tone}`} aria-hidden="true">
        {initials(label || name)}
      </div>
      <video
        ref={ref}
        muted={local}
        playsInline
        autoPlay
        className={visible ? "" : "opacity-0"}
        style={{ transform: local ? "scaleX(-1)" : undefined }}
      />
      <div
        className={mic ? "micBadge" : "micBadge muted"}
        role="img"
        title={micLabel}
        aria-label={(label || name) + " · " + micLabel}
      >
        {mic ? <Mic size={14} /> : <MicOff size={14} />}
        {speaking && "Speaking"}
      </div>
      {blocked && (
        <button
          className="absolute z-10"
          onClick={() => {
            const el = ref.current!;
            el.muted = false;
            el.play()
              .then(() => set(false))
              .catch(() => {
                el.muted = true;
                void el.play().catch(() => {});
              });
          }}
        >
          <Volume2 />
          Enable playback
        </button>
      )}
      {editing ? (
        <form
          className="tileRenameForm"
          onSubmit={(e) => {
            e.preventDefault();
            submitEdit();
          }}
        >
          <input
            autoFocus
            aria-label="New display name"
            value={draft}
            maxLength={32}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setEditing(false);
            }}
            onBlur={() => setEditing(false)}
          />
          <button
            type="submit"
            aria-label="Save name"
            onMouseDown={(e) => e.preventDefault()}
          >
            <Check size={13} />
          </button>
        </form>
      ) : (
        <span title={name}>
          <i className={online ? "online" : ""} />
          {name}
        </span>
      )}
      {onRename && !editing && (
        <button
          type="button"
          className="tileRenameBtn"
          title="Rename"
          aria-label="Rename"
          onClick={startEdit}
        >
          <Pencil size={12} />
        </button>
      )}
      <button
        className="tileGrip"
        title={"Resize camera · " + name}
        onDoubleClick={() => resize(undefined)}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            setHeight(
              e.clientY -
                e.currentTarget.parentElement!.getBoundingClientRect().top +
                12,
            );
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            setHeight(
              e.currentTarget.parentElement!.clientHeight +
                (e.key === "ArrowUp" ? -16 : 16),
            );
          }
        }}
      >
        <GripHorizontal />
      </button>
    </div>
  );
}
