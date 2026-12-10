/** A campaign's road: one stop per milestone, with the attested ones lit. */
export function Milestones({ done, required }: { done: number; required: number }) {
  // A very long road would not fit; the gate's text already says the count.
  if (required < 1 || required > 12) return null;
  const reached = Math.min(done, required);
  return (
    <ol className="road" aria-label={`${reached} de ${required} hitos`}>
      {Array.from({ length: required }, (_, i) => (
        <li key={i} className={i < reached ? "done" : i === reached ? "next" : ""}>
          <span>{i < reached ? "✓" : i === required - 1 ? "🏁" : i + 1}</span>
          Hito {i + 1}
        </li>
      ))}
    </ol>
  );
}
