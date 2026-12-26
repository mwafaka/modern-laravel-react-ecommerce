import { formatDate, formatMoney } from '../../../lib/format'
import type { DashboardSalesPoint } from '../../../lib/types'

interface SalesChartProps {
  points: DashboardSalesPoint[]
  currency: string
}

const WIDTH = 640
const HEIGHT = 250
const PADDING = { top: 20, right: 18, bottom: 34, left: 58 }
const PLOT_WIDTH = WIDTH - PADDING.left - PADDING.right
const PLOT_HEIGHT = HEIGHT - PADDING.top - PADDING.bottom
const BASE_Y = PADDING.top + PLOT_HEIGHT

function niceCeiling(value: number): number {
  if (value <= 0) {
    return 1
  }

  const exponent = Math.floor(Math.log10(value))
  const magnitude = 10 ** exponent
  const normalized = value / magnitude
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
  return factor * magnitude
}

function compactMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(cents / 100)
}

function shortDate(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function pointPosition(index: number, count: number, revenueCents: number, maxValue: number) {
  const x =
    count <= 1 ? PADDING.left + PLOT_WIDTH / 2 : PADDING.left + (index / (count - 1)) * PLOT_WIDTH
  const y = BASE_Y - (maxValue > 0 ? (revenueCents / maxValue) * PLOT_HEIGHT : 0)
  return { x, y }
}

export function SalesChart({ points, currency }: SalesChartProps) {
  const totalRevenue = points.reduce((sum, point) => sum + point.revenue_cents, 0)
  const totalOrders = points.reduce((sum, point) => sum + point.orders_count, 0)
  const peak = points.reduce<DashboardSalesPoint | null>((best, point) => {
    if (!best || point.revenue_cents > best.revenue_cents) {
      return point
    }
    return best
  }, null)
  const maxRevenue = peak?.revenue_cents ?? 0
  const yMax = niceCeiling(maxRevenue)
  const ticks = maxRevenue > 0 ? [0, yMax / 2, yMax] : [0]

  const coordinates = points.map((point, index) => ({
    ...point,
    ...pointPosition(index, points.length, point.revenue_cents, yMax),
  }))

  const linePath = coordinates
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(' ')

  const first = coordinates[0]
  const last = coordinates[coordinates.length - 1]
  const areaPath =
    first && last
      ? `${linePath} L ${last.x.toFixed(2)} ${BASE_Y} L ${first.x.toFixed(2)} ${BASE_Y} Z`
      : ''

  const labelIndices = new Set<number>([
    0,
    Math.floor((coordinates.length - 1) / 2),
    coordinates.length - 1,
  ])
  const ariaSummary = [
    `Sales trend over ${points.length} days: ${formatMoney(totalRevenue, currency)} from ${totalOrders} ${totalOrders === 1 ? 'order' : 'orders'}.`,
    peak && maxRevenue > 0
      ? `Highest day: ${formatDate(peak.date)} at ${formatMoney(peak.revenue_cents, currency)}.`
      : 'No sales were recorded in this period.',
  ].join(' ')

  return (
    <div>
      {maxRevenue === 0 ? (
        <p
          role="status"
          className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600"
        >
          No sales were recorded in this period.
        </p>
      ) : null}

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label={ariaSummary}
      >
        <defs>
          <linearGradient id="veyra-sales-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1f5c4a" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#1f5c4a" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {ticks.map((tick) => {
          const y = BASE_Y - (yMax > 0 ? (tick / yMax) * PLOT_HEIGHT : 0)
          return (
            <g key={tick}>
              <line
                x1={PADDING.left}
                x2={WIDTH - PADDING.right}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
                strokeDasharray={tick === 0 ? undefined : '4 4'}
              />
              <text
                x={PADDING.left - 10}
                y={y + 4}
                textAnchor="end"
                fill="#64748b"
                fontSize="11"
                className="hidden sm:block"
              >
                {compactMoney(tick, currency)}
              </text>
            </g>
          )
        })}

        {areaPath ? <path d={areaPath} fill="url(#veyra-sales-fill)" /> : null}
        {linePath ? (
          <path
            d={linePath}
            fill="none"
            stroke="#1f5c4a"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {coordinates.map((point) =>
          points.length <= 14 ? (
            <circle
              key={point.date}
              cx={point.x}
              cy={point.y}
              r="3.5"
              fill="#ffffff"
              stroke="#1f5c4a"
              strokeWidth="2"
            >
              <title>{`${formatDate(point.date)} — ${formatMoney(point.revenue_cents, currency)}`}</title>
            </circle>
          ) : null,
        )}

        {coordinates.map((point, index) =>
          labelIndices.has(index) ? (
            <text
              key={`label-${point.date}`}
              x={point.x}
              y={HEIGHT - 10}
              textAnchor={
                index === 0 ? 'start' : index === coordinates.length - 1 ? 'end' : 'middle'
              }
              fill="#64748b"
              fontSize="11"
              className="hidden sm:block"
            >
              {shortDate(point.date)}
            </text>
          ) : null,
        )}
      </svg>

      <details className="mt-4 border-t border-slate-200 pt-4">
        <summary className="inline-flex min-h-9 cursor-pointer items-center rounded-lg text-sm font-semibold text-accent-700 hover:text-accent-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600">
          View daily sales data
        </summary>
        <div className="mt-3 max-h-64 overflow-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[320px] text-left text-sm">
            <caption className="sr-only">Daily sales for the selected period</caption>
            <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Day
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                  Orders
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {points.map((point) => (
                <tr key={point.date}>
                  <th scope="row" className="px-3 py-2 font-medium text-ink">
                    {formatDate(point.date)}
                  </th>
                  <td className="px-3 py-2 text-right text-slate-600 tabular-nums">
                    {point.orders_count}
                  </td>
                  <td className="px-3 py-2 text-right font-medium text-ink tabular-nums">
                    {formatMoney(point.revenue_cents, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
