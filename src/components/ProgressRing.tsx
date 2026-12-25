export function ProgressRing({ percent }: { percent: number }) {
  return <div className="progress-ring">
    <svg viewBox="0 0 88 88" aria-hidden="true">
      <circle cx="44" cy="44" r="39" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="8" />
      <circle cx="44" cy="44" r="39" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="8"
        pathLength="100" strokeDasharray={percent + ' 100'} transform="rotate(-90 44 44)" />
    </svg>
    <b>{percent}<small>%</small></b>
  </div>
}
