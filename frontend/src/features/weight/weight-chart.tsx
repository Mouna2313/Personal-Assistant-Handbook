"use client";

import { fromDay, formatDay } from "@/lib/dates";
import type { WeightEntry } from "./api";

const W = 640;
const H = 230;
const PAD = { left: 38, right: 16, top: 16, bottom: 26 };
const DAY = 86_400_000;

/** Weigh-ins over time. Colours come from the theme tokens, so it reads in light and dark. */
export function WeightChart({ entries }: { entries: WeightEntry[] }) {
  if (entries.length < 2) {
    return <p className="text-[13px] text-muted">Your line appears after two weigh-ins. Daily weight moves by a kilo from water and salt, so judge the weekly trend.</p>;
  }

  const t0 = fromDay(entries[0].date).getTime();
  const span = Math.max(DAY, fromDay(entries.at(-1)!.date).getTime() - t0);
  const kgs = entries.map((e) => e.kg);
  const low = Math.floor(Math.min(...kgs) - 1);
  const high = Math.ceil(Math.max(...kgs) + 1);

  const x = (day: string) => PAD.left + ((W - PAD.left - PAD.right) * (fromDay(day).getTime() - t0)) / span;
  const y = (kg: number) => PAD.top + ((H - PAD.top - PAD.bottom) * (high - kg)) / (high - low);

  const step = high - low > 12 ? 5 : high - low > 5 ? 2 : 1;
  const ticks: number[] = [];
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) ticks.push(v);

  const last = entries.at(-1)!;
  const labelOnLeft = x(last.date) > W - 80;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Weight from ${formatDay(entries[0].date)} to ${formatDay(last.date)}`} className="block h-auto w-full">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--line)" />
          <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">
            {v}
          </text>
        </g>
      ))}
      <text x={PAD.left} y={H - 7} fontSize="11" fill="var(--muted)">
        {formatDay(entries[0].date, { day: "numeric", month: "short" })}
      </text>
      <text x={W - PAD.right} y={H - 7} textAnchor="end" fontSize="11" fill="var(--muted)">
        {formatDay(last.date, { day: "numeric", month: "short" })}
      </text>
      <polyline fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" points={entries.map((e) => `${x(e.date)},${y(e.kg)}`).join(" ")} />
      {entries.map((e) => (
        <circle key={e.date} cx={x(e.date)} cy={y(e.kg)} r={e === last ? 5 : 3} fill="var(--accent)">
          <title>{`${formatDay(e.date)}: ${e.kg} kg`}</title>
        </circle>
      ))}
      <text x={x(last.date) + (labelOnLeft ? -9 : 9)} y={y(last.kg) - 8} textAnchor={labelOnLeft ? "end" : "start"} fontSize="12" fontWeight="700" fill="var(--ink)">
        {last.kg} kg
      </text>
    </svg>
  );
}
