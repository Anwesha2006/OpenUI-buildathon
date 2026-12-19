// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { Console } from "../src/components/console";
import { fixture } from "../src/lib/server/fixtures";
import { savedLayout } from "../src/lib/server/composition";
import { newGame, view } from "../src/lib/server/game";
it("renders the prompt incrementally and dispatches a typed action through Renderer", async () => {
  const session = view(
    newGame(
      {
        theme: "Lost Places",
        mode: "practice",
        requestId: crypto.randomUUID(),
        difficulty: "standard",
      },
      fixture("Lost Places"),
    ),
  );
  const raw = savedLayout(session.game!),
    send = vi.fn();
  const result = render(
    <Console
      busy={false}
      streaming
      session={session}
      raw={raw.split("\n").slice(0, 2).join("\n")}
      send={send}
    />,
  );
  expect(await result.findByText(session.game!.puzzle.prompt)).toBeTruthy();
  result.rerender(
    <Console
      busy={false}
      streaming={false}
      session={session}
      raw={raw}
      send={send}
    />,
  );
  fireEvent.click(await result.findByText(/Reveal hint/));
  expect(send).toHaveBeenCalledWith({ action: "REQUEST_HINT" });
});
