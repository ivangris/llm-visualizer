import { useState } from "react";
import {
  ScanSearch,
  ChevronDown,
  Lightbulb,
  Check,
  GitFork,
  Info,
} from "lucide-react";
import type { Step, Trace, Options } from "./engine.ts";
import { pct, label, word, pathChance } from "./utils.ts";
type Props = {
  model: string;
  trace: Trace;
  i: number;
  selected: number;
  inspect: (i: number, j: number) => void;
  prompt: string;
  options: Options;
  fork: () => void;
  busy: boolean;
};
function lesson(s: Step) {
  const pick = s.choices[0],
    top = s.choices[1];
  if (s.guided)
    return "You fixed this part of the path. The percentage shows the chance of drawing this token if you had let the model choose.";
  if (pick.rank !== 1)
    return (
      "The model favored “" +
      word(top.token) +
      "”, but sampling picked “" +
      word(pick.token) +
      "”. Less likely choices give the story variety."
    );
  if (pick.chance > 0.8)
    return (
      "“" +
      word(pick.token) +
      "” was a strong favorite. A high probability tells you what fits the text, even when the text is factually wrong."
    );
  if (pick.chance - top.chance < 0.065)
    return "It was a close call. A new run could easily take another branch and change the rest of the sentence.";
  return (
    "“" +
    word(pick.token) +
    "” was the most likely next token. It now becomes part of the context for the next prediction."
  );
}
export function Inspector({
  model,
  trace,
  i,
  selected,
  inspect,
  prompt,
  options,
  fork,
  busy,
}: Props) {
  const [all, more] = useState(false);
  const [details, show] = useState(false);
  const s = trace.steps[i];
  const c = s?.choices[selected];
  const visible = s?.choices
    .slice(0, all ? undefined : 5)
    .sort((a, b) => a.rank - b.rank);
  const other = 1 - visible?.reduce((p, x) => p + x.chance, 0);
  const prob = pathChance(trace.steps.slice(0, i + 1));
  return (
    <aside className="card inspector">
      <div className="panelTitle">
        <ScanSearch size={19} />
        Token inspector
        <span className="push" />
        <span className="stepTag">Step {i + 1}</span>
      </div>
      {model && <p className="sourceName">{model}</p>}
      {s && c ? (
        <>
          <div className="inspected">
            <strong title={label(c.token)}>{word(c.token)}</strong>
            <span className={selected ? "alt" : "success"}>
              {selected ? (
                "Alternative"
              ) : (
                <>
                  <Check size={14} />
                  {s.guided ? "Guided" : "Selected"}
                </>
              )}
            </span>
          </div>
          <div className="groupTitle">
            Next-token probability{" "}
            <button
              className="icon"
              title="How probabilities are calculated"
              aria-label="Explain probability"
              onClick={() => show(!details)}
            >
              <Info size={14} />
            </button>
          </div>
          <div className="bars">
            {visible.map((t) => {
              const j = s.choices.indexOf(t);
              return (
                <button
                  key={t.id}
                  className={
                    "bar" +
                    (j === 0 ? " winner" : "") +
                    (j === selected ? " viewing" : "")
                  }
                  onClick={() => inspect(i, j)}
                  title={"Rank " + t.rank + " · Token " + label(t.token)}
                >
                  <b>{word(t.token)}</b>
                  <span>
                    <span style={{ width: 100 * t.chance + "%" }} />
                  </span>
                  <small>{pct(t.chance)}</small>
                </button>
              );
            })}
            {other > 1e-7 && (
              <div className="bar other">
                <b>Others</b>
                <span>
                  <span style={{ width: 100 * other + "%" }} />
                </span>
                <small>{pct(other)}</small>
              </div>
            )}
          </div>
          <button className="more" onClick={() => more(!all)}>
            {all ? "Show fewer" : "More alternatives"}{" "}
            <ChevronDown size={14} className={all ? "flip" : ""} />
          </button>
          {selected === 0 ? (
            <div className="insight">
              <Lightbulb size={18} />
              <p>{lesson(s)}</p>
            </div>
          ) : (
            <div className="insight">
              <GitFork size={18} />
              <div>
                <p>What if the model chose this instead?</p>
                <p className="hypo">
                  {prompt}
                  {options.mode === "chat" && <br />}
                  {trace.steps[i - 1]?.text}
                  <b>{c.token}</b>
                </p>
                <button
                  disabled={busy || c.chance === 0 || c.id === 2}
                  className="more"
                  onClick={fork}
                >
                  Continue from here
                </button>
              </div>
            </div>
          )}
          <button
            className="detailToggle"
            onClick={() => show(!details)}
            aria-expanded={details}
          >
            Under the hood{" "}
            <ChevronDown size={16} className={details ? "flip" : ""} />
          </button>
          {details && (
            <div className="metrics">
              <p>
                The model scores {s.vocab.toLocaleString("en-US")} possible
                tokens. Temperature changes how strongly it favors the leaders.
                Filters leave {s.eligible.toLocaleString("en-US")} in the draw.
              </p>
              <dl>
                {[
                  ["Token ID", c.id],
                  ["Rank", "#" + c.rank],
                  ["Model score (logit)", c.score.toFixed(3)],
                  ["Before sampling settings", pct(c.raw)],
                  ["After settings", pct(c.chance)],
                  ["Uncertainty (entropy)", s.entropy.toFixed(2) + " bits"],
                  [
                    "Selected path so far",
                    prob < 0.001
                      ? (prob * 100).toExponential(2) + "%"
                      : pct(prob),
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <p>
                More bits mean more uncertainty. Path probability multiplies the
                selected chances. A manually picked branch shows the odds it
                would have had by chance.
              </p>
              <b>Context before this step</b>
              <div className="pieces">
                {[
                  ...trace.input,
                  ...trace.steps.slice(0, i).map((v) => v.choices[0].token),
                ].map((t, k) => (
                  <code key={k}>{label(t)}</code>
                ))}
              </div>
              <p>
                Each block is one token. A dot marks a space. In answer mode,
                extra tokens mark the roles in the conversation.
              </p>
              <b>Email guard · {options.guard ? "Passed" : "Off"}</b>
              <p>
                This local rule checks the prompt for email-like text. It cannot
                detect every privacy or safety issue.
              </p>
            </div>
          )}
        </>
      ) : (
        <div className="emptyPanel">
          Press play to see how the first token is chosen. Select any branch to
          inspect its odds.
        </div>
      )}
    </aside>
  );
}
