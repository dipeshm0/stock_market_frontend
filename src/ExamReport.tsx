import { useState } from 'react'
import { api, useData, useBrand, save, notify } from './api'
import { criteria, type ExamView, type Attempt, type Participant, type Marks } from './contracts/exam'
import type { Flag } from './contracts/rules'
import type { Book } from './contracts/book'
import { format } from './contracts/region'
import { downloadCSV } from './Reports'
import { Evidence } from './Insights'
import { reportPDF } from './reportPDF'
const pct = (n: number) => (100 * n).toFixed(2) + '%'
function report(x: ExamView, a: Attempt, name: string) {
  const v = a.summary!,
    s = a.score!,
    { money, stamp } = format(x.market?.region)
  const marks = a.override?.marks ?? s.total
  return {
    Student: name,
    Attempt: a.number,
    Date: stamp(a.started),
    Currency: x.currency,
    'Starting capital': money(v.initial),
    'Ending equity': money(v.equity),
    'Net P&L': money(v.pnl),
    Return: pct(v.netReturn),
    'Realised P&L': money(v.realized),
    'Unrealised P&L': money(v.unrealized),
    Fills: v.trades,
    'Completed trades': s.completed,
    Wins: v.wins,
    Losses: v.losses,
    'Maximum drawdown': pct(v.drawdown),
    'Stop use': pct(v.stops),
    ...Object.fromEntries(
      (Object.keys(criteria) as (keyof Marks)[]).map((k) => [
        criteria[k],
        s.awarded[k] + ' / ' + x.weights[k] + (s.deducted[k] ? '  (−' + s.deducted[k] + ')' : ''),
      ])
    ),
    'Calculated marks': s.total,
    'Final marks': marks + ' / 100',
    Result: a.override ? (marks >= x.pass ? 'Pass' : 'Fail') : s.outcome,
    'Teacher remarks': a.feedback || '—',
    ...(a.override ? { 'Adjustment reason': a.override.reason } : {}),
  }
}
export function ExamMonitor({
  exam: x,
  path,
  inspect,
}: {
  exam: ExamView
  path: string
  inspect: (id: string) => void
}) {
  const [page, turn] = useState(0),
    endpoint = path + '/monitor?page='
  const active = ['ACTIVE', 'PAUSED'].includes(x.status)
  const rows = useData<Participant[]>(endpoint + page, active ? 3000 : undefined)
  const { money } = format(x.market?.region)
  async function download() {
    try {
      const all: Participant[] = []
      for (let i = 0; ; i++) {
        const next = await api<Participant[]>(endpoint + i)
        all.push(...next)
        if (next.length < 50) break
      }
      const records = all
        .filter((a) => a.score && a.summary)
        .map((a) => ({
          Examination: x.title,
          State: a.state,
          ...report(x, a, a.name),
          Flags: a.violations,
          'Adjustment reason': a.override?.reason ?? '',
        }))
      if (records.length) downloadCSV('examination.csv', records)
      else notify('No results yet')
    } catch (e) {
      notify(String(e))
    }
  }
  return (
    <>
      <div className="row wrap">
        <h4>{active ? 'Live examination · provisional marks' : 'Submissions'}</h4>
        <button className="ml-auto" disabled={!rows.data?.length} onClick={download}>
          Classroom CSV
        </button>
      </div>
      {active && (
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            if (
              await save(path + '/control', { action: 'announce', text: new FormData(form).get('text') })
            )
              form.reset()
          }}
        >
          <input
            name="text"
            aria-label="Exam announcement"
            placeholder="Message assigned students"
            maxLength={500}
            required
          />
          <button>Send announcement</button>
        </form>
      )}
      <div className="training-table">
        <table>
          <thead>
            <tr>
              {[
                'Student',
                'Attempt',
                'State',
                'Capital',
                'Equity',
                'P&L',
                'Entries',
                'Fills',
                'Open',
                'Max DD',
                'Stop use',
                'Flags',
                'Marks',
                '',
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.data?.map((a) => (
              <tr key={a._id}>
                <td>
                  <button onClick={() => inspect(a._id)}>
                    <span className={a.online ? 'up' : 'muted'}>{a.online ? 'Online' : 'Offline'}</span>{' '}
                    {a.name}
                  </button>
                </td>
                <td>{a.number}</td>
                <td>{a.state}</td>
                <td>{money(x.capital)}</td>
                <td>{money(a.summary.equity)}</td>
                <td>{money(a.summary.pnl)}</td>
                <td>{a.entries}</td>
                <td>{a.summary.trades}</td>
                <td>{a.open}</td>
                <td>{pct(a.summary.drawdown)}</td>
                <td>{pct(a.summary.stops)}</td>
                <td>{a.violations}</td>
                <td>{a.override?.marks ?? a.score.total}/100</td>
                <td>
                  {a.state !== 'Submitted' && (
                    <button
                      onClick={() =>
                        confirm('Submit ' + a.name + '’s attempt?') &&
                        save(path + '/attempts/' + a._id + '/submit', { confirm: true })
                      }
                    >
                      Submit attempt
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.data?.length && (
        <p>{rows.error?.message ?? (rows.isLoading ? 'Loading attempts…' : 'No attempts yet.')}</p>
      )}
      <div className="row">
        <button disabled={!page} onClick={() => turn(page - 1)}>
          Previous
        </button>
        Page {page + 1}
        <button disabled={rows.data?.length !== 50} onClick={() => turn(page + 1)}>
          Next
        </button>
      </div>
    </>
  )
}
export function AttemptReport({
  path,
  exam: x,
  staff,
}: {
  path: string
  exam: ExamView
  staff: boolean
}) {
  const detail = useData<{
    attempt: Attempt
    book: Book
    flags: Flag[]
    name: string
    review?: { topic: string; prompt: string; answer: string; response: string; explanation: string }[]
  }>(path, staff && ['ACTIVE', 'PAUSED'].includes(x.status) ? 4000 : undefined)
  const brand = useBrand().data
  const [override, toggle] = useState(false)
  if (!detail.data || !brand) return <p>{detail.error?.message ?? 'Loading attempt…'}</p>
  const { attempt: a, book, flags, name } = detail.data,
    { money, time } = format(x.market?.region)
  const rows = a.score
    ? {
        ...report(x, a, name),
        ...(a.score.tasks
          ? {
              'Task accuracy': a.score.tasks.correct + ' / ' + a.score.tasks.count,
              ...Object.fromEntries(
                Object.entries(a.score.tasks.byTopic).map(([topic, v]) => [
                  topic + ' accuracy',
                  v.correct + ' / ' + v.count,
                ])
              ),
            }
          : {}),
        'Review flags': flags.map((f) => f.category + ' · ' + f.review).join(', ') || 'None',
        Improvement:
          [...new Set(flags.filter((f) => f.review !== 'False positive').map((f) => f.suggestion))].join(
            ' '
          ) ||
          (a.score.completed < x.minTrades
            ? 'Complete the required simulated trades.'
            : 'Review the trade journal with your instructor.'),
      }
    : null
  return (
    <>
      <div className="row wrap">
        {brand.logo && <img alt="" width={52} src={brand.logo} />}
        <div>
          <small>{brand.name}</small>
          <h3>
            {x.title} · {name}
          </h3>
        </div>
        {rows && (
          <div className="row wrap ml-auto no-print">
            <button onClick={() => window.print()}>Print</button>
            <button
              className="primary"
              onClick={() => reportPDF(brand, x.title, rows).catch((e) => notify(String(e)))}
            >
              Download PDF
            </button>
          </div>
        )}
      </div>
      {detail.data.review?.map((t, i) => (
        <details key={i}>
          <summary>
            {t.topic} · {t.prompt}
          </summary>
          <p>Response · {t.response}</p>
          <p>Answer · {t.answer}</p>
          <p>{t.explanation}</p>
        </details>
      ))}
      {rows && (
        <div className="metrics exam-card">
          {Object.entries(rows).map(([k, v]) => (
            <div className="stat" key={k}>
              {k}
              <b>{v}</b>
            </div>
          ))}
        </div>
      )}
      {staff && a.state === 'Submitted' && x.status !== 'ARCHIVED' && (
        <form
          className="stack no-print"
          onSubmit={(e) => {
            e.preventDefault()
            const d = new FormData(e.currentTarget)
            void save(
              path,
              {
                feedback: d.get('feedback'),
                ...(override
                  ? { override: { marks: Number(d.get('marks')), reason: d.get('reason') } }
                  : {}),
              },
              'PATCH'
            )
          }}
        >
          <label>
            Teacher feedback
            <textarea name="feedback" maxLength={2000} defaultValue={a.feedback} />
          </label>
          <label className="row">
            <input type="checkbox" checked={override} onChange={(e) => toggle(e.target.checked)} />
            Override marks
          </label>
          {override && (
            <div className="fields">
              <label>
                Final marks
                <input type="number" min={0} max={100} name="marks" required />
              </label>
              <label>
                Mandatory reason
                <input name="reason" required maxLength={500} />
              </label>
            </div>
          )}
          <button className="primary">Save review</button>
        </form>
      )}
      <div className="no-print stack">
        <h4>Positions and orders</h4>
        {book.positions.map((p) => (
          <p key={p.symbol}>
            {p.symbol} · {p.qty} · Basis {money(p.basis)}
          </p>
        ))}
        {book.orders.map((o) => (
          <p key={o.id}>
            {time(o.time)} · {o.side} {o.qty} {o.symbol} · {o.type} ·{' '}
            {money(o.price ?? o.limit ?? o.trigger ?? 0)} · {o.status}
          </p>
        ))}
        {!book.orders.length && <p>No orders.</p>}
        {flags.map((f) => (
          <Evidence key={f._id} flag={f} base={path.split('/exams/')[0]} staff={staff} />
        ))}
      </div>
    </>
  )
}
