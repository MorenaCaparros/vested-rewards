const COLORS = ["#ffb020", "#ff5d8f", "#7c5cff", "#22c3a6", "#3b82f6"];

/** Coins and confetti for a claim that went through. */
export function Celebration({ amount }: { amount: string }) {
  return (
    <div className="celebration" role="status">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 40 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 37) % 100}%`,
              background: COLORS[i % COLORS.length],
              animationDelay: `${(i % 10) * 0.12}s`,
              animationDuration: `${1.8 + (i % 5) * 0.25}s`,
            }}
          />
        ))}
      </div>
      <strong>+{amount}</strong>
      <span>¡Cobrado! Ya está en tu wallet.</span>
    </div>
  );
}
