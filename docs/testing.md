# Verification

From backend run `cargo test --locked`, `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`. From frontend run `npm ci`, `npm test`, `npm run lint`, and `npm run build`. Run `node tests/socket.mjs` with the default backend running. It creates temporary rooms on loopback. With both development processes running, `node tests/browser.mjs` uses installed Edge, three isolated contexts, a mock provider, and synthetic media. Set BROWSER_CHANNEL=chrome for installed Chrome. No real media, service availability, or campus network characteristics can be verified this way.

## Group and media checks

- [ ] Join three through six devices. Check each camera and incoming audio separately. Leave, rejoin and transfer the host. Check that other pairs remain connected. Attempt a seventh join.
- [ ] Test a permitted YouTube URL, public Vimeo link, direct HTTPS MP4, HLS and DASH VOD. Look for blocked embeds, missing CORS headers and autoplay prompts. Seek and resync in each source.
- [ ] Open identical local video files on different devices. Verify the network inspector shows no upload. Switch back to another source.
- [ ] Send a chat message, reply, filter emoji reactions and reconnect. Confirm the chat stays in its room. Mute the chat bell and test incoming alerts.
- [ ] Check the speaking badge and mic icon. Adjust a remote participant’s volume, mute them locally and check that a third listener still hears them.
- [ ] Resize the screen, camera panel and individual tiles with the mouse, keyboard and touch. Reset and try theatre mode.

## Two-device acceptance

Use HTTPS with two separate browsers, headsets and authorized content. Record the browser/OS, network pairing, settings, selected path and observed drift for each run. Avoid recording SDP, candidate addresses, invite URLs or participant information.

- [ ] Run on two devices on one Wi-Fi network.
- [ ] Repeat across unrelated residential networks.
- [ ] Repeat on college Wi-Fi, then college Wi-Fi to mobile hotspot.
- [ ] Repeat on cellular hotspot to a separate network.
- [ ] Turn STUN only on at **both** ends. Start calls with both inputs initially off. Confirm the selected candidate pair and bidirectional media after enabling devices. A server-reflexive candidate alone proves no working path.
- [ ] Enable configured TURN at both ends on a network blocking direct paths. Confirm a selected relay candidate, transport when exposed, increasing bitrates, and intelligible audio. A direct path with TURN configured is valid but does not test relay. Inspect TLS and firewall configuration if no pair succeeds.
- [ ] Revoke permissions, deny an input, change each device, mute, disable video, switch resolutions. Check the other device and OS capture indicators after leave. Verify echo with headphones and silent movie audio at the peer when the microphone is off.
- [ ] Try a wrong origin, unknown room, wrong token and seventh participant. Verify isolation between two rooms, refresh recovery, host leave/transfer, and expiry with a short TTL.
- [ ] Use an authorized title of each format. Check event envelope and IDs, episode changes, initial quality, play/pause from iframe and app, host-only timeline control, guest restrictions, late join, blocked autoplay and resumption after an explicit gesture.
- [ ] Seek forward over 10 seconds. Compare times after two progress reports and cooldown. Check that an aligned player stays mounted on Resync. Verify guest Resync affects only that viewer. For CineLite, check that a confirmed offset can trigger a timestamp reload after cooldown. Test the host’s Jump button separately. Verify small jitter causes no reload. Simulate buffering, sleep/wake, Wi-Fi changes, socket interruption and ICE restart.
- [ ] Check mobile portrait/landscape, theatre layout, camera ordering/collapse, diagnostics returning to the same room, and copy invite fallback.

A network may block the provider independently of signaling or calls. A TURN service cannot fix blocked iframe playback.
