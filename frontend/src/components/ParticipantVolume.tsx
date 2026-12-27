import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Volume1, Volume2, VolumeX } from "lucide-react";

export type Mix = { level: number; muted: boolean };
export const normalMix: Mix = { level: 100, muted: false };

export function ParticipantVolume({
  name,
  mix,
  change,
}: {
  name: string;
  mix: Mix;
  change: (next: Mix) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { level, muted } = mix;
  const percent = muted ? 0 : level;
  const Icon = muted ? VolumeX : level < 50 ? Volume1 : Volume2;
  const action = (muted ? "Unmute " : "Mute ") + name + " for me";

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return (
    <div
      className="participantVolume"
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={button}
        className="volumeTrigger"
        aria-expanded={open}
        title={
          muted ? name + " is muted for you" : name + " · " + percent + "%"
        }
        aria-label={"Listening volume for " + name}
        onClick={() => setOpen(!open)}
      >
        <Icon size={15} />
        {percent !== 100 && <small>{muted ? "Muted" : percent + "%"}</small>}
      </button>
      {open && (
        <div
          className="volumePanel"
          role="group"
          aria-label="Only you hear this change"
        >
          <button
            type="button"
            title={action}
            aria-label={action}
            onClick={() => change({ level, muted: !muted })}
          >
            <Icon size={16} />
          </button>
          <input
            type="range"
            min="0"
            max="100"
            value={percent}
            aria-label={name + " volume"}
            aria-valuetext={percent + "%"}
            style={{ "--fill": percent + "%" } as CSSProperties}
            onChange={(e) => {
              const value = e.currentTarget.valueAsNumber;
              change({ level: value || level, muted: value === 0 });
            }}
          />
          <small>{percent}%</small>
        </div>
      )}
    </div>
  );
}
