import { WebSocket } from "ws";
import assert from "node:assert/strict";
import { once } from "node:events";
const origin = "http://localhost:5173";
const base = "http://127.0.0.1:3000";
async function create() {
  const response = await fetch(base + "/api/rooms", {
    method: "POST",
    headers: { origin },
  });
  assert.equal(response.status, 200);
  return response.json();
}
const a = await create(),
  b = await create();
const sockets = [];
async function join({ id, token }) {
  const ws = new WebSocket(base.replace("http", "ws") + "/ws/" + id, {
    origin,
  });
  sockets.push(ws);
  const inbox = [];
  ws.on("message", (m) => inbox.push(JSON.parse(m)));
  await once(ws, "open");
  const send = (m) => ws.send(JSON.stringify(m));
  send({ type: "JOIN_ROOM", name: "Test", token });
  async function read(type) {
    for (let i = 0; i < 200; i++) {
      const j = inbox.findIndex((m) => m.type === type);
      if (j >= 0) return inbox.splice(j, 1)[0];
      await new Promise((r) => setTimeout(r, 10));
    }
    throw Error("Missing " + type);
  }
  return { send, read, ws, inbox };
}
try {
  const untrusted = new WebSocket(base.replace("http", "ws") + "/ws/" + a.id, {
    origin: "https://untrusted.invalid",
  });
  await assert.rejects(once(untrusted, "open"), /403/);
  const bad = await join({ ...a, token: b.token });
  assert.equal((await bad.read("ERROR")).message, "Invalid session");
  const host = await join(a),
    other = await join(b),
    guest = await join({ id: a.id });
  const session = await guest.read("JOINED");
  const hostSession = await host.read("JOINED");
  guest.send({ type: "MIC_STATE", enabled: true });
  assert.deepEqual(await host.read("MIC_STATE"), {
    type: "MIC_STATE",
    id: session.id,
    enabled: true,
  });
  guest.send({ type: "MIC_STATE", id: hostSession.id, enabled: false });
  assert.equal((await guest.read("ERROR")).message, "Invalid message");
  const extras = [];
  for (let i = 0; i < 4; i++) {
    const x = await join({ id: a.id });
    await x.read("JOINED");
    const roster = (await x.read("ROOM_STATE")).participants;
    assert.equal(roster.find((p) => p.id === session.id).mic, true);
    extras.push(x);
  }
  guest.send({ type: "MIC_STATE", enabled: false });
  assert.equal((await host.read("MIC_STATE")).enabled, false);
  assert(!other.inbox.some((m) => m.type === "MIC_STATE"));
  const third = await join({ id: a.id });
  assert.equal((await third.read("ERROR")).message, "Room full");
  const media = { kind: "movie", id: 42, episode: 1, season: 1 };
  const change = { type: "MEDIA_CHANGED", revision: 0, media };
  guest.send(change);
  assert.equal((await guest.read("ERROR")).message, "Host controls playback");
  host.send(change);
  assert.deepEqual((await guest.read("PLAYBACK_SYNC")).playback.media, media);
  host.send({ type: "PLAYBACK_PLAY", revision: 1, position: 12 });
  assert.equal((await guest.read("PLAYBACK_SYNC")).playback.playing, true);
  await host.read("PLAYBACK_SYNC");
  await host.read("PLAYBACK_SYNC");
  guest.send({ type: "PLAYBACK_SYNC" });
  assert.equal((await guest.read("PLAYBACK_SYNC")).actor, null);
  assert(!host.inbox.some((x) => x.type === "PLAYBACK_SYNC"));
  host.send({ type: "PLAYBACK_SYNC" });
  assert.equal((await guest.read("PLAYBACK_SYNC")).playback.revision, 2);
  assert.equal((await host.read("PLAYBACK_SYNC")).actor, null);
  const offer = { type: "WEBRTC_OFFER", sdp: "v=0\r\nm=audio 9 test" };
  host.send({ ...offer, peer: session.id });
  assert.deepEqual(await guest.read("WEBRTC_OFFER"), {
    ...offer,
    peer: hostSession.id,
  });
  assert(!extras.some((x) => x.inbox.some((m) => m.type === "WEBRTC_OFFER")));
  host.send({ ...offer, peer: (await other.read("JOINED")).id });
  assert.equal((await host.read("ERROR")).message, "Peer unavailable");
  guest.send({ type: "CHAT_SEND", text: "  movie night  " });
  const original = (await host.read("CHAT_MESSAGE")).message;
  assert.equal(original.sender, session.id);
  assert.equal(original.text, "movie night");
  host.send({ type: "CHAT_SEND", text: "Yes!", reply_to: original.id });
  await guest.read("CHAT_MESSAGE");
  const reply = (await guest.read("CHAT_MESSAGE")).message;
  assert.equal(reply.reply_to, original.id);
  assert.equal(reply.sender, hostSession.id);
  const react = (client, emoji) =>
    client.send({ type: "CHAT_REACT", message_id: reply.id, emoji });
  react(guest, "love");
  const update = await host.read("CHAT_REACTIONS");
  assert.equal(update.message_id, reply.id);
  assert.deepEqual(update.reactions, {
    [session.id]: { name: "Test", emoji: "love" },
  });
  react(host, "love");
  assert.deepEqual((await host.read("CHAT_REACTIONS")).reactions, {
    [session.id]: { name: "Test", emoji: "love" },
    [hostSession.id]: { name: "Test", emoji: "love" },
  });
  react(guest, "wow");
  assert.equal(
    (await host.read("CHAT_REACTIONS")).reactions[session.id].emoji,
    "wow",
  );
  react(host, "love");
  reply.reactions = { [session.id]: { name: "Test", emoji: "wow" } };
  assert.deepEqual(
    (await host.read("CHAT_REACTIONS")).reactions,
    reply.reactions,
  );
  react(other, "love");
  assert.match((await other.read("ERROR")).message, /Original message/);
  assert(!other.inbox.some((m) => m.type === "CHAT_REACTIONS"));
  react(guest, "invalid");
  assert.equal((await guest.read("ERROR")).message, "Invalid message");
  other.send({ type: "CHAT_SEND", text: "test", reply_to: original.id });
  assert.match((await other.read("ERROR")).message, /Original message/);
  assert(!other.inbox.some((m) => m.type === "CHAT_MESSAGE"));
  guest.send({ type: "CHAT_SEND", text: "   " });
  assert.match((await guest.read("ERROR")).message, /500/);
  guest.ws.send("{");
  assert.equal((await guest.read("ERROR")).message, "Invalid message");
  guest.ws.close();
  await once(guest.ws, "close");
  await new Promise((resolve) => setTimeout(resolve, 100));
  const latest = host.inbox.filter((m) => m.type === "ROOM_STATE").at(-1);
  assert(!latest.participants.some((p) => p.id === session.id));
  const again = await join({ id: a.id, token: session.token });
  const restored = await again.read("JOINED");
  assert.equal(restored.id, session.id);
  assert.deepEqual(restored.history, [original, reply]);
  assert.equal((await again.read("ROOM_STATE")).playback.revision, 2);
  again.send({ type: "RENAME", name: "Renamed" });
  const renamed = await again.read("ROOM_STATE");
  assert.equal(
    renamed.participants.find((p) => p.id === session.id).name,
    "Renamed",
  );
  assert.equal(renamed.playback.revision, 2);
  again.send({ type: "PLAYBACK_PAUSE", revision: 2, position: 13 });
  assert.equal((await again.read("ERROR")).message, "Host controls playback");
  assert(
    !other.inbox.some((m) =>
      ["PLAYBACK_SYNC", "WEBRTC_OFFER"].includes(m.type),
    ),
  );
  host.send({ type: "LEAVE_ROOM" });
  assert.equal((await again.read("ROOM_STATE")).host, session.id);
  console.log("Socket integration passed");
} finally {
  for (const ws of sockets) {
    if (ws.readyState === 1) ws.send('{"type":"LEAVE_ROOM"}');
    ws.close();
  }
}
