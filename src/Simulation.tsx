import { useEffect, useRef, useState } from 'react'
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  createChart,
  type UTCTimestamp,
} from 'lightweight-charts'
import { BookOpen, ChevronRight, Search } from 'lucide-react'
import { calculate, type Study } from './contracts/analysis'
import { Modal } from './Manage'
import { api, save, useData } from './api'
import { useLive, frameName, type Context } from './live'
import { format } from './contracts/region'
import type { Candle } from './contracts/contracts'
import {
  lesson,
  stages,
  outcomes,
  type Definition,
  type Lesson,
  type Match,
} from './contracts/simulation'
import { scenario, type Scenario } from './contracts/scenario'
import './simulation.css'

type Drill = {
  token: string
  bars: Candle[]
  cursor: number
  id?: string
  correct?: boolean
  ready: boolean
  outcome?: string
  formation?: number
}
function StudyReadings({ drill }: { drill: Drill }) {
  const end = drill.formation ?? drill.cursor
  const visible = drill.bars.slice(0, end)
  return (
    <details>
      <summary>Indicator readings at bar {end}</summary>
      <div className="metrics">
        {(
          [
            ['RSI', 14],
            ['EMA', 12],
            ['EMA', 26],
            ['VWAP', 1],
            ['SMA', 50],
            ['SMA', 200],
            ['MACD', 12],
            ['Bollinger Bands', 20],
          ] as const
        ).map(([name, period]) => {
          const study: Study = {
            name,
            period,
            slow: 26,
            signal: 9,
            factor: 2,
            enabled: true,
            width: 1,
            color: '#5788ff',
            id: 'preview',
          }
          const readings = calculate(visible, study, 'UTC').map((line) => line.at(-1))
          return (
            <div key={name + period} className="stat">
              {name} {period > 1 ? period : ''}
              <b>
                {readings.map((v) => (v != null && Number.isFinite(v) ? v.toFixed(2) : '—')).join(' / ')}
              </b>
            </div>
          )
        })}
      </div>
      <small>
        A dash indicates insufficient bars. Readings use only the visible exercise candles up to the
        selected bar.
      </small>
    </details>
  )
}
function Example({ drill }: { drill: Drill }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!host.current) return
    const chart = createChart(host.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: '#0e141d' }, textColor: '#aec1d9' },
      grid: { vertLines: { color: '#182331' }, horzLines: { color: '#182331' } },
      timeScale: { timeVisible: true, secondsVisible: true },
      rightPriceScale: { scaleMargins: { top: 0.1, bottom: 0.25 } },
    })
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: '#22c69b',
      downColor: '#f35c75',
      borderVisible: false,
      wickUpColor: '#22c69b',
      wickDownColor: '#f35c75',
    })
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: 'volume',
      priceFormat: { type: 'volume' },
      priceLineVisible: false,
      lastValueVisible: false,
    })
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } })
    candles.setData(
      drill.bars.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open / 100,
        close: c.close / 100,
        low: c.low / 100,
        high: c.high / 100,
      }))
    )
    volume.setData(
      drill.bars.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? '#237361' : '#783945',
      }))
    )
    chart.timeScale().fitContent()
    return () => chart.remove()
  }, [drill])
  const c = drill.bars.at(-1)!
  return (
    <>
      <div
        className="lab-chart"
        ref={host}
        role="img"
        aria-label="Synthetic five-second price and volume chart"
      />
      <small>
        O {(c.open / 100).toFixed(2)} · H {(c.high / 100).toFixed(2)} · L {(c.low / 100).toFixed(2)} · C{' '}
        {(c.close / 100).toFixed(2)} · Vol {c.volume}
      </small>
    </>
  )
}
function Notes({ item }: { item: Definition }) {
  return (
    <div className="lab-notes">
      <h3>{item.name}</h3>
      <small>
        {item.category} · {item.direction} · {item.difficulty}
      </small>
      <p>{item.description}</p>
      <details open>
        <summary>Confirmation and invalidation</summary>
        {item.confirmation} {item.invalidation}
      </details>
      <details>
        <summary>Volume and common mistakes</summary>
        {item.volume} {item.mistake}
      </details>
      <details>
        <summary>Example trade plan</summary>For a paper exercise, mark a possible entry after
        confirmation, a stop beyond the opposite swing and a target two risk units away. Skip the setup
        if the size exceeds your budget. {item.risk} No outcome is guaranteed.
      </details>
    </div>
  )
}
export function Simulation({ ctx, close }: { ctx: Context; close: () => void }) {
  const staff = ctx.user.role !== 'student',
    base = ctx.base
  const container = useRef<HTMLDivElement>(null)
  const catalog = useData<Definition[]>(base + '/library')
  const [view, tab] = useState('Pattern library'),
    [filter, search] = useState(''),
    [category, group] = useState('Chart')
  const [id, pick] = useState('double-top'),
    [drill, set] = useState<Drill>(),
    [guess, choose] = useState(''),
    [busy, wait] = useState(false),
    [error, report] = useState('')
  useEffect(() => {
    if (!busy && document.activeElement === document.body) container.current?.focus()
  }, [busy])
  const [config, change] = useState<Scenario>(() =>
    scenario.parse({ kind: 'Normal market', symbol: ctx.room.symbols[0] })
  )
  const [task, edit] = useState<Lesson>(() => lesson.parse({ id }))
  const [name, rename] = useState('')
  const saved = useData<{ name: string; config: Scenario }[]>(staff ? base + '/scenarios' : '')
  const connected = useLive((s) => s.connected),
    status = useLive((s) => s.live?.status),
    review = useLive((s) => s.live?.review)
  const log = useData<
    { id: string; symbol: string; at: number; end: number; phase: string; unverified: string[] }[]
  >(staff && status && view === 'Session review' ? base + '/simulation-log' : '', 5000)
  const [windowBars, resize] = useState(45)
  const [results, found] = useState<Match[]>()
  const library = catalog.data ?? []
  const list = library.filter(
    (d) =>
      (view === 'Market events' || d.category !== 'News') &&
      (!category || d.category === category) &&
      d.name.toLowerCase().includes(filter.trim().toLowerCase())
  )
  const item = library.find((d) => d.id === id) ?? list[0]
  const lookup = (key: string) => library.find((d) => d.id === key)
  async function exercise(data: object) {
    wait(true)
    report('')
    try {
      const next = await api<Drill>(base + '/practice', 'POST', data)
      set(next)
      if (next.id) {
        pick(next.id)
        edit({ ...task, id: next.id, bars: lookup(next.id)?.duration ?? 60 })
      }
      choose('')
    } catch (e) {
      report(String(e))
    } finally {
      wait(false)
    }
  }
  function select(d: Definition) {
    pick(d.id)
    edit({ ...task, id: d.id, bars: d.duration })
    set(undefined)
    report('')
  }
  const builder = view === 'Scenario builder' || view === 'Market events'
  const lessons = config.lessons ?? []
  const plan = lessons.length && view === 'Scenario builder' ? lessons : [task]
  const update = (x: Partial<Scenario>) => change({ ...config, ...x })
  async function send(store = false) {
    wait(true)
    report('')
    const data = { ...config, lessons: plan }
    try {
      if (store) {
        await api(base + '/scenarios', 'POST', { name, ...data })
        await saved.refetch()
        report('Template saved')
      } else if (
        await save(base + '/control', { ...data, action: 'scenario' }, 'POST', 'Simulation queued')
      )
        report('Queued for ' + ctx.room.name + ' · use the ' + frameName(plan[0].frame) + ' chart')
    } catch (e) {
      report(String(e))
    } finally {
      wait(false)
    }
  }
  function navigate(page: string) {
    tab(page)
    set(undefined)
    report('')
    search('')
    if (page === 'Live detection' && config.symbol === '*') update({ symbol: ctx.room.symbols[0] })
    const cat = page === 'Market events' ? 'News' : category === 'News' ? 'Chart' : category
    group(cat)
    const first = library.find((d) => d.category === cat)
    if (first && cat !== category) select(first)
  }
  const blind = drill && !drill.id
  return (
    <Modal close={close} title="Market simulation">
      <div className="simulation stack" ref={container} tabIndex={-1}>
        <div className="row wrap lab-tabs">
          {[
            'Pattern library',
            ...(staff ? ['Scenario builder', 'Market events', 'Live detection'] : []),
            'Session review',
          ].map((t) => (
            <button
              key={t}
              aria-pressed={view === t}
              className={view === t ? 'active' : ''}
              onClick={() => navigate(t)}
            >
              {t}
            </button>
          ))}
        </div>
        {catalog.isLoading ? (
          <p>Loading exercises…</p>
        ) : catalog.error ? (
          <p role="alert">{catalog.error.message}</p>
        ) : view === 'Session review' ? (
          <>
            {log.data?.map((x, i) => (
              <p key={i}>
                {format(ctx.room.region).time(x.at)} – {format(ctx.room.region).time(x.end)} · {x.symbol}{' '}
                · {lookup(x.id)?.name} · {x.phase}
                {!!x.unverified.length &&
                  ' · Formation unverified or incomplete on ' + x.unverified.join(', ')}
              </p>
            ))}
            {staff && (
              <button
                disabled={status !== 'ended'}
                onClick={() => save(base + '/control', { action: 'reveal' })}
              >
                Reveal completed exercises to the classroom
              </button>
            )}
            {review?.length ? (
              review.map((k, i) => lookup(k) && <Notes key={i} item={lookup(k)!} />)
            ) : (
              <p>No completed exercises have been released for this session.</p>
            )}
          </>
        ) : view === 'Live detection' ? (
          <>
            <p>
              Scan completed bars for overlapping formations. The fit score measures shape similarity and
              gives no probability of success.
            </p>
            <div className="row wrap">
              <select
                aria-label="Instrument"
                value={config.symbol}
                onChange={(e) => update({ symbol: e.target.value })}
              >
                {ctx.room.symbols.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <select
                aria-label="Scan timeframe"
                value={task.frame}
                onChange={(e) => edit({ ...task, frame: +e.target.value })}
              >
                {[5, 15, 30, 60, 180, 300].map((v) => (
                  <option key={v} value={v}>
                    {frameName(v)}
                  </option>
                ))}
              </select>
              <label>
                Formation bars
                <input
                  type="number"
                  min={18}
                  max={270}
                  value={windowBars}
                  onChange={(e) => resize(+e.target.value)}
                />
              </label>
              <label>
                Tolerance
                <input
                  type="number"
                  min=".01"
                  max=".25"
                  step=".01"
                  value={task.tolerance}
                  onChange={(e) => edit({ ...task, tolerance: +e.target.value })}
                />
              </label>
              <button
                className="primary"
                disabled={!status}
                onClick={async () => {
                  try {
                    found(
                      await api<Match[]>(
                        base +
                          '/detections?symbol=' +
                          config.symbol +
                          '&frame=' +
                          task.frame +
                          '&window=' +
                          windowBars +
                          '&tolerance=' +
                          task.tolerance
                      )
                    )
                  } catch (e) {
                    report(String(e))
                  }
                }}
              >
                Scan chart
              </button>
            </div>
            {results?.map((x) => (
              <p key={x.id}>
                {format(ctx.room.region).time(x.time)} · {lookup(x.id)?.name} · {x.status} ·{' '}
                {x.confidence}% fit · {x.zone?.map((v) => format(ctx.room.region).price(v)).join(' – ')}
              </p>
            ))}
            {results && !results.length && (
              <p>No matches. Try another timeframe after more candles close.</p>
            )}
          </>
        ) : (
          <div className="lab-grid">
            <aside className="stack">
              <label className="field">
                <Search />
                <input
                  type="search"
                  aria-label="Search exercises"
                  placeholder="Search exercises"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {view !== 'Market events' && (
                <select
                  aria-label="Pattern category"
                  value={category}
                  onChange={(e) => {
                    group(e.target.value)
                    search('')
                    const next = library.find(
                      (d) => d.category !== 'News' && (!e.target.value || d.category === e.target.value)
                    )
                    if (next) select(next)
                  }}
                >
                  <option value="">All categories</option>
                  {Array.from(
                    new Set(library.filter((x) => x.category !== 'News').map((x) => x.category))
                  ).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              )}
              <small>
                {list.length} {list.length === 1 ? 'exercise' : 'exercises'}
              </small>
              <div className="lab-list">
                {list.map((d) => (
                  <button
                    key={d.id}
                    className={id === d.id && !blind ? 'active' : ''}
                    onClick={() => select(d)}
                  >
                    {d.name}
                    <ChevronRight />
                  </button>
                ))}
                {!list.length && <p>No matching exercises.</p>}
              </div>
              {!builder && category && category !== 'News' && (
                <button disabled={busy} onClick={() => exercise({ action: 'practice', category })}>
                  Practice category
                </button>
              )}
            </aside>
            <section className="stack">
              {item && builder ? (
                <>
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                  {view === 'Scenario builder' && (
                    <>
                      <div className="row wrap">
                        <select
                          aria-label="Scenario templates"
                          value=""
                          onChange={(e) => {
                            const s = saved.data![+e.target.value]
                            change(s.config)
                            rename(s.name + ' copy')
                            const l = s.config.lessons![0]
                            pick(l.id)
                            edit(l)
                            group(lookup(l.id)?.category ?? '')
                          }}
                        >
                          <option value="" disabled>
                            Load or clone template
                          </option>
                          {saved.data?.map(
                            (s, i) =>
                              s.config.lessons && (
                                <option key={i} value={i}>
                                  {s.name}
                                </option>
                              )
                          )}
                        </select>
                        <button
                          disabled={lessons.length >= 12}
                          onClick={() => update({ lessons: [...lessons, task] })}
                        >
                          + Add to sequence
                        </button>
                      </div>
                      {lessons.map((l, i) => (
                        <div key={i} className="row">
                          <b>{i + 1}</b>
                          {lookup(l.id)?.name} · {l.outcome} · {l.bars} × {frameName(l.frame)}{' '}
                          <button
                            className="ml-auto"
                            onClick={() => update({ lessons: lessons.filter((_, j) => j !== i) })}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                      {!!lessons.length && (
                        <small>Only added steps will run. Changes below apply to the next step.</small>
                      )}
                    </>
                  )}
                  <div className="fields">
                    <label>
                      Instrument
                      <select value={config.symbol} onChange={(e) => update({ symbol: e.target.value })}>
                        <option value="*">Whole market</option>
                        {ctx.room.symbols.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Schedule (local)
                      <input
                        type="time"
                        value={config.start ?? ''}
                        onChange={(e) => update({ start: e.target.value || undefined })}
                      />
                    </label>
                    {item.category === 'News' ? (
                      <>
                        <label>
                          Reaction
                          <select
                            value={task.reaction}
                            onChange={(e) =>
                              edit({ ...task, reaction: e.target.value as Lesson['reaction'] })
                            }
                          >
                            {['Expected', 'Opposite', 'Recover', 'Reverse', 'Random'].map((r) => (
                              <option key={r}>{r}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Duration (seconds)
                          <input
                            type="number"
                            min={5}
                            value={config.duration}
                            onChange={(e) => update({ duration: +e.target.value })}
                          />
                        </label>
                        <label>
                          Override signed move (%)
                          <input
                            type="number"
                            placeholder="Automatic"
                            value={config.move ?? ''}
                            onChange={(e) =>
                              update({ move: e.target.value ? +e.target.value : undefined })
                            }
                          />
                        </label>
                      </>
                    ) : (
                      <>
                        <label>
                          Outcome
                          <select
                            value={task.outcome}
                            onChange={(e) =>
                              edit({ ...task, outcome: e.target.value as Lesson['outcome'] })
                            }
                          >
                            {outcomes.map((v) => (
                              <option key={v}>{v}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Difficulty
                          <select
                            value={task.difficulty}
                            onChange={(e) =>
                              edit({ ...task, difficulty: e.target.value as Lesson['difficulty'] })
                            }
                          >
                            {stages.map((v) => (
                              <option key={v}>{v}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Bars
                          <input
                            type="number"
                            min={24}
                            max={360}
                            value={task.bars}
                            onChange={(e) => edit({ ...task, bars: +e.target.value })}
                          />
                        </label>
                        <label>
                          Timeframe
                          <select
                            value={task.frame}
                            onChange={(e) => edit({ ...task, frame: +e.target.value })}
                          >
                            {[5, 15, 30, 60, 180, 300].map((t) => (
                              <option key={t} value={t}>
                                {frameName(t)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Starting price
                          <input
                            type="number"
                            step=".01"
                            placeholder="Current price"
                            value={task.initial ? task.initial / 100 : ''}
                            onChange={(e) =>
                              edit({
                                ...task,
                                initial: e.target.value ? Math.round(+e.target.value * 100) : undefined,
                              })
                            }
                          />
                        </label>
                        <label>
                          Fit tolerance
                          <input
                            type="number"
                            min=".01"
                            max=".25"
                            step=".01"
                            value={task.tolerance}
                            onChange={(e) => edit({ ...task, tolerance: +e.target.value })}
                          />
                        </label>
                        <label>
                          Noise
                          <input
                            type="number"
                            min={0}
                            max={3}
                            step=".1"
                            value={task.noise}
                            onChange={(e) => edit({ ...task, noise: +e.target.value })}
                          />
                        </label>
                      </>
                    )}
                    {(['strength', 'volatility', 'volume', 'liquidity', 'spread'] as const).map((k) => (
                      <label key={k}>
                        {k} ×
                        <input
                          type="number"
                          step=".1"
                          min=".1"
                          max={10}
                          value={config[k]}
                          onChange={(e) => update({ [k]: +e.target.value })}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="row wrap">
                    {view === 'Scenario builder' && (
                      <>
                        <input
                          placeholder="Template name"
                          aria-label="Template name"
                          value={name}
                          onChange={(e) => rename(e.target.value)}
                        />
                        <button disabled={!name.trim() || busy} onClick={() => send(true)}>
                          Save template
                        </button>
                      </>
                    )}
                    <button
                      className="primary"
                      disabled={busy || !connected || !status || status === 'ended'}
                      onClick={() => send()}
                    >
                      Queue in classroom
                    </button>
                  </div>
                  {(!status || status === 'ended' || !connected) && (
                    <p>
                      {!connected
                        ? 'Reconnect to queue an exercise.'
                        : 'Start the classroom market to queue an exercise.'}
                    </p>
                  )}
                </>
              ) : (
                item && (
                  <>
                    {!blind && (
                      <div className="row wrap">
                        <button
                          disabled={busy}
                          onClick={() => exercise({ action: 'example', id, outcome: 'Continuation' })}
                        >
                          Successful example
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => exercise({ action: 'example', id, outcome: 'Failure' })}
                        >
                          Failed example
                        </button>
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => exercise({ action: 'practice', id })}
                        >
                          <BookOpen /> Practice
                        </button>
                      </div>
                    )}
                    {drill && (
                      <>
                        <Example drill={drill} />
                        <StudyReadings drill={drill} />
                        {drill.id ? (
                          <div className="row wrap">
                            <strong>
                              {drill.correct === undefined
                                ? ''
                                : drill.correct
                                  ? 'Correct · '
                                  : 'Review · '}
                              {drill.outcome}
                            </strong>{' '}
                            · formation ends at bar {drill.formation}
                            <button
                              disabled={busy}
                              onClick={() => exercise({ action: 'replay', token: drill.token })}
                            >
                              Replay
                            </button>
                          </div>
                        ) : drill.ready ? (
                          <div className="row wrap">
                            <select
                              aria-label="Identify pattern"
                              value={guess}
                              onChange={(e) => choose(e.target.value)}
                            >
                              <option value="">Identify the formation</option>
                              {library
                                .filter((x) => !category || category === x.category)
                                .map((x) => (
                                  <option key={x.id} value={x.id}>
                                    {x.name}
                                  </option>
                                ))}
                            </select>
                            <button
                              disabled={!guess || busy}
                              onClick={() => exercise({ action: 'answer', token: drill.token, guess })}
                            >
                              Check answer
                            </button>
                          </div>
                        ) : (
                          <button
                            className="primary"
                            disabled={busy}
                            onClick={() =>
                              exercise({ action: 'step', token: drill.token, cursor: drill.cursor })
                            }
                          >
                            Advance replay · bar {drill.cursor}
                          </button>
                        )}
                      </>
                    )}
                    {!blind && <Notes item={item} />}
                  </>
                )
              )}
            </section>
          </div>
        )}
        <small role="status">
          {busy ? 'Loading exercise…' : error || 'Synthetic educational data · virtual trading only'}
        </small>
      </div>
    </Modal>
  )
}
