import { useEffect, useState } from "react";

const BLADES = 8;

export function MaskTransition({
  active,
  onSwap,
  onDone,
}: {
  active: boolean;
  onSwap: () => void;
  onDone: () => void;
}) {
  const [phase, setPhase] = useState<"idle" | "in" | "out">("idle");

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onSwap();
      onDone();
      return;
    }
    setPhase("in");
    const swapTimer = window.setTimeout(() => {
      onSwap();
      setPhase("out");
    }, 340);
    const doneTimer = window.setTimeout(() => {
      setPhase("idle");
      onDone();
    }, 760);
    return () => {
      clearTimeout(swapTimer);
      clearTimeout(doneTimer);
    };
  }, [active, onSwap, onDone]);

  if (phase === "idle") return null;

  return (
    <div className={"maskOverlay phase-" + phase} aria-hidden="true">
      {Array.from({ length: BLADES }).map((_, i) => (
        <span
          key={i}
          className="maskBlade"
          style={{
            // Stagger outward from center like interlocking magnetic plates
            animationDelay: `${Math.abs(i - (BLADES - 1) / 2) * 24}ms`,
          }}
        />
      ))}
    </div>
  );
}
