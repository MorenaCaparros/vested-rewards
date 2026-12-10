/** How much has been released, as a ring: claimed inside the released arc. */
export function Ring({ released, claimed, label }: { released: number; claimed: number; label: string }) {
  const radius = 52;
  const length = 2 * Math.PI * radius;
  const arc = (percent: number) => `${(length * Math.min(100, Math.max(0, percent))) / 100} ${length}`;
  return (
    <svg className="ring" viewBox="0 0 128 128" role="img" aria-label={`${released}% liberado`}>
      <circle className="track" cx="64" cy="64" r={radius} />
      <circle className="released" cx="64" cy="64" r={radius} strokeDasharray={arc(released)} />
      <circle className="claimed" cx="64" cy="64" r={radius} strokeDasharray={arc(claimed)} />
      <text x="64" y="62" className="big">{released}%</text>
      <text x="64" y="82">{label}</text>
    </svg>
  );
}
