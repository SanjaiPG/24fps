import { useRef, useEffect, useState } from "react";
import { UserRound, Volume2 } from "lucide-react";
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
    <div className="tile">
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
    </div>
  );
}
