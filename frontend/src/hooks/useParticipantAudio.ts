import { useLayoutEffect, useRef, type RefObject } from "react";

// Some mobile browsers ignore changes to HTMLMediaElement.volume.
function supportsVolume() {
  try {
    const test = document.createElement("audio");
    test.volume = 0.5;
    return test.volume === 0.5;
  } catch {
    return false;
  }
}
const nativeVolume = supportsVolume();

export function useParticipantAudio(
  video: RefObject<HTMLVideoElement | null>,
  audio: MediaStreamTrack | undefined,
  level: number,
  muted: boolean,
) {
  const routed =
    !nativeVolume && !!window.AudioContext && !!audio && level < 100 && !muted;
  const gain = useRef<GainNode | null>(null);

  useLayoutEffect(() => {
    if (!routed || !audio) return;
    const context = new AudioContext();
    const source = context.createMediaStreamSource(new MediaStream([audio]));
    const node = context.createGain();
    gain.current = node;
    node.gain.value = 0;
    source.connect(node).connect(context.destination);
    const resume = () => {
      if (context.state !== "running") void context.resume().catch(() => {});
    };
    resume();
    document.addEventListener("pointerup", resume);
    document.addEventListener("keydown", resume);
    return () => {
      document.removeEventListener("pointerup", resume);
      document.removeEventListener("keydown", resume);
      gain.current = null;
      source.disconnect();
      node.disconnect();
      void context.close().catch(() => {});
    };
  }, [audio, routed]);

  useLayoutEffect(() => {
    if (nativeVolume && video.current) video.current.volume = level / 100;
    if (gain.current) gain.current.gain.value = level / 100;
  }, [video, level, routed, audio]);

  return routed;
}
