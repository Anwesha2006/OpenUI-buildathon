import { test, expect } from "@playwright/test";
for (const carrier of [false, true])
  test(
    "guided " +
      (carrier ? "carrier" : "records") +
      " preserves verified evidence",
    async ({ page: p }) => {
      await p.goto("/");
      test.skip(
        (await (await p.request.get("/api/health")).json()).live,
        "No paid calls",
      );
      const click = async (name: RegExp) =>
        p.getByRole("button", { name }).first().click({ timeout: 9000 });
      const shot = async (name: string) => {
        await p.screenshot({
          animations: "disabled",
          path: "test-results/demo-" + name + ".png",
        });
        expect(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      };
      const mobile = async (name: string) => {
        await p.setViewportSize({ width: 390, height: 844 });
        await shot("mobile-" + name);
        await p.setViewportSize({ width: 1440, height: 900 });
      };
      const inspect = async (title: RegExp) => {
        await p.locator(".file").filter({ hasText: title }).click();
        await expect(p.getByRole("dialog").getByRole("link")).toBeVisible();
        await click(/^Close$/);
      };
      await click(/Begin Investigation/);
      await shot("choice");
      await click(carrier ? /Trace the carrier/ : /Cross-check records/);
      await expect(p.locator("#objective")).toBeVisible();
      await shot(carrier ? "carrier" : "records");
      await mobile(carrier ? "carrier" : "records");
      await inspect(/Sculpture/);
      if (carrier) {
        await expect(p.locator(".file")).toHaveCount(3);
        const base = Number(
          (await p.locator(".scope p").innerText()).match(/\d+/)![0],
        );
        await click(/Sculpture survey/);
        const count = Number(
          (await p.locator("dialog small").first().innerText()).match(
            /\d+/,
          )![0],
        );
        await click(/^Close$/);
        const slider = p.getByRole("slider");
        await slider.press("Home");
        for (let i = 300; i < base + count; i++)
          await slider.press("ArrowRight");
        await click(/Lock carrier/);
        await expect(p.locator(".file")).toHaveCount(4);
        await inspect(/Orbital/);
        await p.getByRole("checkbox", { name: /Orbital/ }).check();
      } else {
        await inspect(/Orbital/);
        await p
          .locator(".network button")
          .filter({ hasText: "Sculpture" })
          .click();
        await p
          .locator(".network button")
          .filter({ hasText: "Orbital" })
          .click();
        await shot("linked");
        await click(/Confirm link/);
        await expect(p.getByText(/Evidence link confirmed/)).toBeVisible();
        await p.reload();
      }
      await expect(p.locator("input[type=checkbox]:checked")).toHaveCount(2);
      await p.getByRole("radio", { name: "Rapa Nui" }).check();
      await shot(carrier ? "recovered" : "attached");
      await mobile(carrier ? "recovered" : "attached");
      await click(/^Transmit$/);
      await expect(p.getByText("Signal restored")).toBeVisible();
      await shot(carrier ? "tape" : "archive");
    },
  );
