import { useEffect, useState } from 'react'
import { AlertTriangle, Download, ShieldCheck, RotateCcw } from 'lucide-react'
import { api, client, notify, request, useData } from './api'
import type { User } from './contracts/contracts'
import {
  Check,
  Metrics,
  SelectBatch,
  sum,
  useAction,
  when,
  type Context,
  type Counts,
  type Overview,
} from './DataShared'

type Backup = {
  _id: string
  createdAt: string
  actor: string
  status: string
  reason: string
  scope: { room?: string; batch?: string }
  counts: Counts
  size: number
  verified: string
  checksum: string
  version: string
  schemaVersion: number
}
type Preview = {
  id: string
  expires: string
  phrase: string
  name: string
  target: string
  options: { type: string; deleteOrphans?: boolean; student?: string }
  scope: Backup['scope']
  remove: Counts
  insert: Counts
  keep: Counts
  update: Counts
  blockers: string[]
  capital?: number
  affectedStudents: number
  affectedTeachers: number
  trading: number
  exams: number
  shared: number
  orphanCount: number
  activeMarkets: number
  activeExams: number
}
type Job = {
  _id: string
  actor: string
  backup: string
  type: string
  stage: string
  progress: number
  createdAt: string
  finished?: string
  plan: Preview
  deleted: Counts
  restored: Counts
  error?: string
  recovery?: string
}
function Breakdown({ plan: p }: { plan: Preview }) {
  const names = [...new Set([p.remove, p.keep, p.update, p.insert].flatMap((c) => Object.keys(c)))]
  return (
    <div className="data-table">
      <table>
        <thead>
          <tr>
            <th>Collection</th>
            <th>Remove</th>
            <th>Change</th>
            <th>Keep</th>
            <th>Restore</th>
          </tr>
        </thead>
        <tbody>
          {names.map((k) => (
            <tr key={k}>
              <td>{k}</td>
              {[p.remove, p.update, p.keep, p.insert].map((c, i) => (
                <td key={i}>{c[k] ?? 0}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function Summary({ job: j }: { job: Job }) {
  const { run, busy, notice } = useAction()
  const [password, set] = useState(''),
    [text, type] = useState('')
  return (
    <div className="stack">
      <b>
        {j.type} · {j.plan.target} · {j.stage.replaceAll('_', ' ')}
      </b>
      <progress value={j.progress} max="100" aria-label="Job progress" />
      <p>
        {j.progress}% · {sum(j.deleted)} removed · {sum(j.restored)} restored · {sum(j.plan.keep)}{' '}
        preserved in scope
      </p>
      <p>
        Operation {j._id}
        <br />
        Administrator {j.actor}
        <br />
        Backup {j.backup}
        <br />
        {when(j.createdAt)}
        {j.finished &&
          ' · ' + ((Date.parse(j.finished) - Date.parse(j.createdAt)) / 1000).toFixed(1) + ' s'}{' '}
        · Recovery {j.recovery ?? 'pending'}
      </p>
      {j.stage === 'COMPLETED' && <b className="up">Completed · integrity checked</b>}
      {j.error && <p role="alert">{j.error}</p>}
      {j.stage === 'RECOVERY_REQUIRED' && (
        <>
          <p>
            The affected scope remains locked. Resolve the reported cause before resuming this authorized
            job from its last committed checkpoint.
          </p>
          <label>
            Administrator password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <label>
            Type RESUME JOB
            <input value={text} onChange={(e) => type(e.target.value)} />
          </label>
          <button
            disabled={busy || !password || text !== 'RESUME JOB'}
            onClick={() =>
              run(async () => {
                await api('/data/jobs/' + j._id + '/resume', 'POST', {
                  password,
                  confirm: text,
                  acknowledge: true,
                })
                set('')
                type('')
                await client.invalidateQueries()
              })
            }
          >
            Resume confirmed operation
          </button>
          {notice}
        </>
      )}
      <details>
        <summary>Reviewed records</summary>
        <Breakdown plan={j.plan} />
      </details>
    </div>
  )
}
function Progress({ id }: { id: string }) {
  const [done, set] = useState(false)
  const job = useData<Job>('/data/jobs/' + id, done ? undefined : 1000)
  useEffect(() => {
    if (job.data?.finished && !done) {
      set(true)
      void client.invalidateQueries()
    }
  }, [job.data?.finished, done])
  if (job.error) return <p role="alert">{job.error.message} · Check Reset History before retrying.</p>
  return job.data ? <Summary job={job.data} /> : <p role="status">Checking operation status…</p>
}
function Review({ p, back }: { p: Preview; back: () => void }) {
  const { run, busy, notice } = useAction()
  const [backup, store] = useState<Backup>(),
    [password, set] = useState(''),
    [typed, type] = useState(''),
    [name, enter] = useState(''),
    [ack, agree] = useState(false),
    [orphans, allow] = useState(false),
    [job, start] = useState('')
  const [expired, expire] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => expire(true), Math.max(0, Date.parse(p.expires) - Date.now()))
    return () => clearTimeout(timer)
  }, [p.expires])
  const restore = p.options.type === 'RESTORE',
    global = !p.scope.room && !p.scope.batch
  const blocked = expired || !!p.blockers.length
  const ready =
    !busy &&
    !blocked &&
    backup?.status === 'VERIFIED' &&
    !!password &&
    ack &&
    typed === p.phrase &&
    (!global || name === p.name) &&
    (!p.options.deleteOrphans || orphans)
  if (job) return <Progress id={job} />
  return (
    <>
      <div className="data-warning stack">
        <div className="row">
          <AlertTriangle />
          <b>
            {p.options.type} · {p.target}
          </b>
        </div>
        {p.options.student && <p>Student ID {p.options.student}</p>}
        <p>
          {sum(p.remove)} records will be permanently removed and {sum(p.update)} changed across{' '}
          {new Set([...Object.keys(p.remove), ...Object.keys(p.update), ...Object.keys(p.insert)]).size}{' '}
          collections.{' '}
          {restore &&
            'Current operational data in this scope will be replaced. Matching accounts keep their credentials. Removed memberships invalidate sessions. Recovered accounts start disabled.'}
        </p>
        {p.options.student && (
          <p>Restoring this backup replaces the whole classroom, including other students’ records.</p>
        )}
        {p.capital && <b>New practice capital · {(p.capital / 100).toLocaleString()}</b>}
        <p>
          Administrator accounts, branding, security logs, reset history and verified backups remain.
          Recovery requires a valid backup and the institute’s private key.
        </p>
      </div>
      <Metrics
        counts={{
          Students: p.affectedStudents,
          Teachers: p.affectedTeachers,
          'Trading records': p.trading,
          'Exam records': p.exams,
          'Protected students': p.shared,
          'Active markets': p.activeMarkets,
          'Active or scheduled exams': p.activeExams,
        }}
      />
      <Breakdown plan={p} />
      {p.blockers.map((m) => (
        <p key={m} role="alert">
          {m}
        </p>
      ))}
      {expired && <p role="alert">Preview expired. Review the current records again.</p>}
      {!expired && <p>Preview expires {when(p.expires)}</p>}
      <button disabled={busy} onClick={back}>
        Back to selection
      </button>
      {!backup ? (
        <button
          className="primary"
          disabled={busy || blocked}
          onClick={() =>
            run(async () => {
              const file = await api<Backup>('/data/preview/' + p.id + '/backup', 'POST', {})
              store(file)
            })
          }
        >
          <ShieldCheck />
          Create and verify backup
        </button>
      ) : (
        <>
          <b className="up">Backup verified · {backup._id}</b>
          <Check value={ack} change={agree}>
            I reviewed the affected records and approve these changes.
          </Check>
          {p.options.deleteOrphans && (
            <Check value={orphans} change={allow}>
              Permanently delete {p.orphanCount} eligible student accounts.
            </Check>
          )}
          <label>
            Administrator password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {global && (
            <label>
              Type the institute name “{p.name}”
              <input autoComplete="off" value={name} onChange={(e) => enter(e.target.value)} />
            </label>
          )}
          <label>
            Type {p.phrase}
            <input
              autoComplete="off"
              value={typed}
              onPaste={(e) => e.preventDefault()}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button
            className="data-danger"
            disabled={!ready}
            onClick={() =>
              run(async () => {
                set('')
                const result = await api<{ id: string }>('/data/preview/' + p.id + '/execute', 'POST', {
                  password,
                  acknowledge: true,
                  confirm: typed,
                  name,
                  ...(orphans && { confirmOrphans: true }),
                })
                start(result.id)
              })
            }
          >
            {restore ? 'Restore verified data' : 'Execute reset'}
          </button>
        </>
      )}
      {notice}
    </>
  )
}
export function Reset({ ctx, source, cancel }: { ctx: Context; source?: Backup; cancel?: () => void }) {
  const kind = source
    ? 'RESTORE'
    : ctx.page === 'batch-reset'
      ? 'BATCH'
      : ctx.page === 'trading-reset'
        ? 'TRADING'
        : 'FACTORY'
  const [scope, choose] = useState(kind === 'BATCH' ? 'Batch' : 'Classroom'),
    [room, pick] = useState(''),
    [batch, select] = useState(''),
    [student, enrol] = useState('')
  const [deleteResults, remove] = useState(false),
    [deleteOrphans, drop] = useState(false),
    [replace, accept] = useState(false)
  const [capital, set] = useState(String(ctx.brand.capital / 100))
  const members = useData<User[]>(scope === 'Student' && room ? '/rooms/' + room + '/members' : '')
  const [preview, show] = useState<Preview>()
  const { busy, notice, run } = useAction()
  const trading = kind === 'TRADING'
  const options = trading
    ? {
        type: kind,
        capital: Math.round(Number(capital) * 100),
        ...(scope === 'Batch' ? { batch } : { room }),
        ...(scope === 'Student' && { student }),
      }
    : kind === 'BATCH'
      ? { type: kind, batch, deleteResults, deleteOrphans }
      : source
        ? { type: kind, source: source._id, strategy: 'REPLACE_SCOPE' }
        : { type: kind }
  const allowed = trading
    ? Number(capital) > 0 && (scope === 'Batch' ? batch : room && (scope !== 'Student' || student))
    : kind === 'BATCH'
      ? batch
      : source
        ? replace
        : true
  if (preview) return <Review p={preview} back={() => show(undefined)} />
  return (
    <>
      <div className="data-warning stack">
        <div className="row">
          <AlertTriangle />
          <b>
            {source
              ? 'Restore from ' + when(source.createdAt)
              : kind === 'FACTORY'
                ? 'Reset the entire institute'
                : trading
                  ? 'Clear practice trading'
                  : 'Remove batch operations'}
          </b>
        </div>
        <p>
          {source
            ? 'Check the backup scope carefully. A second verified backup of current records is required.'
            : kind === 'FACTORY'
              ? 'This removes students, teachers, classrooms, batches, reports, exams, trades and custom market settings. Administrators, branding, built-in content, security logs and backup history survive.'
              : trading
                ? 'Remove practice books, orders, positions, transaction history and mistakes. Memberships and examination evidence remain.'
                : 'Only completed or archived batches are eligible. Classroom settings, reusable templates and frozen final reports remain available.'}
        </p>
      </div>
      {trading && (
        <label>
          Reset scope
          <select
            value={scope}
            onChange={(e) => {
              choose(e.target.value)
              enrol('')
              pick('')
              select('')
            }}
          >
            {['Classroom', 'Student', 'Batch'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      {scope === 'Batch' && (
        <SelectBatch
          value={batch}
          change={select}
          items={ctx.batches.filter((b) =>
            trading ? b.status === 'ACTIVE' : !b.reset && ['COMPLETED', 'ARCHIVED'].includes(b.status)
          )}
        />
      )}
      {trading && scope !== 'Batch' && (
        <label>
          Classroom
          <select
            aria-label="Classroom"
            value={room}
            onChange={(e) => {
              pick(e.target.value)
              enrol('')
            }}
          >
            <option value="">Select a classroom</option>
            {ctx.rooms
              .filter((r) => !r.archived)
              .map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {scope === 'Student' && (
        <label>
          Student
          <select value={student} onChange={(e) => enrol(e.target.value)}>
            <option value="">Select a student</option>
            {members.data?.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name} · {u.email}
              </option>
            ))}
          </select>
        </label>
      )}
      {trading && (
        <label>
          New starting capital
          <input
            type="number"
            step=".01"
            min=".01"
            value={capital}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      )}
      {kind === 'BATCH' && (
        <>
          <button onClick={() => ctx.navigate('batches')}>
            <Download />
            Export final reports in Batch Management
          </button>
          <Check value={deleteResults} change={remove}>
            Delete examination attempts, answers, results and supporting evidence
          </Check>
          <Check value={deleteOrphans} change={drop}>
            Also delete students without other memberships or dependencies
          </Check>
          <p>
            Remaining memberships and retained exam evidence protect shared accounts. Removed memberships
            invalidate existing login sessions.
          </p>
        </>
      )}
      {source && (
        <>
          <p>Scope · {source.scope.batch ?? source.scope.room ?? ctx.brand.name}</p>
          <Check value={replace} change={accept}>
            Replace operational records in this scope. Keep matching accounts and reject identity
            conflicts.
          </Check>
          <button onClick={cancel}>Cancel restore</button>
        </>
      )}
      {notice}
      <button
        className="primary"
        disabled={busy || !allowed}
        onClick={() => run(async () => show(await api<Preview>('/data/preview', 'POST', options)))}
      >
        Review affected records
      </button>
    </>
  )
}
function Pages({ page, set, length }: { page: number; set: (n: number) => void; length: number }) {
  return (
    <div className="row">
      <button disabled={!page} onClick={() => set(page - 1)}>
        Previous
      </button>
      Page {page + 1}
      <button disabled={length < 50} onClick={() => set(page + 1)}>
        Next
      </button>
    </div>
  )
}
export function BackupManager({ ctx, overview: o }: { ctx: Context; overview: Overview }) {
  const [batch, select] = useState(''),
    [source, restore] = useState<Backup>(),
    [page, set] = useState(0)
  const files = useData<Backup[]>('/data/backups?page=' + page)
  const { run, busy, notice } = useAction()
  if (source) return <Reset ctx={ctx} source={source} cancel={() => restore(undefined)} />
  return (
    <>
      <p>
        Encrypted MongoDB storage · {o.retention} days of retention. Keep a downloaded copy and the key
        separately. End active markets and exams in the selected scope before backup.
      </p>
      <SelectBatch items={ctx.batches} value={batch} change={select} empty="Entire institute" />
      <button
        className="primary"
        disabled={!o.keyReady || busy}
        onClick={() =>
          run(async () => {
            await api('/data/backups', 'POST', batch ? { batch } : {})
            set(0)
            await files.refetch()
            notify('Backup created and verified')
          })
        }
      >
        Create encrypted backup
      </button>
      <label>
        Upload a Tickroom backup · up to 64 MiB
        <input
          type="file"
          accept=".tickroom"
          disabled={busy || !o.keyReady}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file)
              void run(async () => {
                if (file.size > 64 * 1024 * 1024) throw Error('File exceeds 64 MiB')
                await api('/data/backups/upload', 'POST', file)
                await files.refetch()
                notify('File verified and added to backup history')
              })
          }}
        />
      </label>
      {notice}
      <h4>Backup history</h4>
      {files.error && <p role="alert">{files.error.message}</p>}
      {!files.data?.length && <p>{files.isLoading ? 'Loading backups…' : 'No backups on this page.'}</p>}
      {files.data?.map((b) => (
        <div className="data-card stack" key={b._id}>
          <div className="row wrap">
            <b>{when(b.createdAt)}</b>
            <small>{b.status}</small>
          </div>
          <p>
            {b.reason} ·{' '}
            {ctx.batches.find((t) => t._id === b.scope?.batch)?.name ??
              b.scope?.batch ??
              b.scope?.room ??
              ctx.brand.name}{' '}
            · {sum(b.counts ?? {})} records
          </p>
          <details>
            <summary>Manifest</summary>
            <p>
              {b._id} · v{b.version} · schema {b.schemaVersion}
              <br />
              Administrator {b.actor}
              <br />
              Last verified {when(b.verified)}
              <br />
              SHA-256 {b.checksum}
            </p>
            <Metrics counts={b.counts ?? {}} />
          </details>
          {b.status === 'VERIFIED' && (
            <div className="row wrap">
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api('/data/backups/' + b._id + '/verify', 'POST', {})
                    await files.refetch()
                    notify('Integrity verified')
                  })
                }
              >
                <ShieldCheck />
                Verify
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const blob = await (await request('/data/backups/' + b._id + '/download')).blob()
                    const a = document.createElement('a')
                    a.href = URL.createObjectURL(blob)
                    a.download = b._id + '.tickroom'
                    a.click()
                    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
                  })
                }
              >
                <Download />
                Download
              </button>
              <button disabled={busy} onClick={() => restore(b)}>
                <RotateCcw />
                Restore
              </button>
            </div>
          )}
        </div>
      ))}
      <Pages page={page} set={set} length={files.data?.length ?? 0} />
    </>
  )
}
export function History() {
  const [page, set] = useState(0),
    [query, search] = useState(''),
    [type, filter] = useState('')
  const jobs = useData<Job[]>(
    '/data/jobs?page=' + page + '&q=' + encodeURIComponent(query) + (type ? '&type=' + type : ''),
    5000
  )
  return (
    <>
      <div className="fields">
        <label>
          Search operations
          <input
            type="search"
            placeholder="Name, ID or status"
            maxLength={80}
            value={query}
            onChange={(e) => {
              search(e.target.value)
              set(0)
            }}
          />
        </label>
        <label>
          Operation
          <select
            value={type}
            onChange={(e) => {
              filter(e.target.value)
              set(0)
            }}
          >
            <option value="">All operations</option>
            {['TRADING', 'BATCH', 'FACTORY', 'RESTORE'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      {jobs.error && <p role="alert">{jobs.error.message}</p>}
      {!jobs.data?.length && <p>{jobs.isLoading ? 'Loading jobs…' : 'No matching operations.'}</p>}
      {jobs.data?.map((j) => (
        <div className="data-card" key={j._id}>
          <Summary job={j} />
        </div>
      ))}
      <Pages page={page} set={set} length={jobs.data?.length ?? 0} />
    </>
  )
}
