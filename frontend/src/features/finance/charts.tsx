"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** The width of an element, kept up to date, so a chart draws at its real size instead of being stretched. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round tick values from 0 up past `max`: 0, 2K, 4K… */
function ticks(max: number, count = 4) {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

/** Short axis numbers in the person's own style, such as 20K or 1.5L-style compact forms. */
export function axisFormatter(locale: string) {
  let compact: Intl.NumberFormat;
  try {
    compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  } catch {
    compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
  }
  return (n: number) => (Math.abs(n) < 10000 ? Math.round(n).toLocaleString(locale) : compact.format(n));
}

/** A small floating box near the pointer. */
function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(x - 80, 0), Math.max(0, width - 168));
  return (
    <div role="status" className="pointer-events-none absolute z-10 w-[168px] rounded-xl border border-line bg-surface px-3 py-2 text-[12px] shadow-lg" style={{ left, top: Math.max(0, y - 8), transform: "translateY(-100%)" }}>
      {children}
    </div>
  );
}

/** A coloured key: a short line or square, then the name. */
export function Legend({ items }: { items: { color: string; label: string; line?: boolean; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          {i.line ? (
            <svg width="18" height="8" aria-hidden="true">
              <line x1="1" y1="4" x2="17" y2="4" stroke={i.color} strokeWidth={i.dashed ? 1.5 : 2} strokeDasharray={i.dashed ? "4 3" : undefined} strokeLinecap="round" />
            </svg>
          ) : (
            <span className="inline-block size-2.5 rounded-[3px]" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  );
}

/** A plain table of the same numbers, for reading exact values and for screen readers. */
export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px] tabular-nums">
        <thead>
          <tr className="text-left text-muted">
            {head.map((h, i) => (
              <th key={h} className={`border-b border-line py-1.5 font-semibold ${i ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={`border-b border-line py-1.5 ${j ? "text-right" : ""}`}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PAD = { top: 12, right: 8, bottom: 26, left: 44 };
const HEIGHT = 220;

/**
 * Columns side by side for each month: money in and money out. One axis, starting at zero.
 * Hovering (or tapping) a month shows both values.
 */
export function MonthColumns({ months, format, axis }: { months: { label: string; long: string; income: number; expense: number }[]; format: (n: number) => string; axis: (n: number) => string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const yTicks = ticks(max);
  const top = yTicks.at(-1)!;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = months.length ? plotW / months.length : 0;
  const barW = Math.max(3, Math.min(24, (band - 10) / 2));
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  // Show every month's name when they fit, otherwise every other one.
  const every = band < 34 ? 2 : 1;

  return (
    <div ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-label="Received and spent each month">
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--muted)">
                {axis(t)}
              </text>
            </g>
          ))}
          {months.map((m, i) => {
            const x0 = PAD.left + i * band + band / 2 - barW - 1;
            const bar = (v: number, x: number, color: string) => {
              const h = (v / top) * plotH;
              if (h <= 0) return null;
              const r = Math.min(4, h, barW / 2);
              const yTop = PAD.top + plotH - h;
              // Rounded at the data end, square at the baseline.
              return <path d={`M${x},${PAD.top + plotH} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + barW - r} Q${x + barW},${yTop} ${x + barW},${yTop + r} V${PAD.top + plotH} Z`} fill={color} opacity={hover === null || hover === i ? 1 : 0.45} />;
            };
            return (
              <g key={m.long}>
                {bar(m.income, x0, "var(--series-in)")}
                {bar(m.expense, x0 + barW + 2, "var(--series-out)")}
                {i % every === 0 && (
                  <text x={PAD.left + i * band + band / 2} y={HEIGHT - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">
                    {m.label}
                  </text>
                )}
                <rect x={PAD.left + i * band} y={PAD.top} width={band} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
              </g>
            );
          })}
          <line x1={PAD.left} x2={width - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke="var(--muted)" strokeWidth={1} />
        </svg>
      )}
      {hover !== null && months[hover] && (
        <Tooltip x={PAD.left + hover * band + band / 2} y={y(Math.max(months[hover].income, months[hover].expense))} width={width}>
          <b className="block">{months[hover].long}</b>
          <span className="flex justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-[2px]" style={{ background: "var(--series-in)" }} />
              Received
            </span>
            <b className="tabular-nums">{format(months[hover].income)}</b>
          </span>
          <span className="flex justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-[2px]" style={{ background: "var(--series-out)" }} />
              Spent
            </span>
            <b className="tabular-nums">{format(months[hover].expense)}</b>
          </span>
          <span className="mt-0.5 flex justify-between gap-2 border-t border-line pt-0.5 text-muted">
            <span>{months[hover].income >= months[hover].expense ? "Saved" : "Overspent"}</span>
            <b className="tabular-nums text-ink">{format(Math.abs(Math.round((months[hover].income - months[hover].expense) * 100) / 100))}</b>
          </span>
        </Tooltip>
      )}
    </div>
  );
}

/**
 * Spending so far through a month, added up day by day, with the budget as a dashed line on the same axis.
 * A crosshair follows the pointer and names the day.
 */
export function RunningTotal({
  days,
  budget,
  format,
  axis,
}: {
  /** Every day of the month so far, with that day's spending. */
  days: { date: string; label: string; total: number }[];
  budget: number | null;
  format: (n: number) => string;
  axis: (n: number) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const running = days.reduce<number[]>((acc, d) => [...acc, Math.round(((acc.at(-1) ?? 0) + d.total) * 100) / 100], []);
  const max = Math.max(1, running.at(-1) ?? 0, budget ?? 0);
  const yTicks = ticks(max);
  const top = yTicks.at(-1)!;
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (days.length > 1 ? (i / (days.length - 1)) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const path = running.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
  const area = running.length ? `${path} L${x(running.length - 1)},${y(0)} L${x(0)},${y(0)} Z` : "";

  function pointer(clientX: number, el: SVGSVGElement) {
    const left = el.getBoundingClientRect().left;
    const i = Math.round(((clientX - left - PAD.left) / plotW) * (days.length - 1));
    setHover(Math.max(0, Math.min(days.length - 1, i)));
  }

  return (
    <div ref={ref} className="relative" onMouseLeave={() => setHover(null)}>
      {width > 0 && days.length > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label="Spending added up through the month"
          onMouseMove={(e) => pointer(e.clientX, e.currentTarget)}
          onClick={(e) => pointer(e.clientX, e.currentTarget)}
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="var(--muted)">
                {axis(t)}
              </text>
            </g>
          ))}
          {[0, Math.floor((days.length - 1) / 2), days.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
            <text key={i} x={x(i)} y={HEIGHT - 8} textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"} fontSize="11" fill="var(--muted)">
              {days[i].label}
            </text>
          ))}
          <line x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} stroke="var(--muted)" strokeWidth={1} />
          <path d={area} fill="var(--series-out)" opacity={0.1} />
          {budget !== null && (
            <g>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(budget)} y2={y(budget)} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={width - PAD.right} y={y(budget) - 5} textAnchor="end" fontSize="11" fill="var(--muted)">
                Budget {format(budget)}
              </text>
            </g>
          )}
          <path d={path} fill="none" stroke="var(--series-out)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(running.length - 1)} cy={y(running.at(-1)!)} r={4} fill="var(--series-out)" stroke="var(--surface)" strokeWidth={2} />
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--muted)" strokeWidth={1} />
              <circle cx={x(hover)} cy={y(running[hover])} r={4} fill="var(--series-out)" stroke="var(--surface)" strokeWidth={2} />
            </g>
          )}
        </svg>
      )}
      {hover !== null && days[hover] && (
        <Tooltip x={x(hover)} y={y(running[hover])} width={width}>
          <b className="block">{days[hover].label}</b>
          <span className="flex justify-between gap-2">
            <span>That day</span>
            <b className="tabular-nums">{format(days[hover].total)}</b>
          </span>
          <span className="flex justify-between gap-2">
            <span>So far</span>
            <b className="tabular-nums">{format(running[hover])}</b>
          </span>
          {budget !== null && (
            <span className="flex justify-between gap-2 text-muted">
              <span>Budget left</span>
              <b className="tabular-nums text-ink">{format(Math.round((budget - running[hover]) * 100) / 100)}</b>
            </span>
          )}
        </Tooltip>
      )}
    </div>
  );
}
