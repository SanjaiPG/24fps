import { useRef, useEffect, useState } from "react";
import { UserRound, Volume2, GripHorizontal } from "lucide-react";
export function Tile({
  stream,
  local = false,
  name,
  online,
}: {
  stream: MediaStream;
  local?: boolean;
  name: string;
  online: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [height, resize] = useState<number>();
  function setHeight(value: number) {
    resize(Math.max(104, Math.min(innerHeight * 0.8, value)));
  }
  const [blocked, set] = useState(false),
    [visible, show] = useState(false);
  const video = stream.getVideoTracks()[0],
    audio = stream.getAudioTracks()[0];
  useEffect(() => {
    const el = ref.current!;
    el.srcObject = stream;
    const update = () =>
      show(Boolean(video && !video.muted && video.readyState === "live"));
    update();
    video?.addEventListener("mute", update);
    video?.addEventListener("unmute", update);
    if (video || audio)
      el.play()
        .then(() => set(false))
        .catch(() => set(true));
    return () => {
      video?.removeEventListener("mute", update);
      video?.removeEventListener("unmute", update);
      el.srcObject = null;
    };
  }, [stream, video, audio]);
  return (
    <div className="tile" style={{ height }}>
      <UserRound size={32} />
      <video
        ref={ref}
        muted={local}
        playsInline
        autoPlay
        className={visible ? "" : "opacity-0"}
        style={{ transform: local ? "scaleX(-1)" : undefined }}
      />
      {blocked && (
        <button
          className="absolute"
          onClick={() => ref.current?.play().then(() => set(false))}
        >
          <Volume2 />
          Enable playback
        </button>
      )}
      <span>
        <i className={online ? "online" : ""} />
        {name}
      </span>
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
