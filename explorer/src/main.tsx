import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Copy,
  Split,
  Box,
  RotateCcw,
  Play,
  Pause,
  SlidersHorizontal,
  Sparkles,
  Network,
  MessageSquareText,
  LoaderCircle,
  Lightbulb,
  TextCursorInput,
  X,
  ShieldAlert,
  Radio,
  Layers,
  Dices,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/space-grotesk";
import "./style.css";
import recordings from "./examples.json";
import {
  checkInput,
  models,
  type Example,
  type Trace,
  type Options,
} from "./engine.ts";
import { empty, type Layout } from "./utils.ts";
import { Tree } from "./Tree";
import { Inspector } from "./Inspector";
import { Learn, Settings, Confirm } from "./Dialogs";

const examples = recordings as Example[];
const initial = examples[0];
const speeds = [0.25, 0.5, 1, 1.5, 2, 3];
function App() {
  const [compare, dual] = useState(false);
  const [index, model] = useState(0);
  const [runs, setRuns] = useState(initial.pair);
  const [prompt, write] = useState(initial.prompt);
  const [options, configure] = useState(initial.options);
  const [actual, session] = useState({
    prompt: initial.prompt,
    options: initial.options,
    replay: true,
  });
  const [time, seek] = useState(4);
  const [focus, select] = useState({ index: 0, i: 3, j: 0 });
  const [playing, play] = useState(false);
  const [speed, pace] = useState(1);
  const [layout, arrange] = useState<Layout>("Horizontal");
  const [auto, follow] = useState(true);
  const [dialog, open] = useState("");
  const [busy, loading] = useState(false);
  const [status, report] = useState("");
  const [error, warn] = useState("");
  const [copied, copy] = useState(false);
  const [forced, force] = useState<number[]>([]);
  const [compact, small] = useState(innerWidth < 900);
  const jobs = useRef<Worker[]>([]);
  const accepted = useRef(new Set<number>());
  const ids = compare ? [index, 1 - index] : [index];
  const max = Math.max(...ids.map((k) => runs[k].steps.length));
  const changed =
    prompt !== actual.prompt ||
    JSON.stringify(options) !== JSON.stringify(actual.options);
  const trace = runs[focus.index];
  const selected = trace.steps[focus.i];
  const divergence = compare
    ? runs[0].steps.findIndex(
        (s, i) =>
          i < time &&
          runs[1].steps[i] &&
          s.choices[0].id !== runs[1].steps[i].choices[0].id,
      )
    : -1;
  function clearWorkers() {
    jobs.current.forEach((w) => w.terminate());
    jobs.current = [];
  }
  useEffect(() => {
    function resize() {
      small(innerWidth < 900);
    }
    window.addEventListener("resize", resize);
    return () => {
      clearWorkers();
      window.removeEventListener("resize", resize);
    };
  }, []);
  function stop() {
    clearWorkers();
    play(false);
    loading(false);
    report("");
  }
  function cursor(t: number, k = index, data = runs) {
    seek(t);
    select({ index: k, i: Math.min(t, data[k].steps.length) - 1, j: 0 });
  }
  function scrub(t: number) {
    play(false);
    cursor(Math.max(0, Math.min(t, max)));
  }
  function toggle() {
    if (playing) {
      play(false);
      return;
    }
    if (time >= max && !busy) cursor(0);
    play(true);
  }
  useEffect(() => {
    if (!playing) return;
    if (time >= max) {
      if (!busy) play(false);
      return;
    }
    const timer = setTimeout(() => cursor(time + 1), 1100 / speed);
    return () => clearTimeout(timer);
  }, [playing, time, speed, max === time, busy]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        dialog ||
        /INPUT|BUTTON|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === " " && max) {
        e.preventDefault();
        toggle();
      }
      if (e.key === "ArrowRight") scrub(time + 1);
      if (e.key === "ArrowLeft") scrub(time - 1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function replay(ex: Example, k = index) {
    stop();
    warn("");
    force([]);
    write(ex.prompt);
    configure(ex.options);
    session({ prompt: ex.prompt, options: ex.options, replay: true });
    setRuns(ex.pair);
    model(k);
    cursor(4, k, ex.pair);
  }
  function switchView(next: boolean) {
    if (next === compare) return;
    play(false);
    dual(next);
    if (next && !runs[1 - index].steps.length && !actual.replay) {
      dual(false);
      requestRun([], true);
    } else cursor(Math.min(time, next ? max : runs[index].steps.length));
  }
  const [pendingCompare, pending] = useState(false);
  const [pendingModel, want] = useState(0);
  function requestRun(prefix: number[] = [], both = compare, target = index) {
    const msg = checkInput(prompt, options.guard);
    warn(msg);
    play(false);
    if (msg) return;
    force(prefix);
    pending(both);
    want(target);
    const required = both ? [0, 1] : [target];
    if (required.every((k) => accepted.current.has(k)))
      run(prefix, both, target);
    else open("download");
  }
  function run(prefix: number[], both: boolean, target: number) {
    stop();
    warn("");
    open("");
    loading(true);
    dual(both);
    model(target);
    const order = both ? [target, 1 - target] : [target];
    const data = [empty(), empty()];
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    let started = false;
    const prior = { runs, actual, time, focus, compare, index };
    const publish = () =>
      setRuns(data.map((x) => ({ ...x, steps: x.steps.slice() })));
    function begin(k: number) {
      accepted.current.add(k);
      report("Loading " + models[k].name + "…");
      const w = new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      });
      jobs.current.push(w);
      const failed = (message: string) => {
        if (!jobs.current.includes(w)) return;
        stop();
        if (!started) {
          dual(prior.compare);
          model(prior.index);
        } else if (both && !data[1 - target].steps.length) {
          dual(false);
          model(target);
          cursor(1, target, data);
        }
        warn(
          message.includes("path changed") ||
            message.startsWith("The model chose")
            ? message
            : "The model could not run in this browser. Check your connection and available memory, or choose an example to replay.",
        );
        console.error("Local model:", message);
      };
      w.onerror = (e) => failed(e.message || "Worker unavailable");
      w.onmessage = ({ data: evt }) => {
        if (!jobs.current.includes(w)) return;
        if (evt.error) return failed(evt.error);
        if (evt.value != null)
          report(
            "Loading " + models[k].name + " · " + Math.round(evt.value) + "%",
          );
        if (evt.input) {
          data[k].input = evt.input;
          report("Generating with " + models[k].name + "…");
        }
        if (evt.step) {
          data[k].steps.push(evt.step);
          if (
            k === target &&
            !started &&
            data[k].steps.length >= Math.max(1, prefix.length)
          ) {
            started = true;
            session({ prompt, options, replay: false });
            cursor(Math.max(1, prefix.length), target, data);
            play(!both);
          }
          if (started) publish();
        }
        if (evt.done) {
          data[k].stop = evt.stop;
          w.terminate();
          if (!data[k].steps.length)
            return failed(
              "The model chose to stop before writing a token. Try a different prompt or switch to question mode.",
            );
          if (order[0] === k && both) begin(order[1]);
          else {
            clearWorkers();
            publish();
            loading(false);
            report("");
            if (both) {
              cursor(1, target, data);
              play(true);
            }
          }
        }
      };
      w.postMessage({ prompt, index: k, options, seed, forced: prefix });
    }
    cancel.current = () => {
      stop();
      if (!started || (both && !data[1 - target].steps.length)) {
        setRuns(prior.runs);
        session(prior.actual);
        seek(prior.time);
        select(prior.focus);
        dual(prior.compare);
        model(prior.index);
      }
    };
    begin(target);
  }
  const cancel = useRef(() => {});
  function inspect(k: number, i: number, j: number) {
    play(false);
    select({ index: k, i, j });
    if (compact)
      document
        .querySelector(".inspector")
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function fork() {
    const path = trace.steps.slice(0, focus.i).map((s) => s.choices[0].id);
    requestRun([...path, selected.choices[focus.j].id], false, focus.index);
  }
  function show(which: string) {
    play(false);
    open(which);
  }
  const back = () => open("");
  const text = (k: number) =>
    runs[k].steps[Math.min(time, runs[k].steps.length) - 1]?.text || "";
  const limit = busy ? Math.max(max, options.depth) : max;
  const factCheck = actual.replay && actual.options.mode === "chat";
  return (
    <>
      <header className="top">
        <div className="wrap">
          <div className="brand">
            <img src="./mark.svg" alt="" />
            Token Atlas
          </div>
          <nav>
            {[false, true].map((b) => (
              <button
                key={String(b)}
                aria-pressed={compare === b}
                disabled={busy}
                onClick={() => switchView(b)}
              >
                {b ? <Split /> : <Network />}
                {b ? "Compare" : "Explore"}
              </button>
            ))}
          </nav>
          <div className="linksTop">
            <button onClick={() => show("guide")}>
              <BookOpen />
              How it works
            </button>
            <span className="vline" />
            <a
              href="https://github.com/ivangris/llm-visualizer/tree/codex/token-explorer/explorer"
              aria-label="GitHub source"
              target="_blank"
              rel="noreferrer"
            >
              <svg
                viewBox="0 0 24 24"
                width="21"
                height="21"
                fill="currentColor"
              >
                <path d="M12 .6a11.7 11.7 0 0 0-3.7 22.8c.6.1.8-.25.8-.56v-2.2c-3.25.69-3.93-1.38-3.93-1.38-.53-1.36-1.3-1.72-1.3-1.72-1.07-.73.08-.72.08-.72 1.18.09 1.8 1.22 1.8 1.22 1.04 1.78 2.75 1.27 3.42.97.1-.74.4-1.27.75-1.56-2.6-.3-5.34-1.3-5.34-5.78 0-1.28.46-2.33 1.21-3.15-.12-.3-.52-1.5.12-3.11 0 0 .99-.32 3.22 1.2 1.88-.52 3.88-.52 5.86 0 2.22-1.52 3.2-1.2 3.2-1.2.65 1.6.25 2.81.13 3.11.75.82 1.2 1.87 1.2 3.15 0 4.49-2.74 5.48-5.36 5.77.43.37.8 1.08.8 2.18v3.22c0 .31.21.67.81.56A11.7 11.7 0 0 0 12 .6Z" />
              </svg>
            </a>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <h1>{compare ? "Compare models" : "Next-token explorer"}</h1>
            <p>
              {compare
                ? "Watch two models continue the same prompt, one token at a time."
                : "See how a language model builds a response, one token at a time."}
            </p>
          </div>
          <label className="dropdown examples">
            <Dices />
            Try an example
            <ChevronDown size={15} />
            <select
              disabled={busy}
              aria-label="Try an example"
              value=""
              onChange={(e) => replay(examples[Number(e.target.value)])}
            >
              <option value="" disabled>
                Recorded examples
              </option>
              {examples.map((ex, i) => (
                <option key={i} value={i}>
                  {ex.options.mode === "chat"
                    ? "Fact check: " + ex.prompt
                    : ex.prompt + "…"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <form
          className="prompt card"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) requestRun();
          }}
        >
          <label className="entry">
            <TextCursorInput />
            <input
              aria-label="Prompt"
              value={prompt}
              maxLength={400}
              disabled={busy}
              onChange={(e) => {
                write(e.target.value);
                warn("");
              }}
              placeholder={
                options.mode === "chat" ? "Ask a question" : "Start a sentence"
              }
            />
          </label>
          <div className="actions">
            <label className="dropdown model">
              <Box />
              {compare ? "Both models" : models[index].name}
              <ChevronDown size={15} />
              <select
                disabled={busy || compare}
                aria-label="Model"
                value={index}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (!runs[next].steps.length) {
                    requestRun([], false, next);
                    return;
                  }
                  play(false);
                  model(next);
                  cursor(Math.min(time, runs[next].steps.length), next);
                }}
              >
                {models.map((m, k) => (
                  <option key={k} value={k}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={busy}
              aria-label="Generation settings"
              title="Generation settings"
              className="adjust"
              onClick={() => show("settings")}
            >
              <SlidersHorizontal />
            </button>
            {busy ? (
              <button
                type="button"
                className="primary"
                onClick={() => cancel.current()}
              >
                <X />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                className="primary"
                disabled={!prompt.trim()}
              >
                <Sparkles />
                Generate
              </button>
            )}
          </div>
        </form>
        {error ? (
          <div className="notice error" role="alert">
            <ShieldAlert />
            {error}
            <button
              className="icon"
              onClick={() => warn("")}
              aria-label="Dismiss"
            >
              <X />
            </button>
          </div>
        ) : busy ? (
          <div className="notice" role="status">
            <LoaderCircle className="spin" />
            {status}
          </div>
        ) : changed ? (
          <div className="notice">
            <Radio />
            Press Generate to apply your changes. The previous run is still
            shown.
          </div>
        ) : null}
        {factCheck && (
          <div className="notice">
            <Lightbulb />
            Fact check: LLM means large language model. Both models invent a
            different definition in this replay. Watch the probabilities as they
            get it wrong.
          </div>
        )}
        <div className={"workspace" + (compare ? " compare" : "")}>
          <div className="mainCol">
            <div className="trees">
              {ids.map((k) => (
                <Tree
                  key={k}
                  steps={runs[k].steps.slice(0, time)}
                  prompt={actual.prompt}
                  title={compare ? models[k].name : "Token tree"}
                  replay={actual.replay}
                  layout={layout}
                  setLayout={arrange}
                  inspect={(i, j) => inspect(k, i, j)}
                  focus={Math.min(time, runs[k].steps.length) - 1}
                  inspected={focus.index === k ? focus.i : -1}
                  selected={focus.j}
                  compact={compare}
                  focusOn={auto}
                  onFocus={() => follow(!auto)}
                  branches={compare ? 3 : 5}
                />
              ))}
            </div>
            <div className="transport card">
              <div className="player">
                <button
                  className="icon"
                  aria-label="Reset to start"
                  title="Reset to start"
                  onClick={() => scrub(0)}
                >
                  <RotateCcw />
                </button>
                <button
                  className="icon"
                  aria-label="Previous token"
                  disabled={!time}
                  onClick={() => scrub(time - 1)}
                >
                  <ChevronLeft />
                </button>
                <button
                  className="play"
                  aria-label={playing ? "Pause" : "Play"}
                  onClick={toggle}
                >
                  {playing ? (
                    <Pause fill="currentColor" />
                  ) : (
                    <Play fill="currentColor" />
                  )}
                </button>
                <button
                  className="icon"
                  aria-label="Next token"
                  disabled={time >= max}
                  onClick={() => scrub(time + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
              <label className="timeline">
                <input
                  type="range"
                  aria-label="Playback step"
                  value={time}
                  min="0"
                  max={max}
                  style={{
                    background:
                      "linear-gradient(90deg,var(--violet) " +
                      (time / (max || 1)) * 100 +
                      "%,#353441 0)",
                  }}
                  onChange={(e) => scrub(+e.target.value)}
                />
              </label>
              <div className="count">
                Step <b>{time}</b> / {limit}
              </div>
              <label className="dropdown speed">
                {speed}x<ChevronDown size={14} />
                <select
                  aria-label="Playback speed"
                  value={speed}
                  onChange={(e) => pace(+e.target.value)}
                >
                  {speeds.map((x) => (
                    <option key={x} value={x}>
                      {x}x
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="card response">
              <header>
                <MessageSquareText />
                Generated text
                <span className="push" />
                {divergence >= 0 && (
                  <span className="diff">Split at step {divergence + 1}</span>
                )}
                <button
                  title="Copy text"
                  aria-label="Copy text"
                  className="icon"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        ids
                          .map(
                            (k) =>
                              (compare ? models[k].name + "\n" : "") +
                              actual.prompt +
                              (actual.options.mode === "chat" ? "\n" : "") +
                              text(k),
                          )
                          .join("\n\n"),
                      );
                      copy(true);
                      setTimeout(() => copy(false), 1400);
                    } catch {
                      warn(
                        "Clipboard unavailable. Select the generated text to copy it.",
                      );
                    }
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                </button>
              </header>
              {ids.map((k) => (
                <div className="answer" key={k}>
                  {compare && <small>{models[k].name}</small>}
                  <span>{actual.prompt}</span>
                  {actual.options.mode === "chat" && <br />}
                  <b>{text(k)}</b>
                  <i className={playing ? "blink" : ""} />
                </div>
              ))}
              {!busy && time === max && (
                <p className="end">
                  {ids
                    .map(
                      (k) =>
                        (compare ? models[k].name + ": " : "") +
                        (runs[k].stop || "Stopped") +
                        " · " +
                        runs[k].steps.length +
                        " steps",
                    )
                    .join(" / ")}
                </p>
              )}
            </div>
          </div>
          <Inspector
            key={actual.prompt + focus.index}
            model={compare ? models[focus.index].name : ""}
            trace={trace}
            i={focus.i}
            selected={focus.j}
            inspect={(i, j) => inspect(focus.index, i, j)}
            busy={busy || changed}
            options={actual.options}
            prompt={actual.prompt}
            fork={fork}
          />
        </div>
        <div className="caption">
          <span>
            <i />
            Selected path
          </span>
          <span>
            <i />
            Alternative
          </span>
          <span className="push" />
          <Layers size={15} />{" "}
          {actual.replay ? "Recorded model output" : "Browser inference"} · T ={" "}
          {actual.options.temperature}
        </div>
      </main>
      {dialog === "guide" && (
        <Learn
          close={back}
          tokens={trace.input.length ? trace.input : initial.pair[0].input}
        />
      )}
      {dialog === "settings" && (
        <Settings
          value={options}
          save={(v) => {
            configure(v);
            back();
            warn("");
          }}
          close={back}
        />
      )}
      {dialog === "download" && (
        <Confirm
          ids={pendingCompare ? [0, 1] : [pendingModel]}
          close={back}
          go={() => run(forced, pendingCompare, pendingModel)}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
