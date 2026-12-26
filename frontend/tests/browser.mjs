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
  const host = await browser.newPage(),
    guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const page of [host, guest]) {
    await page
      .context()
      .grantPermissions(["camera", "microphone"], {
        origin: "http://localhost:5173",
      });
    page.on("pageerror", (err) => console.error(err.message));
    await page.route("https://embed.cinelite.st/**", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<script>onmessage=e=>{if(e.data.type==="CINELITE_CMD") parent.postMessage({type:"CINELITE_PLAYER_STATE",playing:e.data.action==="play"},"http://localhost:5173")}</script>',
      }),
    );
  }
  await host.goto("http://localhost:5173");
  await host.getByText("Create Room").click();
  await host.getByText("Choose media").click();
  await host.getByLabel("TMDB ID").fill("157336");
  await host.getByText("Load in room").click();
  await guest.goto(host.url());
  await guest.getByText("Join Room").click();
  await expect(guest.getByText("MOVIE #157336")).toBeVisible();
  await host.getByRole("button", { name: "Play", exact: true }).click();
  await expect(guest.getByText("In sync")).toBeVisible();
  await expect(host.getByText("Call · connected", { exact: true })).toBeVisible(
    { timeout: 20000 },
  );
  await host.bringToFront();
  await host.getByTitle("Camera on").click();
  await expect(host.getByTitle("Camera off")).toBeVisible({ timeout: 12000 });
  await expect
    .poll(
      () =>
        guest
          .locator("video")
          .last()
          .evaluate((v) => v.videoWidth),
      { timeout: 10000 },
    )
    .toBeGreaterThan(0);
  await host.getByTitle("Enable microphone").click();
  await expect
    .poll(
      () =>
        guest
          .locator("video")
          .last()
          .evaluate(
            (v) =>
              v.srcObject
                .getTracks()
                .filter((t) => !t.muted && t.readyState === "live").length,
          ),
      { timeout: 12000 },
    )
    .toBe(2);
  await host.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(guest.getByText("Paused", { exact: true })).toBeVisible();
  await expect
    .poll(
      () =>
        guest
          .locator("video")
          .last()
          .evaluate((v) => v.videoWidth),
      { timeout: 15000 },
    )
    .toBeGreaterThan(0);
  await guest.getByTitle("Settings").click();
  await guest.getByText("Connection diagnostics").click();
  await expect(guest.getByText("Direct", { exact: true })).toBeVisible();
  await host.getByTitle("Mute", { exact: true }).click();
  await host.getByTitle("Camera off").click();
  await expect
    .poll(() =>
      host
        .locator("video")
        .first()
        .evaluate((v) => v.srcObject.getTracks().length),
    )
    .toBe(0);
  await host.getByText("Leave", { exact: true }).click();
  console.log("Local two-context browser check passed");
} finally {
  await browser.close();
}
