import { useState } from 'react'
import { FileDown, Printer, NotebookPen, MessageSquare, Users, Send } from 'lucide-react'
import type { Entry, Row } from './contracts/metrics'
import type { RunInfo } from './contracts/live'
import type { Drawing } from './contracts/analysis'
import { avg } from './contracts/book'
import { format, india } from './contracts/region'
import { api, save, useBrand, useData, notify } from './api'
import { Modal } from './Manage'
import { pct, tone, useLive, type Context } from './live'
function cells(r: Row) {
  const { money } = format(r.region),
    s = r.summary
  return {
    Student: r.name,
    Currency: (r.region ?? india).currency,
    Score: s.score.toFixed(2),
    'Net P&L': money(s.pnl),
    Return: pct(s.netReturn * 100),
    Starting: money(s.initial),
    'Ending equity': money(s.equity),
    Available: money(s.available),
    'In use': money(s.used),
    Reserved: money(s.reserved),
    Exposure: money(s.exposure),
    Realised: money(s.realized),
    Unrealised: money(s.unrealized),
    'Gross profit': money(s.grossProfit),
    'Gross loss': money(s.loss),
    'Trading costs': money(s.costs),
    'Gross expectancy / close': s.expectancy == null ? 'Insufficient closes' : money(s.expectancy),
    'Planned reward / risk': s.averagePlanRatio?.toFixed(2) ?? '—',
    'Capital utilization': s.utilization == null ? '—' : pct(s.utilization * 100),
    'Risk compliance': s.riskScore == null ? '—' : pct(s.riskScore),
    Trades: s.trades,
    Wins: s.wins,
    Losses: s.losses,
    'Win rate': s.closed ? pct(100 * s.winRate) : '—',
    'Avg win': money(s.averageWin),
    'Avg loss': money(s.averageLoss),
    'Profit factor': s.profitFactor?.toFixed(2) ?? '—',
    'Reward / risk': s.riskReward?.toFixed(2) ?? '—',
    Drawdown: pct(s.drawdown * 100),
    'Stop use': pct(s.stops * 100),
    Discipline: s.discipline + '/100',
    Overtrading: s.overtrading ? 'Yes' : 'No',
  }
}
function csv(rows: Row[]) {
  if (!rows.length) return
  downloadCSV('performance.csv', rows.map(cells))
}
export function downloadCSV(file: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const table = [keys, ...rows.map((row) => keys.map((k) => row[k] ?? ''))]
  const data = table
    .map((line) =>
      line
        .map(
          (v) =>
            '"' + (/^[\s]*[=+@-]/.test(String(v)) ? "'" : '') + String(v).replaceAll('"', '""') + '"'
        )
        .join(',')
    )
    .join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\ufeff' + data], { type: 'text/csv;charset=utf-8;' }))
  link.download = file
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
function Curve({ row }: { row: Row }) {
  const ys = [row.book.initial, ...row.book.equity.map((a) => a[1]), row.summary.equity]
  const lo = Math.min(...ys),
    range = Math.max(...ys) - lo || 1
  return (
    <svg viewBox="0 0 600 64" className="curve" aria-label="Equity curve">
      <polyline
        fill="none"
        strokeWidth="2"
        stroke="currentColor"
        points={ys
          .map((y, i) => (i * 598) / (ys.length - 1) + ',' + (60 - (55 * (y - lo)) / range))
          .join(' ')}
      />
    </svg>
  )
}
function Detail({ row }: { row: Row }) {
  const { money, time: exchangeTime } = format(row.region)
  return (
    <div className="stack report-detail">
      <h3>{row.name}</h3>
      <div className="metrics">
        {Object.entries(cells(row)).map(([name, v]) => (
          <div key={name} className="stat">
            {name}
            <b>{v}</b>
          </div>
        ))}
      </div>
      {(
        [
          ['Instrument', row.summary.byInstrument],
          ['Completed exercise', row.scenarios],
          ['Exercise timeframe', row.timeframes],
        ] as const
      ).map(([label, rows]) =>
        rows?.length ? (
          <div key={label} className="training-table">
            <table>
              <thead>
                <tr>
                  <th>{label}</th>
                  <th>Fills</th>
                  <th>Closes</th>
                  <th>Wins</th>
                  <th>Realized after fees</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td>{r.key}</td>
                    <td>{r.fills}</td>
                    <td>{r.closed}</td>
                    <td>{r.wins}</td>
                    <td>{money(r.realized)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null
      )}
      <h4>Equity curve</h4>
      <Curve row={row} />
      <h4>Holdings</h4>
      {row.book.positions.map((p) => (
        <div className="row wrap" key={p.symbol}>
          {p.symbol} · {p.qty} @ {money(avg(p))}
          {row.book.orders
            .filter((o) => o.symbol === p.symbol && o.status === 'pending')
            .map((o) => (
              <span className="tag" key={o.id}>
                {o.type} {money(o.trigger ?? o.limit ?? 0)}
              </span>
            ))}
        </div>
      ))}
      {!row.book.positions.length && <p>No open positions</p>}
      <h4>Trading activity</h4>
      {[...row.book.orders].reverse().map((o) => (
        <p key={o.id}>
          {exchangeTime(o.time)} · {o.side} {o.qty} {o.symbol} · {o.type}{' '}
          {money(o.price ?? o.trigger ?? o.limit ?? 0)} · {o.status}
        </p>
      ))}
      <h4>Journal</h4>
      {row.notes.map((n) => (
        <p key={n._id}>{n.text}</p>
      ))}
      {!row.notes.length && <p>No notes</p>}
    </div>
  )
}
export function Inbox({ ctx, close, journal }: { ctx: Context; close: () => void; journal: boolean }) {
  const [page, set] = useState(0)
  const path = ctx.base + (journal ? '/journal' : '/messages'),
    notes = useData<Entry[]>(path + '?page=' + page, 5000)
  const share = useData<boolean>(ctx.base + '/sharing')
  return (
    <Modal title={journal ? 'Trade journal' : 'Classroom messages'} close={close}>
      {journal && (
        <>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              const f = e.currentTarget
              if (await save(path, Object.fromEntries(new FormData(f)))) f.reset()
            }}
          >
            <textarea
              required
              name="text"
              placeholder="Plan, risk, outcome and lessons…"
              maxLength={2000}
            />
            <p>Entries are included in your session report for assigned staff.</p>
            <button className="primary">Save entry</button>
          </form>
          <label className="row">
            <input
              type="checkbox"
              checked={!!share.data}
              onChange={(e) => save(ctx.base + '/sharing', { share: e.target.checked }, 'PUT')}
            />
            Allow staff to view my drawings for this classroom
          </label>
        </>
      )}
      {notes.data?.map((n) => (
        <div key={n._id}>
          <small>{format(ctx.room.region).stamp(n.createdAt)}</small>
          <p>{n.text}</p>
        </div>
      ))}
      {!notes.data?.length && (
        <p>{notes.error?.message || (notes.isLoading ? 'Loading…' : 'No entries yet')}</p>
      )}
      <div className="row">
        <button disabled={!page} onClick={() => set(page - 1)}>
          Previous
        </button>
        <button disabled={notes.data?.length !== 50} onClick={() => set(page + 1)}>
          Next
        </button>
      </div>
    </Modal>
  )
}
export function Utilities({ ctx }: { ctx: Context }) {
  const [view, set] = useState('')
  return (
    <>
      {ctx.user.role === 'student' && (
        <>
          <button title="Journal" onClick={() => set('journal')}>
            <NotebookPen />
          </button>
          <button title="Performance" onClick={() => set('report')}>
            <FileDown />
          </button>
        </>
      )}
      <button title="Messages" onClick={() => set('messages')}>
        <MessageSquare />
      </button>
      {view === 'report' ? (
        <Report ctx={ctx} close={() => set('')} />
      ) : (
        view && <Inbox ctx={ctx} journal={view === 'journal'} close={() => set('')} />
      )}
    </>
  )
}
function Report({ ctx, close, selected = '' }: { ctx: Context; close: () => void; selected?: string }) {
  const [id, pick] = useState(selected),
    [run, set] = useState(''),
    [page, turn] = useState(0)
  const runs = useData<RunInfo[]>(ctx.base + '/runs?page=' + page)
  const report = useData<Row[]>(
    ctx.base + '/reports' + (run ? '?run=' + run : ''),
    run ? undefined : 3000
  )
  const brand = useBrand().data
  const rows = (report.data ?? []).filter((r) => !id || r.user === id)
  return (
    <Modal title="Performance report" close={close}>
      <div className="row wrap no-print">
        <select aria-label="Session history" value={run} onChange={(e) => set(e.target.value)}>
          <option value="">Latest session</option>
          {runs.data?.map((r) => (
            <option value={r._id} key={r._id}>
              {format(r.settings?.region).stamp(r.createdAt)} · {r.status}
            </option>
          ))}
        </select>
        <button disabled={!page} onClick={() => turn(page - 1)}>
          Newer
        </button>
        <button disabled={runs.data?.length !== 50} onClick={() => turn(page + 1)}>
          Older
        </button>
        <select aria-label="Student report" value={id} onChange={(e) => pick(e.target.value)}>
          <option value="">All students</option>
          {report.data?.map((r) => (
            <option value={r.user} key={r.user}>
              {r.name}
            </option>
          ))}
        </select>
        <button disabled={!rows.length} onClick={() => csv(rows)}>
          <FileDown />
          CSV
        </button>
        <button disabled={!rows.length} onClick={() => window.print()}>
          <Printer />
          Print / Save PDF
        </button>
      </div>
      <div className="row">
        {brand?.logo && <img alt="" width={40} src={brand.logo} />}
        <h3>
          {brand?.name} · {ctx.room.name}
        </h3>
      </div>
      <p>{brand?.contact}</p>
      {!rows.length && (
        <p>{report.error?.message || (report.isLoading ? 'Loading…' : 'No student activity')}</p>
      )}
      {rows.map((r) => (
        <Detail key={r.user} row={r} />
      ))}
      <p>
        Ranked by net return less {brand?.drawdownWeight} × maximum drawdown, plus up to one point for
        discipline. Returns include fees. Wins and losses use gross realised P&L per closing fill. See
        the metric guide in the README.
      </p>
    </Modal>
  )
}
export function Monitor({ ctx }: { ctx: Context }) {
  const { base } = ctx,
    [selected, show] = useState<string>(),
    [recipient, send] = useState('*')
  const rows = useData<Row[]>(base + '/reports', 2000)
  const symbol = useLive((s) => s.symbol)
  async function view(user: string) {
    try {
      const external = await api<Drawing[]>(base + '/annotations?symbol=' + symbol + '&user=' + user)
      if (!external.length) notify('No drawings for ' + symbol)
      useLive.setState({ external, sharedSymbol: symbol })
    } catch (e) {
      notify(String(e))
    }
  }
  return (
    <div className="activity panel">
      <div className="tabs row">
        <Users size={16} />
        <b>
          {rows.data?.filter((r) => r.online).length ?? 0}/{rows.data?.length ?? 0} online
        </b>
        <button onClick={() => show('')}>
          <FileDown />
          Reports
        </button>
        <form
          className="row feedback"
          onSubmit={async (e) => {
            e.preventDefault()
            const f = e.currentTarget
            if (
              await save(
                base + '/messages',
                { user: recipient, text: new FormData(f).get('text') },
                'POST',
                'Sent'
              )
            )
              f.reset()
          }}
        >
          <select aria-label="Recipient" value={recipient} onChange={(e) => send(e.target.value)}>
            <option value="*">Everyone</option>
            {rows.data?.map((r) => (
              <option key={r.user} value={r.user}>
                {r.name}
              </option>
            ))}
          </select>
          <input
            required
            name="text"
            maxLength={500}
            placeholder={recipient === '*' ? 'Announcement' : 'Private feedback'}
          />
          <button title="Send">
            <Send />
          </button>
        </form>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                'Student',
                'Total P&L',
                'Balance',
                'Used',
                'Open',
                'Fills',
                'Win %',
                'Max DD',
                'Exposure',
                'Latest order',
                'Trading',
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.data?.map((r) => {
              const { money } = format(r.region),
                s = r.summary,
                o = r.book.orders.at(-1)
              return (
                <tr key={r.user}>
                  <td>
                    <button onClick={() => show(r.user)}>
                      <span className={r.online ? 'up' : 'muted'}>{r.online ? '●' : '○'}</span> {r.name}
                    </button>
                    {r.share && <button onClick={() => view(r.user)}>Drawings</button>}
                  </td>
                  <td className={tone(s.pnl)}>{money(s.pnl)}</td>
                  <td>{money(s.available)}</td>
                  <td>{money(s.used)}</td>
                  <td>{r.book.positions.length}</td>
                  <td>{s.trades}</td>
                  <td>{pct(s.winRate * 100)}</td>
                  <td>{pct(s.drawdown * 100)}</td>
                  <td>{money(s.exposure)}</td>
                  <td>{o ? o.side + ' ' + o.qty + ' ' + o.symbol + ' ' + o.status : '—'}</td>
                  <td>
                    <button
                      disabled={r.book.blocked}
                      onClick={() => save(base + '/members/' + r.user, { blocked: !r.blocked }, 'PATCH')}
                    >
                      {r.blocked ? 'Enable' : 'Disable'}
                    </button>
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            'Square off positions, cancel orders and reset ' +
                              r.name +
                              '? Prior fills are retained.'
                          )
                        )
                          void save(base + '/reset-capital', {
                            confirm: true,
                            run: r.book.run,
                            user: r.user,
                          })
                      }}
                    >
                      Reset
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!rows.data?.length && (
          <p className="empty">
            {rows.error?.message ||
              (rows.isLoading ? 'Loading students…' : 'Enrol students in Workspace settings')}
          </p>
        )}
      </div>
      {selected !== undefined && <Report ctx={ctx} selected={selected} close={() => show(undefined)} />}
    </div>
  )
}
