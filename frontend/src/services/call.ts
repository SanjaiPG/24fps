import type { Signal, Send } from "../types";
const stun = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];
export class Call {
  local = new MediaStream();
  peers = new Map<string, Peer>();
  turn: RTCIceServer | null = null;
  private personalRelay: RTCIceServer | null = null;
  get relay() {
    return this.personalRelay ?? this.turn;
  }
  get hasPersonalRelay() {
    return !!this.personalRelay;
  }
  setPersonalRelay(server: RTCIceServer | null) {
    this.personalRelay = server;
    this.restart();
    this.refresh();
  }
  only = false;
  send: Send;
  refresh: () => void;
  error: (s: string) => void;
  reconcile(self: string, ids: string[]) {
    for (const id of this.peers.keys()) if (!ids.includes(id)) this.remove(id);
    for (const id of ids)
      if (!this.peers.has(id)) {
        const peer = new Peer(this, id);
        this.peers.set(id, peer);
        // Stable ordering elects one offerer per pair, independent of room roles.
        peer.start(self < id);
      }
  }
  remove(id: string) {
    this.peers.get(id)?.disconnect();
    this.peers.delete(id);
  }
  disconnect() {
    for (const id of this.peers.keys()) this.remove(id);
  }
  restart() {
    for (const peer of this.peers.values()) {
      peer.start(peer.offerer);
      if (peer.offerer) peer.signal({ type: "CALL_READY" });
    }
  }
  private generation = { audio: 0, video: 0 };
  private devices = Promise.resolve();
  constructor(send: Send, refresh: () => void, error: (s: string) => void) {
    this.send = send;
    this.refresh = refresh;
    this.error = error;
  }
  device(kind: "audio" | "video", on: boolean, id: string, height: number) {
    const request = ++this.generation[kind];
    if (!on) return this.replace(kind, null);
    const result = this.devices.then(() =>
      this.acquire(kind, id, height, request),
    );
    this.devices = result.catch(() => {});
    return result;
  }
  private async acquire(
    kind: "audio" | "video",
    id: string,
    height: number,
    request: number,
  ) {
    if (this.generation[kind] !== request) return;
    const other = kind === "audio" ? "video" : "audio";
    const otherRequest = this.generation[other];
    const active = this.local.getTracks().find((t) => t.kind === other);
    const constraints =
      kind === "video"
        ? {
            height: { ideal: height },
            width: { ideal: Math.round((height * 16) / 9) },
            frameRate: { ideal: 24, max: 24 },
          }
        : {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          };
    // Some browsers end the first device when opening a second independently.
    const stream = await navigator.mediaDevices.getUserMedia({
      [other]: active?.getConstraints() ?? false,
      [kind]: {
        ...constraints,
        ...(id ? { deviceId: { exact: id } } : {}),
      },
    });
    await Promise.all(
      stream.getTracks().map((track) => {
        const key = track.kind === kind ? kind : other;
        if (this.generation[key] !== (key === kind ? request : otherRequest))
          return track.stop();
        return this.replace(key, track);
      }),
    );
  }
  private async replace(kind: string, track: MediaStreamTrack | null) {
    const old = this.local.getTracks().find((t) => t.kind === kind);
    if (old) {
      old.stop();
      this.local.removeTrack(old);
    }
    if (track) {
      this.local.addTrack(track);
      track.onended = () => {
        this.local.removeTrack(track);
        this.refresh();
      };
    }
    this.refresh();
    await Promise.all(
      [...this.peers.values()].map((p) => p.sender(kind)?.replaceTrack(track)),
    );
  }
  dispose() {
    this.personalRelay = null;
    this.generation.audio++;
    this.generation.video++;
    this.disconnect();
    this.local.getTracks().forEach((t) => {
      t.stop();
      this.local.removeTrack(t);
    });
  }
}
class Peer {
  remote = new MediaStream();
  pc?: RTCPeerConnection;
  offerer = false;
  call: Call;
  id: string;
  constructor(call: Call, id: string) {
    this.call = call;
    this.id = id;
  }
  send(m: Signal) {
    this.call.send({ ...m, peer: this.id });
  }
  retry?: number;
  private queue: Promise<void> = Promise.resolve();
  private pending: RTCIceCandidateInit[] = [];
  sender(kind: string) {
    return this.pc
      ?.getTransceivers()
      .find((t) => t.receiver.track.kind === kind)?.sender;
  }
  disconnect() {
    clearTimeout(this.retry);
    this.pc?.close();
    this.pc = undefined;
    this.pending = [];
    this.remote = new MediaStream();
    this.call.refresh();
  }
  start(offerer: boolean) {
    this.disconnect();
    this.offerer = offerer;
    const pc = (this.pc = new RTCPeerConnection({
      iceServers:
        this.call.relay && !this.call.only ? [...stun, this.call.relay] : stun,
    }));
    // Only the offerer creates offers. Both media sections exist even with devices off.
    if (offerer)
      for (const kind of ["audio", "video"])
        pc.addTransceiver(kind, { direction: "sendrecv" });
    pc.ontrack = (e) => {
      if (this.pc === pc) {
        this.remote.addTrack(e.track);
        this.call.refresh();
      }
    };
    pc.onicecandidate = (e) => {
      if (this.pc === pc && e.candidate)
        this.send({ type: "ICE_CANDIDATE", candidate: e.candidate.toJSON() });
    };
    pc.oniceconnectionstatechange = pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      this.call.refresh();
      if (
        pc.connectionState === "connected" &&
        ["connected", "completed"].includes(pc.iceConnectionState)
      )
        clearTimeout(this.retry);
      else if (
        ["failed", "disconnected"].includes(pc.connectionState) ||
        pc.iceConnectionState === "failed"
      )
        this.recover(pc);
    };
    if (!offerer) this.send({ type: "CALL_READY" });
    this.recover(pc, 15000);
  }
  private recover(pc: RTCPeerConnection, ms = 5000) {
    clearTimeout(this.retry);
    this.retry = window.setTimeout(() => {
      if (pc !== this.pc) return;
      if (this.offerer) this.signal({ type: "CALL_READY" });
      else this.send({ type: "CALL_READY" });
      this.recover(pc, 15000);
    }, ms);
  }
  signal(msg: Signal) {
    const pc = this.pc;
    if (!pc) return;
    this.queue = this.queue
      .then(async () => {
        if (pc !== this.pc) return;
        if (msg.type === "ICE_CANDIDATE") {
          if (!pc.remoteDescription) {
            if (this.pending.length < 128) this.pending.push(msg.candidate);
          } else await pc.addIceCandidate(msg.candidate);
          return;
        }
        if (msg.type === "CALL_READY") {
          if (!this.offerer) return;
          if (pc.signalingState === "have-local-offer")
            await pc.setLocalDescription({ type: "rollback" });
          pc.restartIce();
        } else {
          if ((msg.type === "WEBRTC_OFFER") === this.offerer) return;
          await pc.setRemoteDescription({
            type: this.offerer ? "answer" : "offer",
            sdp: msg.sdp,
          });
          for (const c of this.pending.splice(0))
            await pc.addIceCandidate(c).catch(() => {});
          if (this.offerer) return;
        }
        for (const t of pc.getTransceivers()) {
          t.direction = "sendrecv";
          await t.sender.replaceTrack(
            this.call.local
              .getTracks()
              .find((x) => x.kind === t.receiver.track.kind) ?? null,
          );
        }
        if (this.pc !== pc) return;
        await pc.setLocalDescription(
          this.offerer
            ? await pc.createOffer({ iceRestart: true })
            : await pc.createAnswer(),
        );
        if (this.pc !== pc) return;
        this.send({
          type: this.offerer ? "WEBRTC_OFFER" : "WEBRTC_ANSWER",
          sdp: pc.localDescription!.sdp,
        });
        const sender = this.sender("video");
        if (sender) {
          const p = sender.getParameters();
          if (p.encodings?.length) {
            p.encodings[0].maxBitrate = 1200000;
            p.degradationPreference = "balanced";
            await sender.setParameters(p).catch(() => {});
          }
        }
      })
      .catch(() => {
        if (this.pc === pc) {
          this.call.error("Call interrupted. Retrying…");
          this.recover(pc);
        }
      });
  }
}
