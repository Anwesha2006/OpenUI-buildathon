"use client";
import { useRef, useState, type ReactNode, type PointerEvent } from "react";
import { ZoomIn, ZoomOut, LocateFixed, Group } from "lucide-react";
import type { View, PublicPuzzle } from "@/lib/contracts";
import { EvidenceConnection } from "./cinema";
const arrows: Record<string, number[]> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export function Viewport({
  children,
  name,
  tools,
}: {
  children: ReactNode;
  name: string;
  tools?: ReactNode;
}) {
  const [scale, zoom] = useState(1),
    [pan, setPan] = useState([0, 0]);
  const drag = useRef<number[] | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  function move(x: number, y: number, z = scale) {
    const el = frame.current!;
    const w = (el.clientWidth * (z - 1)) / 2,
      h = (el.clientHeight * (z - 1)) / 2;
    setPan([clamp(x, -w, w), clamp(y, -h, h)]);
  }
  function resize(z: number) {
    zoom(z);
    move(pan[0], pan[1], z);
  }
  return (
    <div className="viewport">
      <div className="plot-tools">
        {tools}
        <button
          type="button"
          aria-label="Zoom out"
          disabled={scale <= 1}
          onClick={() => resize(scale - 0.25)}
        >
          <ZoomOut />
        </button>
        <button type="button" aria-label="Reset view" onClick={() => resize(1)}>
          <LocateFixed />
          {Math.round(scale * 100)}%
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={scale >= 2.5}
          onClick={() => resize(scale + 0.25)}
        >
          <ZoomIn />
        </button>
      </div>
      <div
        className="plot-window"
        tabIndex={0}
        ref={frame}
        role="group"
        aria-label={name + ". Zoom in and drag or use arrow keys to pan."}
        data-zoom={scale > 1}
        onKeyDown={(e) => {
          const d = arrows[e.key];
          if (d && e.target === e.currentTarget && scale > 1) {
            e.preventDefault();
            move(pan[0] - d[0] * 45, pan[1] - d[1] * 45);
          }
        }}
        onPointerDown={(e) => {
          if (scale === 1 || (e.target as HTMLElement).closest("button"))
            return;
          drag.current = [e.clientX - pan[0], e.clientY - pan[1]];
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.classList.add("moving");
        }}
        onLostPointerCapture={(e) => {
          if (e.target === e.currentTarget) {
            drag.current = null;
            e.currentTarget.classList.remove("moving");
          }
        }}
        onPointerMove={(e) => {
          if (drag.current)
            move(e.clientX - drag.current[0], e.clientY - drag.current[1]);
        }}
        onFocus={(e) => {
          if (
            e.target !== e.currentTarget &&
            e.target.matches(":focus-visible")
          )
            resize(1);
        }}
      >
        <div
          className="plot-layer"
          style={{
            transform:
              "translate(" +
              pan[0] +
              "px," +
              pan[1] +
              "px) scale(" +
              scale +
              ")",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
type Positions = Record<string, number[]>;
export function InvestigationGraph({
  q,
  s,
  ids,
  select,
}: {
  q: PublicPuzzle;
  s: View;
  ids: string[];
  select: (ids: string[]) => void;
}) {
  const [layout, setLayout] = useState<Positions>({});
  const [grouped, group] = useState(false);
  const active = useRef<{
    id: string;
    x: number;
    y: number;
    origin: number[];
    moved: boolean;
  } | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const pos = (id: string) => {
    const i = q.options.findIndex((o) => o.id === id),
      angle = (2 * Math.PI * i) / q.options.length;
    if (layout[id]) return layout[id];
    if (grouped) {
      const read = s.opened.includes(id);
      const group = q.options.filter((o) => s.opened.includes(o.id) === read);
      const index = group.findIndex((o) => o.id === id);
      return [read ? 25 : 75, 12 + ((index + 0.5) * 84) / group.length];
    }
    return [50 + 34 * Math.sin(angle), 50 - 35 * Math.cos(angle)];
  };
  const points = (list: string[]) =>
    list.map((id) => pos(id).join(",")).join(" ");
  const label = (id: string) => q.options.find((o) => o.id === id)?.label;
  const rejected =
    ids.length === 2 && s.rejected?.every((id) => ids.includes(id));
  function arrange() {
    setLayout({});
    group(!grouped);
  }
  function place(id: string, x: number, y: number) {
    setLayout((prev) => ({
      ...prev,
      [id]: [clamp(x, 16, 84), clamp(y, 11, 89)],
    }));
  }
  function drag(e: PointerEvent<HTMLButtonElement>) {
    const a = active.current;
    if (!a || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y;
    if (Math.hypot(dx, dy) < 5 && !a.moved) return;
    a.moved = true;
    const bounds = area.current!.getBoundingClientRect();
    place(
      a.id,
      a.origin[0] + (dx * 100) / bounds.width,
      a.origin[1] + (dy * 100) / bounds.height,
    );
  }
  return (
    <div className="graph-tool">
      <p>
        Inspect two files in Evidence, then link their nodes. Drag or use arrow
        keys to arrange.
      </p>
      <Viewport
        name="Evidence graph"
        tools={
          <button type="button" aria-pressed={grouped} onClick={arrange}>
            <Group />
            {grouped ? "Reset" : "Group"}
          </button>
        }
      >
        <div className={"network" + (rejected ? " disputed" : "")} ref={area}>
          {grouped && (
            <div className="group-names">
              <span>Inspected</span>
              <span>Unread</span>
            </div>
          )}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {s.links.map((pair) => (
              <EvidenceConnection
                key={pair.join()}
                verified
                points={points(pair)}
              />
            ))}
            {ids.length === 2 && (
              <EvidenceConnection key={ids.join()} points={points(ids)} />
            )}
          </svg>
          {q.options.map((o) => {
            const [x, y] = pos(o.id),
              index = ids.indexOf(o.id),
              locked = !s.opened.includes(o.id);
            return (
              <button
                type="button"
                key={o.id}
                style={{ left: x + "%", top: y + "%" }}
                aria-pressed={index >= 0}
                disabled={locked}
                aria-disabled={index < 0 && ids.length >= 2}
                onPointerDown={(e) => {
                  active.current = {
                    id: o.id,
                    x: e.clientX,
                    y: e.clientY,
                    origin: pos(o.id),
                    moved: false,
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={drag}
                onKeyDown={(e) => {
                  const d = arrows[e.key];
                  if (d) {
                    e.preventDefault();
                    place(o.id, x + 4 * d[0], y + 4 * d[1]);
                  }
                }}
                onClick={(e) => {
                  if (e.detail && active.current?.moved) return;
                  if (index >= 0) select(ids.filter((id) => id !== o.id));
                  else if (ids.length < 2) select([...ids, o.id]);
                }}
              >
                {index >= 0 && index + 1 + " · "}
                {o.label}
              </button>
            );
          })}
        </div>
      </Viewport>
      <div className="row">
        <small role="status">
          {rejected
            ? "Contradiction · "
            : ids.length === 2
              ? "Proposed link · "
              : ""}
          {ids.map(label).join(" ↔ ") || "Select two records"}
        </small>
        <button type="button" disabled={!ids.length} onClick={() => select([])}>
          Clear
        </button>
      </div>
      {s.links.map((pair) => (
        <p key={pair.join()} className="good">
          Verified · {pair.map(label).join(" ↔ ")}
        </p>
      ))}
    </div>
  );
}
