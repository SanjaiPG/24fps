# 24fps

Private, six-seat watch rooms with synchronized movie, YouTube, Vimeo and file playback and browser-to-browser camera and microphone calls. The Vite client runs React and TypeScript. The Rust server runs Axum and Tokio with an in-memory room map. No database, paid API or extension required.

## Windows 11 quick start

1. Install Node.js 24 LTS and Git. Install Visual Studio Build Tools with **Desktop development with C++** and the Windows SDK, then rustup with stable MSVC Rust. Open fresh PowerShell windows. Verify `node --version`, `npm.cmd --version`, `rustc --version` and `cargo --version`.
2. From the repository root, start the API in terminal one.

```powershell
Set-Location backend
cargo run --locked
```

3. From the repository root in terminal two, start Vite.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

4. Open [localhost:5173](http://localhost:5173). Enter a name, create a room, copy **Invite** and open the link in a different browser profile for a local test. Click Join Room. Each participant opts into camera and microphone separately. For remote use, deploy over HTTPS. A localhost link points to the recipient's own computer.
5. Click Find a movie and search by title, choose a TV or anime episode, or use the Link or File tabs. Use the room play button or the embedded controls. If the browser blocks playback, click inside the player. Settings includes device selection, STUN-only testing and connection diagnostics. Open diagnostics from the active room to retain its peer connection. Use theatre mode to keep cameras visible. Native player fullscreen covers the app.

Vite proxies /api, /health and /ws to 127.0.0.1:3000. Use localhost in your browser because origins are matched exactly. HTTP and WS are for local development. Camera and microphone access generally require a secure context outside localhost. Stop both processes with Ctrl+C.

## Watching together

- **Search** uses Wikidata to match movie, TV and anime titles to provider IDs, with a small set of local suggestions. Searches go directly from your browser to Wikidata. Coverage depends on its catalog and the provider. Try a different title or English spelling if a result is missing.
- **Link** accepts embeddable YouTube videos and Shorts, public Vimeo links and public HTTPS media. Direct MP4/WebM playback depends on browser codecs. HLS and DASH manifests should end in .m3u8 and .mpd and allow cross-origin requests. Every viewer confirms the external video host. Never paste secret or signed URLs. All room members receive the selection.
- **File** shares the filename and timing. Open the same authorized copy on each device. A matching name cannot verify identical edits or durations. Streams without a shared seekable timeline, ads, protected subscription services, private embeds and arbitrary webpages may not synchronize or play.
- **Layout** lets you drag the divider beside the camera panel and below the player. Drag the bottom-right grip of a camera tile to adjust its height. Arrow keys also work when the grip has focus. Reset layout in People, adjust toolbar size under Settings or move and hide the panel from the toolbar.

## Configuration

Native Rust reads process variables, for example `$env:ROOM_TTL_SECONDS = '14400'` before cargo run. Docker Compose reads the root .env. Vite reads frontend/.env.local at startup or build. Never put a secret in a VITE_ variable.

| Variable | Default | Purpose |
| --- | --- | --- |
| BIND | 127.0.0.1:3000 | Rust listen address |
| ORIGINS | http://localhost:5173,http://localhost:3000 | Exact comma-separated browser origins |
| ROOM_TTL_SECONDS | 21600 | Absolute room lifetime |
| TURN_URL, TURN_USERNAME and TURN_PASSWORD | unset | Static TURN credentials for all joined browsers |
| TURN_URL and TURN_SECRET | unset | Optional coturn REST authentication |
| VITE_API_ORIGIN | page origin | Backend URL without trailing slash |
| VITE_DRIFT_SECONDS | 6 | Correction tolerance, minimum 1 |
| VITE_RELOAD_SECONDS | 30 | Automatic reload cooldown, minimum 5 |

## Protocol and privacy

- POST /api/rooms returns a random UUID and separate host token. GET /api/rooms/{id} returns availability and expiry. GET /health returns ok. GET /ws/{id} upgrades with an approved Origin. Anyone with the invitation can claim one of five open guest seats. Treat the link as a secret. There are no accounts or identity verification. Use private distribution and trusted peers.
- JOIN_ROOM binds an opaque per-seat token kept in sessionStorage. A reconnect replaces the previous socket. Unexpected disconnects reserve seats for two minutes plus up to one 30-second cleanup interval. Explicit leave releases the seat immediately. The next remaining seat inherits host privileges. Closing a tab can lose its token. Do not duplicate a tab to simulate another person.
- The server validates room membership, role and revisions, and projects position from a timestamp. The client estimates the server clock with heartbeat round trips. Host progress anchors the timeline. Duplicate events within tolerance are ignored. Play and pause normally use seamless postMessage commands. The host can use Resync to align everyone to the latest room time. Guest requests affect only their own player. Aligned players stay mounted. A fresh CineLite progress report showing a lag of at least two seconds can trigger a single timestamp reload subject to cooldown. YouTube, Vimeo and HTML video support live seeking. CineLite can pause locally when ahead. Use Jump to force a correction when behind to reload the frame with a whole-second t parameter adjusted for startup delay. Automatic correction uses a cooldown and repeated progress samples while playing. Buffering, ads, event timing and autoplay can affect alignment. Guest controls cannot change room state in host-only mode, but the app cannot disable controls inside a cross-origin iframe.
- The CineLite adapter accepts events only from the configured frame and exact CineLite origin. Its event shapes follow the supplied contract. Verify live event envelopes, identifiers, permitted embedding and quality support with the provider. Only use titles whose terms and rights permit this use. No screen capture, content downloading or DRM handling.
- Only signaling and playback metadata travel through the API. Each pair elects one offerer by participant ID to avoid glare. Six people create 15 independent peer connections. Device load and upload requirements increase with the group size. The camera defaults to a 640×360 target at 24 fps. Microphone processing requests echo cancellation, gain control and noise suppression. Wear headphones to prevent acoustic leakage. Neither audio nor video is recorded. A peer may learn network addresses through ICE. CineLite, STUN and any configured relay are external services with independent privacy practices.
- Production requires HTTPS/WSS, a single backend process and protective proxy configuration. No persistence or failover. A public deployment permits room creation and can issue temporary TURN credentials to new room owners. Limit access and apply relay quotas.

See [deployment and TURN](docs/deployment.md) and [automated tests and network checklist](docs/testing.md). The application code is MIT licensed. The license grants no rights to third-party content.

### Listening volume

Click the speaker icon on a remote tile to adjust that person from 0 to 100% or mute them just for you. Unmuting restores their previous level. These settings stay in your browser for the current room session and never change the other person's microphone, the movie or anyone else's mix.

### Room chat

Open the speech bubble in the room controls to send a message. Choose the reply arrow beside any message to quote it, then click a quote to find its original. Use the smile button beside a message to react. Pick another emoji to switch. Click a count to see who reacted, filter by emoji or remove your own reaction. The chat bell toggles incoming message sounds on this browser. Everyone in the room, including later arrivals, can see the most recent 100 messages. Messages are held in server memory until they roll off, the room is deleted or the service restarts. Each message is limited to 500 characters on one line.

### Room playback and call troubleshooting

Only the host can change the room timeline or media. Guest resync affects only that device. A closed connection disappears from the roster when the server detects it. The slot stays reserved for two minutes for reconnection unless the member explicitly leaves.

For ExpressTURN, set TURN_URL (turn:YOUR_ASSIGNED_HOST:3478), TURN_USERNAME and TURN_PASSWORD in the Render service environment. Use the relay credentials from the provider dashboard. Leave TURN_SECRET unset. Save and redeploy. With STUN only disabled, new room connections automatically try direct connectivity and can use the relay over UDP or TCP. An explicit transport query restricts the relay to that transport. Invalid or incomplete configuration falls back to STUN.

Static credentials are sent to each joined browser. Anyone who can create or join a room can retrieve and reuse them. Monitor usage, rotate credentials and prefer temporary credentials for public deployments. Never put relay credentials in VITE variables.

Open Connection diagnostics in the room and check the selected path for each peer. Direct means the relay was unnecessary for that connection. Relayed confirms TURN use. Port 3478 may be blocked even when HTTPS works. TURN relays call traffic only and cannot fix movie playback.
