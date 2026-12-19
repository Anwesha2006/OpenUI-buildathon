"use client";
import { useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { Viewport } from "./plot";
import { EvidenceConnection, timing } from "./cinema";
import { Fingerprint } from "lucide-react";
import {
  ArrowRight,
  Lock,
  MapPin,
  RadioTower,
  Medal,
  LogOut,
} from "lucide-react";
import {
  acts,
  coordinates,
  contacts,
  districts,
  rank,
  type Health,
  type Profile,
} from "@/lib/agency";
import { Overlay } from "./overlay";
type Panel = {
  close: () => void;
  health: Health;
  screen: string;
  open: (screen: string) => void;
};
export function Account({ health, close, screen, open }: Panel) {
  const player = health.player;
  const [visible, show] = useState(false);
  const [error, fail] = useState("");
  const [note, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const titles: Record<string, string> = {
    login: "Investigator sign in",
    register: "Join Signal Room",
    forgot: "Recover access",
    reset: "Set a new password",
    profile: "Investigator file",
    password: "Change password",
  };
  const login = screen === "login",
    register = screen === "register",
    reset = screen === "reset",
    forgot = screen === "forgot",
    change = screen === "password";
  async function call(path: string, data: object) {
    setBusy(true);
    fail("");
    notify("");
    try {
      const response = await fetch("/api/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(18000),
      });
      const result = await response.json();
      if (!response.ok)
        throw Error(result.message || "Unable to complete your request.");
      if (path === "auth/sign-in/social") {
        location.assign(result.url);
        return;
      }
      if (forgot || (register && health.mail)) {
        notify(
          forgot
            ? "If the address is registered, a recovery link is on its way."
            : "Check your email to verify your account, then sign in.",
        );
        return;
      }
      notify(
        login || register
          ? "Signed in. Opening your case files…"
          : "Request complete.",
      );
      location.assign(
        path === "auth/sign-out" || reset
          ? "/"
          : "/?panel=" +
              (path === "auth/update-user" ||
              change ||
              (path === "profile" &&
                "action" in data &&
                data.action === "import")
                ? "profile"
                : "map"),
      );
    } catch (e) {
      fail(
        e instanceof Error ? e.message : "Connection interrupted. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      email = f.get("email"),
      password = f.get("password"),
      name = String(f.get("name")).trim();
    if (f.has("name") && name.length < 2)
      return fail("Use at least two non-space characters for the call sign.");
    const callbackURL = location.origin + "/?panel=login";
    if (reset)
      return call("auth/reset-password", {
        newPassword: password,
        token: new URLSearchParams(location.search).get("token"),
      });
    if (change)
      return call("auth/change-password", {
        newPassword: password,
        currentPassword: f.get("current"),
        revokeOtherSessions: true,
      });
    if (forgot)
      return call("auth/request-password-reset", {
        email,
        redirectTo: location.origin + "/?panel=reset",
      });
    if (register)
      return call("auth/sign-up/email", { name, email, password, callbackURL });
    if (login)
      return call("auth/sign-in/email", { email, password, callbackURL });
    return call("auth/update-user", { name });
  }
  return (
    <Overlay title={titles[screen]} close={close}>
      <div className="access" aria-busy={busy}>
        <div className="credential">
          <Fingerprint /> Signal Room /{" "}
          {player ? "Personnel file" : "Agency access"}
        </div>
        {!health.accounts ? (
          <p>
            {health.authentication === "unavailable"
              ? "Account storage is unavailable."
              : "Sign-in is not configured for this site."}{" "}
            You can still play free training exercises and practice cases as a
            guest.
          </p>
        ) : (
          <fieldset disabled={busy}>
            {screen === "profile" && player ? (
              <>
                <h3>
                  <Medal />
                  {rank(player.xp)} · {player.xp} XP
                </h3>
                <p>
                  {player.email} {player.verified ? "· Verified" : ""}
                </p>
                <form onSubmit={submit}>
                  <label>
                    Call sign
                    <input
                      name="name"
                      required
                      minLength={2}
                      maxLength={32}
                      defaultValue={player.name}
                    />
                  </label>
                  <button className="wide">Save call sign</button>
                </form>
                {player.eligible > 0 && (
                  <button
                    className="wide"
                    onClick={() => call("profile", { action: "import" })}
                  >
                    Import guest practice ({player.eligible})
                  </button>
                )}
                <h4>Commendations · Best score {player.best}</h4>
                <p>
                  {player.badges.join(" / ") ||
                    "Complete First shift to earn a badge."}
                </p>
                <button className="primary wide" onClick={() => open("map")}>
                  City map <ArrowRight />
                </button>
                <h4>Mission history</h4>
                {player.history.length === 0 && <p>No missions yet.</p>}
                {player.history.map((h) => (
                  <button
                    className="file"
                    disabled={h.status === "abandoned"}
                    key={h.id}
                    onClick={() => {
                      history.replaceState(null, "", "/?mission=" + h.id);
                      location.reload();
                    }}
                  >
                    <span>
                      {h.title}
                      <small>
                        {h.mode} · {h.status} {h.score ?? ""}
                      </small>
                    </span>
                    <ArrowRight />
                  </button>
                ))}
                {health.password && (
                  <button className="wide" onClick={() => open("password")}>
                    Change password
                  </button>
                )}
                <button
                  className="wide"
                  onClick={() => call("auth/sign-out", {})}
                >
                  <LogOut />
                  Sign out
                </button>
              </>
            ) : (
              <>
                {(register || login) && (
                  <p>
                    Sign in to investigate Lowwater and restore your case files
                    on any device.
                  </p>
                )}
                {health.password && (
                  <form onSubmit={submit}>
                    {register && (
                      <label>
                        Call sign
                        <input
                          name="name"
                          autoComplete="nickname"
                          minLength={2}
                          maxLength={32}
                          required
                        />
                      </label>
                    )}
                    {!reset && !change && (
                      <label>
                        Email
                        <input
                          type="email"
                          name="email"
                          autoComplete="email"
                          required
                        />
                      </label>
                    )}
                    {change && (
                      <label>
                        Current password
                        <input
                          type={visible ? "text" : "password"}
                          name="current"
                          autoComplete="current-password"
                          required
                        />
                      </label>
                    )}
                    {!forgot && (
                      <label>
                        {login ? "Password" : "New password · 10+ characters"}
                        <input
                          type={visible ? "text" : "password"}
                          name="password"
                          autoComplete={
                            login ? "current-password" : "new-password"
                          }
                          minLength={10}
                          maxLength={128}
                          required
                        />
                      </label>
                    )}
                    {!forgot && (
                      <button
                        className="visibility"
                        type="button"
                        aria-pressed={visible}
                        onClick={() => show(!visible)}
                      >
                        {visible ? "Hide" : "Show"}{" "}
                        {change ? "passwords" : "password"}
                      </button>
                    )}
                    <button className="primary wide">
                      {login
                        ? "Sign in"
                        : register
                          ? "Create account"
                          : forgot
                            ? "Send reset link"
                            : "Save password"}
                      <ArrowRight />
                    </button>
                  </form>
                )}
                {!health.password && !health.google && (
                  <p>Configure email delivery or Google to enable sign-in.</p>
                )}
                {(register || login) && health.google && (
                  <button
                    className="wide"
                    onClick={() =>
                      call("auth/sign-in/social", {
                        provider: "google",
                        callbackURL: location.origin + "/?panel=map",
                        disableRedirect: true,
                      })
                    }
                  >
                    Continue with Google
                  </button>
                )}
                {health.password && (
                  <div className="buttons">
                    <button
                      onClick={() =>
                        open(change ? "profile" : login ? "register" : "login")
                      }
                    >
                      {change
                        ? "Cancel"
                        : login
                          ? "Register"
                          : "Back to sign in"}
                    </button>
                    {login && health.mail && (
                      <button onClick={() => open("forgot")}>
                        Forgot password?
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </fieldset>
        )}
        {busy && <p role="status">Processing request…</p>}
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        {note && (
          <p role="status" className="good">
            {note}
          </p>
        )}
      </div>
    </Overlay>
  );
}

export function City({
  player: p,
  start,
  busy,
  close,
  restart,
  difficulty,
  setDifficulty,
}: {
  difficulty: "standard" | "relaxed";
  setDifficulty: (d: "standard" | "relaxed") => void;
  player: Profile;
  start: () => void;
  busy: boolean;
  close: () => void;
  restart: () => void;
}) {
  const next = p.chapters[p.next],
    active = next?.district ?? 0;
  const [zone, setZone] = useState(active);
  const unlocked = new Set(
    p.chapters.slice(0, p.next + 1).map((c) => c.district),
  );
  const cases = p.chapters.filter((c, i) => c.district === zone && i <= p.next);
  return (
    <section className="city">
      <div className="mission row">
        <div>
          <div className="kicker">
            Lowwater / cycle {p.cycle} · {p.next}/9 complete
          </div>
          <h1>{next ? acts[Math.floor(p.next / 3)] : "The return line"}</h1>
        </div>
        <button onClick={close}>Home</button>
      </div>
      <div className="mapping">
        <Viewport name="Lowwater map">
          <div className="atlas">
            <svg viewBox="0 0 800 560" preserveAspectRatio="none" aria-hidden>
              <defs>
                <pattern
                  id="blocks"
                  width="86"
                  height="66"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(-23)"
                >
                  <path
                    fill="var(--raised)"
                    stroke="var(--line)"
                    d="M3 3h30v22H3z M3 30h30v30H3z M39 3h42v57H39z"
                  />
                  <path stroke="var(--line)" fill="none" d="M45 9h30v28H45z" />
                </pattern>
              </defs>
              <rect
                width="800"
                height="560"
                fill="url(#blocks)"
                opacity=".55"
              />
              <g stroke="var(--line)" fill="var(--bg)">
                <path d="M0 0H250L143 86 22 90 0 139ZM800 560H420L641 443 704 466 800 395Z" />
                {Array.from({ length: 9 }, (_, i) => (
                  <path
                    key={i}
                    transform={"translate(" + -i * 12 + "," + -i * 6 + ")"}
                    d="M0 0H250L143 86 22 90 0 139Z"
                    fill="none"
                  />
                ))}
                <g transform="rotate(18 570 150)">
                  <path d="M440 60H715V194H440Z" />
                  {Array.from({ length: 12 }, (_, i) => (
                    <path
                      key={i}
                      d={"M" + (445 + i * 22) + " 70v115h13V70z"}
                      fill="var(--raised)"
                    />
                  ))}
                </g>
                <g transform="rotate(-18 185 375)">
                  <path d="M50 300H266V436H50Z" />
                  {[0, 1, 2, 3].map((i) => (
                    <circle
                      key={i}
                      cx={80 + 50 * i}
                      cy={330}
                      r={20}
                      fill="var(--raised)"
                    />
                  ))}
                  <path d="M60 370h190v50H60Z" fill="var(--raised)" />
                </g>
              </g>
              <g fill="none" stroke="var(--line)">
                {[77, 90, 108].map((r) => (
                  <circle key={r} cx={376} cy={246} r={r} strokeWidth="3" />
                ))}
              </g>
              <g stroke="var(--teal)" opacity=".6" fill="none">
                {[40, 63, 80].map((r) => (
                  <circle
                    key={r}
                    cx={coordinates[zone][0] * 8}
                    cy={coordinates[zone][1] * 5.6}
                    r={r}
                    strokeDasharray="3 6"
                  />
                ))}
              </g>
              <path
                stroke="var(--bg)"
                strokeWidth="62"
                fill="none"
                d="M-20 123L200 245 333 357 507 357 660 266 820 245"
              />
              <path
                stroke="var(--line)"
                strokeWidth="1"
                strokeDasharray="6 6"
                fill="none"
                d="M-20 123L200 245 333 357 507 357 660 266 820 245"
              />
              <g stroke="var(--line)" fill="none" strokeWidth="6">
                <path d="M0 179H296L384 248 460 248 580 136H800 M160 560V360L376 246 376 0 M192 106L376 246 650 386 800 386 M0 480L354 453 650 386V0" />
              </g>
              <g
                className="district-lines"
                fill="none"
                stroke="var(--teal)"
                opacity=".4"
                strokeDasharray="7 6"
              >
                <path d="M0 146L200 245 299 174 283 0 M299 174L457 193 490 0 M200 245L292 377 230 560 M457 193L507 357 610 560 M507 357L800 245" />
              </g>
              <g
                fill="var(--muted)"
                fontFamily="monospace"
                fontSize="14"
                letterSpacing="4"
              >
                <text x="18" y="130">
                  N ↑
                </text>
                <text x="315" y="364">
                  TIDAL CUT
                </text>
                <text x="532" y="524">
                  SOUTH BANK
                </text>
              </g>
              <EvidenceConnection
                verified
                points={p.chapters
                  .slice(0, p.next + 1)
                  .map((c) => {
                    const [x, y] = coordinates[c.district];
                    return x * 8 + "," + y * 5.6;
                  })
                  .join(" ")}
              />
            </svg>
            {districts.map((name, i) => (
              <button
                key={name}
                aria-label={name}
                title={name}
                aria-pressed={zone === i}
                className={
                  next && i === active
                    ? "current"
                    : unlocked.has(i)
                      ? "surveyed"
                      : ""
                }
                disabled={!unlocked.has(i)}
                style={{
                  left: coordinates[i][0] + "%",
                  top: coordinates[i][1] + "%",
                }}
                onClick={() => setZone(i)}
              >
                {unlocked.has(i) ? (
                  next && i === active ? (
                    <MapPin />
                  ) : (
                    <Medal />
                  )
                ) : (
                  <Lock />
                )}
                {
                  [
                    "Central",
                    "Industry",
                    "Market",
                    "Transit",
                    "Archive",
                    "Ghost",
                  ][i]
                }
              </button>
            ))}
          </div>
        </Viewport>
        <motion.article
          key={zone}
          initial={{ x: 14 }}
          animate={{ x: 0 }}
          transition={timing.spring}
        >
          <h3>
            <RadioTower />
            {contacts[zone]}
          </h3>
          <h2>{districts[zone]}</h2>
          {cases.map((c) => (
            <div key={c.title}>
              <h4>
                {c === next ? "Next mission" : "Case closed"} · {c.title}
              </h4>
              <p>{c.finding || c.intro}</p>
              {c.decision && <p className="good">{c.decision}</p>}
              {c.ending && <p>{c.ending}</p>}
            </div>
          ))}
          {zone === active && next && (
            <div className="modes clock-choice">
              <button
                aria-pressed={difficulty === "standard"}
                onClick={() => setDifficulty("standard")}
              >
                15 min
              </button>
              <button
                aria-pressed={difficulty === "relaxed"}
                onClick={() => setDifficulty("relaxed")}
              >
                Relaxed
              </button>
            </div>
          )}
          {zone !== active ? (
            <button className="wide" onClick={() => setZone(active)}>
              Locate current file
            </button>
          ) : (
            <button
              disabled={busy}
              className="primary wide"
              onClick={next ? start : restart}
            >
              {next ? "Enter mission" : "Start another cycle"}
              <ArrowRight />
            </button>
          )}
          <p className="sub">
            {next
              ? "Select a district to review its files. Resumed missions keep their original timer."
              : "A new cycle preserves your history, rank and rewards."}
          </p>
        </motion.article>
      </div>
      <footer>
        {p.name} · {rank(p.xp)} · {p.xp} XP · {unlocked.size} / 6 districts
        online
      </footer>
    </section>
  );
}
