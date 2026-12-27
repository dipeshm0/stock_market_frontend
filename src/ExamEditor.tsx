import { useState } from 'react'
import {
  templates,
  template,
  criteria,
  configuration,
  type ExamView,
  type Config,
  type Marks,
} from './contracts/exam'
import { currencies, wall, india } from './contracts/region'
import { names } from './contracts/analysis'
import { AssessmentEditor } from './Assessment'
import { kinds } from './contracts/scenario'
import { types } from './contracts/book'
import type { User } from './contracts/contracts'
import { RuleFields } from './Rules'
import type { Context } from './live'
import { useData, save } from './api'
export function ExamEditor({ ctx, exam, done }: { ctx: Context; exam?: ExamView; done: () => void }) {
  const { room, base } = ctx
  const zone = room.region?.zone ?? india.zone
  const [v, set] = useState<Config>(() =>
    exam
      ? configuration.parse(
          Object.fromEntries(Object.keys(configuration.shape).map((k) => [k, exam[k as keyof Config]]))
        )
      : template('Beginner Trading Test', room)
  )
  const [date, schedule] = useState(() =>
    exam?.scheduled
      ? new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' })
          .format(new Date(exam.scheduled))
          .replace(' ', 'T')
      : ''
  )
  const [error, report] = useState(''),
    [busy, wait] = useState(false)
  const members = useData<User[]>(base + '/members')
  function update(p: Partial<Config>) {
    set({ ...v, ...p })
  }
  const sum = Object.values(v.weights).reduce((n, x) => n + x, 0)
  function group<T extends string>(
    items: readonly T[],
    selected: T[],
    change: (x: T[]) => void,
    label?: (x: T) => string
  ) {
    return (
      <div className="row wrap">
        {items.map((x) => (
          <button
            type="button"
            aria-pressed={selected.includes(x)}
            className={selected.includes(x) ? 'active' : ''}
            key={x}
            onClick={() =>
              change(selected.includes(x) ? selected.filter((y) => y !== x) : [...selected, x])
            }
          >
            {selected.includes(x) ? '✓ ' : ''}
            {label?.(x) ?? x}
          </button>
        ))}
      </div>
    )
  }
  return (
    <form
      className="exam-editor stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        let scheduled = null
        try {
          if (date)
            scheduled = new Date(wall(date.slice(0, 10), date.slice(11, 16), zone) * 1000).toISOString()
        } catch {
          return report('This local time does not exist. Choose another start time.')
        }
        const result = configuration.safeParse({ ...v, scheduled })
        if (!result.success) {
          const issue = result.error.issues[0]
          report([issue.path.join('.'), issue.message].join(' · '))
          return
        }
        wait(true)
        if (
          await save(base + '/exams' + (exam ? '/' + exam.id : ''), result.data, exam ? 'PUT' : 'POST')
        )
          done()
        wait(false)
      }}
    >
      <div className="row wrap">
        <small>{room.name} · Simulated assessment</small>
        <button className="ml-auto" type="button" onClick={done}>
          Cancel
        </button>
      </div>
      <div className="fields">
        <label>
          Template
          <select defaultValue="" onChange={(e) => set(template(e.target.value, room))}>
            <option value="" disabled>
              Choose a template
            </option>
            {Object.keys(templates).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Examination title
          <input required value={v.title} onChange={(e) => update({ title: e.target.value })} />
        </label>
        <label>
          Scheduled start · {zone}
          <input type="datetime-local" value={date} onChange={(e) => schedule(e.target.value)} />
        </label>
      </div>
      <div className="fields">
        {(['description', 'instructions'] as const).map((k) => (
          <label key={k}>
            {k}
            <textarea
              required={k === 'instructions'}
              value={v[k]}
              onChange={(e) => update({ [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <details>
        <summary>
          Assignment · {v.students.length ? v.students.length + ' students' : 'Entire classroom'}
        </summary>
        {members.data ? (
          group(
            members.data.map((u) => u._id),
            v.students,
            (students) => update({ students }),
            (id) => members.data!.find((x) => x._id === id)!.name
          )
        ) : (
          <p>{members.error?.message ?? 'Loading students…'}</p>
        )}
      </details>
      <h4>Timing and trading</h4>
      <div className="fields">
        {(['duration', 'maxTrades', 'maxAttempts', 'minTrades', 'pass'] as const).map((k, i) => (
          <label key={k}>
            {['Minutes', 'Maximum entries', 'Attempts', 'Minimum completed trades', 'Pass mark'][i]}
            <input type="number" value={v[k]} onChange={(e) => update({ [k]: +e.target.value })} />
          </label>
        ))}
        <label>
          Starting capital
          <input
            type="number"
            value={v.capital / 100}
            step={v.currency === 'JPY' ? 1 : 0.01}
            onChange={(e) => update({ capital: Math.round(+e.target.value * 100) })}
          />
        </label>
        {(['currency', 'difficulty', 'visibility'] as const).map((k, i) => (
          <label key={k}>
            {k}
            <select value={v[k]} onChange={(e) => update({ [k]: e.target.value })}>
              {[
                currencies,
                ['Beginner', 'Intermediate', 'Advanced'],
                ['Published', 'Immediate', 'Staff only'],
              ][i].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Scenario
          <select
            value={v.scenario.kind}
            onChange={(e) =>
              update({ scenario: { ...v.scenario, kind: e.target.value as Config['scenario']['kind'] } })
            }
          >
            {kinds.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {(['short', 'hidden', 'autoSubmit', 'square'] as const).map((k, i) => (
          <label key={k}>
            {['Allow shorts', 'Hide scenario', 'Auto-submit at expiry', 'Square off on submission'][i]}
            <input type="checkbox" checked={v[k]} onChange={(e) => update({ [k]: e.target.checked })} />
          </label>
        ))}
      </div>
      <AssessmentEditor base={base} value={v} update={update} />
      <details>
        <summary>Market conditions and permitted tools</summary>
        <div className="fields">
          {(
            ['duration', 'volatility', 'strength', 'volume', 'liquidity', 'spread', 'pullback'] as const
          ).map((k) => (
            <label key={k}>
              {k === 'duration' ? 'Scenario seconds' : k}
              <input
                type="number"
                step="any"
                value={v.scenario[k]}
                onChange={(e) => update({ scenario: { ...v.scenario, [k]: +e.target.value } })}
              />
            </label>
          ))}
        </div>
        <h4>Stocks</h4>
        {group(room.symbols, v.symbols, (symbols) => update({ symbols }))}
        <h4>Order types</h4>
        {group(types, v.orderTypes, (orderTypes) => update({ orderTypes }))}
        <h4>Indicators</h4>
        {group(names, v.indicators, (indicators) => update({ indicators }))}
      </details>
      <details>
        <summary>Risk and behaviour rules · {v.rules.riskPct}% per trade</summary>
        <RuleFields value={v.rules} onChange={(rules) => update({ rules })} exam />
      </details>
      <details>
        <summary>Marking criteria · {sum}/100</summary>
        <div className="fields">
          {(Object.keys(criteria) as (keyof Marks)[]).map((k) => (
            <label key={k}>
              {criteria[k]}
              <input
                type="number"
                min={0}
                max={100}
                value={v.weights[k]}
                onChange={(e) => update({ weights: { ...v.weights, [k]: +e.target.value } })}
              />
            </label>
          ))}
        </div>
      </details>
      {sum !== 100 && <p role="alert">Marks must total 100.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || sum !== 100}>
        {exam ? 'Save changes' : 'Save draft'}
      </button>
    </form>
  )
}
