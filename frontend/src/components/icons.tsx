import type { SVGProps } from "react";

const PATHS = {
  home: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  scale: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 10a5 5 0 0 1 8 0M12 10l1.5-2.5" />
    </>
  ),
  food: <path d="M4 12h16a8 8 0 0 1-16 0zM9 5c0 1.5 1 1.5 1 3M13 4c0 1.5 1 1.5 1 3" />,
  gym: <path d="M3 12h18M6.5 8v8M17.5 8v8M3.5 10v4M20.5 10v4" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  book: <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11" />,
  drop: <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />,
  pill: (
    <>
      <rect x="3.2" y="8.2" width="17.6" height="7.6" rx="3.8" transform="rotate(-45 12 12)" />
      <path d="M9.4 9.4l5.2 5.2" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2.5" />
      <path d="M11 17.5h2" />
    </>
  ),
  chart: <path d="M4 20V5M4 20h16M8 16v-4M12 16V8M16 16v-6" />,
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r=".6" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  out: <path d="M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12H10" />,
  trash: <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </>
  ),
  left: <path d="M14 6l-6 6 6 6" />,
  right: <path d="M10 6l6 6-6 6" />,
  camera: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="3" />
      <circle cx="12" cy="13.5" r="3.5" />
      <path d="M8 7l1.5-2.5h5L16 7" />
    </>
  ),
  star: <path d="M12 4l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z" />,
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />,
  tooth: <path d="M8 4C5.5 4 4 5.8 4 8.2c0 2 .8 3.2 1.2 5.3.4 2.2.6 6.5 2.3 6.5 1.5 0 1.2-4 2.5-4s1 4 2.5 4c1.7 0 1.9-4.3 2.3-6.5.4-2.1 1.2-3.3 1.2-5.3C20 5.8 18.5 4 16 4c-1.6 0-2.6.9-4 .9S9.6 4 8 4z" />,
  shower: <path d="M6 20V8a4 4 0 0 1 8 0v1M10 9h8M11 13v2M14 13v3M17 13v2" />,
  scissors: (
    <>
      <circle cx="6" cy="7" r="2.5" />
      <circle cx="6" cy="17" r="2.5" />
      <path d="M8 8.5L20 17M8 15.5L20 7" />
    </>
  ),
  leaf: <path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14zM5 19l7-7" />,
  smile: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M9 14c1 1.3 5 1.3 6 0M9.5 10h.01M14.5 10h.01" />
    </>
  ),
  flame: <path d="M12 3c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.5.5-2.5 1.5-3.5C10 6.5 11.5 5 12 3z" />,
  glass: <path d="M7 4h10l-1.2 16H8.2zM7.6 10h8.8" />,
  walk: (
    <>
      <circle cx="13" cy="5" r="1.6" />
      <path d="M10 21l2-6-2.5-3 1-4 3 1 2 3M9 13l-2 1M14 15l3 6" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3" />
      <rect x="4" y="7.5" width="16" height="11.5" rx="2.5" />
      <path d="M16 13.25h.01" strokeWidth={3} />
    </>
  ),
  bank: <path d="M4 9.5L12 5l8 4.5M5 10v7M9.5 10v7M14.5 10v7M19 10v7M4 19.5h16" />,
  cash: (
    <>
      <rect x="3" y="6.5" width="18" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 9.5v.01M17.5 14.5v.01" strokeWidth={2.6} />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M3 10h18M7 15h3" />
    </>
  ),
  tag: (
    <>
      <path d="M4 4h7.5L20 12.5 12.5 20 4 11.5z" />
      <path d="M8 8h.01" strokeWidth={3} />
    </>
  ),
  travel: <path d="M3.5 13.5L20 6l-3.5 13-4.5-4-3 3v-4.5zM12 15l8-9" />,
  bolt: <path d="M13 3L5 13.5h6L10 21l9-11.5h-6z" />,
  bag: <path d="M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8" />,
  gift: <path d="M4 9h16v3H4zM5.5 12h13v8h-13zM12 9v11M12 9c-1.5-3.5-5.5-3.5-5.5-1S12 9 12 9zm0 0c1.5-3.5 5.5-3.5 5.5-1S12 9 12 9z" />,
  swap: <path d="M7 4L4 7l3 3M4 7h13M17 20l3-3-3-3M20 17H7" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </>
  ),
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  undo: <path d="M9 7L5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5", ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
