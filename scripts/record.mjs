import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const size = { width: 1440, height: 900 };
  const p = await browser.newPage({
    viewport: size,
    recordVideo: { dir: ".local/capture", size },
  });
  const video = p.video();
  const pause = (ms) => p.waitForTimeout(ms);
  async function click(locator, ms = 1600) {
    await locator.hover();
    await pause(500);
    await locator.click();
    await pause(ms);
  }
  const button = (name, ms) =>
    click(p.getByRole("button", { name }).first(), ms);
  await p.goto(process.env.TEST_URL || "http://127.0.0.1:3000");
  await p.getByRole("button", { name: "Practice mission" }).waitFor();
  await pause(3400);
  await button("Practice mission", 2700);
  for (const [file, pin] of [
    ["Sculpture survey", true],
    ["Megalith register", false],
    ["Orbital photograph", true],
    ["Temple inventory", false],
  ]) {
    await button(file, 3100);
    await button(pin ? "Pin evidence" : "Close", 850);
  }
  const picks = p.getByRole("checkbox");
  await click(picks.nth(0));
  await click(picks.nth(2));
  await button("Verify clues", 3900);
  await click(p.getByRole("radio", { name: "Rapa Nui" }));
  await click(picks.nth(0));
  await click(picks.nth(2));
  await button("Transmit", 5500);
  await p.getByText("Signal restored").waitFor();
  await button("New mission", 1200);
  await button("Science Archive", 900);
  await button("Relaxed", 800);
  await button("Practice mission", 3300);
  await p.close();
  await video.saveAs("docs/practice.webm");
  console.log("Practice recording saved.");
} finally {
  await browser.close();
}
