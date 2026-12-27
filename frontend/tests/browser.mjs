import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
  args: [
    "--use-fake-device-for-media-stream",
    "--disable-gpu",
    "--disable-background-timer-throttling",
  ],
});
try {
  const errors = [];
  const host = await browser.newPage(),
    guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const third = await browser.newPage();
  let loads = 0;
  for (const page of [host, guest, third]) {
    await page.route("https://www.wikidata.org/**", (r) =>
      r.fulfill({ json: { search: [] } }),
    );

    await page.context().grantPermissions(["camera", "microphone"], {
      origin: "http://localhost:5173",
    });
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route("https://www.youtube.com/iframe_api", (r) =>
      r.fulfill({
        contentType: "application/javascript",
        body: `
      window.YT={Player:class {
        constructor(holder,opts){
          this.options=opts;this.node=holder;
          holder.dataset.testid="youtube";holder.dataset.video=opts.videoId
          setTimeout(()=>opts.events.onReady(),0)
        }
        seekTo(t){this.time=t}
        getCurrentTime(){return this.time||0}
        playVideo(){this.node.textContent="YouTube playing";this.options.events.onStateChange({data:1})}
        pauseVideo(){this.node.textContent="YouTube paused";this.options.events.onStateChange({data:2})}
        destroy(){this.node.remove()}
      }}
      window.onYouTubeIframeAPIReady()
    `,
      }),
    );
    await page.route(
      "https://embed.cinelite.st/**",
      (r) => (
        loads++,
        r.fulfill({
          contentType: "text/html",
          // Model a player which starts listening after the iframe load event.
          body: `<script>
            let ready=false;
            const report=playing=>{
              parent.postMessage({type:"CINELITE_PLAYER_STATE",playing},"http://localhost:5173")
              if(playing) setTimeout(()=>parent.postMessage({type:"CINELITE_PLAYBACK_PROGRESS",mediaId:157336,currentTime:0.2,duration:500},"http://localhost:5173"),200)
            };
            onmessage=e=>{if(ready && e.data.type==="CINELITE_CMD")report(e.data.action==="play")};
            setTimeout(()=>{ready=true;report(false)},200)
          </script>`,
        })
      ),
    );
  }
  await host.goto("http://localhost:5173/solo");
  await host.getByText("Find a movie").click();
  await host
    .locator(".results button")
    .filter({ hasText: "Interstellar" })
    .click();
  await expect.poll(() => loads).toBe(1);
  await expect(host.getByText("Playing", { exact: true })).toBeVisible();
  await host.getByTitle("Settings").click();
  await host.getByLabel("Movie starting quality").selectOption("480p");
  await host.getByLabel("Close", { exact: true }).click();
  await expect(host.getByText("Playing", { exact: true })).toBeVisible();
  expect(loads).toBe(1);
  loads = 0;
  await host.goto("http://localhost:5173");
  await host.getByText("Create Room").click();
  await host.getByText("Find a movie").click();
  await host.getByLabel("Search by title").fill("Interstellar");
  await host
    .locator(".results button")
    .filter({ hasText: "Interstellar" })
    .click();
  await expect(
    host.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await host.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(host.getByText("Paused", { exact: true })).toBeVisible();
  await guest.goto(host.url());
  await guest.getByText("Join Room").click();
  await expect(guest.locator(".roomBarLeft strong")).toHaveText("Interstellar");
  await third.goto(host.url());
  await third.getByLabel("Display name").fill("Third");
  await expect(third.getByLabel("Room code")).toHaveValue(
    new URL(host.url()).pathname.split("/").pop(),
  );
  await third.getByText("Join Room").click();
  await expect(third.locator(".roomBarLeft strong")).toHaveText("Interstellar");
  await expect.poll(() => loads).toBe(3);
  const showDock = async (p) => {
    const v = p.viewportSize() || { width: 1280, height: 720 };
    await p.mouse.move(v.width / 2, v.height - 8);
    await expect(p.locator(".roomBar.isVisible")).toHaveCount(1);
  };
  await showDock(guest);
  await guest.getByTitle("Room chat").click();
  for (const page of [host, guest]) {
    await page.evaluate(() => {
      window.alertTones = 0;
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.alertTones++;
        return start.apply(this, args);
      };
    });
  }
  await guest.getByLabel("Chat message").fill("Did you see that?");
  await guest.getByLabel("Chat message").press("Enter");
  await guest.getByLabel("Close chat").click();
  await showDock(host);
  await expect(host.locator(".chatTrigger sup")).toHaveText("1");
  await expect.poll(() => host.evaluate(() => window.alertTones)).toBe(1);
  expect(await guest.evaluate(() => window.alertTones)).toBe(0);
  await host.getByTitle("Room chat").click();
  await host.getByTitle("Mute message sounds").click();
  await host.getByTitle("React", { exact: true }).click();
  await host.getByRole("button", { name: "love", exact: true }).click();
  await expect(host.locator(".reactionCounts button")).toHaveAttribute(
    "data-own",
    "true",
  );
  await host.getByTitle("Reply", { exact: true }).click();
  await host.getByLabel("Chat message").fill("Yes!");
  await host.getByLabel("Send message").click();
  await host.getByLabel("Close chat").click();
  await guest.getByTitle("Room chat").click();
  await expect(guest.locator(".chatQuote")).toContainText("Did you see that?");
  await expect(guest.getByText("Yes!", { exact: true })).toBeVisible();
  expect(await guest.evaluate(() => window.alertTones)).toBe(1);
  await guest.getByLabel("love reactions: 1").click();
  await expect(guest.locator(".reactionList li")).toHaveCount(1);
  await expect(guest.locator(".reactionList li strong")).not.toHaveText("You");
  await guest.getByLabel("Close reactions").click();
  await guest.locator(".reactButton").first().click();
  await guest.getByRole("button", { name: "love", exact: true }).click();
  await expect(guest.getByLabel("love reactions: 2")).toHaveAttribute(
    "data-own",
    "true",
  );
  await guest.locator(".reactButton").first().click();
  await guest.getByRole("button", { name: "laugh", exact: true }).click();
  await expect(guest.getByLabel("love reactions: 1")).toHaveAttribute(
    "data-own",
    "false",
  );
  await guest.getByLabel("laugh reactions: 1").click();
  await expect(guest.locator(".reactionList li")).toHaveCount(2);
  await guest.getByLabel("Show laugh").click();
  await expect(guest.locator(".reactionList li strong")).toHaveText("You");
  await guest.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(guest.locator(".reactionCounts button")).toHaveCount(1);
  await guest.getByLabel("Chat message").fill("Muted test");
  await guest.getByLabel("Send message").click();
  await expect(host.locator(".chatTrigger sup")).toHaveText("1");
  expect(await host.evaluate(() => window.alertTones)).toBe(1);
  await guest.locator(".chatQuote").click();
  await expect(guest.locator(".roomChat article").first()).toBeFocused();
  await guest.getByLabel("Close chat").click();
  await guest.getByText("Resync").click();
  await expect(guest.getByText("Paused", { exact: true })).toBeVisible();
  await showDock(host);
  await host.getByRole("button", { name: "Play", exact: true }).click();
  await expect(guest.getByText("In sync")).toBeVisible();
  for (const p of [host, guest, third])
    await expect(
      p.locator(".tile span").filter({ hasText: "connected" }),
    ).toHaveCount(2, { timeout: 25000 });
  expect(loads).toBe(3);
  await host.bringToFront();
  await showDock(host);
  await host.getByTitle("Rename", { exact: true }).click();
  await host.getByLabel("New display name").fill("Host renamed");
  await host.getByLabel("New display name").press("Enter");
  await expect(
    third.locator(".tile span").filter({ hasText: "Host renamed" }),
  ).toHaveCount(1);
  await expect(
    third.locator(".tile span").filter({ hasText: "connected" }),
  ).toHaveCount(2);
  expect(loads).toBe(3);
  await showDock(host);
  await host.getByTitle("Camera on").click();
  await expect(host.getByTitle("Camera off")).toBeVisible({ timeout: 12000 });
  await expect
    .poll(
      () =>
        guest
          .locator("video")
          .nth(1)
          .evaluate((v) => v.videoWidth),
      { timeout: 10000 },
    )
    .toBeGreaterThan(0);
  await showDock(host);
  const hostTile = guest.locator(".tile").filter({ hasText: "Host renamed" });
  await expect(hostTile.locator(".micBadge.muted")).toBeVisible();
  await host.getByTitle("Enable microphone").click();
  await expect(hostTile.locator(".micBadge:not(.muted)")).toBeVisible();
  await expect(hostTile.getByTitle("Speaking")).toBeVisible({ timeout: 12000 });
  await expect(
    host.locator(".tile").first().getByTitle("Speaking"),
  ).toBeVisible({ timeout: 12000 });
  await expect
    .poll(
      () =>
        guest
          .locator("video")
          .nth(1)
          .evaluate(
            (v) =>
              v.srcObject
                .getTracks()
                .filter((t) => !t.muted && t.readyState === "live").length,
          ),
      { timeout: 12000 },
    )
    .toBe(2);
  await expect
    .poll(
      () =>
        third
          .locator(".tile")
          .filter({ hasText: "Host" })
          .locator("video")
          .evaluate((v) => v.videoWidth),
      { timeout: 10000 },
    )
    .toBeGreaterThan(0);
  await showDock(host);
  await guest.getByLabel("Listening volume for Host renamed").click();
  const slider = guest.getByLabel("Host renamed volume");
  const remoteVideo = hostTile.locator("video");
  await slider.fill("35");
  await expect(remoteVideo).toHaveJSProperty("volume", 0.35);
  await guest.getByLabel("Mute Host renamed for me", { exact: true }).click();
  await expect(remoteVideo).toHaveJSProperty("muted", true);
  await expect(host.getByTitle("Mute", { exact: true })).toBeVisible();
  await expect(
    guest.locator(".tile").filter({ hasText: "Third" }).locator("video"),
  ).toHaveJSProperty("volume", 1);
  const otherListener = third
    .locator(".tile")
    .filter({ hasText: "Host renamed" })
    .locator("video");
  await expect(otherListener).toHaveJSProperty("volume", 1);
  await expect(otherListener).toHaveJSProperty("muted", false);
  await guest.getByTitle("Reset layout").click();
  await expect(remoteVideo).toHaveJSProperty("muted", true);
  await guest.getByLabel("Listening volume for Host renamed").click();
  await guest.getByLabel("Unmute Host renamed for me").click();
  await expect(remoteVideo).toHaveJSProperty("volume", 0.35);
  await expect(remoteVideo).toHaveJSProperty("muted", false);
  await slider.press("Escape");
  await expect(slider).toHaveCount(0);
  await showDock(host);
  await host.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(guest.getByText("Paused", { exact: true })).toBeVisible();
  await expect
    .poll(
      () =>
        guest
          .locator("video")
          .nth(1)
          .evaluate((v) => v.videoWidth),
      { timeout: 15000 },
    )
    .toBeGreaterThan(0);
  await showDock(guest);
  await guest.getByTitle("Settings").click();
  await guest.getByText("Connection diagnostics").click();
  await expect(guest.getByText("Direct", { exact: true })).toBeVisible();
  await showDock(host);
  await host.getByTitle("Mute", { exact: true }).click();
  await expect(hostTile.locator(".micBadge.muted")).toHaveCount(1);
  await expect(hostTile.getByTitle("Speaking")).toHaveCount(0);
  await host.getByTitle("Camera off").click();
  await expect
    .poll(() =>
      host
        .locator("video")
        .first()
        .evaluate((v) => v.srcObject.getTracks().length),
    )
    .toBe(0);
  await showDock(host);
  // A paused guest at the wrong timestamp needs one frame correction.
  const frame = third
    .frames()
    .find((f) => f.url().startsWith("https://embed.cinelite.st/"));
  await frame.evaluate(() =>
    parent.postMessage(
      { type: "CINELITE_PLAYBACK_PROGRESS", mediaId: 157336, currentTime: 55 },
      "http://localhost:5173",
    ),
  );
  await showDock(host);
  await host.getByText("Resync", { exact: true }).click();
  await expect.poll(() => loads).toBe(4);
  await expect(third.locator(".deck iframe")).toHaveCount(1);
  await showDock(host);
  await host.getByText("Change", { exact: true }).click();
  await host.getByRole("button", { name: "Link", exact: true }).click();
  await host.getByLabel("Video link").fill("https://youtu.be/abcdefghijk");
  await host.getByText("Load in room").click();
  await expect(third.getByTestId("youtube")).toHaveAttribute(
    "data-video",
    "abcdefghijk",
  );
  await showDock(host);
  await host.getByRole("button", { name: "Play", exact: true }).click();
  await expect(third.getByTestId("youtube")).toHaveText("YouTube playing");
  await host.getByTitle("Resize camera panel").press("ArrowLeft");
  await expect(host.locator(".stage")).toHaveAttribute("style", /25%/);
  await host.locator(".tileGrip").first().press("ArrowDown");
  await expect(host.locator(".tile").first()).toHaveAttribute(
    "style",
    /height:/,
  );
  await showDock(host);
  await host.getByText("Leave", { exact: true }).click();
  await expect(host.locator(".landing")).toBeVisible();
  await expect(third.locator(".tile")).toHaveCount(2);
  expect(errors).toEqual([]);
  console.log("Solo and three-context browser checks passed");
} finally {
  await browser.close();
}
