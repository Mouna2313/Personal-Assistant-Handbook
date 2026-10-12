const W = 600;
const H = 150;
const LEFT = 34;
const RIGHT = 8;
const TOP = 16;
const BOTTOM = H - 22;

/** A small bar chart of one number per day. `target` draws a dashed line at that height. */
export function MiniBars({ values, labels, unit, name, target }: { values: (number | null)[]; labels: string[]; unit: string; name: string; target?: number }) {
  const shown = values.map((v) => v ?? 0);
  const max = Math.max(1, target ?? 0, ...shown);
  const slot = (W - LEFT - RIGHT) / values.length;
  const width = Math.max(5, Math.min(22, slot - 4));
  const y = (v: number) => BOTTOM - ((BOTTOM - TOP) * v) / max;
  let last = -1;
  shown.forEach((v, i) => v > 0 && (last = i));
  const round = (n: number) => Math.round(n * 10) / 10;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={name} className="block h-auto w-full">
      <line x1={LEFT} x2={W - RIGHT} y1={BOTTOM} y2={BOTTOM} stroke="var(--line)" />
      <line x1={LEFT} x2={W - RIGHT} y1={y(max)} y2={y(max)} stroke="var(--line)" />
      <text x={LEFT - 6} y={y(max) + 3.5} textAnchor="end" fontSize="10" fill="var(--muted)">
        {round(max)}
      </text>
      <text x={LEFT - 6} y={BOTTOM + 3.5} textAnchor="end" fontSize="10" fill="var(--muted)">
        0
      </text>
      {target !== undefined && target > 0 && <line x1={LEFT} x2={W - RIGHT} y1={y(target)} y2={y(target)} stroke="var(--good)" strokeDasharray="4 4" />}
      {shown.map((v, i) => {
        const cx = LEFT + slot * (i + 0.5);
        const x = cx - width / 2;
        const top = y(v);
        const r = Math.max(0, Math.min(4, width / 2, BOTTOM - top));
        return (
          <g key={i}>
            <text x={cx} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--muted)">
              {labels[i]}
            </text>
            {v > 0 && (
              <path d={`M${x} ${BOTTOM}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + width - r}Q${x + width} ${top} ${x + width} ${top + r}V${BOTTOM}Z`} fill="var(--accent)">
                <title>{`${labels[i]}: ${round(v)} ${unit}`}</title>
              </path>
            )}
          </g>
        );
      })}
      {last >= 0 && (
        <text x={LEFT + slot * (last + 0.5)} y={y(shown[last]) - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink)">
          {round(shown[last])}
        </text>
      )}
    </svg>
  );
}
