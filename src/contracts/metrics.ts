import { value, type Book } from './book'
import type { Room, Quote } from './contracts'
export function breakdown(b: Book, label: (fill: Book['trades'][number]) => string | undefined) {
  const rows = new Map<
    string,
    { key: string; fills: number; closed: number; wins: number; realized: number }
  >()
  for (const t of b.trades) {
    const key = label(t)
    if (!key) continue
    const row = rows.get(key) ?? { key, fills: 0, closed: 0, wins: 0, realized: 0 }
    row.fills++
    row.realized += (t.pnl ?? 0) - (t.fee ?? 0)
    if (t.closed) {
      row.closed++
      if (t.pnl > 0) row.wins++
    }
    rows.set(key, row)
  }
  return [...rows.values()]
}
export function metrics(b: Book, r: Room, q: Quote[], weight: number) {
  const v = value(b, r, q)
  const closed = b.trades.filter((t) => t.closed > 0)
  const winners = closed.filter((t) => t.pnl > 0),
    losers = closed.filter((t) => t.pnl < 0)
  const gain = winners.reduce((n, t) => n + t.pnl, 0),
    loss = -losers.reduce((n, t) => n + t.pnl, 0)
  const averageWin = gain / (winners.length || 1),
    averageLoss = loss / (losers.length || 1)
  const entries = b.trades.filter((t) => t.closed < t.qty)
  const ratios = entries.flatMap((t) => (t.ratio != null && Number.isFinite(t.ratio) ? [t.ratio] : []))
  const stops = entries.filter((t) => t.protected).length / (entries.length || 1)
  const turnover = b.trades.length / r.maxTrades
  const overtrading = turnover >= 0.8
  const netReturn = v.pnl / b.initial
  const discipline = entries.length
    ? Math.round(100 * (stops * 0.6 + (overtrading ? 0 : 0.2) + (b.blocked ? 0 : 0.2)))
    : 0
  return {
    ...v,
    initial: b.initial,
    grossProfit: gain,
    closed: closed.length,
    costs: b.fees,
    averagePlanRatio: ratios.length ? ratios.reduce((sum, x) => sum + x, 0) / ratios.length : null,
    expectancy: closed.length >= 2 ? (gain - loss) / closed.length : null,
    utilization: v.equity > 0 ? (v.used + v.reserved) / v.equity : null,
    riskScore: b.monitor?.entries ? (100 * b.monitor.safe) / b.monitor.entries : null,
    byInstrument: breakdown(b, (t) => t.symbol),
    netReturn,
    trades: b.trades.length,
    wins: winners.length,
    losses: losers.length,
    loss,
    winRate: winners.length / (closed.length || 1),
    averageWin,
    averageLoss,
    profitFactor: loss ? gain / loss : null,
    riskReward: averageLoss ? averageWin / averageLoss : null,
    drawdown: b.drawdown,
    stops,
    overtrading,
    discipline,
    score: 100 * (netReturn - weight * b.drawdown) + discipline * 0.01,
  }
}
export type Summary = ReturnType<typeof metrics>
export type Entry = { _id: string; text: string; createdAt: string; user: string }
export type Row = {
  region?: Room['region']
  user: string
  name: string
  online: boolean
  blocked: boolean
  share: boolean
  book: Book
  scenarios?: ReturnType<typeof breakdown>
  timeframes?: ReturnType<typeof breakdown>
  summary: Summary
  notes: Entry[]
}
