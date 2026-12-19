"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  FolderOpen,
  AudioLines,
  RadioTower,
  BookOpen,
  VolumeX,
  Volume2,
  Clock3,
  Infinity as Eternal,
  Mountain,
  Orbit,
  Landmark,
  ExternalLink,
  Timer,
  RotateCcw,
  Check,
  TriangleAlert,
  Signal,
  House,
  Play,
  Images,
} from "lucide-react";
import {
  themes,
  type View,
  type Intent,
  type Setup,
  type Report,
  type Frame,
  Fault,
} from "@/lib/contracts";
import { Console } from "@/components/console";
import { Overlay } from "@/components/overlay";
import { Account, City } from "@/components/agency";
import { drills, type Health } from "@/lib/agency";
import { Map as MapIcon, UserRound, GraduationCap } from "lucide-react";
import { Transmission, type GameplayMedia } from "@/components/transmission";
import {
  AchievementReveal,
  AnimatedCounter,
  ScreenTransition,
  MissionTransition,
  SignalPulse,
  timing,
} from "@/components/cinema";
import { MotionConfig } from "motion/react";
const phases: Record<string, string> = {
  discover: "Finding a public search tool",
  inspect: "Checking the schema and price",
  run: "Retrieving public records",
  poll: "Waiting for the search results",
  compile: "Checking sources and building puzzles",
  console: "Building your console",
};
function navigate(path: string) {
  history.replaceState(null, "", path);
  location.reload();
}
function clock(t: number) {
  return [Math.floor(t / 60), t % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
async function request(path: string, body?: object, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(85000);
  const res = await fetch("/api/" + path, {
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!res.ok) {
    const f = await res.json();
    throw new Fault(res.status, f.message, f.code, f.retryable);
  }
  return res;
}
async function api<T>(
  path: string,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  return (await request(path, body, signal)).json();
}
function Countdown({ s, end }: { s: View; end: () => void }) {
  const [t, set] = useState(() =>
    s.expires ? Math.max(0, Math.ceil((s.expires - s.now) / 1000)) : 0,
  );
  const finish = useRef(end);
  useEffect(() => {
    finish.current = end;
  }, [end]);
  useEffect(() => {
    if (!s.expires) return;
    const at = performance.now();
    function tick() {
      const left = Math.max(
        0,
        Math.ceil((s.expires! - s.now - (performance.now() - at)) / 1000),
      );
      set(left);
      if (!left) {
        clearInterval(timer);
        finish.current();
      }
    }
    const timer = setInterval(tick, 250);
    tick();
    return () => clearInterval(timer);
  }, [s.expires, s.now]);
  return (
    <span className={"time " + (s.expires && t <= 60 ? "warning" : "")}>
      {s.expires && t <= 60 ? <TriangleAlert /> : <Timer />}
      {s.expires ? clock(t) : "Relaxed"}
      {s.expires && t <= 60 ? (
        <span className="sr-only" role="status">
          One minute or less remains
        </span>
      ) : null}
    </span>
  );
}
function Debrief({
  s,
  r,
  replay,
  home,
}: {
  s: View;
  r: Report;
  replay: () => void;
  home: () => void;
}) {
  const won = s.status === "won";
  const names = (ids: string[]) =>
    ids.map((id) => s.game?.files.find((f) => f.id === id)?.title).join(" · ");
  return (
    <section className="report">
      {s.mode === "story" && won && (
        <div className="film" aria-hidden>
          <AudioLines />
        </div>
      )}
      <div className="row">
        <h3>
          <Signal />
          {s.mode} debrief
        </h3>
        <strong>{clock(s.elapsed)} elapsed</strong>
      </div>
      <div className="result">
        <RadioTower />
        <h1>
          {won
            ? s.mode === "story"
              ? "Case closed"
              : "Signal restored"
            : "Signal expired"}
        </h1>
        <b>
          {s.score === null ? "Unranked" : <AnimatedCounter value={s.score} />}
          {won && <small> points</small>}
        </b>
      </div>
      <p>
        {won
          ? s.total === 2
            ? "Both stages verified"
            : s.total + " stages verified"
          : "Time ran out at stage " + (s.stage + 1)}{" "}
        · {s.wrong} incorrect · {s.hints.length}{" "}
        {s.hints.length === 1 ? "hint" : "hints"}
      </p>
      <AchievementReveal r={r} />
      {s.links.map((pair) => (
        <p className="good proof" key={pair.join()}>
          Verified link · {names(pair)}
        </p>
      ))}
      {s.note && (
        <details>
          <summary>Investigator notes</summary>
          <p>{s.note}</p>
        </details>
      )}
      <h2>{r.answer}</h2>
      <p>{r.reason}</p>
      {r.decision && <p className="good">{r.decision}</p>}
      {r.ending && <h2>{r.ending}</h2>}
      {!!r.chain.length && <h4>Reconstruction</h4>}
      {r.chain.join(
        s.game?.puzzle.kind === "sort" || s.theme === "Science Archive"
          ? " → "
          : " · ",
      )}
      {!!r.support.length && (
        <h4>{won ? "Your transmission" : "Required evidence"}</h4>
      )}
      {names(won ? r.submitted : r.support)}
      {!won && r.submitted.length > 0 && (
        <p>Your transmission · {names(r.submitted)}</p>
      )}
      {r.sources.length > 0 && (
        <h4>
          {s.mode === "live"
            ? "Fictional mission with real excerpts retrieved via Monid"
            : "Saved example evidence"}{" "}
          · {r.sources.length} sources
        </h4>
      )}
      <div className="sources">
        {r.sources.map((f) => (
          <a
            className="source"
            href={f.url}
            target="_blank"
            rel="noopener noreferrer"
            key={f.id}
          >
            {f.title}
            <ExternalLink />
          </a>
        ))}
      </div>
      {s.mode === "live" && (
        <details>
          <summary>Retrieval details</summary>
          {r.sources.map((source) => (
            <section key={source.id}>
              <h4>{source.title}</h4>
              <blockquote>{source.excerpt}</blockquote>
              <small>
                {source.retrievedAt} / {source.provider}
                {source.endpoint} / {source.runId}
              </small>
              {source.imageUrl && (
                <p>
                  <a
                    className="source"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={source.imageUrl}
                  >
                    View publisher image <ExternalLink />
                  </a>
                </p>
              )}
            </section>
          ))}
        </details>
      )}
      <div className="buttons">
        <button className="primary" onClick={home}>
          {s.mode === "story" ? "Home" : "New mission"} <ArrowRight />
        </button>
        {s.mode === "story" ? (
          <button onClick={() => navigate("/?panel=map")}>
            City map <MapIcon />
          </button>
        ) : (
          <button onClick={replay}>
            <RotateCcw />
            Replay in practice
          </button>
        )}
      </div>
    </section>
  );
}
export default function Game({ media }: { media: GameplayMedia }) {
  const [health, setHealth] = useState<Health>();
  const setupWarning = useRef("");
  const healthTime = useRef(0);
  const [relayState, setRelayState] = useState<
    "connecting" | "ready" | "degraded"
  >("connecting");
  const [s, setSession] = useState<View>();
  const [report, setReport] = useState<Report>();
  const [theme, setTheme] = useState<Setup["theme"]>(themes[0]);
  const [difficulty, setDifficulty] = useState<Setup["difficulty"]>("standard");
  const [modal, setModal] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [raw, setRaw] = useState("");
  const [chunks, setChunks] = useState(0);
  const [streaming, setStreaming] = useState(false);
  const [uiFallback, setUiFallback] = useState(false);
  const [sound, setSound] = useState(false);
  const [volume, setVolume] = useState(35);
  const [music, setMusic] = useState(24);
  const [low, setLow] = useState(false);
  const [map, setMap] = useState(false);
  const [reduce, setReduce] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const ambience = useRef<GainNode | null>(null);
  function toggleSound() {
    if (!window.AudioContext) return;
    const ctx = (audio.current ??= new AudioContext());
    if (!ambience.current) {
      const out = (ambience.current = ctx.createGain());
      out.gain.value = 0;
      out.connect(ctx.destination);
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const values = noise.getChannelData(0);
      for (let i = 0; i < values.length; i++)
        values[i] = (Math.random() * 2 - 1) * 0.45;
      const hiss = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      hiss.buffer = noise;
      hiss.loop = true;
      filter.type = "bandpass";
      filter.frequency.value = 850;
      hiss.connect(filter).connect(out);
      hiss.start();
      for (const f of [55, 82.41, 110, 110.22]) {
        const wave = ctx.createOscillator();
        wave.frequency.value = f;
        wave.connect(out);
        wave.start();
      }
    }
    void ctx.resume();
    setSound(!sound);
    tone(!sound);
  }
  useEffect(() => {
    function sync() {
      const ctx = audio.current;
      if (!ctx || !ambience.current) return;
      ambience.current.gain.setTargetAtTime(
        sound && !document.hidden ? music * 0.00026 : 0,
        ctx.currentTime,
        0.08,
      );
      if (!sound || document.hidden) void ctx.suspend();
      else void ctx.resume();
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [music, sound]);
  useEffect(() => {
    setMounted(true);
    setLow(localStorage.getItem("sr-basic") === "1");
    setMusic(Number(localStorage.getItem("sr-music") ?? 24));
    setVolume(Number(localStorage.getItem("sr-volume") ?? 35));
    if (localStorage.getItem("sr-clock") === "relaxed")
      setDifficulty("relaxed");
    setReduce(localStorage.getItem("sr-motion") === "1");
    return () => {
      void audio.current?.close();
    };
  }, []);
  function tone(on = sound, freq = 620) {
    if (!on || !volume || !window.AudioContext) return;
    const ctx = (audio.current ??= new AudioContext());
    const o = ctx.createOscillator(),
      gain = ctx.createGain();
    o.frequency.value = freq;
    gain.gain.value = Math.max(0.001, volume * 0.001);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    o.connect(gain).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.16);
  }
  useEffect(() => {
    localStorage.setItem("sr-clock", difficulty);
  }, [difficulty]);
  function home() {
    controller.current?.abort();
    history.replaceState(null, "", "/");
    location.reload();
  }
  const rev = (v: View) => ({
    requestId: crypto.randomUUID(),
    expectedRevision: v.revision,
  });
  async function run(
    work: (signal: AbortSignal) => Promise<void>,
    force = false,
  ) {
    if (controller.current && !force) return;
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setError("");
    try {
      await work(c.signal);
    } catch (e) {
      if (!c.signal.aborted) {
        if (e instanceof Fault && e.status === 409) {
          const id = new URLSearchParams(location.search).get("mission");
          if (id) {
            try {
              await load(id, c.signal, true);
              return;
            } catch {}
          }
        }
        setError(
          e instanceof Fault
            ? e.message
            : "Connection interrupted. Resume to recover the last verified step.",
        );
      }
    } finally {
      if (controller.current === c) {
        controller.current = null;
        setBusy(false);
        setStreaming(false);
      }
    }
  }
  async function load(id: string, signal: AbortSignal, automatic = false) {
    const saved = await api<View>("missions/" + id, undefined, signal);
    if (
      automatic &&
      saved.mode === "live" &&
      (saved.status === "acquiring" ||
        (!saved.hasUI && ["ready", "playing"].includes(saved.status)))
    ) {
      setSession(saved);
      setRaw("");
      setError(
        "Live mission paused. Choose Resume to continue using provider credits.",
      );
      return;
    }
    await show(saved, signal);
  }
  async function show(v: View, signal: AbortSignal) {
    const path = "missions/" + v.id;
    if (signal.aborted) return;
    history.replaceState(null, "", "/?mission=" + v.id);
    setSession(v);
    setReport(undefined);
    setRaw("");
    setUiFallback(false);
    setStreaming(true);
    setChunks(0);
    window.scrollTo(0, 0);
    for (let i = 0; v.status === "acquiring"; i++) {
      if (i > 35)
        throw new Fault(
          503,
          "Acquisition paused. Resume to check the existing run.",
          "timeout",
        );
      if (v.phase === "poll")
        await new Promise((r) =>
          setTimeout(r, Math.min(5000, 700 * 1.35 ** i)),
        );
      v = await api<View>(path + "/progress", rev(v), signal);
      if (signal.aborted) return;
      setSession(v);
    }
    if (v.status === "won" || v.status === "expired") {
      setReport(await api<Report>(path + "/debrief", undefined, signal));
      return;
    }
    if (v.status === "abandoned") return home();
    const res = await request(path + "/ui", rev(v), signal);
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "",
      complete = false;
    while (true) {
      const { done, value } = await reader.read();
      if (done || signal.aborted) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const f: Frame = JSON.parse(line);
        if (f.error) throw new Fault(502, f.error);
        if (f.reset) setRaw("");
        if (f.fallback) setUiFallback(true);
        if (f.delta) {
          setRaw((old) => old + f.delta);
          setChunks((x) => x + 1);
        }
        if (f.done) {
          if (f.done.fallback) setUiFallback(true);
          v = f.done;
          complete = true;
        }
      }
    }
    if (signal.aborted) return;
    if (!complete)
      throw new Fault(502, "Console stream interrupted. Resume this mission.");
    if (v.status === "ready") tone(sound, 510);
    if (v.status === "ready")
      v = await api<View>(
        path + "/actions",
        { ...rev(v), payload: { action: "START" } },
        signal,
      );
    if (!signal.aborted) setSession(v);
  }
  const fallbackCodes = new Set([
    "setup",
    "invalid_case",
    "limit",
    "gateway",
    "transport",
    "uncertain",
    "empty",
    "failed",
    "provider",
    "timeout",
    "paused",
  ]);
  function start(
    mode: Setup["mode"],
    replay?: View,
    drill?: number,
    lead?: Setup["lead"],
  ) {
    tone(sound, 430);
    setNotice("");
    void run(async (signal) => {
      const setup = {
        chapter: mode === "story" ? health?.player?.next : undefined,
        drill,
        lead,
        theme: replay?.theme ?? theme,
        difficulty:
          drill !== undefined
            ? "relaxed"
            : lead
              ? "relaxed"
              : (replay?.difficulty ?? difficulty),
        mode,
        replay: replay?.id,
        requestId: crypto.randomUUID(),
      };
      try {
        const created = await api<View>("missions", setup, signal);
        await show(created, signal);
      } catch (e) {
        if (
          mode === "live" &&
          !signal.aborted &&
          e instanceof Fault &&
          e.code === "setup"
        ) {
          setupWarning.current = e.message;
          healthTime.current = Date.now();
          setHealth(
            (old) =>
              old && {
                ...old,
                live: false,
                liveIssue: e.message,
                retryAfterMs: e.retryable ? 31000 : undefined,
              },
          );
        }
        if (
          mode === "live" &&
          !signal.aborted &&
          e instanceof Fault &&
          (lead || e.code !== "setup") &&
          (fallbackCodes.has(e.code) ||
            e.code.startsWith("monid_") ||
            (e.code === "invalid" && e.status >= 500))
        ) {
          const reason =
            e.message +
            " Switched automatically to a saved OpenUI practice mission so you can keep playing.";
          setNotice(reason);
          setError("");
          const fallbackSetup = {
            ...setup,
            mode: "practice" as const,
            requestId: crypto.randomUUID(),
          };
          await show(
            await api<View>("missions", fallbackSetup, signal),
            signal,
          );
          return;
        }
        throw e;
      }
    });
  }
  function startDemo(lead: NonNullable<Setup["lead"]>) {
    close();
    start(health?.live ? "live" : "practice", undefined, undefined, lead);
  }
  function send(payload: Intent) {
    if (!s) return;

    void run(async (signal) => {
      const v = await api<View>(
        "missions/" + s.id + "/actions",
        { ...rev(s), payload },
        signal,
      );
      if (v.opened.length > s.opened.length) tone(sound, 740);
      if (v.pinned.length > s.pinned.length) tone(sound, 490);
      if (v.stage !== s.stage && s.game?.puzzle.kind === "tune")
        tone(sound, 660);
      if (v.status === "won" && sound) {
        setTimeout(() => tone(true, 1100), 180);
        setTimeout(() => tone(true, 1320), 360);
      }
      if (v.wrong > s.wrong) tone(sound, 150);
      else if (v.stage !== s.stage || v.status === "won") tone(sound, 880);
      if (v.status === "abandoned") return home();
      if (v.status !== "playing" || s.stage !== v.stage) await show(v, signal);
      else setSession(v);
    }, payload.action === "ABANDON");
  }
  async function checkRelay(signal: AbortSignal) {
    setRelayState("connecting");
    setError("");
    const timer = AbortSignal.timeout(20000);
    const combined = AbortSignal.any([signal, timer]);
    try {
      const res = await fetch("/api/health", {
        cache: "no-store",
        signal: combined,
      });
      if (!res.ok) {
        const f = await res.json().catch(() => ({}));
        throw new Fault(
          res.status,
          f.message || "Relay unavailable. Try a practice mission or retry.",
          f.code,
          f.retryable,
        );
      }
      const h: Health = await res.json();
      if (signal.aborted) return;
      healthTime.current = Date.now();
      setHealth(h);
      setRelayState("ready");
      const params = new URLSearchParams(location.search);
      const panel = params.get("panel");
      if (params.get("error"))
        setError(
          "The sign-in link was rejected or expired. Request a new link.",
        );
      if (panel === "map" && h.player) setMap(true);
      else if (panel === "reset" && params.has("token")) setModal("reset");
      else if (panel === "login" || panel === "profile" || panel === "map")
        setModal(h.player ? "profile" : "login");
      const id = new URLSearchParams(location.search).get("mission");
      if (id) return load(id, signal, true);
    } catch (e) {
      if (signal.aborted) return;
      setRelayState("degraded");
      const timedOut = timer.aborted;
      setError(
        timedOut
          ? "Relay check timed out. Retry to reconnect to storage."
          : e instanceof Fault
            ? e.message
            : "Could not reach storage. Retry to reconnect.",
      );
    }
  }
  useEffect(() => {
    const initial = setTimeout(
      () => void run((signal) => checkRelay(signal), true),
      0,
    );
    return () => {
      clearTimeout(initial);
      controller.current?.abort();
    };
    // Restore URL state only on initial load or an explicit retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const canRefresh = !!health && !s && !busy && !modal && !map;
  const retryAfterMs = health?.retryAfterMs;
  // A background health check must never restore a mission or initiate a paid step.
  useEffect(() => {
    if (!canRefresh) return;
    const abort = new AbortController();
    let checking = false;
    const refresh = async () => {
      if (
        checking ||
        controller.current ||
        document.hidden ||
        abort.signal.aborted
      )
        return;
      checking = true;
      try {
        const next = await api<Health>(
          "health",
          undefined,
          AbortSignal.any([abort.signal, AbortSignal.timeout(20000)]),
        );
        if (abort.signal.aborted || controller.current) return;
        healthTime.current = Date.now();
        const warning = setupWarning.current;
        setError((previous) =>
          warning && previous === warning ? "" : previous,
        );
        setupWarning.current = "";
        setHealth(next);
      } catch {
        // Preserve the current session on a background connection failure.
      } finally {
        checking = false;
      }
    };
    const focus = () => {
      if (Date.now() - healthTime.current > 15000) void refresh();
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) void refresh();
    };
    window.addEventListener("focus", focus);
    window.addEventListener("pageshow", restore);
    window.addEventListener("online", refresh);
    const timer = retryAfterMs ? setTimeout(refresh, retryAfterMs) : undefined;
    return () => {
      abort.abort();
      clearTimeout(timer);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("online", refresh);
    };
  }, [canRefresh, retryAfterMs]);
  const resume = (id: string) => void run((signal) => load(id, signal), true);
  const close = () => {
    setModal("");
    if (!s) history.replaceState(null, "", "/");
  };
  const city = map && health?.player && !s;
  function open(screen: string) {
    if (screen === "map") {
      setMap(true);
      setModal("");
    } else setModal(screen);
  }
  const playing = s && !report;

  return (
    <MotionConfig reducedMotion={reduce || low ? "always" : "user"}>
      <div
        inert={!mounted}
        onClickCapture={(e) => {
          if (
            sound &&
            (e.target as HTMLElement).closest("button:not(:disabled)")
          )
            tone(true, 295);
        }}
        style={
          {
            "--quick": timing.quick + "s",
            "--reveal": timing.reveal + "s",
            "--scan": timing.scan + "s",
            "--stagger": timing.stagger + "s",
            "--ease": "cubic-bezier(" + timing.ease.join(",") + ")",
          } as React.CSSProperties
        }
        className={
          (s || city ? "inside" : "home") + (reduce || low ? " reduced" : "")
        }
      >
        <header>
          <div className="header-in">
            <div className="brand">
              <AudioLines />
              <span>Signal Room</span>
            </div>
            {s && (
              <span className="badge">
                {s.mode} <span>mission</span>
              </span>
            )}
            {!s && <span className="sector">Lowwater files</span>}
            <div className="tools">
              {!s && (
                <button
                  disabled={!health}
                  aria-label={health?.player ? "Profile" : "Sign in"}
                  onClick={() => open(health?.player ? "profile" : "login")}
                >
                  <UserRound />
                  <span>{health?.player?.name ?? "Sign in"}</span>
                </button>
              )}
              {playing && s.status === "playing" && (
                <Countdown s={s} end={() => resume(s.id)} />
              )}
              <button
                aria-label={sound ? "Mute sound" : "Enable sound"}
                aria-pressed={sound}
                onClick={toggleSound}
              >
                {sound ? <Volume2 /> : <VolumeX />}
                <span>Sound {sound ? "on" : "off"}</span>
              </button>
              <button onClick={() => setModal("help")} aria-label="How to play">
                <BookOpen />
                <span>How to play</span>
              </button>
              {s && (
                <button
                  className="icon"
                  aria-label="Return home"
                  onClick={home}
                >
                  <House />
                </button>
              )}
            </div>
          </div>
        </header>
        <main>
          {error && (
            <section role="alert" className="error">
              <TriangleAlert />
              {error}
              <button
                onClick={() =>
                  s
                    ? resume(s.id)
                    : void run((signal) => checkRelay(signal), true)
                }
              >
                {s ? "Resume" : "Retry relay"}
              </button>
              {s && <button onClick={home}>Home</button>}
              {s?.mode === "live" && (
                <button className="primary" onClick={() => start("practice")}>
                  Practice mission
                </button>
              )}
            </section>
          )}
          {notice && !error && (
            <section role="status" className="notice">
              <RadioTower />
              <span>{notice}</span>
              <button onClick={() => setNotice("")}>Dismiss</button>
            </section>
          )}
          {city ? (
            <City
              difficulty={difficulty}
              setDifficulty={setDifficulty}
              player={health.player!}
              start={() => start("story")}
              busy={busy}
              close={() => {
                setMap(false);
                history.replaceState(null, "", "/");
              }}
              restart={() =>
                void run(async () => {
                  await api("profile", { action: "restart" });
                  navigate("/?panel=map");
                })
              }
            />
          ) : !s ? (
            <div className="setup">
              <div className="hero">
                <div className="title-block">
                  <div className="kicker">
                    <span /> Independent intelligence agency
                  </div>
                  <h1>
                    <span>SIGNAL</span> <em>ROOM</em>
                  </h1>
                  <p className="pitch">
                    At 02:17, someone called for a train from a district that
                    vanished from the map. Trace the signal.
                  </p>
                  <div className="hero-actions">
                    <button
                      className="primary"
                      aria-haspopup="dialog"
                      onClick={() => open("demo")}
                    >
                      Begin Investigation
                      <ArrowRight />
                    </button>
                    <button
                      aria-haspopup="dialog"
                      onClick={() => open("gameplay")}
                    >
                      {media.mp4 || media.webm ? <Play /> : <Images />}
                      Watch Gameplay
                    </button>
                  </div>
                  <div className="hero-links">
                    {health?.active && (
                      <button
                        className="resume"
                        onClick={() => resume(health.active!)}
                      >
                        <RotateCcw /> Resume {health.mode} mission
                      </button>
                    )}
                    <button
                      disabled={!health || busy}
                      onClick={() => open(health?.player ? "map" : "login")}
                    >
                      <MapIcon />
                      Story campaign
                    </button>
                    <button
                      onClick={() => open("training")}
                      disabled={!health || busy}
                    >
                      <GraduationCap />
                      Training
                    </button>
                    <button onClick={() => setModal("help")}>
                      <BookOpen /> How OpenUI works
                    </button>
                  </div>
                </div>
                <Transmission
                  media={media}
                  reduced={reduce || low}
                  suspended={!mounted || !!modal}
                  expanded={modal === "gameplay"}
                  expand={() => open("gameplay")}
                  close={close}
                />
              </div>
              <div className="dispatch">
                <fieldset>
                  <legend>Independent cases</legend>
                  <div className="domains">
                    {themes.map((name, i) => {
                      const Icon = [Mountain, Orbit, Landmark][i];
                      return (
                        <button
                          key={name}
                          aria-pressed={name === theme}
                          onClick={() => setTheme(name)}
                        >
                          <Icon />
                          {name}
                          {name === theme && <Check />}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <fieldset>
                  <legend>Difficulty</legend>
                  <div className="modes">
                    {(["standard", "relaxed"] as const).map((mode, i) => (
                      <button
                        key={mode}
                        aria-pressed={difficulty === mode}
                        onClick={() => setDifficulty(mode)}
                      >
                        {i ? <Eternal /> : <Clock3 />}
                        {i ? "Relaxed" : "Standard"}
                        <small>{i ? "No timer" : "5–20 min"}</small>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="buttons">
                  <button
                    className="live-launch"
                    disabled={busy || !health}
                    onClick={() => start("live")}
                  >
                    <RadioTower />
                    Start live mission
                    <ArrowRight />
                  </button>
                  <button
                    disabled={!health || busy}
                    onClick={() => start("practice")}
                  >
                    Practice mission
                  </button>
                </div>
              </div>
              <p className="sub relay-row" role="status">
                <span className={"relay-dot " + relayState} aria-hidden />
                {relayState === "connecting"
                  ? "Connecting to the relay…"
                  : relayState === "degraded"
                    ? "Storage offline · Retry the relay to play."
                    : health?.live
                      ? "Relay ready · Live uses Monid sources (up to 30 min old)."
                      : health?.liveIssue?.startsWith("Live mode is off.")
                        ? "Practice ready · Live mode is off."
                        : (health?.liveIssue ?? "Practice is free.")}{" "}
                {health && !health.live && !error && (
                  <button
                    disabled={busy}
                    onClick={() => void run((signal) => checkRelay(signal))}
                  >
                    Recheck services
                  </button>
                )}
              </p>
            </div>
          ) : report ? (
            <ScreenTransition>
              <Debrief
                s={s}
                r={report}
                replay={() => start("practice", s)}
                home={home}
              />
            </ScreenTransition>
          ) : (
            <ScreenTransition key={s.id}>
              <div className="mission row">
                <div>
                  <div className="kicker">
                    {s.mode === "story"
                      ? "File 0" + (s.chapter! + 1)
                      : s.drill !== undefined
                        ? "Training"
                        : s.theme}{" "}
                    / {s.difficulty}
                  </div>
                  <h1>{s.game?.title ?? "Intercepting signal"}</h1>
                </div>
                <button
                  onClick={() =>
                    s.status === "acquiring"
                      ? send({ action: "ABANDON" })
                      : setModal("leave")
                  }
                >
                  {s.status === "acquiring" ? "Cancel" : "Abandon"}
                </button>
              </div>
              {s.game && (
                <MissionTransition
                  key={s.stage}
                  s={s}
                  player={health?.player}
                />
              )}
              {streaming && !error && (
                <div className="loading" role="status">
                  <SignalPulse />
                  {s.mode === "live" &&
                    ["discover", "inspect", "run", "poll"].includes(s.phase) &&
                    "Monid · "}
                  {s.hasUI
                    ? "Restoring console"
                    : s.phase === "console" && s.mode === "live"
                      ? "Composing OpenUI"
                      : phases[s.phase]}
                  … {chunks > 0 && chunks + " frames received"}
                </div>
              )}
              {!raw && !s.lead && s.status === "acquiring" && (
                <p>
                  Find the records that belong together, then identify the
                  source. Your timer starts when the console is ready.
                </p>
              )}
              {s.lead && (
                <p className="lead">
                  {s.lead === "carrier" ? "Carrier trace" : "Archive trace"} →{" "}
                  {s.stage
                    ? "Transmit"
                    : s.lead === "carrier"
                      ? "Signal analyzer"
                      : "Evidence graph"}{" "}
                  ·{" "}
                  {s.game
                    ? s.stage
                      ? "Review the evidence and send your finding."
                      : s.lead === "carrier"
                        ? "Recover the missing record."
                        : "Verify the two excerpts."
                    : s.lead === "carrier"
                      ? "Inspect the signal record, then use its letter count to tune the receiver."
                      : "Open the evidence files and match one quoted phrase to each record."}
                </p>
              )}
              {raw && s.game && (
                <Console
                  key={s.id + s.stage}
                  session={s}
                  raw={raw}
                  streaming={streaming || !!error}
                  fallback={uiFallback}
                  busy={busy}
                  send={send}
                />
              )}
              <footer>
                {s.mode === "story"
                  ? "Story · Fictional files · Authored OpenUI"
                  : s.fallback
                    ? "Live evidence · Saved fallback layout"
                    : s.cached
                      ? "Live · Cached Monid sources · OpenUI generation"
                      : s.mode === "practice"
                        ? s.drill !== undefined
                          ? "Training · Fictional files · Authored OpenUI"
                          : "Practice · Saved evidence and OpenUI layout"
                        : s.status === "acquiring"
                          ? "Live · Acquisition pending"
                          : "Live · Monid evidence and OpenUI generation"}
                {process.env.NODE_ENV === "development" &&
                  " · " + chunks + " stream frames"}
              </footer>
            </ScreenTransition>
          )}
        </main>
        {modal === "demo" && (
          <Overlay title="02:17 / Open channel" close={close}>
            <p>
              The caller left a damaged tape. You have one pass to identify the
              subject of the {theme} transmission.
            </p>
            <button
              className="file"
              disabled={!health || busy}
              onClick={() => startDemo("carrier")}
            >
              <AudioLines />
              <span>
                Trace the carrier
                <small>Tune the receiver to recover a missing file.</small>
              </span>
              <ArrowRight />
            </button>
            <button
              className="file"
              disabled={!health || busy}
              onClick={() => startDemo("records")}
            >
              <FolderOpen />
              <span>
                Cross-check records
                <small>Link two excerpts to build a signed transmission.</small>
              </span>
              <ArrowRight />
            </button>
            <small>
              {!health
                ? error || "Connecting to the relay…"
                : health.live
                  ? "Live · Monid search or recent results · OpenUI generation"
                  : "Practice · Saved records and OpenUI layouts"}
            </small>
          </Overlay>
        )}
        {modal === "training" && (
          <Overlay title="Training room" close={close}>
            <p>Free practice · Fictional files · No timer</p>
            {drills.map((name, i) => (
              <button
                className="file"
                key={name}
                onClick={() => {
                  close();
                  start("practice", undefined, i);
                }}
              >
                <span>{name}</span>
                <ArrowRight />
              </button>
            ))}
          </Overlay>
        )}
        {health &&
          [
            "login",
            "register",
            "forgot",
            "reset",
            "profile",
            "password",
          ].includes(modal) && (
            <Account
              key={modal}
              health={health}
              close={close}
              screen={modal}
              open={open}
            />
          )}
        {modal === "leave" && (
          <Overlay title="Abandon this mission?" close={close}>
            <p>
              You’ll lose your progress. You can also return home and resume
              later. Standard timers keep running.
            </p>
            <div className="buttons">
              <button onClick={close}>Keep playing</button>
              <button
                className="primary"
                onClick={() => {
                  close();
                  send({ action: "ABANDON" });
                }}
              >
                Abandon mission
              </button>
            </div>
          </Overlay>
        )}
        {modal === "help" && (
          <Overlay title="How to play" close={close}>
            <label>
              Effects {volume}%{" "}
              <input
                className="volume"
                type="range"
                value={volume}
                onChange={(e) => {
                  setVolume(+e.target.value);
                  localStorage.setItem("sr-volume", e.target.value);
                }}
              />
            </label>
            <label>
              Ambience {music}%
              <input
                className="volume"
                type="range"
                value={music}
                onChange={(e) => {
                  setMusic(+e.target.value);
                  localStorage.setItem("sr-music", e.target.value);
                }}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={low}
                onChange={() => {
                  setLow(!low);
                  localStorage.setItem("sr-basic", low ? "0" : "1");
                }}
              />
              Low graphics · Static background and instruments
            </label>
            <p>
              Standard allows 5 minutes for classic practice, 15 for story and
              20 for extended cases. Training is untimed. Home saves your place.
            </p>
            <h4>OpenUI Lang in the loop</h4>
            <p>
              In live missions, the model composes a board from verified clues.
              Practice and story use authored layouts. Every mission board —
              evidence rail, puzzle instrument, layout variant and feedback — is
              described in OpenUI Lang and rendered through the live OpenUI{" "}
              <code>Renderer</code>. Click <strong>Show source</strong> (or
              press <code>Alt+O</code> / <code>Ctrl+Shift+U</code>) inside any
              mission to inspect the OpenUI Lang for that stage.
            </p>
            <h4>01 / Inspect</h4>
            <p>
              Open the evidence files. Pin details you want to revisit. The
              story is fictional and the facts come from public sources.
            </p>
            <h4>02 / Reconstruct</h4>
            <p>
              Choose matching files or use the arrows to put events in time
              order. Verify your clues to unlock the final stage.
            </p>
            <h4>03 / Transmit</h4>
            <p>
              Choose one answer and the two files requested. Each mistake costs
              75 points and each hint costs 100. Standard adds up to 250 points
              for speed. Relaxed has no deadline.
            </p>
            <label>
              <input
                type="checkbox"
                checked={reduce}
                onChange={() => {
                  setReduce(!reduce);
                  localStorage.setItem("sr-motion", reduce ? "0" : "1");
                }}
              />
              Reduce motion
            </label>
          </Overlay>
        )}
      </div>
    </MotionConfig>
  );
}
