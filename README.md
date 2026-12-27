<p align="center">
  <img src="frontend/public/24fps.svg" width="64" height="64" alt="">
</p>

<h1 align="center">24fps</h1>

<p align="center">
  <strong>Watch together, wherever you are.</strong><br>
  Synchronized playback, video calls and chat for up to six people in a browser.
</p>

<p align="center">
  <a href="https://two4fps.onrender.com/"><strong>Open 24fps</strong></a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="LICENSE">MIT license</a>
</p>

![A three-person 24fps room with a sunset over mountains in the player, participant tiles on the right and playback controls below](docs/assets/room.jpg)

24fps lets you watch movies and videos with up to five friends. The host picks the video and controls the shared timeline. When the host pauses, everyone pauses. Each browser plays its own copy, so nobody needs to share their screen or upload a movie.

Join by invitation link, turn on your camera and microphone, or follow along in chat. You can also watch alone in **Solo** mode and invite friends later.

## Start a watch party

1. Select **Together**, enter a display name and choose **Create Room**.
2. Click **Invite** and share the link privately. Friends can also paste the link or room code into **Join Room**.
3. Search for a movie, TV episode or anime, paste a YouTube, Vimeo or direct video link, or open a local file. For local files, everyone needs the same copy with the same filename.
4. Press **Play**. If someone falls behind, they can use **Resync** to catch up. The host can resync the whole room.

## Screenshots

![The 24fps home screen with options to create a room, join friends or watch solo](docs/assets/home.jpg)

<table>
  <tr>
    <td width="50%" align="center"><strong>Room chat</strong></td>
    <td width="50%" align="center"><strong>Reactions and personal volume</strong></td>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="docs/assets/chat.jpg" width="350" alt="Chat showing a quoted reply and three emoji reactions">
    </td>
    <td align="center" valign="top">
      <img src="docs/assets/reactions.jpg" width="334" alt="Reaction list grouped by emoji, with the option to remove your own reaction">
      <br><br>
      <img src="docs/assets/people.jpg" width="342" alt="Noah’s tile with his listening volume set to 65 percent">
    </td>
  </tr>
</table>

- **Catch up on a conversation.** Reply to a specific message, click a quote to find the original, or click a reaction count to see who reacted. The bell toggles incoming message sounds for your browser.
- **Hear the dialogue.** Use the speaker icon on a friend's tile to lower their volume or mute them just for you. Unmuting restores the previous level. Their microphone and everyone else's mix stay unchanged.
- **See who's speaking.** A green outline highlights voice activity. The microphone icon shows whether that person has their mic on. The browser measures audio levels locally.
- **Arrange the screen.** Drag the player and camera dividers, resize individual tiles, or move and collapse the camera panel. Focus a resize handle and use the arrow keys for smaller adjustments.

<details>
<summary>See the video picker</summary>

![Video picker with Search, Link and File tabs and movie, TV and anime categories](docs/assets/picker.jpg)

The player supports embeddable YouTube and Vimeo videos, direct HTTPS links to MP4 and WebM files, and HLS and DASH streams. Playback depends on browser and provider support. Only share videos you have permission to watch together.

</details>

<sub>Captured locally with fictional participants and an original demo clip, <em>The Last Light</em>.</sub>

## Run locally

Install Git, then clone the repository. Choose **one** of the two methods below. No database, API key or environment file is required for local use.

```sh
git clone https://github.com/SanjaiPG/24fps.git
cd 24fps
```

### Option 1 · Docker Compose

With Docker running, run this command from the repository root.

```sh
docker compose up --build -d
```

Open [localhost:3000](http://localhost:3000). The root [Dockerfile](Dockerfile) builds both the web app and the Rust server. Stop the service with `docker compose down`. The default Compose configuration listens on loopback.

### Option 2 · Windows 11 with PowerShell

Install Node.js 24, Visual Studio Build Tools with **Desktop development with C++** and the Windows SDK, then install stable Rust through rustup using the MSVC toolchain. Open two PowerShell terminals at the repository root.

**Terminal 1 · Rust API and WebSockets**

```powershell
Set-Location backend
cargo run --locked
```

**Terminal 2 · React and Vite**

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open [localhost:5173](http://localhost:5173). Vite proxies `/api`, `/ws` and `/health` to the Rust service on port 3000. Check [the health endpoint](http://localhost:3000/health) for `ok`. Press Ctrl+C in each terminal to stop.

**Try a two-person room on one computer.** Create a room and open the invitation in another browser profile. Duplicating a tab can copy the same session token. A localhost link works only on the same computer.
