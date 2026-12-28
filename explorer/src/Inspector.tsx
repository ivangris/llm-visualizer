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
  options: Options;
  i: number;
  selected: number;
  inspect: (i: number, j: number) => void;
  prompt: string;

  fork: () => void;
  busy: boolean;
  blocked: boolean;
  recorded: boolean;
};
function Draw({ s }: { s: Step }) {
  const pick = s.choices[0],
    top = s.choices.find((t) => t.rank === 1)!;
  const name = (token: string) =>
    ({
      ".": "period",
      ",": "comma",
      "!": "exclamation mark",
      "?": "question mark",
    })[token.trim()] ?? "“" + word(token) + "”";
  if (s.guided || s.eligible === 1)
    return (
      <div className="insight">
        <Lightbulb size={18} />
        <p>
          {s.guided
            ? "You chose this path. The percentages show the odds without your choice."
            : "Only one choice remained, so this token was guaranteed."}
        </p>
      </div>
    );
  const end = s.start + pick.chance;
  const at = (x: number) => (100 * x).toFixed(1);
  return (
    <div className="insight odds">
      <p>
        <b>Why this token?</b> A random draw picks a spot from 0 to 100. More
        likely tokens get more space.
      </p>
      <div className="lottery">
        {pick.rank !== 1 && (
          <span
            className="favorite"
            style={{ width: 100 * top.chance + "%" }}
          />
        )}
        <span
          className="picked"
          style={{ left: 100 * s.start + "%", width: 100 * pick.chance + "%" }}
        />
        <i style={{ left: 100 * s.draw + "%" }} />
      </div>
      <div className="scale">
        <span>0</span>
        <b>Draw: {at(s.draw)}</b>
        <span>100</span>
      </div>
      <p>
        {pick.rank !== 1 && (
          <>
            The {name(top.token)} was the favorite ({pct(top.chance)}).{" "}
          </>
        )}
        {pick.chance < 0.002
          ? "The draw landed in a tiny slice for " +
            name(pick.token) +
            " (" +
            pct(pick.chance) +
            ")."
          : "The draw landed in the " +
            name(pick.token) +
            " slice, from " +
            at(s.start) +
            " to " +
            at(end) +
            "."}
      </p>
      {pick.rank !== 1 && (
        <details>
          <summary>Always pick the favorite?</summary>
          <p>
            Set Top-k to 1 in settings, then generate. Replaying keeps the
            original draw.
          </p>
        </details>
      )}
    </div>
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
  blocked,
  recorded,
}: Props) {
  const [all, more] = useState(false);
  const s = trace.steps[i];
  const c = s?.choices[selected];
  const visible = s?.choices
    .slice(0, all ? undefined : 5)
    .sort((a, b) => a.rank - b.rank);
  const other = 1 - visible?.reduce((p, x) => p + x.chance, 0);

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
              aria-controls="run-details"
              onClick={() => {
                const panel =
                  document.querySelector<HTMLDetailsElement>("#run-details");
                if (panel) {
                  panel.open = true;
                  panel.scrollIntoView({ block: "nearest" });
                  panel
                    .querySelector("summary")
                    ?.focus({ preventScroll: true });
                }
              }}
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
            <Draw s={s} />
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
                  disabled={busy || blocked}
                  className="primary continue"
                  onClick={fork}
                >
                  {recorded ? "Play this branch" : "Continue from here"}
                </button>
              </div>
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

type DetailsProps = Pick<Props, "trace" | "i" | "selected" | "options"> & {
  name: string;
};
export function RunDetails({
  trace,
  i,
  selected,
  options,
  name,
}: DetailsProps) {
  const s = trace.steps[i];
  const c = s?.choices[selected];
  if (!c) return null;
  const prob = pathChance(trace.steps.slice(0, i)) * c.chance;
  const context = [
    ...trace.input,
    ...trace.steps.slice(0, i).map((v) => v.choices[0].token),
  ];
  return (
    <details id="run-details" className="card runDetails">
      <summary className="detailToggle">
        <ScanSearch size={17} /> Under the hood
        <span className="push" />
        <span className="detailName">
          {name} · Step {i + 1} · “{word(c.token)}”
        </span>
        <ChevronDown size={16} />
      </summary>
      <div className="metrics">
        <div>
          <b>How the options compare</b>
          <p>
            The model scored {s.vocab.toLocaleString("en-US")} tokens.
            Temperature changes how much the favorites stand out. Filters left{" "}
            {s.eligible.toLocaleString("en-US")} options in the draw.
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
                selected
                  ? "Path with this alternative"
                  : "Selected path so far",
                prob < 0.001 ? (prob * 100).toExponential(2) + "%" : pct(prob),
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
            chances of the chosen tokens. A guided path shows the odds without
            your intervention.
          </p>
        </div>
        <div>
          <b>Context before this step</b>
          <div className="pieces">
            {context.map((t, k) => (
              <code key={k}>{label(t)}</code>
            ))}
          </div>
          <p>
            Each block is one token. A dot marks a space. In answer mode, extra
            tokens mark the roles in the conversation.
          </p>
          <b>Email guard · {options.guard ? "Passed" : "Off"}</b>
          <p>
            This local rule checks the prompt for email-like text. It cannot
            detect every privacy or safety issue.
          </p>
        </div>
      </div>
    </details>
  );
}
