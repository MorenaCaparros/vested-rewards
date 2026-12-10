/** The gate itself: two doors that slide apart when the rule holds. */
export function Gate({ open }: { open: boolean }) {
  return (
    <svg className={open ? "doors open" : "doors"} viewBox="0 0 120 80" aria-hidden="true">
      <path className="arch" d="M8 78V34C8 16 32 4 60 4s52 12 52 30v44" />
      <circle className="light" cx="60" cy="48" r="22" />
      <g className="door left">
        <path d="M14 76V36c0-14 20-24 46-26v66Z" />
        <circle cx="52" cy="48" r="3" />
      </g>
      <g className="door right">
        <path d="M106 76V36c0-14-20-24-46-26v66Z" />
        <circle cx="68" cy="48" r="3" />
      </g>
    </svg>
  );
}
