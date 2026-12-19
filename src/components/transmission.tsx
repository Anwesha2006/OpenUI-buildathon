"use client";

import Image, { getImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  Images,
  Maximize,
  Minimize,
  Pause,
  Play,
  Radio,
  Signal,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Overlay } from "./overlay";

export type GameplayMedia = {
  webm?: string;
  mp4?: string;
  poster?: string;
};

type PlayerProps = {
  media: GameplayMedia;
  reduced: boolean;
  suspended: boolean;
};

const stills = [
  { file: "carrier", caption: "Tune the receiver to recover a missing file." },
  {
    file: "records",
    caption: "Link the records that corroborate the transmission.",
  },
];

function PracticeStills() {
  const [index, setIndex] = useState(0);
  const still = stills[index];
  return (
    <figure className="practice-stills">
      <picture>
        <source
          media="(max-width: 560px) and (orientation: portrait)"
          srcSet={"/media/practice-mobile-" + still.file + ".webp"}
          width={390}
          height={844}
        />
        <Image
          src={"/media/practice-" + still.file + ".webp"}
          alt={"OpenUI practice console. " + still.caption}
          width={1440}
          height={900}
          loading="eager"
          unoptimized
        />
      </picture>
      <figcaption aria-live="polite">
        <button
          aria-label="Previous screenshot"
          onClick={() => setIndex((index + stills.length - 1) % stills.length)}
        >
          <ChevronLeft />
        </button>
        <span>
          <small>
            Practice still {index + 1} / {stills.length} · Recording unavailable
          </small>
          {still.caption}
        </span>
        <button
          aria-label="Next screenshot"
          onClick={() => setIndex((index + 1) % stills.length)}
        >
          <ChevronRight />
        </button>
      </figcaption>
    </figure>
  );
}

function time(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}

function Player({
  media,
  reduced,
  suspended,
  onFailure,
  expand,
}: PlayerProps & {
  onFailure: () => void;
  expand?: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const intent = useRef<"auto" | "play" | "pause">("auto");

  // Only user intent survives a visibility change. Never retry rejected autoplay.
  useEffect(() => {
    const el = video.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let disposed = false;
    function sync() {
      const auto = !reduced && !motion.matches && intent.current === "auto";
      if (
        !visible ||
        suspended ||
        document.hidden ||
        (!auto && intent.current !== "play")
      ) {
        el.pause();
        return;
      }
      if (el.paused)
        void el.play().catch((error) => {
          if (disposed || error.name === "AbortError") return;
          intent.current = "pause";
        });
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(el);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      disposed = true;
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      el.pause();
    };
  }, [suspended, reduced]);

  useEffect(() => {
    const change = () =>
      setFullscreen(document.fullscreenElement === frame.current);
    setCanFullscreen(
      document.fullscreenEnabled || "webkitEnterFullscreen" in video.current!,
    );
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  function toggle() {
    const el = video.current!;
    if (!el.paused) {
      intent.current = "pause";
      el.pause();
    } else {
      intent.current = "play";
      void el.play().catch((error) => {
        if (error.name !== "AbortError") {
          intent.current = "pause";
        }
      });
    }
  }
  function mute() {
    const el = video.current!;
    if (!el.volume) el.volume = 1;
    el.muted = volume > 0;
  }
  async function resize() {
    try {
      if (fullscreen) await document.exitFullscreen();
      else if (document.fullscreenEnabled)
        await frame.current!.requestFullscreen();
      else
        (
          video.current as HTMLVideoElement & { webkitEnterFullscreen(): void }
        ).webkitEnterFullscreen();
    } catch {
      setCanFullscreen(false);
    }
  }

  return (
    <div className="transmission-player" ref={frame}>
      <div className="transmission-screen">
        <video
          aria-label="The Long Flyby — Signal Room practice gameplay in the OpenUI console"
          ref={video}
          muted
          playsInline
          loop
          preload="none"
          width={1600}
          height={900}
          poster={
            media.poster ??
            getImageProps({
              src: "/relay.png",
              width: 800,
              height: 450,
              alt: "",
            }).props.src
          }
          onLoadedMetadata={({ currentTarget }) => {
            // Skip the recorded home screen for the inline preview only.
            if (
              expand &&
              intent.current === "auto" &&
              currentTarget.duration > 10
            )
              currentTarget.currentTime = 9.9;
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
          onDurationChange={(e) => {
            if (Number.isFinite(e.currentTarget.duration))
              setDuration(e.currentTarget.duration);
          }}
          onVolumeChange={({ currentTarget: el }) =>
            setVolume(el.muted ? 0 : el.volume)
          }
          onError={(e) => {
            if (e.target === e.currentTarget) onFailure();
          }}
        >
          {media.webm && (
            <source
              src={media.webm}
              type="video/webm"
              onError={media.mp4 ? undefined : onFailure}
            />
          )}
          {media.mp4 && (
            <source src={media.mp4} type="video/mp4" onError={onFailure} />
          )}
        </video>
        <button
          className="screen-toggle"
          aria-label={playing ? "Pause recording" : "Play recording"}
          tabIndex={-1}
          onClick={toggle}
        >
          {!playing && <Play fill="currentColor" />}
        </button>
      </div>
      <div className="transmission-controls">
        <button
          aria-label={playing ? "Pause gameplay" : "Play gameplay"}
          onClick={toggle}
        >
          {playing ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>
        <span>
          {time(position)}
          <span className="runtime">
            {" "}
            / {duration ? time(duration) : "–:––"}
          </span>
        </span>
        <input
          aria-label="Seek gameplay"
          aria-valuetext={time(position)}
          type="range"
          min={0}
          step={0.1}
          max={duration}
          disabled={!duration}
          value={position}
          onChange={(e) => {
            const next = e.currentTarget.valueAsNumber;
            setPosition(next);
            video.current!.currentTime = next;
          }}
        />
        <button
          aria-label={volume ? "Mute gameplay" : "Unmute gameplay"}
          onClick={mute}
        >
          {volume ? <Volume2 /> : <VolumeX />}
        </button>
        <input
          aria-label="Gameplay volume"
          aria-valuetext={Math.round(volume * 100) + "%"}
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => {
            const el = video.current!;
            el.volume = e.currentTarget.valueAsNumber;
            el.muted = !el.volume;
            setVolume(el.volume);
          }}
        />
        {canFullscreen ? (
          <button
            aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            onClick={resize}
          >
            {fullscreen ? <Minimize /> : <Maximize />}
          </button>
        ) : (
          expand && (
            <button aria-label="Expand gameplay" onClick={expand}>
              <Expand />
            </button>
          )
        )}
      </div>
    </div>
  );
}

export function Transmission({
  media,
  reduced,
  suspended,
  expanded,
  expand,
  close,
}: PlayerProps & {
  expanded: boolean;
  expand: () => void;
  close: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const available = (media.webm || media.mp4) && !failed;
  const fail = () => setFailed(true);
  return (
    <div className="transmission">
      <div className="monitor">
        <div className="transmission-label">
          <Radio /> Intercepted transmission
          <span className={available ? "recorded" : ""}>
            {available ? "Rec" : "Standby"}
          </span>
          <Signal />
        </div>
        {available ? (
          <Player {...{ media, reduced, suspended, expand }} onFailure={fail} />
        ) : (
          <button
            className="transmission-cover"
            aria-label="Expand gameplay stills"
            aria-haspopup="dialog"
            onClick={expand}
          >
            <span className="transmission-screen">
              <Image
                fill
                preload
                sizes="(max-width: 940px) 95vw, 60vw"
                src={media.poster ?? "/relay.png"}
                alt=""
                className={media.poster ? "" : "relay-cover"}
              />
              <span className="transmission-id">
                CH 07 &nbsp; / &nbsp; LOWWATER
              </span>
              <span className="transmission-stamp">02:17:00</span>
            </span>
            <span className="transmission-controls">
              <Images /> Gameplay stills
              <span className="frequency" />
              <Expand />
            </span>
          </button>
        )}
      </div>
      {expanded && (
        <Overlay
          title={
            available
              ? "The Long Flyby · Practice gameplay"
              : "Gameplay preview"
          }
          close={close}
        >
          {available ? (
            <Player
              media={media}
              reduced={reduced}
              suspended={false}
              onFailure={fail}
            />
          ) : (
            <PracticeStills />
          )}
        </Overlay>
      )}
    </div>
  );
}
