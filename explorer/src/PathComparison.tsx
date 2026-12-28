import { useState, type ReactNode } from "react";
import { GitFork, Undo2 } from "lucide-react";
import type { Trace, Options } from "./engine";
import { word } from "./utils";
import { Attention } from "./AttentionView";
import { RunDetails } from "./Inspector";

export type PathPair = {
  paths: [Trace, Trace];
  prompt: string;
  model: string;
  split: number;
  options: Options;
  recorded: [boolean, boolean];
};

type Props = {
  pair: PathPair;
  time: number;
  playing: boolean;
  pause: () => void;
  jump: (t: number) => void;
  children: ReactNode;
};
export function PathComparison({
  pair,
  time,
  playing,
  pause,
  jump,
  children,
}: Props) {
  const { paths, prompt, model, split, recorded } = pair;
  const [pin, lock] = useState(paths[0].input.length + split - 2);
  const [hover, highlight] = useState<number | null>(null);
  const [selection, select] = useState({ side: 1, j: 0, step: 0 });
  const choice = selection.step === time && !playing ? selection.j : 0;
  const labels = ["Original", "New path"];
  const active = paths[selection.side];
  const when = (trace: Trace) => Math.min(time, trace.steps.length) - 1;
  const splitWords = paths.map((t) =>
    word(t.steps[split - 1].choices[0].token),
  );
  const linked = {
    position: !playing && hover !== null ? hover : pin,
    pick: (n: number) => {
      pause();
      highlight(null);
      lock(n);
    },
    hover: highlight,
  };
  return (
    <>
      <div className="pathHeader">
        <span>
          <GitFork size={18} />
          Step {split} <b>“{splitWords[0]}”</b> to <b>“{splitWords[1]}”</b>
        </span>
        <button
          className="undo"
          onClick={() => {
            lock(paths[0].input.length + split - 2);
            highlight(null);
            jump(split);
          }}
        >
          <Undo2 size={16} />
          Back to split
        </button>
      </div>
      <div className="pathMaps">
        {paths.map((trace, side) => {
          const i = when(trace);
          const step = trace.steps[i];
          const prefix =
            i < split - 1
              ? (step?.text ?? "")
              : (trace.steps[split - 2]?.text ?? "");
          const change =
            i >= split - 1
              ? trace.steps[split - 1].text.slice(prefix.length)
              : "";
          return (
            <div className="pathLane" key={side}>
              <div className="excerpt">
                <div>
                  <b>{labels[side]}</b>
                  <span>
                    {model} · {recorded[side] ? "Replay" : "On device"}
                  </span>
                </div>
                <p>
                  {prompt}
                  {pair.options.mode === "chat" && <br />}
                  {prefix}
                  <mark>{change}</mark>
                  <strong>
                    {step?.text.slice(prefix.length + change.length)}
                  </strong>
                </p>
              </div>
              {step ? (
                <Attention
                  trace={trace}
                  i={i}
                  name={time > trace.steps.length ? "Path ended" : "Attention"}
                  active={side === selection.side}
                  inspect={(_, j) => {
                    pause();
                    select({ side, j, step: time });
                  }}
                  choice={side === selection.side ? choice : 0}
                  linked={linked}
                />
              ) : (
                <p className="card emptyPanel">
                  Press play to see the first prediction.
                </p>
              )}
            </div>
          );
        })}
      </div>
      {children}
      <div className="pathNote">
        <b>
          {time < split
            ? "The two paths start with the same text."
            : time === split
              ? "The choice changes here. Step forward to see how it changes attention."
              : "Select a word to track its position on both paths."}
        </b>
        <span>
          Attention shows how the final layer shares its focus across the text.
          It cannot tell us exactly why a word won.
        </span>
      </div>
      {choice !== 0 && (
        <p className="insight">
          Inspecting “{word(active.steps[when(active)].choices[choice].token)}”
          on the {labels[selection.side].toLowerCase()} path. Open Under the
          hood for details. The recorded choices stay fixed.
        </p>
      )}
      <RunDetails
        trace={active}
        i={when(active)}
        selected={choice}
        options={pair.options}
        name={labels[selection.side] + " · " + model}
      />
    </>
  );
}
