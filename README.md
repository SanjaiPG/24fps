# SyncFrame

Private, two-seat watch rooms with synchronized CineLite playback and browser-to-browser camera and microphone calls. The Vite client runs React and TypeScript. The Rust server runs Axum and Tokio with an in-memory room map. No database, paid API or extension required.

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
5. Choose a permitted TMDB movie/series or AniList anime by numeric ID. Use the room play button or the embedded controls. If the browser blocks playback, click inside the player. Settings includes device selection, shared controls and connection diagnostics. Open diagnostics from the active room to retain its peer connection. Use theatre mode to keep cameras visible. Native player fullscreen covers the app.

Vite proxies /api, /health and /ws to 127.0.0.1:3000. Use localhost in your browser because origins are matched exactly. HTTP and WS are for local development. Camera and microphone access generally require a secure context outside localhost. Stop both processes with Ctrl+C.

## Configuration

Native Rust reads process variables, for example `$env:ROOM_TTL_SECONDS = '14400'` before cargo run. Docker Compose reads the root .env. Vite reads frontend/.env.local at startup or build. Never put a secret in a VITE_ variable.

| Variable | Default | Purpose |
| --- | --- | --- |
| BIND | 127.0.0.1:3000 | Rust listen address |
| ORIGINS | http://localhost:5173,http://localhost:3000 | Exact comma-separated browser origins |
| ROOM_TTL_SECONDS | 21600 | Absolute room lifetime |
| TURN_URL and TURN_SECRET | unset | Optional coturn REST authentication |
| VITE_API_ORIGIN | page origin | Backend URL without trailing slash |
| VITE_DRIFT_SECONDS | 6 | Correction tolerance, minimum 1 |
| VITE_RELOAD_SECONDS | 30 | Automatic reload cooldown, minimum 5 |

## Protocol and privacy

- POST /api/rooms returns a random UUID and separate host token. GET /api/rooms/{id} returns availability and expiry. GET /health returns ok. GET /ws/{id} upgrades with an approved Origin. Anyone with the invitation can claim an open guest seat. Treat the link as a secret. There are no accounts or identity verification. Use private distribution and trusted peers.
- JOIN_ROOM binds an opaque per-seat token kept in sessionStorage. A reconnect replaces the previous socket. Unexpected disconnects reserve seats for two minutes plus up to one 30-second cleanup interval. Explicit leave releases the seat immediately. The remaining person inherits host privileges. Closing a tab can lose its token. Do not duplicate a tab to simulate another person.
- The server validates room membership, role and revisions, and projects position from a timestamp. The client estimates the server clock with heartbeat round trips. Host progress anchors the timeline. Duplicate events within tolerance are ignored. Play and pause normally use seamless postMessage commands. Seeking and manual Resync reload the iframe with a whole-second t parameter. Automatic correction uses a cooldown and repeated progress samples while playing. Buffering, ads, event timing and autoplay can affect alignment. Guest controls cannot change room state in host-only mode, but the app cannot disable controls inside a cross-origin iframe.
- The player adapter accepts events only from the configured frame and exact CineLite origin. Its event shapes follow the supplied contract. Verify live event envelopes, identifiers, permitted embedding and quality support with the provider. Only use titles whose terms and rights permit this use. No screen capture, content downloading or DRM handling.
- Only signaling and playback metadata travel through the API. The host alone offers SDP to avoid glare. The camera defaults to a 640×360 target at 24 fps. Microphone processing requests echo cancellation, gain control and noise suppression. Wear headphones to prevent acoustic leakage. Neither audio nor video is recorded. A peer may learn network addresses through ICE. CineLite, STUN and any configured relay are external services with independent privacy practices.
- Production requires HTTPS/WSS, a single backend process and protective proxy configuration. No persistence or failover. A public deployment permits room creation and can issue temporary TURN credentials to new room owners. Limit access and apply relay quotas.

See [deployment and TURN](docs/deployment.md) and [automated tests and network checklist](docs/testing.md). The application code is MIT licensed. The license grants no rights to third-party content.
