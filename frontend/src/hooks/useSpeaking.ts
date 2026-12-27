import { useEffect, useState } from "react";

// Share one analysis context across all active tiles. No output connection:
// the video element already plays remote sound and local monitoring would echo.
let context: AudioContext | undefined;
let users = 0;

function resume() {
  if (context && context.state !== "running")
    void context.resume().catch(() => {});
}

export function useSpeaking(track: MediaStreamTrack | undefined) {
  const [speaker, setSpeaker] = useState<MediaStreamTrack>();
  useEffect(() => {
    if (!track || !window.AudioContext) return;
    let source: MediaStreamAudioSourceNode;
    let meter: AnalyserNode;
    try {
      context ??= new AudioContext();
      source = context.createMediaStreamSource(new MediaStream([track]));
      meter = context.createAnalyser();
      meter.fftSize = 2048;
      source.connect(meter);
    } catch {
      if (!users && context) {
        void context.close().catch(() => {});
        context = undefined;
      }
      return;
    }
    users++;
    document.addEventListener("pointerup", resume);
    document.addEventListener("keydown", resume);
    resume();
    const samples = new Float32Array(meter.fftSize);
    let speaking = false;
    let lastVoice = -Infinity;
    const timer = window.setInterval(() => {
      const live =
        track.enabled &&
        !track.muted &&
        track.readyState === "live" &&
        context?.state === "running";
      const now = performance.now();
      if (live) {
        meter.getFloatTimeDomainData(samples);
        let power = 0;
        for (const sample of samples) power += sample * sample;
        // A lower release threshold and short hold bridge gaps between syllables.
        if (Math.sqrt(power / samples.length) > (speaking ? 0.012 : 0.025))
          lastVoice = now;
      }
      const active = live && now - lastVoice < 420;
      if (active !== speaking) {
        speaking = active;
        setSpeaker(active ? track : undefined);
      }
    }, 75);
    return () => {
      clearInterval(timer);
      source.disconnect();
      meter.disconnect();
      setSpeaker(undefined);
      if (--users === 0) {
        document.removeEventListener("pointerup", resume);
        document.removeEventListener("keydown", resume);
        void context?.close().catch(() => {});
        context = undefined;
      }
    };
  }, [track]);
  return !!track && speaker === track;
}
