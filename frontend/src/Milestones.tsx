import { Icon } from "./Icon";

/** A campaign's road: one stop per milestone, with the attested ones lit. */
export function Milestones({ done, required, names }: { done: number; required: number; names?: string[] }) {
  // A very long road would not fit; the gate's text already says the count.
  if (required < 1 || required > 12) return null;
  const reached = Math.min(done, required);
  return (
    <ol className="road" aria-label={`${reached} de ${required} hitos`}>
      {Array.from({ length: required }, (_, i) => (
        <li key={i} className={i < reached ? "done" : i === reached ? "next" : ""}>
          <span>
            {i < reached ? <Icon name="check" plain /> : i === required - 1 ? <Icon name="flag" plain /> : i + 1}
          </span>
          <em>{names?.[i] ?? `Hito ${i + 1}`}</em>
        </li>
      ))}
    </ol>
  );
}
