import { useEffect, useId, useRef, useState } from 'react';
import { formatCompactCurrency, formatCurrency } from '../../utils/format';
import { monthLabel, type Currency, type MonthTotals } from '../../utils/dashboard';
import { Table, TBody, Td, Th, THead, Tr } from '../ui';

const SERIES = [
  { key: 'billed', label: 'Ditagih', color: 'rgb(var(--chart-billed))' },
  { key: 'received', label: 'Diterima', color: 'rgb(var(--chart-received))' },
] as const;

const HEIGHT = 220;
const PAD = { top: 12, right: 8, bottom: 36, left: 52 };
const BAR_MAX = 18;
const BAR_GAP = 2;
const RADIUS = 4;

/** A round axis maximum with four even steps above `max`. */
const niceMax = (max: number) => {
  if (max <= 0) return 1;
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(f => f * magnitude).find(s => s >= raw) ?? raw;
  return step * 4;
};

/** Column with a rounded top and a square base, growing from `baseline`. */
const columnPath = (x: number, width: number, top: number, baseline: number) => {
  const h = baseline - top;
  if (h <= 0) return '';
  const r = Math.min(RADIUS, width / 2, h);
  return `M${x},${baseline}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${baseline}Z`;
};

/** Width of the element, following resizes. */
const useWidth = <T extends HTMLElement>(fallback: number) => {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.clientWidth) setWidth(el.clientWidth);
    const observer = new ResizeObserver(entries => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(w);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
};

interface MonthlyChartProps {
  months: MonthTotals[];
  currency: Currency;
}

/** Billed vs received per month: grouped columns, a hover/focus tooltip and a table view. */
const MonthlyChart = ({ months, currency }: MonthlyChartProps) => {
  const [wrapRef, width] = useWidth<HTMLDivElement>(640);
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();

  const max = niceMax(Math.max(0, ...months.map(m => Math.max(m.billed, m.received))));
  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = plotW / Math.max(months.length, 1);
  const barW = Math.max(Math.min(BAR_MAX, (band - 8 - BAR_GAP) / 2), 3);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const baseline = PAD.top + plotH;
  const ticks = [0, 1, 2, 3, 4].map(i => (max / 4) * i);
  // Label every month when there is room, otherwise every other one.
  const labelEvery = band < 34 ? 2 : 1;
  const empty = months.every(m => !m.billed && !m.received);

  const tip = active !== null ? months[active] : null;
  const tipLeft = active !== null ? PAD.left + band * active + band / 2 : 0;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600" aria-hidden="true">
        {SERIES.map(s => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>

      <div ref={wrapRef} className="relative" onPointerLeave={() => setActive(null)}>
        <svg width={width} height={HEIGHT} role="img" aria-labelledby={titleId} className="block overflow-visible">
          <title id={titleId}>Ditagih dan diterima per bulan. Rinciannya ada di tabel di bawah grafik.</title>

          {ticks.map(t => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="rgb(var(--neutral-200))" strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-neutral-500 text-[11px] tabular-nums">
                {t === 0 ? '0' : formatCompactCurrency(t, currency)}
              </text>
            </g>
          ))}

          {months.map((m, i) => {
            const x0 = PAD.left + band * i;
            const pairW = barW * 2 + BAR_GAP;
            const bx = x0 + (band - pairW) / 2;
            const showLabel = (months.length - 1 - i) % labelEvery === 0;
            const firstOfYear = i === 0 || m.month.endsWith('-01');
            return (
              <g
                key={m.month}
                tabIndex={0}
                role="img"
                aria-label={`${monthLabel(m.month, true)}: ditagih ${formatCurrency(m.billed, currency)}, diterima ${formatCurrency(m.received, currency)}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="cursor-default outline-none [&:focus-visible>rect:first-child]:stroke-primary-600"
              >
                <rect
                  x={x0 + 1}
                  y={PAD.top}
                  width={Math.max(band - 2, 0)}
                  height={plotH}
                  rx={6}
                  className={active === i ? 'fill-neutral-100' : 'fill-transparent'}
                  strokeWidth={2}
                />
                <path d={columnPath(bx, barW, y(m.billed), baseline)} fill={SERIES[0].color} />
                <path d={columnPath(bx + barW + BAR_GAP, barW, y(m.received), baseline)} fill={SERIES[1].color} />
                {showLabel && (
                  <text x={x0 + band / 2} y={baseline + 16} textAnchor="middle" className="fill-neutral-500 text-[11px]">
                    {monthLabel(m.month)}
                  </text>
                )}
                {showLabel && firstOfYear && (
                  <text x={x0 + band / 2} y={baseline + 30} textAnchor="middle" className="fill-neutral-400 text-[10px]">
                    {m.month.slice(0, 4)}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={PAD.left} x2={width - PAD.right} y1={baseline} y2={baseline} stroke="rgb(var(--neutral-300))" strokeWidth={1} />
        </svg>

        {empty && (
          <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-sm text-neutral-500">
            Belum ada tagihan pada rentang ini.
          </p>
        )}

        {tip && (
          <div
            role="presentation"
            className="pointer-events-none absolute top-0 z-10 min-w-[11rem] -translate-x-1/2 rounded-xl border border-neutral-100 bg-white px-3 py-2 text-xs shadow-lg"
            style={{ left: Math.min(Math.max(tipLeft, 90), width - 90) }}
          >
            <p className="mb-1 font-medium text-neutral-500">{monthLabel(tip.month, true)}</p>
            {SERIES.map(s => (
              <p key={s.key} className="flex items-center gap-2">
                <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
                <span className="font-bold text-neutral-900">{formatCurrency(tip[s.key], currency)}</span>
                <span className="text-neutral-500">{s.label}</span>
              </p>
            ))}
          </div>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer select-none text-xs font-medium text-primary-700 hover:underline">Lihat sebagai tabel</summary>
        <Table className="mt-2">
          <THead>
            <Tr>
              <Th>Bulan</Th>
              <Th align="right">Ditagih</Th>
              <Th align="right">Diterima</Th>
            </Tr>
          </THead>
          <TBody>
            {months.map(m => (
              <Tr key={m.month}>
                <Td>{monthLabel(m.month, true)}</Td>
                <Td align="right" className="tabular-nums">{formatCurrency(m.billed, currency)}</Td>
                <Td align="right" className="tabular-nums">{formatCurrency(m.received, currency)}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </details>
    </div>
  );
};

export default MonthlyChart;
