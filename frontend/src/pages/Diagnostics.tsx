import { useEffect, useState } from "react";
import type { Call } from "../services/call";

function toneFor(v: string | undefined) {
  if (!v) return "";
  if (["Connected", "connected", "granted", "Direct", "completed"].includes(v))
    return "ok";
  if (["prompt", "connecting", "Relayed", "checking"].includes(v)) return "warn";
  if (["denied", "failed", "disconnected", "Not connected"].includes(v))
    return "bad";
  return "";
}

export function Diagnostics({ call, status }: { call: Call; status: string }) {
  const [stats, set] = useState<Record<string, string>>({});
  const [permissions, update] = useState<Record<string, string>>({});
  const [selected, select] = useState("");
  const peers = [...call.peers.values()];
  const pc = (call.peers.get(selected) ?? peers[0])?.pc;

  useEffect(() => {
    let active = true;
    const previous = new Map<string, { bytes: number; time: number }>();
    async function sample() {
      for (const name of ["camera", "microphone"]) {
        const permission = await navigator.permissions
          ?.query({ name: name as PermissionName })
          .catch(() => null);
        if (active)
          update((p) => ({ ...p, [name]: permission?.state ?? "unknown" }));
      }
      const report = await pc?.getStats().catch(() => null);
      if (!active || !report) return;
      const rows = Array.from(report.values());
      const pair =
        report.get(
          rows.find((x) => x.type === "transport" && x.selectedCandidatePairId)
            ?.selectedCandidatePairId,
        ) ??
        rows.find(
          (x) =>
            x.type === "candidate-pair" &&
            x.nominated &&
            x.state === "succeeded",
        );
      const l = report.get(pair?.localCandidateId),
        r = report.get(pair?.remoteCandidateId);
      const result: Record<string, string> = {
        Local: l?.candidateType,
        Remote: r?.candidateType,
        Path:
          l && r
            ? [l, r].some((c) => c.candidateType === "relay")
              ? "Relayed"
              : "Direct"
            : "—",
        "Relay protocol": l?.relayProtocol ?? r?.relayProtocol,
        RTT:
          pair?.currentRoundTripTime != null
            ? Math.round(pair.currentRoundTripTime * 1000) + " ms"
            : "—",
      };
      let lost = 0,
        received = 0;
      for (const x of rows) {
        if (x.type === "inbound-rtp") {
          lost += x.packetsLost ?? 0;
          received += x.packetsReceived ?? 0;
        }
        if (x.type !== "outbound-rtp") continue;
        const last = previous.get(x.id);
        if (last && x.timestamp > last.time)
          result[x.kind + " send"] =
            Math.round(
              (8 * (x.bytesSent - last.bytes)) / (x.timestamp - last.time),
            ) + " kbps";
        previous.set(x.id, { bytes: x.bytesSent, time: x.timestamp });
        if (x.kind === "video" && x.frameWidth) {
          result.Resolution = x.frameWidth + " × " + x.frameHeight;
          result.FPS = String(x.framesPerSecond ?? "—");
        }
      }
      if (lost + received)
        result["Receive loss"] =
          ((100 * lost) / (lost + received)).toFixed(2) + "%";
      set(result);
    }
    set({});
    sample();
    const timer = setInterval(sample, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pc]);

  const rows = Object.entries({
    ...permissions,
    ICE: pc?.iceConnectionState,
    Peer: pc?.connectionState,
    ...Object.fromEntries(
      [
        "Local",
        "Remote",
        "Relay protocol",
        "video send",
        "audio send",
        "Receive loss",
        "Resolution",
        "FPS",
      ].map((k) => [k, stats[k]]),
    ),
  });

  return (
    <>
      <div className="panelHead">
        <h2>Connection diagnostics</h2>
        <span className="panelTag">Telemetry</span>
      </div>

      <div className="diagHero">
        <div className="diagStat">
          <span>Signal</span>
          <strong className={toneFor(status)}>{status}</strong>
        </div>
        <div className="diagStat">
          <span>Route</span>
          <strong className={toneFor(stats.Path)}>
            {stats.Path || "—"}
          </strong>
        </div>
        <div className="diagStat">
          <span>Latency</span>
          <strong>{stats.RTT || "—"}</strong>
        </div>
      </div>

      {peers.length > 1 && (
        <label>
          Connection
          <select value={selected} onChange={(e) => select(e.target.value)}>
            {peers.map((p, i) => (
              <option key={p.id} value={p.id}>
                Peer {i + 1} · {p.id.slice(0, 6)}
              </option>
            ))}
          </select>
        </label>
      )}

      <dl className="diagGrid">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className={toneFor(v)}>{v || "—"}</dd>
          </div>
        ))}
      </dl>

      <small>
        Join a room with a second device to measure the active path. STUN
        gathering alone does not confirm connectivity.
      </small>
    </>
  );
}
