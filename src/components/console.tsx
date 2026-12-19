"use client";
import "@/lib/inspect-local";
import Image from "next/image";
import { ScanReveal, DecryptionReveal, timing } from "./cinema";
import { motion } from "motion/react";
import { Instrument } from "./instruments";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import {
  createLibrary,
  defineComponent,
  Renderer,
  useTriggerAction,
  useRenderNode,
  type ElementNode,
} from "@openuidev/react-lang";
import {
  ArrowDown,
  ArrowUp,
  Check,
  FileText,
  Pin,
  RadioTower,
  Lightbulb,
  ExternalLink,
  FolderOpen,
  NotebookPen,
  ChevronRight,
  Code2,
  Copy,
} from "lucide-react";
import { parts, relayAction } from "@/lib/library";
import { intent, type Intent, type View } from "@/lib/contracts";
import { Overlay } from "./overlay";
type Props = {
  session: View;
  raw: string;
  busy: boolean;
  streaming: boolean;
  fallback?: boolean;
  send: (p: Intent) => void;
};
type Tab = "Evidence" | "Challenge" | "Notes";
const Context = createContext<
  (Props & { tab: Tab; setTab: (t: Tab) => void }) | null
>(null);
function useRelay() {
  const c = useContext(Context)!;
  const fire = useTriggerAction();
  const emit = (payload: Intent) => {
    if (!c.busy && !c.streaming)
      void fire(payload.action, undefined, {
        steps: [
          {
            type: "custom_action",
            name: "Relay",
            params: { command: JSON.stringify(payload) },
          },
        ],
      });
  };
  return { ...c, s: c.session, g: c.session.game!, emit };
}
function FieldNotes() {
  const { s, busy, streaming, emit } = useRelay();
  const [note, change] = useState(s.note ?? "");
  const dirty = note !== (s.note ?? "");
  return (
    <div className="journal">
      <h4>
        <label htmlFor="memo">Investigator notes</label>
      </h4>
      <textarea
        id="memo"
        value={note}
        maxLength={600}
        onChange={(e) => change(e.target.value)}
        placeholder="Names, times, discrepancies…"
        rows={3}
      />
      <button
        disabled={!dirty || busy || streaming}
        onClick={() => emit({ action: "SAVE_NOTE", text: note })}
      >
        Save notes
      </button>
      <small role="status">
        {dirty
          ? "Unsaved · Save before changing stages"
          : s.note
            ? "Saved with mission"
            : ""}
      </small>
    </div>
  );
}
function RailResize() {
  const [width, setWidth] = useState(265);
  const grip = useRef<HTMLDivElement>(null);
  const update = (n: number) =>
    setWidth(Math.min(355, Math.max(215, Math.round(n))));
  useEffect(() => {
    grip.current
      ?.closest<HTMLElement>(".board")
      ?.style.setProperty("--rail", width + "px");
  }, [width]);
  return (
    <div
      className="handle"
      ref={grip}
      tabIndex={0}
      role="separator"
      aria-label="Evidence column width"
      aria-orientation="vertical"
      aria-valuemin={215}
      aria-valuemax={355}
      aria-valuenow={width}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          update(
            e.clientX -
              e.currentTarget.parentElement!.getBoundingClientRect().left,
          );
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          update(width + (e.key === "ArrowRight" ? 10 : -10));
        }
      }}
    />
  );
}
function Stack({
  blocks,
  variant,
}: {
  blocks: ElementNode[];
  variant?: string;
}) {
  const render = useRenderNode();
  const { s, g, tab, emit, busy } = useRelay();
  const list = (blocks ?? []).filter(Boolean);
  const hintIndex = list.findIndex((b) => b.typeName === "HintControl");
  const hintInCanvas =
    variant === "stacked" || (hintIndex >= 0 && hintIndex < list.length - 1);
  const canvasNames = new Set([
    "MissionPrompt",
    "StatusMessage",
    "EvidenceGraph",
    "SignalAnalyzer",
    "FragmentRack",
    "CipherPuzzle",
    "PatternMatch",
    "RoutePanel",
    "DecisionControl",
    "MissionDebrief",
    "SortPuzzle",
    "ClassifyPuzzle",
    "DeductionPuzzle",
    ...(hintInCanvas ? ["HintControl"] : []),
  ]);
  const railNodes = list.filter((b) => b.typeName === "EvidenceList");
  const canvasNodes = list.filter((b) => canvasNames.has(b.typeName));
  const noteHintNodes = hintInCanvas
    ? []
    : list.filter((b) => b.typeName === "HintControl");
  const layoutVariant =
    variant &&
    ["split", "evidence-right", "briefing-top", "stacked"].includes(variant)
      ? variant
      : "split";
  return (
    <div className="board" data-tab={tab} data-variant={layoutVariant}>
      <aside className="rail">
        {render(railNodes)}
        <RailResize />
      </aside>
      <section className="canvas">{render(canvasNodes)}</section>
      <aside className="notes">
        <h3>
          <NotebookPen />
          Field notes
        </h3>
        <h4>Objective</h4>
        <p>{g.brief}</p>
        <h4>Pinned evidence · {s.pinned.length}</h4>
        {s.pinned.length ? (
          s.pinned.map((id, i) => (
            <details className="pinned" key={id}>
              <summary>
                <Pin />
                {g.files.find((f) => f.id === id)?.title}
              </summary>
              {g.files.find((f) => f.id === id)?.summary}
              {i > 0 && (
                <button
                  disabled={busy}
                  onClick={() =>
                    emit({
                      action: "ORGANIZE",
                      selection: [id, ...s.pinned.filter((x) => x !== id)],
                    })
                  }
                >
                  Move to top
                </button>
              )}
              <button
                disabled={busy}
                onClick={() =>
                  emit({
                    action: "ORGANIZE",
                    selection: s.pinned.filter((x) => x !== id),
                  })
                }
              >
                Unpin
              </button>
            </details>
          ))
        ) : (
          <p className="muted">Pin useful files as you inspect them.</p>
        )}
        {s.links.map((pair) => (
          <p className="good" key={pair.join()}>
            ✓{" "}
            {pair
              .map((id) => g.files.find((f) => f.id === id)?.title)
              .join(" ↔ ")}
          </p>
        ))}
        <FieldNotes />
        {render(noteHintNodes)}
      </aside>
    </div>
  );
}
function Card({ id, link }: { id: string; link: ReactNode }) {
  const { s, g, emit, busy, streaming } = useRelay();
  const [open, setOpen] = useState(false);
  const [large, expand] = useState(false);
  const file = g.files.find((f) => f.id === id);
  if (!file) return null;
  const pinned = s.pinned.includes(id),
    read = s.opened.includes(id);
  return (
    <>
      <button
        className={"file " + (read ? "read" : "") + (pinned ? " filed" : "")}
        disabled={streaming}
        aria-disabled={busy}
        onClick={() => {
          if (busy) return;
          setOpen(true);
          if (!read) emit({ action: "OPEN_EVIDENCE", id });
        }}
      >
        <FileText />
        <span>
          {file.title}
          <small>{read ? "Inspected" : "Open file"}</small>
        </span>
        {pinned ? <Pin /> : read ? <Check /> : <ChevronRight />}
      </button>
      {open && (
        <Overlay title={file.title} close={() => setOpen(false)}>
          <div className="row doc-tools">
            <span>FILE / {id.toUpperCase()}</span>
            <button aria-pressed={large} onClick={() => expand(!large)}>
              {large ? "Fit document" : "Enlarge document"}
            </button>
          </div>
          <ScanReveal>
            <div className={large ? "document large" : "document"}>
              <h4>
                {!file.sourceId
                  ? "Fictional case file"
                  : s.mode === "live"
                    ? "Source excerpt"
                    : "Saved evidence · summary"}
              </h4>
              {file.photo === "orbit" && (
                <figure>
                  <Image
                    src="/orbit.jpg"
                    alt="Triangular island and volcanic ridges seen from the International Space Station"
                    width={1000}
                    height={1469}
                    sizes="(max-width:768px) 88vw, 700px"
                  />
                  <figcaption>
                    NASA Johnson Space Center · ISS005-E-15458
                  </figcaption>
                </figure>
              )}
              <p className="excerpt">{file.summary}</p>
              {s.publishers?.[id] && (
                <div className="attribution">{s.publishers[id]}</div>
              )}
              {file.sourceId && (
                <small>
                  {file.summary.match(/[a-z]/gi)?.length ?? 0} letters · A–Z
                </small>
              )}
            </div>
          </ScanReveal>
          {file.sourceId && read && link}
          {read && s.images?.[id] && (
            <a
              className="source"
              href={s.images[id]}
              target="_blank"
              rel="noopener noreferrer"
            >
              View publisher image <ExternalLink />
            </a>
          )}
          <button
            className="primary wide"
            disabled={busy}
            onClick={() => {
              if (!pinned) emit({ action: "PIN_EVIDENCE", id });
              setOpen(false);
            }}
          >
            {pinned ? <Check /> : <Pin />}
            {pinned ? "Pinned · Close" : "Pin evidence"}
          </button>
        </Overlay>
      )}
    </>
  );
}
function Puzzle({ layout }: { layout: string }) {
  const { s, g, emit, busy, streaming } = useRelay();
  const q = g.puzzle,
    sort = q.kind === "sort" || q.kind === "sequence",
    final = q.kind === "deduction";
  const [selection, select] = useState<string[]>(
    () => s.draft?.selection ?? (sort ? q.options.map((o) => o.id) : []),
  );
  const [answer, choose] = useState(s.draft?.answer ?? "");
  const [code, setCode] = useState(
    s.draft?.code ?? (q.kind === "tune" ? "350" : ""),
  );
  const complete =
    selection.length === q.count &&
    (!final ||
      (!!answer &&
        (!s.lead || selection.every((id) => s.opened.includes(id))))) &&
    (!q.size || q.size === code.length);
  const draft = JSON.stringify({
    selection,
    answer: answer || undefined,
    code: code || undefined,
  });
  const saved = useRef(draft);
  const submit = useRef(emit);
  useEffect(() => {
    submit.current = emit;
  });
  useEffect(() => {
    if (busy || streaming || saved.current === draft) return;
    const timer = setTimeout(() => {
      saved.current = draft;
      submit.current({ action: "DRAFT", stage: s.stage, ...JSON.parse(draft) });
    }, 650);
    return () => clearTimeout(timer);
  }, [draft, busy, streaming, s.stage]);
  const change = (id: string) =>
    select((a) =>
      a.includes(id)
        ? a.filter((i) => i !== id)
        : a.length < q.count
          ? [...a, id]
          : a,
    );
  const [drag, setDrag] = useState(-1);
  function move(i: number, j: number) {
    if (i < 0 || j < 0 || j >= selection.length) return;
    const next = selection.slice();
    next.splice(j, 0, ...next.splice(i, 1));
    select(next);
    setDrag(-1);
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (complete) {
          saved.current = draft;
          emit({
            code: code || undefined,
            action: "SUBMIT_PUZZLE",
            stage: s.stage,
            selection,
            answer: answer || undefined,
          });
        }
      }}
    >
      <fieldset
        aria-labelledby="objective"
        disabled={streaming}
        className={layout + " " + q.kind}
      >
        {final && (
          <>
            <legend>Choose a target</legend>
            <div className="options">
              {q.options.map((o) => (
                <label key={o.id}>
                  <input
                    type="radio"
                    name="target"
                    checked={answer === o.id}
                    onChange={() => choose(o.id)}
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </>
        )}
        {sort ? (
          <ol>
            {selection.map((id, i) => {
              const label = q.options.find((o) => o.id === id)!.label;
              return (
                <motion.li
                  layout="position"
                  transition={timing.spring}
                  className={drag === i ? "dragged" : ""}
                  onDragEndCapture={() => setDrag(-1)}
                  key={id}
                  draggable
                  onDragStartCapture={() => setDrag(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => move(drag, i)}
                >
                  <b>0{i + 1}</b>
                  <span>
                    {label}
                    {s.opened.includes(id) && (
                      <small>{g.files.find((f) => f.id === id)?.summary}</small>
                    )}
                  </span>
                  {[-1, 1].map((d) => (
                    <button
                      type="button"
                      key={d}
                      className="icon"
                      disabled={i + d < 0 || i + d >= selection.length}
                      aria-label={"Move " + label + (d === 1 ? " down" : " up")}
                      onClick={() => move(i, i + d)}
                    >
                      {d === 1 ? <ArrowDown /> : <ArrowUp />}
                    </button>
                  ))}
                </motion.li>
              );
            })}
          </ol>
        ) : !final && q.kind !== "classify" ? (
          <Instrument
            q={q}
            code={code}
            setCode={setCode}
            ids={selection}
            select={select}
            s={s}
          />
        ) : (
          <>
            <h4>
              {final
                ? "Supporting files"
                : q.count === 1
                  ? "Select one file"
                  : "Select files"}{" "}
              · {selection.length} / {q.count}
            </h4>
            <div className="options checks">
              {g.files.map((f) => (
                <label key={f.id}>
                  <input
                    type="checkbox"
                    checked={selection.includes(f.id)}
                    onChange={() => change(f.id)}
                    disabled={
                      selection.length >= q.count && !selection.includes(f.id)
                    }
                  />
                  <span>
                    {f.title}
                    {(!final || s.lead) && (
                      <small>
                        {s.opened.includes(f.id)
                          ? f.summary
                          : "Inspect in Evidence"}
                      </small>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
      </fieldset>
      <div className="verify">
        <span>
          {final && s.lead && selection.some((id) => !s.opened.includes(id))
            ? "Inspect attached files first"
            : q.kind === "decision"
              ? "No score penalty"
              : s.wrong
                ? s.wrong + " incorrect · −" + 75 * s.wrong
                : "Incorrect attempt −75"}
        </span>
        <button className="primary" disabled={busy || streaming || !complete}>
          {final
            ? "Transmit"
            : q.kind === "graph"
              ? "Confirm link"
              : q.kind === "decision"
                ? "Commit decision"
                : q.kind === "tune"
                  ? "Lock carrier"
                  : "Verify clues"}
          {final ? <RadioTower /> : <ChevronRight />}
        </button>
      </div>
    </form>
  );
}
function Piece({
  name,
  props,
}: {
  name: keyof typeof parts;
  props: Record<string, unknown>;
}) {
  const { s, g, busy, streaming, emit } = useRelay();
  const render = useRenderNode();
  switch (name) {
    case "ConsoleStack":
      return (
        <Stack
          blocks={props.blocks as ElementNode[]}
          variant={
            typeof props.variant === "string" ? props.variant : undefined
          }
        />
      );
    case "EvidenceList":
      return (
        <>
          <h3>
            <FolderOpen />
            Evidence files
          </h3>
          {render(props.cards)}
          <p className="meter">
            {s.opened.length} of {g.files.length} inspected
          </p>
          <div className="sr-only" role="status">
            {s.opened.length} inspected, {s.pinned.length} pinned
          </div>
          <progress
            aria-label="Inspected evidence"
            value={s.opened.length}
            max={g.files.length}
          />
        </>
      );
    case "EvidenceCard":
      return <Card id={String(props.file)} link={render(props.link)} />;
    case "SourceLink":
      return (
        <a
          className="source"
          rel="noopener noreferrer"
          target="_blank"
          href={"/api/missions/" + s.id + "/source?file=" + props.file}
        >
          Open original source <ExternalLink />
        </a>
      );
    case "MissionPrompt":
      return (
        <>
          <h3>
            Stage 0{s.stage + 1} / 0{s.total}{" "}
            <span>
              {g.puzzle.kind === "deduction" ? "Transmit" : g.puzzle.kind}
            </span>
          </h3>
          <h2 tabIndex={-1} id="objective">
            <DecryptionReveal>{g.puzzle.prompt}</DecryptionReveal>
          </h2>
        </>
      );
    case "MissionDebrief":
    case "StatusMessage":
      return (
        <div
          key={s.wrong}
          role="status"
          className={
            /^(Reconstruction|Evidence link|Carrier locked)/.test(s.feedback)
              ? "good"
              : "warning"
          }
        >
          {s.feedback}
          {name === "MissionDebrief" &&
            s.links.map((ids) => (
              <p key={ids.join()} className="good">
                Linked ·{" "}
                {ids
                  .map((id) => g.files.find((f) => f.id === id)?.title)
                  .join(" ↔ ")}
              </p>
            ))}
        </div>
      );
    case "HintControl":
      return (
        <div className="hint">
          {s.hint ? (
            <>
              <h4>Hint revealed</h4>
              <p>{s.hint}</p>
            </>
          ) : (
            <button
              disabled={busy || streaming}
              onClick={() => emit({ action: "REQUEST_HINT" })}
            >
              <Lightbulb />
              Reveal hint · −100
            </button>
          )}
        </div>
      );
    default:
      return <Puzzle layout={String(props.layout)} />;
  }
}
const library = createLibrary({
  root: "ConsoleStack",
  actions: [relayAction],
  components: Object.entries(parts).map(([name, p]) =>
    defineComponent({
      name,
      description: p.description,
      props: p.props,
      component: ({ props }) => (
        <Piece name={name as keyof typeof parts} props={props} />
      ),
    }),
  ),
});
export function Console(props: Props) {
  const { raw, streaming, send, fallback } = props;
  const [tab, setTab] = useState<Tab>("Challenge");
  const [errors, setErrors] = useState(0);
  const [showSource, setShowSource] = useState(false);
  const [copied, setCopied] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const lineCount = raw
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0).length;
  const variantMatch = raw.match(
    /ConsoleStack\(\[[^\]]+\],\s*"(split|evidence-right|briefing-top|stacked)"\)/,
  );
  const activeVariant = variantMatch?.[1] ?? "split";
  useEffect(() => {
    if (!streaming)
      area.current
        ?.querySelector<HTMLElement>("#objective")
        ?.focus({ preventScroll: true });
  }, [streaming]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing =
        target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (
        (e.altKey && e.key.toLowerCase() === "o") ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "u")
      ) {
        if (typing && e.altKey) return;
        e.preventDefault();
        setShowSource((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  async function copySource() {
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  }
  return (
    <Context.Provider value={{ ...props, tab, setTab }}>
      <div
        ref={area}
        className={streaming ? "workspace building" : "workspace"}
      >
        <div className="openui-bar">
          <span className="openui-meta">
            <Code2 />
            <strong>OpenUI Lang</strong>
            <span className="chip">
              {streaming
                ? "Streaming"
                : fallback || props.session.fallback
                  ? "Fallback layout"
                  : errors
                    ? errors + " parse issue"
                    : props.session.mode === "live"
                      ? "Generated"
                      : "Authored"}
            </span>
            {props.session.trace && (
              <span className="trace">
                Monid · {props.session.cached ? "cached" : "retrieved"} ·{" "}
                {props.session.trace}
              </span>
            )}
            <span className="chip">{activeVariant}</span>
            <span className="openui-count">{lineCount} lines</span>
          </span>
          <button
            type="button"
            className="openui-toggle"
            aria-expanded={showSource}
            aria-controls="openui-source-panel"
            onClick={() => setShowSource((v) => !v)}
          >
            <Code2 />
            {showSource ? "Hide source" : "Show source"}
            <kbd>Alt+O</kbd>
          </button>
        </div>
        {showSource && (
          <section
            id="openui-source-panel"
            className="openui-source"
            aria-label="Live OpenUI Lang source"
          >
            <div className="row">
              <small>
                {props.session.mode === "live" &&
                !(fallback || props.session.fallback)
                  ? "Generated live by the model in OpenUI Lang"
                  : fallback || props.session.fallback
                    ? "Validated fallback OpenUI Lang layout"
                    : "Authored OpenUI Lang rendered through the same live Renderer"}
                {props.session.trace ? " · " + props.session.trace : ""}
              </small>
              <button type="button" onClick={copySource}>
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre>
              <code>{raw}</code>
            </pre>
          </section>
        )}
        <button
          className="tabletNotes"
          aria-expanded={tab === "Notes"}
          onClick={() => setTab(tab === "Notes" ? "Challenge" : "Notes")}
        >
          <NotebookPen />
          {tab === "Notes" ? "Close field notes" : "Field notes & hint"}
        </button>
        <nav className="tabs" aria-label="Workspace">
          {(["Evidence", "Challenge", "Notes"] as Tab[]).map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </nav>
        <Renderer
          library={library}
          response={raw}
          isStreaming={streaming}
          onError={(e) => setErrors(e.length)}
          onAction={(event) => {
            if (event.type !== "Relay" || streaming || props.busy) return;
            const parsed = intent.safeParse(JSON.parse(event.params.command));
            if (
              parsed.success &&
              parsed.data.action !== "ABANDON" &&
              parsed.data.action !== "START"
            )
              send(parsed.data);
          }}
        />
      </div>
    </Context.Provider>
  );
}
