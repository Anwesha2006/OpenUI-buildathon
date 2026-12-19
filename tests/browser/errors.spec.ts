import { test, expect } from "@playwright/test";
test("missing credentials explain setup and leave practice available", async ({
  page: p,
}) => {
  await p.goto("/");
  const health = await (await p.request.get("/api/health")).json();
  test.skip(health.live, "Never use provider credit during ordinary tests");
  await p.getByRole("button", { name: "Start live mission" }).click();
  await expect(p.locator("main").getByRole("alert")).toContainText(
    "credentials",
  );
  await p.getByRole("button", { name: "Practice mission" }).click();
  await expect(p.locator("#objective")).toBeVisible();
});
