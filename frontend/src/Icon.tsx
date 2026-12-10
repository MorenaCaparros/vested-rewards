// One family of icons: the logo's rounded stroke on a 24 px grid.

const PATHS = {
  target: "M12 21a9 9 0 1 1 9-9M12 17a5 5 0 1 1 5-5M12 12l8.5 8.5M12 12h.01",
  candle: "M9 21V11h6v10M6 21h12M12 8c-1.7 0-2.5-1.1-2.5-2.3C9.5 4.2 12 2 12 2s2.5 2.2 2.5 3.7C14.5 6.900 13.700 8 12 8Z",
  lock: "M6 11h12v10H6ZM8.5 11V7.500a3.500 3.500 0 0 1 7 0V11M12 15v2",
  flag: "M6 21V4M6 5h11l-2.500 4L17 13H6",
  hourglass: "M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9",
  coin: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 8v8M14.500 9.500h-3.700a1.600 1.600 0 0 0 0 3.200h2.400a1.600 1.600 0 0 1 0 3.200H9.500",
  back: "M9 7 4 12l5 5M4 12h11a5 5 0 0 0 5-5V6",
  check: "m5 12.500 4.500 4.500L19 7.500",
  copy: "M9 9h11v11H9ZM5 15H4V4h11v1",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, plain = false }: { name: IconName; size?: number; plain?: boolean }) {
  return (
    <svg className={plain ? "icon" : "icon tinted"} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The gradient the tinted icons are drawn with, defined once per page. */
export function IconGradient() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <linearGradient id="icon-g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="24" y2="24">
        <stop offset="0" stopColor="#8b6cff" />
        <stop offset=".55" stopColor="#ff5d8f" />
        <stop offset="1" stopColor="#ffb020" />
      </linearGradient>
    </svg>
  );
}
