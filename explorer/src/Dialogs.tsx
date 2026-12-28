import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  SlidersHorizontal,
  BookOpen,
  Layers,
  ShieldCheck,
  Cpu,
  GitFork,
  WholeWord,
  Download,
} from "lucide-react";
import { models, type Options, defaults } from "./engine.ts";
import { label } from "./utils.ts";
export function Dialog({
  title,
  icon,
  close,
  children,
}: {
  title: string;
  icon: ReactNode;
  close: () => void;
  children: ReactNode;
}) {
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = el.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={el}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === el.current) close();
      }}
    >
      <div className="modal">
        <header>
          {icon}
          {title}
          <span className="push" />
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Settings({
  value,
  storyOnly,
  save,
  close,
}: {
  value: Options;
  storyOnly: boolean;
  save: (v: Options) => void;
  close: () => void;
}) {
  const [form, set] = useState(value);
  const ranges = [
    [
      "temperature",
      "Temperature",
      0.1,
      1.6,
      0.05,
      "Lower values favor likely tokens. Higher values spread the odds.",
    ],
    [
      "k",
      "Top-k",
      0,
      50,
      1,
      "Limit the draw to a fixed number of leading choices. Set 1 to always choose the favorite.",
    ],
    [
      "p",
      "Top-p",
      0.1,
      1,
      0.05,
      "Keep the leading choices up to this share of the remaining probability.",
    ],
    [
      "depth",
      "Token limit",
      4,
      64,
      1,
      "Stop after this many new tokens or when the model ends its answer.",
    ],
  ] as const;
  return (
    <Dialog
      title="Generation settings"
      icon={<SlidersHorizontal />}
      close={close}
    >
      <div className="segment">
        {(["continue", "chat"] as const).map((x) => (
          <button
            key={x}
            disabled={storyOnly && x === "chat"}
            aria-pressed={form.mode === x}
            onClick={() => set({ ...form, mode: x })}
          >
            {x === "continue" ? "Continue text" : "Answer a question"}
          </button>
        ))}
      </div>
      {storyOnly && (
        <p>TinyStories continues text. Select SmolLM2 for questions.</p>
      )}
      {ranges.map(([key, name, min, max, step, help]) => (
        <label className="range" key={key}>
          <b>
            {name}
            <em>
              {key === "p"
                ? Math.round(form[key] * 100) + "%"
                : form[key] || "Off"}
            </em>
          </b>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={form[key]}
            onChange={(e) => set({ ...form, [key]: Number(e.target.value) })}
          />
          <span>{help}</span>
        </label>
      ))}
      <label className="guard">
        <input
          type="checkbox"
          checked={form.guard}
          onChange={(e) => set({ ...form, guard: e.target.checked })}
        />
        <ShieldCheck size={17} />
        Pause on email addresses
      </label>
      <p>
        These settings apply when you generate a new run. The email check is a
        simple example of an app guardrail.
      </p>
      <footer>
        <button onClick={() => set(defaults)}>Use defaults</button>
        <button className="primary" onClick={() => save(form)}>
          Apply settings
        </button>
      </footer>
    </Dialog>
  );
}
export function Learn({
  close,
  tokens,
}: {
  close: () => void;
  tokens: string[];
}) {
  const [page, set] = useState(0);
  const lessons = [
    [
      WholeWord,
      "Split the prompt",
      "A language model reads small pieces of text called tokens. A token might be a word, part of one, or punctuation. In these input tokens, dots mark spaces.",
    ],
    [
      Layers,
      "Use the context",
      "Open Attention to see which earlier pieces of text received more attention. Pick a word to see its share, then step forward. Attention changes as the sentence grows. It is one part of the prediction.",
    ],
    [
      GitFork,
      "Choose a branch",
      "Picture a raffle. More likely tokens get more tickets, but any ticket can win. The white marker shows the actual draw. Try the comma example, select the period, then play its branch. Undo branch brings you back.",
    ],
    [
      Cpu,
      "Repeat and compare",
      "Compare runs two models on the same prompt. Try TinyStories for stories or SmolLM2 for questions. After the first split, the models see different text. A likely next token can still be part of a false answer.",
    ],
    [
      ShieldCheck,
      "See a guardrail",
      "Apps can check a prompt before it reaches a model. Try an invented email like sam@example.org with the email guard on. It pauses generation. This rule runs here, independently of the model. Hidden reasoning and provider safety checks are outside this view.",
    ],
  ] as const;
  const [Icon, title, copy] = lessons[page];
  return (
    <Dialog title="How it works" icon={<BookOpen />} close={close}>
      <div className="lesson">
        <Icon />
        <small>Step {page + 1} of 5</small>
        <h2>{title}</h2>
        <p>{copy}</p>
        {page === 0 && (
          <div className="pieces">
            {tokens.map((t, i) => (
              <code key={i}>{label(t)}</code>
            ))}
          </div>
        )}
        {page === 3 &&
          models.map((m) => (
            <a
              key={m.repo}
              target="_blank"
              rel="noreferrer"
              href={"https://huggingface.co/" + m.repo}
            >
              {m.name} model files
            </a>
          ))}
      </div>
      <footer>
        <button disabled={!page} onClick={() => set(page - 1)}>
          Back
        </button>
        <button
          className="primary"
          onClick={() => (page === 4 ? close() : set(page + 1))}
        >
          {page === 4 ? "Explore the tree" : "Next"}
        </button>
      </footer>
    </Dialog>
  );
}
export function Confirm({
  ids,
  go,
  close,
}: {
  ids: number[];
  go: () => void;
  close: () => void;
}) {
  return (
    <Dialog title="Run in this browser" icon={<Download />} close={close}>
      <p>
        On first use this downloads model files from Hugging Face, plus about 14
        MB for the runtime. Your browser can cache them for next time.
      </p>
      {ids.map((i) => (
        <div key={i} className="file">
          <Cpu />
          {models[i].name}
          <span className="push" />
          {models[i].size} MB
        </div>
      ))}
      <p>
        Text stays on your device. No account or API key is needed. Small models
        can repeat themselves or make mistakes.
      </p>
      <footer>
        <button onClick={close}>Cancel</button>
        <button className="primary" onClick={go}>
          Run locally
        </button>
      </footer>
    </Dialog>
  );
}
