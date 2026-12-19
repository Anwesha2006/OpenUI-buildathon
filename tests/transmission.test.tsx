// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, act } from "@testing-library/react";
import { Transmission } from "@/components/transmission";

let intersect: (visible: boolean) => void;
const props = {
  media: { mp4: "/test.mp4", poster: "/poster.webp" },
  expanded: false,
  reduced: false,
  suspended: false,
  expand: vi.fn(),
  close: vi.fn(),
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        intersect = (isIntersecting) =>
          callback(
            [{ isIntersecting } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(
    async function (this: HTMLMediaElement) {
      Object.defineProperty(this, "paused", {
        value: false,
        configurable: true,
      });
      fireEvent.play(this);
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    Object.defineProperty(this, "paused", { value: true, configurable: true });
    fireEvent.pause(this);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("only starts visible video, suspends behind dialogs and preserves a manual pause", () => {
  const view = render(<Transmission {...props} />);
  const video = view.container.querySelector("video")!;
  expect(video.loop && video.playsInline && video.muted).toBe(true);
  expect(video.play).not.toHaveBeenCalled();
  act(() => intersect(true));
  expect(video.paused).toBe(false);
  act(() => intersect(false));
  expect(video.paused).toBe(true);
  act(() => intersect(true));
  view.rerender(<Transmission {...props} suspended />);
  act(() => intersect(true));
  expect(video.paused).toBe(true);
  view.rerender(<Transmission {...props} />);
  act(() => intersect(true));
  fireEvent.click(view.getByLabelText("Pause gameplay"));
  act(() => {
    intersect(false);
    intersect(true);
  });
  expect(video.paused).toBe(true);
});

it("leaves playback and volume under user control with reduced motion", () => {
  const view = render(<Transmission {...props} reduced />);
  const video = view.container.querySelector("video")!;
  act(() => intersect(true));
  expect(video.play).not.toHaveBeenCalled();
  fireEvent.click(view.getByLabelText("Play gameplay"));
  expect(video.paused).toBe(false);
  fireEvent.change(view.getByLabelText("Gameplay volume"), {
    target: { value: "0.4" },
  });
  fireEvent.volumeChange(video);
  expect(video.muted).toBe(false);
  expect(video.volume).toBe(0.4);
  fireEvent.click(view.getByLabelText("Mute gameplay"));
  expect(video.muted).toBe(true);
});

it("allows manual play after autoplay rejection and falls back after the last source fails", async () => {
  const view = render(
    <Transmission {...props} media={{ ...props.media, webm: "/test.webm" }} />,
  );
  const video = view.container.querySelector("video")!;
  vi.mocked(video.play).mockRejectedValueOnce(
    new DOMException("Blocked", "NotAllowedError"),
  );
  await act(async () => intersect(true));
  act(() => {
    intersect(false);
    intersect(true);
  });
  expect(video.play).toHaveBeenCalledTimes(1);
  fireEvent.click(view.getByLabelText("Play gameplay"));
  expect(video.paused).toBe(false);
  fireEvent.error(video.children[0]);
  expect(view.container.querySelector("video")).toBe(video);
  fireEvent.error(video.children[1]);
  expect(view.container.querySelector("video")).toBeNull();
  expect(view.getByLabelText("Expand gameplay stills")).toBeTruthy();
});
