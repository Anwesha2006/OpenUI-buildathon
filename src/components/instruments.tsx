"use client";
import { InvestigationGraph } from "./plot";
import { EvidenceConnection } from "./cinema";
import { type PublicPuzzle, type View } from "@/lib/contracts";
export function Instrument({
  q,
  code,
  setCode,
  ids,
  select,
  s,
}: {
  q: PublicPuzzle;
  code: string;
  setCode: (v: string) => void;
  ids: string[];
  select: (v: string[]) => void;
  s: View;
}) {
  if (q.kind === "tune") {
    const hz = Number(code || 350);
    const sampled = Number(s.draft?.code || 350) === hz;
    const strength = (s.reception ?? 8) / 100;
    const carrier = (hz - 300) / 399;
    const path = Array.from(
      { length: 361 },
      (_, i) =>
        (i ? "L" : "M") +
        i +
        " " +
        (
          55 +
          (13 + 26 * strength) * Math.sin((hz * i) / 2350) * Math.cos(i / 100) +
          (1 - strength) * 14 * Math.sin(i * hz * 0.034) * Math.cos(i * 13.3)
        ).toFixed(2),
    ).join(" ");
    return (
      <div className="scope">
        <p>{q.legend}</p>
        <div className="row reception">
          <span>RX / {sampled ? s.reception + "%" : "Sampling…"}</span>
          <meter
            min="0"
            max="100"
            aria-label="Last measured signal strength"
            value={s.reception ?? 0}
          />
        </div>
        <svg
          className="wave"
          viewBox="0 0 360 110"
          preserveAspectRatio="none"
          aria-hidden
        >
          <g fill="currentColor" opacity=".42">
            {Array.from({ length: 90 }, (_, i) => {
              const delta = i / 89 - carrier;
              const height =
                3 +
                (1 - strength) * 12 * Math.abs(Math.sin(i * hz)) +
                (22 + 35 * strength) * Math.exp(-delta * delta * 350);
              return (
                <rect
                  key={i}
                  x={i * 4}
                  y={110 - height}
                  width="2.6"
                  height={height}
                />
              );
            })}
          </g>
          <line
            x1={carrier * 360}
            x2={carrier * 360}
            y1="0"
            y2="110"
            stroke="var(--primary)"
            strokeDasharray="2 4"
          />
          <path d={path} fill="none" stroke="currentColor" />
        </svg>
        <div className="row">
          <button
            type="button"
            aria-label="Decrease frequency"
            disabled={hz <= 300}
            onClick={() => setCode(String(hz - 1))}
          >
            −
          </button>
          <output>{hz} kHz</output>
          <button
            type="button"
            aria-label="Increase frequency"
            disabled={hz >= 699}
            onClick={() => setCode(String(hz + 1))}
          >
            +
          </button>
        </div>
        <div className="row scale">
          <span>300</span>
          <span>400</span>
          <span>500</span>
          <span>600</span>
          <span>699</span>
        </div>
        <input
          type="range"
          min={300}
          max={699}
          aria-label="Carrier frequency"
          value={hz}
          onChange={(e) => setCode(e.target.value)}
        />
      </div>
    );
  }
  if (q.size)
    return (
      <div className="decoder">
        <p>{q.legend}</p>
        <label>
          Access key · {q.size} characters
          <input
            autoComplete="off"
            spellCheck={false}
            value={code}
            maxLength={q.size}
            onChange={(e) =>
              setCode(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""))
            }
          />
        </label>
      </div>
    );
  if (q.kind === "graph")
    return <InvestigationGraph q={q} s={s} ids={ids} select={select} />;
  const route = q.kind === "route";
  const label = (id: string) => q.options.find((o) => o.id === id)?.label;
  const pos = (i: number) => [
    50 + 36 * Math.sin((2 * Math.PI * i) / q.options.length),
    50 - 38 * Math.cos((2 * Math.PI * i) / q.options.length),
  ];
  const points = (ids: string[]) =>
    ids
      .map((id) => pos(q.options.findIndex((o) => o.id === id)).join(","))
      .join(" ");
  if (q.kind === "decision")
    return (
      <div className="choices">
        {q.options.map((o) => (
          <button
            type="button"
            key={o.id}
            aria-pressed={ids.includes(o.id)}
            onClick={() => select([o.id])}
          >
            {o.label}
          </button>
        ))}
        <small>Your choice is saved when you commit.</small>
      </div>
    );
  return (
    <div>
      {route && (
        <p className="channels">
          {q.edges
            ?.map((edge) =>
              edge
                .split("-")
                .map((i) => q.options[Number(i)].label)
                .join(" → "),
            )
            .join("   /   ")}
        </p>
      )}

      <div className="network">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {q.edges?.map((edge) => (
            <polyline
              key={edge}
              points={points(edge.split("-").map((i) => "n" + i))}
              stroke="var(--line)"
              strokeWidth={1}
              fill="none"
            />
          ))}
          <EvidenceConnection key={ids.join()} points={points(ids)} />
        </svg>
        {q.options.map((o, i) => {
          const [x, y] = pos(i),
            index = ids.indexOf(o.id);
          const allowed =
            !route ||
            !ids.length ||
            q.edges?.includes(ids.at(-1)!.slice(1) + "-" + i);

          return (
            <button
              type="button"
              style={{ left: x + "%", top: y + "%" }}
              key={o.id}
              disabled={index < 0 && (!allowed || ids.length >= q.count)}
              aria-pressed={index >= 0}
              onClick={() =>
                select(
                  index < 0
                    ? [...ids, o.id]
                    : route
                      ? ids.slice(0, index)
                      : ids.filter((id) => id !== o.id),
                )
              }
            >
              {index >= 0 ? index + 1 + " · " : ""}
              {o.label}
            </button>
          );
        })}
      </div>
      <div className="row">
        <small>
          {ids.length}/{q.count} ·{" "}
          {ids.length ? ids.map(label).join(" → ") : "Select a starting point"}
        </small>
        <button type="button" disabled={!ids.length} onClick={() => select([])}>
          Clear
        </button>
      </div>
    </div>
  );
}
