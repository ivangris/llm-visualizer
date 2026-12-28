import { useState, useRef, useEffect } from "react";
import { ChevronLeft, ChevronRight, Eye } from "lucide-react";
import type { Trace } from "./engine";
import { word, pct } from "./utils";

type Props = {
  linked?: {
    position: number;
    pick: (pos: number) => void;
    hover: (pos: number | null) => void;
  };
  trace: Trace;
  i: number;
  name: string;
  choice: number;
  active: boolean;
  inspect: (i: number, j: number) => void;
};

export function Attention({
  trace,
  i,
  name,
  choice,
  inspect,
  active,
  linked,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [capacity, resize] = useState(9);
  const tokenWidth = linked ? 54 : 60;
  useEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      resize(
        Math.max(
          4,
          Math.min(14, Math.floor((e.contentRect.width - 38) / tokenWidth)),
        ),
      ),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [tokenWidth]);
  const s = trace.steps[i];
  return (
    <div ref={ref} className="mapFrame">
      {s ? (
        <MapStep
          key={i + "-" + s.text + "-" + capacity + "-" + trace.input.join("")}
          {...{ trace, i, name, choice, inspect, active, capacity, linked }}
        />
      ) : (
        <section className="card attention emptyPanel">
          {name} · Press play to see attention for the first prediction.
        </section>
      )}
    </div>
  );
}
function MapStep({
  trace,
  i,
  name,
  choice,
  inspect,
  active,
  capacity,
  linked,
}: Props & { capacity: number }) {
  const step = trace.steps[i],
    weights = step.attention;
  const tokens = [
    ...trace.input,
    ...trace.steps.slice(0, i).map((s) => s.choices[0].token),
  ];
  const strongest = weights.indexOf(Math.max(...weights));
  const [locked, pin] = useState(strongest);
  const [hover, highlight] = useState<number | null>(null);
  const perPage = Math.ceil(
    tokens.length / Math.ceil(tokens.length / capacity),
  );
  const [page, turn] = useState(Math.floor(strongest / perPage));
  const pos = linked
    ? Math.min(linked.position, tokens.length - 1)
    : (hover ?? locked);
  const visiblePage = linked ? Math.floor(pos / perPage) : page;
  const start = visiblePage * perPage,
    shown = tokens.slice(start, start + perPage);
  const peak = weights[strongest];
  function go(p: number) {
    if (linked) {
      linked.pick(p * perPage);
      return;
    }
    const subset = weights.slice(p * perPage, (p + 1) * perPage);
    turn(p);
    pin(p * perPage + subset.indexOf(Math.max(...subset)));
    highlight(null);
    inspect(i, choice);
  }
  return (
    <section className={"card attention" + (active ? " reading" : "")}>
      <header>
        <Eye size={18} />
        {name}
        <span className="push" />
        Step {i + 1}
      </header>
      <div className="heatLabel">
        Earlier tokens
        <span className="push" />
        {tokens.length > capacity && (
          <>
            <button
              className="icon"
              aria-label="Earlier context"
              disabled={!visiblePage}
              onClick={() => go(visiblePage - 1)}
            >
              <ChevronLeft />
            </button>
            {start + 1}–{start + shown.length} of {tokens.length}
            <button
              className="icon"
              aria-label="Later context"
              disabled={start + shown.length >= tokens.length}
              onClick={() => go(visiblePage + 1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      <div className="ribbons">
        <div className="heatWords">
          {shown.map((t, k) => {
            const j = start + k;
            const strength = Math.sqrt(weights[j] / peak);
            return (
              <button
                key={j}
                title={word(t) + " · " + pct(weights[j])}
                aria-label={word(t) + ", " + pct(weights[j]) + " attention"}
                aria-pressed={pos === j}
                style={{
                  backgroundColor:
                    "rgba(127, 84, 249, " + (0.1 + 0.62 * strength) + ")",
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") {
                    if (linked) linked.hover(j);
                    else highlight(j);
                  }
                }}
                onPointerLeave={() => {
                  if (linked) linked.hover(null);
                  else highlight(null);
                }}
                onClick={() => {
                  if (linked) {
                    linked.pick(j);
                    return;
                  }
                  pin(j);
                  inspect(i, choice);
                }}
              >
                {word(t)}
              </button>
            );
          })}
        </div>
        <svg viewBox="0 0 600 110" preserveAspectRatio="none" aria-hidden>
          {shown.map((_, k) => {
            const x = (600 * (k + 0.5)) / shown.length,
              j = start + k,
              hot = j === pos;
            const strength = Math.sqrt(weights[j] / peak);
            return (
              <path
                key={j}
                d={"M" + x + " 0 C" + x + " 65 300 47 300 110"}
                stroke={hot ? "#72e9d2" : "#ac8bff"}
                className={linked && hot ? "linkedRibbon" : undefined}
                fill="none"
                strokeWidth={hot ? 3 : 1 + strength * 4}
                strokeOpacity={hot ? 1 : 0.16 + strength * 0.68}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
      </div>
      <div className="predictLabel">Next-token options</div>
      <div className="predictions">
        {[0, 1, Math.max(choice, 2)].map((j) => {
          const c = step.choices[j];
          return (
            <button
              key={c.id}
              onClick={() => inspect(i, j)}
              aria-pressed={choice === j}
              title={word(c.token)}
            >
              <b>{word(c.token)}</b>
              <small>{pct(c.chance)}</small>
            </button>
          );
        })}
      </div>
      {linked ? (
        <div className="linkedShare">
          <span>
            Attention to <b>“{word(tokens[pos])}”</b>
          </span>
          <strong>{pct(weights[pos])}</strong>
          <span className="weight">
            <span style={{ width: 100 * weights[pos] + "%" }} />
          </span>
        </div>
      ) : (
        <>
          <p className="observe">
            <b>“{word(tokens[pos])}”</b> received <b>{pct(weights[pos])}</b> of
            the attention at this step.
          </p>
          <p className="measure">
            Brighter words received more attention. This averages the final
            layer’s attention patterns. It doesn’t prove why a word was chosen.
          </p>
        </>
      )}
    </section>
  );
}
