import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Play,
  Pause,
  ChevronDown,
} from "lucide-react";
const speeds = [0.25, 0.5, 1, 1.5, 2, 3];
type Props = {
  time: number;
  max: number;
  limit: number;
  playing: boolean;
  speed: number;
  scrub: (t: number) => void;
  toggle: () => void;
  pace: (n: number) => void;
};
export function Playback({
  time,
  max,
  limit,
  playing,
  speed,
  scrub,
  toggle,
  pace,
}: Props) {
  return (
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
  );
}
