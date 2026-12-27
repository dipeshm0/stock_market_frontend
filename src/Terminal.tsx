import { lazy, Suspense, useState } from 'react'
import {
  Activity as Pulse,
  ChartCandlestick,
  Star,
  Search,
  List,
  Radio,
  ArrowUp,
  ArrowDown,
  BookOpen,
} from 'lucide-react'
import type { Room } from './contracts/contracts'
import { format, india } from './contracts/region'
import { useBalance, useConnection, useLive, tone, pct, type Context } from './live'
import { useData, save } from './api'
import { Monitor } from './Reports'
const Chart = lazy(() => import('./Chart').then((m) => ({ default: m.Chart })))
import { Activity } from './Activity'
import { Ticket } from './Ticket'
import { Controls } from './Controls'
export function Summary({ room, student }: { room: Room; student: boolean }) {
  const { money, time } = format(room.region)
  const live = useLive((s) => s.live),
    online = useLive((s) => s.connected),
    v = useBalance(room)
  return (
    <div className="summary row">
      <span className={'status ' + (!online ? 'offline' : (live?.status ?? ''))}>
        {!online ? 'Connecting' : live?.status === 'running' ? 'Live' : (live?.status ?? 'Ready')}
      </span>
      <span className="clock">
        {live ? time(live.now) : room.open} <em>{(room.region ?? india).zone}</em>
      </span>
      {live && <span className="tag">{live.speed}×</span>}
      {student && (
        <>
          <div className="stat">
            Available balance<b>{money(v.available)}</b>
          </div>
          <div className="stat">
            Total P&L<b className={tone(v.pnl)}>{money(v.pnl)}</b>
          </div>
        </>
      )}
    </div>
  )
}
function Spark({ points }: { points: number[] }) {
  const min = Math.min(...points),
    diff = Math.max(...points) - min || 1
  return (
    <svg viewBox="0 0 50 22" className="spark">
      <polyline
        points={points
          .map(
            (p, i) => (i * 50) / Math.max(1, points.length - 1) + ',' + (20 - (18 * (p - min)) / diff)
          )
          .join(' ')}
        stroke="currentColor"
        strokeWidth="1.4"
        fill="none"
      />
    </svg>
  )
}
function Watchlist({ room, base, hide }: Context & { hide: () => void }) {
  const live = useLive((s) => s.live),
    sparks = useLive((s) => s.sparks),
    symbol = useLive((s) => s.symbol)
  const [query, set] = useState(''),
    [only, filter] = useState(false)
  const favorites = useData<string[]>(base + '/watchlist').data ?? []
  const rising = live?.quotes.filter((q) => q.price >= q.prev).length ?? 0
  const symbols = room.symbols.filter(
    (k) => k.includes(query.toUpperCase()) && (!only || favorites.includes(k))
  )
  return (
    <aside className="panel watch">
      <div className="row">
        <h4>Watchlist</h4>
        <span className="tag">{room.symbols.length}</span>
        <button className="ml-auto" title="Show favourites" onClick={() => filter(!only)}>
          <Star className={only ? 'gold' : ''} />
        </button>
      </div>
      <div className="field">
        <Search />
        <input
          aria-label="Search symbols"
          placeholder="Search symbols"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <div className="watchrow heads">
        <span>Symbol</span>
        <span>Last</span>
        <span>Chg %</span>
      </div>
      <div className="scroll">
        {symbols.map((k) => {
          const q = live?.quotes.find((q) => q.symbol === k),
            change = q ? 100 * (q.price / q.prev - 1) : 0
          return (
            <div key={k} className={'watchitem ' + (symbol === k ? 'selected' : '')}>
              <button
                title={'Favourite ' + k}
                onClick={() =>
                  save(
                    base + '/watchlist',
                    favorites.includes(k) ? favorites.filter((f) => f !== k) : [...favorites, k],
                    'PUT',
                    ''
                  )
                }
              >
                <Star className={favorites.includes(k) ? 'gold' : ''} />
              </button>
              <button
                className="watchrow"
                onClick={() => {
                  useLive.setState({ symbol: k, ticket: undefined })
                  hide()
                }}
              >
                <b>{k}</b>
                <span className={tone(change)}>
                  <Spark points={sparks[k] ?? []} />
                </span>
                <span>{q ? format(room.region).money(q.price) : '—'}</span>
                <span className={tone(change)}>{q ? pct(change) : '—'}</span>
              </button>
            </div>
          )
        })}
        {!symbols.length && <p className="empty">No matching stocks</p>}
      </div>
      <div className="breadth">
        <div className="row">
          <Pulse />
          Market breadth
          <span className="up ml-auto row">
            <ArrowUp />
            {rising}
          </span>
          <span className="row down">
            <ArrowDown />
            {live ? live.quotes.length - rising : 0}
          </span>
        </div>
        <div>
          <div style={{ width: live ? (100 * rising) / live.quotes.length + '%' : '0%' }} />
        </div>
      </div>
    </aside>
  )
}
export function Terminal({ ctx }: { ctx: Context }) {
  useConnection(ctx)
  const news = useLive((s) => s.live?.news?.join(' · '))
  const [left, toggle] = useState(true),
    [right, panel] = useState(true),
    [tab, show] = useState('Chart')
  const student = ctx.user.role === 'student',
    mobile = () => window.matchMedia('(max-width:900px)').matches
  const open = () => {
    panel(true)
    if (mobile()) show('Order')
  }
  return (
    <>
      <main className={'terminal tab-' + tab + (left ? '' : ' no-left') + (right ? '' : ' no-right')}>
        <Watchlist {...ctx} hide={() => show('Chart')} />
        <div className="middle">
          <Suspense fallback={<div className="chart empty">Opening chart…</div>}>
            <Chart
              ctx={ctx}
              left={() => (mobile() ? show('Watch') : toggle(!left))}
              right={() => (mobile() ? open() : panel(!right))}
            />
          </Suspense>
          {student ? <Activity {...ctx} edit={open} /> : <Monitor ctx={ctx} />}
        </div>
        <div className="side">
          {news && (
            <div className="lab-news" role="status">
              {news}
            </div>
          )}
          {student ? <Ticket {...ctx} close={() => show('Chart')} /> : <Controls {...ctx} />}
        </div>
      </main>
      <nav className="bottom mobile">
        {[List, ChartCandlestick, BookOpen, student ? Pulse : Radio].map((Icon, i) => {
          const t = ['Watch', 'Chart', 'Activity', 'Order'][i]
          return (
            <button className={tab === t ? 'active' : ''} key={t} onClick={() => show(t)}>
              <Icon />
              {i === 3 && !student ? 'Controls' : t}
            </button>
          )
        })}
      </nav>
    </>
  )
}
