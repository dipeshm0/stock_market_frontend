import { useState } from 'react'
import { categories, levels, reviews, type Flag } from './contracts/rules'
import { format, india, wall } from './contracts/region'
import { save, useData, api, notify } from './api'
import { useLive, type Context } from './live'
import { downloadCSV } from './Reports'
import type { RunInfo } from './contracts/live'
import type { User } from './contracts/contracts'
type Bin = { _id: string; count: number }
type Stats = {
  riskStudents: string[]
  list: Flag[]
  stats: Record<'user' | 'severity' | 'category', Bin[]>
  totals: {
    _id: string
    entries: number
    stops: number
    known: number
    safe: number
    risk: number
    drawdown: number
    exposure: number
  }[]
  weekly: Bin[]
  names: Record<string, string>
}
const cash = [
  'previousStop',
  'newStop',
  'equity',
  'entry',
  'stop',
  'target',
  'risk',
  'allowed',
  'excess',
  'original',
  'additional',
  'priorRisk',
  'updatedRisk',
  'unrealized',
  'realized',
  'previousRisk',
  'peak',
  'required',
  'available',
]
export function Evidence({
  flag: f,
  base,
  staff,
  close,
}: {
  flag: Flag
  base: string
  staff: boolean
  close?: () => void
}) {
  const { stamp, money } = format(f.region)
  const related = useLive((s) => s.book?.run === f.run && s.book.trades.some((t) => t.id === f.order))
  function display(k: string, v: string | number | null) {
    return v == null
      ? 'Unknown'
      : typeof v === 'number'
        ? cash.includes(k)
          ? money(v)
          : +v.toFixed(3)
        : v
  }
  const kind = ['Margin', 'Stop change'].includes(f.category) ? 'risk' : ''
  return (
    <details className="finding">
      <summary>
        <span className={f.severity === 'HIGH' ? 'down' : 'muted'}>{f.severity}</span> · {f.category}{' '}
        {f.symbol} · {stamp(f.time * 1000)} · {f.review}
      </summary>
      <div className="stack">
        <strong>{f.description}</strong>
        <small>
          {f.confidence} · {f.action} · {f.scoreImpact ?? 0} nominal discipline marks
        </small>
        <p>
          {f.explanation !== f.description ? f.explanation + ' ' : ''}
          {f.suggestion}
        </p>
        <div className="metrics">
          {Object.entries({ Observed: f.actual, Threshold: f.threshold, ...f.evidence }).map(
            ([k, v]) => (
              <div key={k} className="stat">
                {k.replace(/([a-z])([A-Z])/g, '$1 $2')}
                <b>{display(k === 'Observed' || k === 'Threshold' ? kind : k, v)}</b>
              </div>
            )
          )}
        </div>
        <p>
          Rule · {f.category} · {display(kind, f.threshold)}{' '}
          {[
            'Excess risk',
            'Total exposure',
            'Stock exposure',
            'Combined risk',
            'Daily loss',
            'Session loss',
            'Drawdown',
          ].includes(f.category)
            ? '%'
            : ''}
        </p>
        <p>
          Recorded {stamp(f.real)} · {f.action} · Session {f.run}
          <br />
          Order {f.order ?? 'Portfolio level'}
        </p>
        {related && close && f.symbol && (
          <button
            onClick={() => {
              useLive.setState({ symbol: f.symbol!, marker: f.order })
              close()
            }}
          >
            Show chart entry
          </button>
        )}
        {f.feedback && <p>Teacher feedback · {f.feedback}</p>}
        {staff && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              void save(
                base + '/mistakes/' + f._id,
                Object.fromEntries(new FormData(e.currentTarget)),
                'PATCH'
              )
            }}
          >
            <label>
              Review status
              <select name="review" defaultValue={f.review}>
                {reviews.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Educational feedback
              <textarea name="feedback" maxLength={1000} defaultValue={f.feedback} />
            </label>
            <button className="primary">Save review</button>
          </form>
        )}
      </div>
    </details>
  )
}
export function Insights({ ctx, close, detail }: { ctx: Context; close: () => void; detail: boolean }) {
  const { base, room, user } = ctx,
    staff = user.role !== 'student'
  const [filters, set] = useState<Record<string, string>>({}),
    [page, turn] = useState(0)
  const members = useData<User[]>(staff ? base + '/members' : ''),
    runs = useData<RunInfo[]>(base + '/runs')
  const exams = useData<{ id: string; title: string }[]>(base + '/exams')
  const zone = room.region?.zone ?? india.zone
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(filters))
    if (v) {
      if (k === 'from' || k === 'to') {
        const day = k === 'to' ? new Date(Date.parse(v) + 86400000).toISOString().slice(0, 10) : v
        query.set(k, new Date(wall(day, '00:00', zone) * 1000).toISOString())
      } else query.set(k, v)
    }
  const url = base + '/mistakes?' + query + '&page=',
    result = useData<Stats>(url + page, 10000),
    data = result.data
  function filter(k: string, v: string) {
    set({ ...filters, [k]: v })
    turn(0)
  }
  const options: Record<string, (string | string[])[]> = {
    ...(staff ? { user: members.data?.map((x) => [x._id, x.name]) ?? [] } : {}),
    run: runs.data?.map((x) => [x._id, format(x.settings?.region).stamp(x.createdAt)]) ?? [],
    exam: exams.data?.map((x) => [x.id, x.title]) ?? [],
    symbol: room.symbols,
    category: [...categories],
    severity: [...levels],
    review: [...reviews],
  }
  const total = data?.stats.category.reduce((s, x) => s + x.count, 0) ?? 0
  async function download() {
    try {
      const rows: Flag[] = []
      for (let n = 0; n < Math.ceil(total / 50); n++) rows.push(...(await api<Stats>(url + n)).list)
      downloadCSV(
        'behaviour.csv',
        rows.map((f) => ({
          Student: data?.names[f.user],
          Category: f.category,
          Severity: f.severity,
          Symbol: f.symbol,
          Simulated: format(f.region).stamp(f.time * 1000),
          Recorded: format(f.region).stamp(f.real),
          Description: f.description,
          Review: f.review,
          Feedback: f.feedback,
          Session: f.run,
          Order: f.order,
        }))
      )
    } catch (e) {
      notify(String(e))
    }
  }
  return (
    <>
      <p>
        {room.name} · Educational flags for review. These observations describe simulated trades and do
        not infer intent.
      </p>
      <details open={detail}>
        <summary>Filters · {zone}</summary>
        <div className="fields">
          {Object.entries(options).map(([k, values]) => (
            <label key={k}>
              {(
                { user: 'Student', run: 'Session', exam: 'Examination', symbol: 'Stock' } as Record<
                  string,
                  string
                >
              )[k] ?? k}
              <select value={filters[k] ?? ''} onChange={(e) => filter(k, e.target.value)}>
                <option value="">All</option>
                {values.map((v) => {
                  const [key, label] = typeof v === 'string' ? [v, v] : v
                  return (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  )
                })}
              </select>
            </label>
          ))}
          {['from', 'to'].map((k) => (
            <label key={k}>
              {k}
              <input type="date" onChange={(e) => filter(k, e.target.value)} />
            </label>
          ))}
        </div>
      </details>
      {data ? (
        <>
          <div className="row wrap">
            <h3>{total} findings</h3>
            <button disabled={!total} className="ml-auto" onClick={download}>
              Export CSV
            </button>
          </div>
          {!detail && (
            <>
              <div className="fields">
                {(['category', 'severity', 'user'] as const).map((k) => (
                  <div className="training-card" key={k}>
                    <h4>
                      {k === 'category'
                        ? 'Most frequent'
                        : k === 'user'
                          ? 'Review by student'
                          : 'Severity'}
                    </h4>
                    {data.stats[k].map((x) => (
                      <div className="row" key={x._id}>
                        {data.names[x._id] ?? x._id}
                        <strong className="ml-auto">{x.count}</strong>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              {staff && (
                <div className="row wrap">
                  <b>Risk limits exceeded</b>
                  {data.riskStudents.length ? (
                    data.riskStudents.map((id) => (
                      <button key={id} onClick={() => filter('user', id)}>
                        {data.names[id] ?? id}
                      </button>
                    ))
                  ) : (
                    <p>No students flagged</p>
                  )}
                </div>
              )}
              <h4>Discipline trend · findings per active week</h4>
              {data.weekly.map((w, i) => (
                <div key={w._id} className="row">
                  {w._id}
                  <progress value={w.count} max={Math.max(...data.weekly.map((x) => x.count))} />
                  {w.count} {data.weekly[i + 1] ? ' · Δ ' + (w.count - data.weekly[i + 1].count) : ''}
                </div>
              ))}
              <p>
                Portfolio metrics by student for the selected sessions. Finding filters apply to the
                counts and timeline.
              </p>
              <div className="training-table">
                <table>
                  <thead>
                    <tr>
                      {[
                        'Student',
                        'Entries',
                        'Risk score',
                        'Stop use',
                        'Avg risk',
                        'Max DD',
                        'Exposure',
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.totals.map((x) => (
                      <tr key={x._id}>
                        <td>{data.names[x._id]}</td>
                        <td>{x.entries}</td>
                        <td>{x.entries ? Math.round((100 * x.safe) / x.entries) + '/100' : '—'}</td>
                        <td>{x.entries ? Math.round((100 * x.stops) / x.entries) + '%' : '—'}</td>
                        <td>{x.known ? (x.risk / x.known).toFixed(2) + '%' : 'Unknown'}</td>
                        <td>{(100 * x.drawdown).toFixed(2)}%</td>
                        <td>{x.exposure.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {data.list.map((f) => (
            <div key={f._id}>
              {staff && (
                <b>
                  {data.names[f.user]} {f.exam ? '· Exam' : ''}
                </b>
              )}
              <Evidence flag={f} base={base} staff={staff} close={close} />
            </div>
          ))}
          {!total && <p>No matching observations.</p>}
          <div className="row">
            <button disabled={!page} onClick={() => turn(page - 1)}>
              Previous
            </button>
            Page {page + 1}
            <button disabled={total <= (page + 1) * 50} onClick={() => turn(page + 1)}>
              Next
            </button>
          </div>
        </>
      ) : (
        <p>{result.error?.message ?? 'Loading findings…'}</p>
      )}
    </>
  )
}
