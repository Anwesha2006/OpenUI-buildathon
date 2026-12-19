"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, useInView } from "motion/react";
import Image from "next/image";
import { AudioLines, MapPin, Medal } from "lucide-react";
import type { View, Report } from "@/lib/contracts";
import { coordinates, districts, type Profile } from "@/lib/agency";

export const timing = {
  quick: 0.16,
  reveal: 0.44,
  scan: 0.74,
  stagger: 0.065,
  ease: [0.16, 1, 0.3, 1] as const,
  spring: { type: "spring", stiffness: 265, damping: 28 } as const,
};
type Content = { children: ReactNode };
export function ScreenTransition({ children }: Content) {
  return <div className="screen-in">{children}</div>;
}
export function StaggeredReveal({ children }: Content) {
  return <div className="stagger">{children}</div>;
}
export function SignalPulse() {
  return (
    <svg className="pulse-line" viewBox="0 0 256 40" aria-hidden>
      <path d="M0 20H256" stroke="currentColor" opacity=".24" />
      <path
        d="M0 20H23l3 -4 3 7 3 -3H51l5 -8 4 22 4 -32 5 28 4 -10H92l3 -4 4 9 5 -5H121l5 -5 3 9 5 -15 3 21 4 -10H163l4 -9 5 25 4 -32 4 26 6 -10H210l5 -4 4 7 6 -3H256"
        stroke="currentColor"
        fill="none"
      />
    </svg>
  );
}
export function ScanReveal({ children }: Content) {
  return <div className="scan-in">{children}</div>;
}
export function DecryptionReveal({ children }: Content) {
  return <span className="decode">{children}</span>;
}
export function AnimatedCounter({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (
      !node ||
      node.closest(".reduced") ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const animation = animate(0, value, {
      duration: timing.scan,
      ease: timing.ease,
      onUpdate: (n) => {
        node.textContent = String(Math.round(n));
      },
    });
    return () => {
      animation.stop();
      node.textContent = String(value);
    };
  }, [value]);
  return (
    <>
      <span aria-hidden ref={ref}>
        {value}
      </span>
      <span className="sr-only">{value}</span>
    </>
  );
}
export function EvidenceConnection({
  points,
  verified = false,
}: {
  points: string;
  verified?: boolean;
}) {
  return (
    <polyline
      className={verified ? "verified connection" : "connection"}
      points={points}
      vectorEffect="non-scaling-stroke"
      pathLength="1"
      fill="none"
      stroke={verified ? "var(--teal)" : "var(--primary)"}
      strokeWidth="2"
    />
  );
}
export function CinematicOverlay({
  state,
  low,
}: {
  state: string;
  low: boolean;
}) {
  const root = useRef<HTMLDivElement>(null),
    visible = useInView(root);
  const [skip, setSkip] = useState(false);
  useEffect(() => {
    const el = root.current!;
    const paused = () =>
      el.classList.toggle("paused", document.hidden || !visible);
    paused();
    document.addEventListener("visibilitychange", paused);
    function move(e: PointerEvent) {
      if (e.pointerType !== "mouse" || document.hidden) return;
      el.style.setProperty("--dx", (e.clientX / innerWidth - 0.5) * 16 + "px");
      el.style.setProperty("--dy", (e.clientY / innerHeight - 0.5) * 10 + "px");
    }
    if (
      !low &&
      visible &&
      matchMedia("(pointer:fine) and (prefers-reduced-motion:no-preference)")
        .matches
    )
      window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointermove", move);
      document.removeEventListener("visibilitychange", paused);
    };
  }, [low, visible]);
  useEffect(() => {
    if (sessionStorage.getItem("sr-boot") || location.search) setSkip(true);
    const done = setTimeout(() => {
      sessionStorage.setItem("sr-boot", "1");
      setSkip(true);
    }, 2300);
    return () => clearTimeout(done);
  }, []);
  return (
    <div
      ref={root}
      className={"station" + (low ? " basic" : "") + (skip ? " ready" : "")}
    >
      <div className="vista">
        <Image
          src="/relay.png"
          alt=""
          fill
          sizes="(max-width: 767px) 800px, 100vw"
          preload
        />
      </div>
      <div className="haze" />
      <div className="rangefinder" aria-hidden>
        <i />
        <i />
        <i />
        <b />
      </div>
      <div className="intercept">
        {!skip && !low ? (
          <>
            <strong>
              <AudioLines /> Signal Room
            </strong>
            <span>
              Agency terminal /{" "}
              {state === "connecting"
                ? "Acquiring relay"
                : state === "ready"
                  ? "Relay ready"
                  : "Relay unavailable"}
            </span>
            <SignalPulse />
            <button
              onClick={() => {
                sessionStorage.setItem("sr-boot", "1");
                setSkip(true);
              }}
            >
              Skip intro
            </button>
          </>
        ) : (
          <>
            <span>Lowwater · 02:17</span>
            <SignalPulse />
          </>
        )}
      </div>
    </div>
  );
}
export function MissionTransition({
  s,
  player,
}: {
  s: View;
  player?: Profile;
}) {
  const g = s.game!;
  const district =
    s.chapter !== undefined ? player?.chapters[s.chapter]?.district : undefined;
  const [x, y] =
    district === undefined
      ? [85, 43]
      : [coordinates[district][0] * 1.7, coordinates[district][1] * 0.86];
  const [open, setOpen] = useState(s.stage === 0 && s.status === "ready");
  return (
    <div className="dossier">
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        <MapPin />{" "}
        {s.drill !== undefined
          ? "Training room"
          : district === undefined
            ? s.theme
            : districts[district]}{" "}
        <span>{open ? "Close briefing" : "Mission briefing"}</span>
      </button>
      {open && (
        <ScanReveal>
          <div className="brief">
            <svg viewBox="0 0 170 86" aria-hidden>
              <g stroke="currentColor" fill="none">
                {[12, 23, 34, 45].map((r) => (
                  <circle key={r} cx={x} cy={y} r={r} />
                ))}
                <path d="M0 43H170M85 0V86M5 74L48 24 85 43 111 18 165 57" />
              </g>
              {district !== undefined &&
                coordinates.map(([a, b], i) => (
                  <circle
                    key={i}
                    cx={a * 1.7}
                    cy={b * 0.86}
                    r="2"
                    fill="currentColor"
                  />
                ))}
              <circle cx={x} cy={y} r="4" fill="var(--primary)" />
            </svg>
            <div>
              <h4>
                Classified / {s.id.slice(0, 8)} · {g.files.length} files
              </h4>
              <DecryptionReveal>{g.brief}</DecryptionReveal>
              <small>{g.files.map((f) => f.title).join("  /  ")}</small>
            </div>
            <button onClick={() => setOpen(false)}>Skip briefing</button>
          </div>
        </ScanReveal>
      )}
    </div>
  );
}
export function AchievementReveal({ r }: { r: Report }) {
  const a = r.award;
  if (!a) return null;
  return (
    <motion.div
      className="promotion"
      role="status"
      initial={{ y: 12 }}
      animate={{ y: 0 }}
      transition={timing.spring}
    >
      <Medal />
      <div>
        +<AnimatedCounter value={a.xp} /> XP {a.badge && " / " + a.badge}{" "}
        {a.rank && " / Promoted to " + a.rank}
        {a.next && (
          <div>
            {a.district !== undefined &&
              "District unlocked · " + districts[a.district] + " / "}
            Next case · {a.next}
          </div>
        )}
      </div>
    </motion.div>
  );
}
