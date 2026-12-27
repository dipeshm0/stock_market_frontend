import { useEffect, useMemo, useState } from 'react'
import { api, save, useData, notify, client } from './api'
import { useLive, useBalance, type Context } from './live'
import type { User, Room } from './contracts/contracts'
import { criteria, type ExamView, type Marks } from './contracts/exam'
import { format, india } from './contracts/region'
import { Tasks } from './Assessment'
import { ExamEditor } from './ExamEditor'
import { Summary, Terminal } from './Terminal'
import { Modal } from './Manage'
import { ExamMonitor, AttemptReport } from './ExamReport'

function Countdown({ exam: x }: { exam: ExamView }) {
  const anchor = useMemo(() => performance.now(), [x.server])
  const [now, set] = useState(anchor)
  useEffect(() => {
    if (x.status !== 'ACTIVE') return
    const t = setInterval(() => set(performance.now()), 250)
    return () => clearInterval(t)
  }, [x.status])
  const spent = x.status === 'ACTIVE' ? Math.max(0, now - anchor) : 0
  const sec = Math.ceil(Math.max(0, x.remaining - spent) / 1000)
  return (
    <strong className={sec < 60 ? 'down' : ''} role="timer">
      {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')} {x.status === 'PAUSED' ? 'paused' : ''}
    </strong>
  )
}
function Brief({ exam: x, room }: { exam: ExamView; room: Room }) {
  const { money } = format(x.market?.region ?? { ...(room.region ?? india), currency: x.currency })
  return (
    <div className="training-card stack">
      <h3>{x.title}</h3>
      <p>{x.description}</p>
      <b className="pre">{x.instructions}</b>
      <p>
        {x.duration} minutes · {money(x.capital)} · {x.difficulty} ·{' '}
        {x.visibleKind ?? x.scenario?.kind ?? 'Hidden scenario'}
      </p>
      <p>
        Stocks · {x.symbols.join(', ')}
        <br />
        Orders · {x.orderTypes.join(', ')} · {x.short ? 'Shorts allowed' : 'Long only'}
        <br />
        Indicators · {x.indicators.join(', ') || 'None'}
      </p>
      <p>
        Minimum completed trades · {x.minTrades}. · Up to {x.maxTrades} entries and{' '}
        {x.rules.maxPositions} positions. Loss limit {x.rules.lossPct}% · Drawdown {x.rules.drawdownPct}%
        · Risk per entry {x.rules.riskPct}% · Minimum reward 1:{x.rules.minReward} ·{' '}
        {x.rules.mandatoryStop ? 'Stops required' : 'Stops optional'}.
      </p>
      <p>
        {x.square
          ? 'Open positions close on submission.'
          : 'Open positions are valued at the final quote.'}{' '}
        {x.autoSubmit
          ? 'Automatic submission at expiry.'
          : 'At expiry your account freezes until hand-in.'}{' '}
        All attempts share the session deadline.
      </p>
      <h4>Marking criteria · Pass at {x.pass}/100</h4>
      <div className="metrics">
        {(Object.keys(criteria) as (keyof Marks)[]).map((k) => (
          <div className="stat" key={k}>
            {criteria[k]}
            <b>{x.weights[k]}</b>
          </div>
        ))}
      </div>
      <details>
        <summary>Rule responses</summary>
        <p>
          Stock exposure {x.rules.stockPct}% · Total exposure {x.rules.exposurePct}% · Combined risk{' '}
          {x.rules.combinedPct}% · Up to {x.rules.entries} entries in {x.rules.period} simulated seconds.
        </p>
        {Object.entries(x.rules.actions).map(([k, v]) => (
          <p key={k}>
            {k} · {v}
          </p>
        ))}
        <p>Each deduction costs two discipline marks. Below minimum participation the score is zero.</p>
      </details>
    </div>
  )
}
export function ExamHub({ ctx, view, close }: { ctx: Context; view: string; close: () => void }) {
  const staff = ctx.user.role !== 'student',
    url = ctx.base + '/exams'
  const [page, turn] = useState(0),
    [id, pick] = useState(''),
    [edit, editor] = useState(view === 'Create Examination'),
    [detail, inspect] = useState('')
  const query = useData<ExamView[]>(url + '?page=' + page, 10000)
  const selected = useData<ExamView>(id ? url + '/' + id : '', 5000)
  const exam = selected.data,
    path = url + '/' + id
  const list = query.data?.filter((x) =>
    view === 'Live Examination'
      ? ['ACTIVE', 'PAUSED'].includes(x.status)
      : view === 'Examination Results'
        ? ['COMPLETED', 'RESULTS_PUBLISHED', 'ARCHIVED'].includes(x.status) ||
          x.attempts.some((a) => a.score)
        : true
  )
  function enter(aid: string) {
    close()
    location.hash = 'exam/' + ctx.room._id + '/' + id + '/' + aid
  }
  async function start(x: ExamView) {
    try {
      const a = await api<{ attempt: string }>(path + '/begin', 'POST', {
        number: x.attempts.length + 1,
        confirm: true,
      })
      await client.invalidateQueries({ queryKey: [path] })
      enter(a.attempt)
    } catch (e) {
      notify(String(e))
    }
  }
  const control = (action: string) => {
    if (
      ['end', 'archive', 'publish', 'start'].includes(action) &&
      !confirm('Confirm ' + action + ' for this examination?')
    )
      return
    void save(path + '/control', { action, confirm: true })
  }
  const active = exam && ['ACTIVE', 'PAUSED'].includes(exam.status)
  const current = exam?.attempts.find((a) => a.state === 'Trading')
  return (
    <Modal title={view} close={close}>
      {edit && staff ? (
        <ExamEditor ctx={ctx} exam={exam} done={() => editor(false)} />
      ) : !id ? (
        <>
          <div className="row wrap">
            <small>{ctx.room.name}</small>
            {staff && (
              <button className="primary ml-auto" onClick={() => editor(true)}>
                Create Examination
              </button>
            )}
          </div>
          {list?.map((x) => (
            <button className="training-card exam-row" key={x.id} onClick={() => pick(x.id)}>
              <span>
                <b>{x.title}</b>
                <span className="muted block">
                  {x.duration} min ·{' '}
                  {x.scheduled
                    ? format(x.market?.region ?? ctx.room.region).stamp(x.scheduled)
                    : x.difficulty}{' '}
                  {!staff && ' · ' + (x.maxAttempts - x.attempts.length) + ' attempts left'}
                </span>
              </span>
              <span className={x.status === 'ACTIVE' ? 'up' : 'muted'}>
                {x.status.replaceAll('_', ' ')}
              </span>
            </button>
          ))}
          {!list?.length && (
            <p>
              {query.error?.message ??
                (query.isLoading ? 'Loading examinations…' : 'No examinations in this view.')}
            </p>
          )}
          <div className="row">
            <button disabled={!page} onClick={() => turn(page - 1)}>
              Previous
            </button>
            Page {page + 1}
            <button disabled={query.data?.length !== 50} onClick={() => turn(page + 1)}>
              Next
            </button>
          </div>
        </>
      ) : exam ? (
        <>
          <div className="row wrap no-print">
            <button onClick={() => (detail ? inspect('') : pick(''))}>← Back</button>
            <small>{exam.status.replaceAll('_', ' ')}</small>
            {active && <Countdown exam={exam} />}
          </div>
          {detail ? (
            <AttemptReport path={path + '/attempts/' + detail} exam={exam} staff={staff} />
          ) : (
            <>
              {staff && (
                <div className="row wrap">
                  {['DRAFT', 'SCHEDULED'].includes(exam.status) && (
                    <>
                      <button onClick={() => editor(true)}>Edit draft</button>
                      {exam.status === 'DRAFT' && exam.scheduled && (
                        <button onClick={() => control('schedule')}>Schedule</button>
                      )}
                      <button className="primary" onClick={() => control('start')}>
                        Start examination
                      </button>
                    </>
                  )}
                  <button onClick={() => control('duplicate')}>Duplicate</button>
                  {active && (
                    <>
                      <button onClick={() => control(exam.status === 'ACTIVE' ? 'pause' : 'resume')}>
                        {exam.status === 'ACTIVE' ? 'Pause exam' : 'Resume exam'}
                      </button>
                      <button className="down" onClick={() => control('end')}>
                        End examination
                      </button>
                    </>
                  )}
                  {exam.status === 'COMPLETED' && (
                    <button className="primary" onClick={() => control('publish')}>
                      Publish results
                    </button>
                  )}
                  {!active && exam.status !== 'ARCHIVED' && (
                    <button onClick={() => control('archive')}>Archive</button>
                  )}
                </div>
              )}
              {staff && exam.market && <ExamMonitor exam={exam} path={path} inspect={inspect} />}
              <Brief exam={exam} room={ctx.room} />
              {!staff && (
                <>
                  {current ? (
                    <button className="primary" onClick={() => enter(current._id)}>
                      Return to terminal
                    </button>
                  ) : (
                    exam.status === 'ACTIVE' &&
                    exam.attempts.length < exam.maxAttempts && (
                      <button className="primary" onClick={() => start(exam)}>
                        Confirm and begin attempt
                      </button>
                    )
                  )}
                  {exam.attempts.map((a) => (
                    <div className="row wrap" key={a._id}>
                      Attempt {a.number} · {a.state}
                      {a.state === 'Sealed' && (
                        <button
                          onClick={() =>
                            save(path + '/attempts/' + a._id + '/submit', { confirm: true })
                          }
                        >
                          Hand in frozen attempt
                        </button>
                      )}
                      {a.score ? (
                        <button onClick={() => inspect(a._id)}>
                          View report · {a.override?.marks ?? a.score.total}/100
                        </button>
                      ) : (
                        a.state === 'Submitted' && <span>Results withheld</span>
                      )}
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </>
      ) : (
        <p>{selected.error?.message ?? 'Loading examination…'}</p>
      )}
    </Modal>
  )
}
export function ExamTerminal({
  room,
  user,
  id,
  attempt,
  exit,
}: {
  room: Room
  user: User
  id: string
  attempt: string
  exit: () => void
}) {
  const url = '/rooms/' + room._id + '/exams/' + id,
    base = url + '/attempts/' + attempt
  const q = useData<ExamView>(url, 5000),
    x = q.data,
    a = x?.attempts.find((t) => t._id === attempt)
  const m = useLive((s) => s.book?.monitor),
    v = useBalance(x?.market ?? room)
  const [show, set] = useState(false)
  const [tasks, openTasks] = useState(false)
  if (!x?.market || a?.state !== 'Trading')
    return (
      <div className="welcome">
        <h3>{x?.title}</h3>
        <p>
          {q.error?.message ??
            (q.isLoading ? 'Restoring attempt…' : (a?.state ?? 'Attempt unavailable'))}
        </p>
        <button className="primary" onClick={exit}>
          My Examinations
        </button>
      </div>
    )
  const { money } = format(x.market.region)
  const risk =
    m?.combined === null
      ? 'Unknown'
      : (((m?.combined ?? 0) * 100) / Math.max(1, v.equity)).toFixed(2) + '%'
  return (
    <div className="workspace exam-workspace">
      <header className="row">
        <button onClick={() => set(true)}>{x.title}</button>
        <Summary room={x.market} student />
        <Countdown exam={x} />
        <button
          className="primary ml-auto"
          onClick={async () => {
            if (
              confirm('Submit this attempt and stop trading?') &&
              (await save(base + '/submit', { confirm: true }))
            )
              exit()
          }}
        >
          Submit examination
        </button>
      </header>
      <div className="exam-strip row wrap">
        <b>Attempt {a.number}</b>
        {!!x.taskCount && <button onClick={() => openTasks(true)}>Tasks ({x.taskCount})</button>}
        <span>{x.maxTrades - (m?.entries ?? 0)} entries left</span>
        <span>Max loss {money(x.market.maxLoss)}</span>
        <span>Combined risk {risk}</span>
        <button onClick={() => set(true)}>
          {m?.violations.length ?? 0} {m?.violations.length === 1 ? 'flag' : 'flags'} · rules
        </button>
      </div>
      {tasks && (
        <Modal title="Examination tasks" close={() => openTasks(false)}>
          <Tasks base={base} />
        </Modal>
      )}
      <Terminal ctx={{ room: x.market, user, base, exam: x, attempt }} />
      {show && (
        <Modal title="Examination rules" close={() => set(false)}>
          {m?.violations.map((f) => (
            <p key={f.id}>
              {f.category} · {f.action}
            </p>
          ))}
          <Brief exam={x} room={x.market} />
        </Modal>
      )}
    </div>
  )
}
