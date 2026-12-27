# Deployment

## Single origin

Run `docker compose up --build -d` from the repository root after copying .env.example to .env and setting ORIGINS to your exact HTTPS origin without a trailing slash. Compose binds the service to loopback port 3000. Point DNS at the host, open TCP 80 and 443 for the reverse proxy and use a Caddyfile like this on the host.

```
watch.example.org {
    reverse_proxy 127.0.0.1:3000
    header {
        Referrer-Policy strict-origin-when-cross-origin
        X-Content-Type-Options nosniff
        Permissions-Policy "camera=(self), microphone=(self), display-capture=()"
        Content-Security-Policy "default-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-src https://embed.cinelite.st https://www.youtube.com https://player.vimeo.com; media-src https: blob:; worker-src 'self' blob:; connect-src 'self' https: wss://watch.example.org; frame-ancestors 'none'; base-uri 'none'"
    }
}
```

Run Caddy as a service with persistent certificate storage. Use a trusted certificate, WSS upgrades, and proxy idle timeout above 60 seconds. Do not expose the backend port publicly. Avoid access logs containing room URLs. Use per-client abuse controls at the edge. The server counts TCP peer addresses, so reverse proxy users share an IP bucket (120 units per 30 seconds, 5 per creation and 1 per upgrade). Use one replica. Rooms and sessions disappear at restart. SIGTERM or Ctrl+C initiates shutdown.

For a native production build on Windows, run from the root.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ../backend
cargo build --release --locked
New-Item -ItemType Directory -Force public
Copy-Item ../frontend/dist/* public -Recurse -Force
$env:ORIGINS = 'https://watch.example.org'
.\target\release\us.exe
```

## Split hosting

Build frontend on Cloudflare Pages with root frontend, Node 24, command `npm ci && npm run build`, output dist, and build variable VITE_API_ORIGIN set to the public HTTPS backend origin. Route /room/* and /diagnostics to index.html. Do not upload backend secrets. Check [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) for current build and file quotas.

A Docker web service on Render can host the backend using the root Dockerfile. Set BIND=0.0.0.0:3000, configure port 3000 and /health, set ORIGINS to the exact Pages or custom domain. Use HTTPS for the browser API URL. The frontend derives WSS. Preview origins must be explicitly trusted. [Render free web services](https://render.com/docs/free) have usage limits, idle spin-down and cold starts. Treat free instances as demos. Instance recycling loses every room. Review current pricing, WebSocket support and quotas before relying on a host.

## Optional relay

For static ExpressTURN credentials, configure TURN_URL=turn:YOUR_ASSIGNED_HOST:3478, TURN_USERNAME and TURN_PASSWORD on the backend. Leave TURN_SECRET unset. Redeploy and reconnect with STUN only disabled. Inspect the selected path in room diagnostics. Any user able to create or join a room can read these reusable credentials, so limit access and monitor quota.

Default ICE configuration uses only Google and Cloudflare STUN. A working HTTPS site or successful STUN gathering cannot guarantee two-device connectivity. For restrictive networks, self-host coturn with a public address, a trusted certificate for its hostname, a realm, use-auth-secret, static-auth-secret matching TURN_SECRET, tls-listening-port=443, and a reachable UDP relay port range. Use a separate IP from HTTPS when both bind 443. Set TURN_URL=turns:turn.example.org:443?transport=tcp and a random TURN_SECRET of at least 32 characters on the Rust server only. Configure quotas and deny internal, loopback and multicast peer ranges. Relay consumes bandwidth and may cost money.

The backend issues time-limited HMAC credentials scoped by participant ID on join. Keep the server clock synchronized. The client can see its temporary credential. A relay forwards encrypted WebRTC packets, never the movie. All participants should enable STUN-only mode to exclude relay. A network that only permits HTTP proxies may still prevent calls.
