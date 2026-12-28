import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type WheelEvent,
} from "react";
import {
  Check,
  Plus,
  Minus,
  LocateFixed,
  Maximize,
  Minimize,
  Focus,
  GitFork,
  ChevronDown,
  Network,
  Route,
  Dot,
  Scan,
  type LucideIcon,
} from "lucide-react";
import type { Step } from "./engine.ts";
import { pct, word, type Layout } from "./utils.ts";

type Point = { x: number; y: number };
type View = Point & { z: number };
type Props = {
  steps: Step[];
  prompt: string;
  title: string;
  replay: boolean;
  layout: Layout;
  setLayout: (l: Layout) => void;
  inspect: (i: number, choice: number) => void;
  focus: number;
  inspected: number;
  selected: number;
  compact: boolean;
  focusOn: boolean;
  onFocus: () => void;
  branches: number;
};
const modes: Layout[] = ["Horizontal", "Vertical", "Radial"];
const icons: LucideIcon[] = [Route, GitFork, Network];
const side = [0, -1, 1, -2, 2];
const interval = 191;
function location(i: number, j: number, layout: Layout): Point {
  if (i === 0) return { x: 0, y: 0 };
  if (layout === "Horizontal") return { x: interval * i, y: side[j] * 70 };
  if (layout === "Vertical") return { x: side[j] * 168, y: i * 107 };
  const r = 280 + 181 * (i - 1);
  const a = -0.6 + Math.log(r / 280) * 0.82;
  const theta = a + side[j] * Math.min(0.54, 165 / r);
  return { x: r * Math.cos(theta), y: r * Math.sin(theta) };
}
function curve(a: Point, b: Point, layout: Layout) {
  const x = (b.x + a.x) / 2,
    y = (b.y + a.y) / 2;
  if (layout === "Vertical")
    return (
      "M" +
      a.x +
      " " +
      a.y +
      " C" +
      a.x +
      " " +
      y +
      " " +
      b.x +
      " " +
      y +
      " " +
      b.x +
      " " +
      b.y
    );
  if (layout === "Radial")
    return (
      "M" +
      a.x +
      " " +
      a.y +
      " Q" +
      (x + 0.08 * (b.y - a.y)) +
      " " +
      (y - 0.08 * (b.x - a.x)) +
      " " +
      b.x +
      " " +
      b.y
    );
  const left = a.x + 68,
    right = b.x - 68;
  return (
    "M" +
    left +
    " " +
    a.y +
    " C" +
    (x + 10) +
    " " +
    a.y +
    " " +
    (x - 10) +
    " " +
    b.y +
    " " +
    right +
    " " +
    b.y
  );
}
export function Tree({
  steps,
  prompt,
  title,
  replay,
  layout,
  setLayout,
  inspect,
  focus,
  inspected,
  selected,
  compact,
  focusOn,
  onFocus,
  branches,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, resize] = useState({ w: 0, h: 0 });
  const [view, move] = useState<View>({ x: 0, y: 0, z: 1 });
  const [full, expand] = useState(false);
  const [dragging, drag] = useState(false);
  const start = useRef<(View & { px: number; py: number; pid: number }) | null>(
    null,
  );
  const last = useRef({ w: 0, h: 0, layout, focusOn, focus });
  const [zoom, userZoom] = useState(1);
  const { w, h } = size;
  const count = steps.length;
  useEffect(() => {
    const ro = new ResizeObserver(([e]) =>
      resize({ w: e.contentRect.width, h: e.contentRect.height }),
    );
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!full) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [full]);
  function follow(step: number, factor: number) {
    const active = location(step, 0, layout);
    const z =
      Math.min(
        1.13,
        Math.max(
          w < 520 ? 0.84 : 0.77,
          (w - 48) / ((compact ? 2 : 4) * interval + 148),
        ),
        (h - 14) / (branches === 5 ? 338 : 201),
      ) * factor;
    if (layout === "Horizontal") {
      const centered = (w - Math.min(4, step) * interval * z) / 2;
      const inset = Math.max(87 * z, centered);
      const x =
        step <= 4 && active.x * z + inset + 76 * z < w
          ? inset
          : w - 99 * z - active.x * z;
      return { x: step === 0 ? Math.min(w / 2, 115 * z) : x, y: h / 2, z };
    }
    if (layout === "Vertical")
      return { x: w / 2, y: Math.min(54 * z, h - 60 * z - active.y * z), z };
    return { x: w / 2 - active.x * z, y: h / 2 - active.y * z, z };
  }
  useEffect(() => {
    if (!w || !h) return;
    const prev = last.current;
    last.current = { w, h, layout, focusOn, focus };
    if (
      focusOn ||
      !prev.w ||
      prev.layout !== layout ||
      !count ||
      prev.w !== w ||
      prev.h !== h
    )
      move(follow(focus + 1, zoom));
  }, [w, h, layout, focusOn, count, focus, branches]);
  const preview = inspected >= 0 && selected > 0;
  const faded = (i: number, j: number) =>
    preview
      ? i > inspected ||
        (i === inspected && selected !== j) ||
        (i < inspected && j !== 0)
      : !!steps[i].guided && j !== 0;
  const points = steps.flatMap((step, i) =>
    step.choices.slice(0, branches).map((_, slot) => {
      const j =
        preview &&
        inspected === i &&
        selected >= branches &&
        slot === branches - 1
          ? selected
          : slot;
      return { i, j, c: step.choices[j], ...location(i + 1, slot, layout) };
    }),
  );
  function fit() {
    const xs = [0, ...points.map((n) => n.x)],
      ys = [0, ...points.map((n) => n.y)];
    const x = Math.min(...xs),
      y = Math.min(...ys),
      X = Math.max(...xs),
      Y = Math.max(...ys);
    const z = Math.min(1.17, (w - 34) / (X - x + 148), (h - 24) / (Y - y + 65));
    move({ x: (w - (X + x) * z) / 2, y: (h - (Y + y) * z) / 2, z });
  }
  function scale(by: number, cx = w / 2, cy = h / 2) {
    const z = Math.max(0.12, Math.min(2.2, view.z * by));
    userZoom(z / follow(0, 1).z);
    move({
      z,
      x: cx - ((cx - view.x) * z) / view.z,
      y: cy - ((cy - view.y) * z) / view.z,
    });
  }
  function wheel(e: WheelEvent) {
    if (!e.ctrlKey && !e.metaKey) return;
    const box = e.currentTarget.getBoundingClientRect();
    scale(Math.exp(-e.deltaY / 400), e.clientX - box.x, e.clientY - box.y);
  }
  useEffect(() => {
    const el = ref.current!;
    function prevent(e: globalThis.WheelEvent) {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    }
    el.addEventListener("wheel", prevent, { passive: false });
    return () => el.removeEventListener("wheel", prevent);
  }, []);
  function pan(e: PointerEvent) {
    const s = start.current;
    if (!s || e.pointerId !== s.pid) return;
    move({ z: s.z, x: s.x + e.clientX - s.px, y: s.y + e.clientY - s.py });
  }
  const ModeIcon = icons[modes.indexOf(layout)];
  return (
    <section className={"tree card" + (full ? " full" : "")}>
      <div className="treeHead">
        <strong>{title}</strong>
        <span className={"tag " + (replay ? "" : "live")}>
          <Dot size={18} strokeWidth={5} />
          {replay ? "Replay" : "On device"}
        </span>
        <span className="push" />
        <label className="layout dropdown" title="Tree layout">
          <ModeIcon size={16} />
          <span>{layout}</span>
          <ChevronDown size={14} />
          <select
            aria-label="Tree layout"
            value={layout}
            onChange={(e) => setLayout(e.target.value as Layout)}
          >
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <span className="vline" />
        <button
          className="icon"
          aria-label={full ? "Exit expanded view" : "Expand tree"}
          title={full ? "Exit expanded view" : "Expand tree"}
          onClick={() => expand(!full)}
        >
          {full ? <Minimize /> : <Maximize />}
        </button>
      </div>
      <div
        className="viewport"
        ref={ref}
        onWheel={wheel}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button") || !e.isPrimary)
            return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = {
            ...view,
            px: e.clientX,
            py: e.clientY,
            pid: e.pointerId,
          };
          drag(true);
        }}
        onPointerMove={pan}
        onLostPointerCapture={() => {
          start.current = null;
          drag(false);
        }}
      >
        <div
          className={"space" + (dragging ? " dragging" : "")}
          style={{
            transform:
              "translate(" +
              view.x +
              "px," +
              view.y +
              "px) scale(" +
              view.z +
              ")",
          }}
        >
          <svg aria-hidden="true" width="1" height="1" className="links">
            {layout === "Radial" &&
              steps.map((_, i) => (
                <circle
                  key={i}
                  r={280 + 181 * i}
                  fill="none"
                  stroke="#766f99"
                  opacity=".42"
                  strokeDasharray="4 7"
                />
              ))}
            {points.map((n) => (
              <path
                key={n.i + "-" + n.j}
                className={
                  (n.j ? "alternative" : "taken") +
                  (faded(n.i, n.j) ? " faded" : "") +
                  (preview && inspected === n.i && selected === n.j
                    ? " proposed"
                    : "")
                }
                d={curve(location(n.i, 0, layout), n, layout)}
              />
            ))}
          </svg>
          <div className="rootNode" title={prompt}>
            <span>Prompt</span>
            <b>{prompt}</b>
          </div>
          {points.map(({ c, i, j, x, y }) => (
            <button
              key={i + "-" + c.id}
              style={{ left: x, top: y }}
              title={
                word(c.token) + " · " + pct(c.chance) + " · Rank " + c.rank
              }
              onClick={() => {
                inspect(i, j);
                expand(false);
              }}
              className={
                "node" +
                (faded(i, j) ? " faded" : "") +
                (!j ? " chosen" : "") +
                (inspected === i && selected === j ? " active" : "") +
                (layout === "Horizontal" ? " ports" : "")
              }
              aria-label={
                "Step " +
                (i + 1) +
                ", " +
                word(c.token) +
                ", " +
                pct(c.chance) +
                (j === 0 ? ", chosen" : "")
              }
            >
              <span className="nodeText">
                {!j && <Check size={15} strokeWidth={2.7} />}
                <b>{word(c.token)}</b>
                <small>{pct(c.chance)}</small>
              </span>
              <span className="track">
                <span style={{ width: 100 * c.chance + "%" }} />
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="treeFoot">
        <div className="zoom">
          <button
            className="icon"
            title="Zoom out"
            aria-label="Zoom out"
            onClick={() => scale(0.85)}
          >
            <Minus />
          </button>
          <button className="percent" title="Fit entire tree" onClick={fit}>
            {Math.round(view.z * 100)}%
          </button>
          <button
            className="icon"
            title="Zoom in"
            aria-label="Zoom in"
            onClick={() => scale(1.18)}
          >
            <Plus />
          </button>
          <span className="vline" />
          <button
            className="icon"
            title="Fit tree"
            aria-label="Fit tree"
            onClick={fit}
          >
            <Scan />
          </button>
          <button
            className="icon"
            title="Recenter on prompt"
            aria-label="Recenter on prompt"
            onClick={() => {
              userZoom(1);
              move({ ...follow(0, 1), x: w / 2, y: h / 2 });
            }}
          >
            <LocateFixed />
          </button>
        </div>
        <button
          className={"focus" + (focusOn ? " on" : "")}
          aria-pressed={focusOn}
          onClick={onFocus}
          title="Follow the current token"
        >
          <Focus size={15} />
          Auto-focus
        </button>
      </div>
    </section>
  );
}
