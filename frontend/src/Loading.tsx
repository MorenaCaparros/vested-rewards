import { Icon } from "./Icon";

/** Waiting for the chain: our hourglass, turning over. */
export function Loading({ text }: { text: string }) {
  return (
    <div className="loading" role="status">
      <span className="hourglass">
        <Icon name="hourglass" size={28} />
      </span>
      <span>{text}</span>
    </div>
  );
}
