import { tones, type Tone } from "../domain/model";

export function Swatches({
  tone,
  change,
}: {
  tone: Tone;
  change: (tone: Tone) => void;
}) {
  return (
    <div className="swatches">
      {(Object.keys(tones) as Tone[]).map((t) => (
        <button
          type="button"
          key={t}
          className={t}
          aria-pressed={t === tone}
          title={tones[t]}
          aria-label={tones[t]}
          onClick={() => change(t)}
        />
      ))}
    </div>
  );
}
