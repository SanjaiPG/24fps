import { useCallback, useEffect, useRef, useState } from "react";

export function useChatSound() {
  const [enabled, setEnabled] = useState(
    () => localStorage.chatSound !== "off",
  );
  const audio = useRef<AudioContext | null>(null);
  const unlock = useCallback(() => {
    if (!window.AudioContext) return;
    try {
      const context = (audio.current ??= new AudioContext());
      if (context.state !== "running") void context.resume().catch(() => {});
    } catch {
      // Audio is optional on browsers with media restrictions.
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    document.addEventListener("click", unlock, true);
    document.addEventListener("keydown", unlock, true);
    return () => {
      document.removeEventListener("click", unlock, true);
      document.removeEventListener("keydown", unlock, true);
      void audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, [enabled, unlock]);

  const notify = useCallback(() => {
    const context = audio.current;
    if (!context || context.state !== "running") return;
    const tone = context.createOscillator();
    const volume = context.createGain();
    const now = context.currentTime;
    tone.frequency.setValueAtTime(740, now);
    tone.frequency.exponentialRampToValueAtTime(1100, now + 0.045);
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(0.065, now + 0.009);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
    tone.connect(volume).connect(context.destination);
    tone.start(now);
    tone.stop(now + 0.24);
  }, []);

  function toggleSound() {
    if (!enabled) unlock();
    localStorage.chatSound = enabled ? "off" : "on";
    setEnabled(!enabled);
  }

  return { enabled, toggleSound, notify };
}
