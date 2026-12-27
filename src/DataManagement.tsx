import { useState } from 'react'
import { ArrowRight, Database, Download, FileText, Plus, ShieldCheck } from 'lucide-react'
import { api, request, useData, notify, client } from './api'
import type { User } from './contracts/contracts'
import { reportPDF } from './reportPDF'
import { downloadCSV } from './Reports'
import { Reset, BackupManager, History } from './DataOperations'
import './data.css'

import {
  Check,
  Metrics,
  useAction,
  when,
  type Props,
  type Overview,
  type Context,
  type Counts,
  type Batch,
} from './DataShared'
function Storage({
  overview: o,
  batches,
  navigate,
}: {
  overview: Overview
  batches: Batch[]
  navigate: Props['navigate']
}) {
  return (
    <>
      <div className="row wrap">
        <Database />
        <h4>Operational records</h4>
        {o.bytes !== undefined && (
          <p className="ml-auto">Estimated BSON size · {(o.bytes / 1048576).toFixed(2)} MiB</p>
        )}
      </div>
      <Metrics counts={o.counts} />
      <div className="fields">
        <div className="data-card">
          <p>Last successful backup</p>
          <b>{when(o.lastBackup)}</b>
          <button onClick={() => navigate('backups')}>
            Backups <ArrowRight />
          </button>
        </div>
        <div className="data-card">
          <p>Last successful reset</p>
          <b>{when(o.lastReset)}</b>
          <button onClick={() => navigate('reset-history')}>
            History <ArrowRight />
          </button>
        </div>
      </div>
      <h4>Historical records by batch</h4>
      <p>
        Counts include memberships, sessions, trading, exams, notifications and frozen report rows.
        Storage excludes indexes and encrypted backup files.
      </p>
      {!batches.length && <p>No batches yet.</p>}
      {[...batches]
        .sort((a, b) => (o.sizes[b._id] ?? 0) - (o.sizes[a._id] ?? 0))
        .map((b) => (
          <div className="row wrap data-line" key={b._id}>
            <b>{b.name}</b>
            <span className="muted">{b.status}</span>
            <strong className="ml-auto">{(o.sizes[b._id] ?? 0).toLocaleString()}</strong>
          </div>
        ))}
      <button onClick={() => navigate('batches')}>
        Manage batches <ArrowRight />
      </button>
    </>
  )
}
function Draft({ ctx, copy, done }: { ctx: Context; copy?: Batch; done: () => void }) {
  const users = useData<User[]>('/users')
  const { run, busy, notice } = useAction()
  const choices = (role: string) => users.data?.filter((u) => u.active && u.role === role) ?? []
  const [assigned, assign] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      ctx.rooms.filter((r) => copy?.rooms.includes(r._id)).map((r) => [r._id, r.teacher])
    )
  )
  const [adopt, set] = useState(false)
  const selected = Object.keys(assigned)
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        void run(async () => {
          await api('/data/batches', 'POST', {
            name: data.get('name'),
            capital: Math.round(Number(data.get('capital')) * 100),
            start: data.get('start'),
            end: data.get('end'),
            students: data.getAll('student'),
            assignments: selected.map((room) => ({ room, teacher: assigned[room], adopt })),
          })
          await client.invalidateQueries()
          notify('Draft created')
          done()
        })
      }}
    >
      <small>{copy ? 'Reuse configuration' : 'New batch'}</small>
      <div className="fields">
        <label>
          Batch name
          <input name="name" required minLength={2} maxLength={90} />
        </label>
        <label>
          Starting capital per student
          <input
            type="number"
            name="capital"
            step=".01"
            min=".01"
            required
            defaultValue={(copy?.capital ?? ctx.brand.capital) / 100}
          />
        </label>
        <label>
          Start date
          <input name="start" type="date" required />
        </label>
        <label>
          End date
          <input name="end" type="date" required />
        </label>
      </div>
      <h4>Classrooms and teachers</h4>
      {!copy && (
        <Check
          value={adopt}
          change={(v) => {
            set(v)
            assign({})
          }}
        >
          Assign existing independent classrooms with their records
        </Check>
      )}
      <p>
        {adopt
          ? 'These classrooms and all their existing memberships and history will belong to this batch. Access pauses until activation.'
          : 'Each selected classroom supplies a fresh copy of its settings. Students and trading records start empty.'}
      </p>
      <div className="data-picker">
        {ctx.rooms
          .filter((r) => !adopt || !r.batch)
          .map((r) => (
            <div className="fields" key={r._id}>
              <Check
                value={!!assigned[r._id]}
                change={(v) => {
                  const next = { ...assigned }
                  if (v) next[r._id] = r.teacher
                  else delete next[r._id]
                  assign(next)
                }}
              >
                {r.name}
              </Check>
              {assigned[r._id] && (
                <select
                  required
                  aria-label={'Teacher for ' + r.name}
                  value={assigned[r._id]}
                  onChange={(e) => assign({ ...assigned, [r._id]: e.target.value })}
                >
                  {choices('teacher').map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        {!ctx.rooms.length && <p>Create a classroom in Workspace settings first.</p>}
      </div>
      <h4>Enrol in all selected classrooms</h4>
      <div className="data-picker">
        {choices('student').map((u) => (
          <label className="data-check" key={u._id}>
            <input type="checkbox" name="student" value={u._id} />
            {u.name} · {u.email}
          </label>
        ))}
        {!choices('student').length && (
          <p>No active students. Enrol students after activation from Classrooms.</p>
        )}
      </div>
      {notice}
      <div className="row">
        <button type="button" onClick={done}>
          Cancel
        </button>
        <button className="primary ml-auto" disabled={busy || !selected.length}>
          Create draft
        </button>
      </div>
    </form>
  )
}
function BatchList(ctx: Context) {
  const [draft, create] = useState<Batch | null | undefined>(),
    [pending, confirm] = useState('')
  const { run, notice, busy } = useAction()
  if (draft !== undefined)
    return <Draft ctx={ctx} copy={draft ?? undefined} done={() => create(undefined)} />
  const next = { DRAFT: 'ACTIVE', ACTIVE: 'COMPLETED', COMPLETED: 'ARCHIVED', ARCHIVED: null }
  const labels = { DRAFT: 'Activate', ACTIVE: 'Complete', COMPLETED: 'Archive', ARCHIVED: '' }
  return (
    <>
      <div className="row wrap">
        <p>Dates are planning dates. You control each transition.</p>
        <button className="primary ml-auto" onClick={() => create(null)}>
          <Plus />
          New batch
        </button>
      </div>
      {notice}
      {!ctx.batches.length && <p>Create a draft from an existing classroom to begin.</p>}
      {ctx.batches.map((b) => (
        <div className="data-card stack" key={b._id}>
          <div className="row wrap">
            <h3>{b.name}</h3>
            <small className="ml-auto">{b.status}</small>
          </div>
          <p>
            {b.start} – {b.end} · {b.rooms.length} classroom(s) · {(b.capital / 100).toLocaleString()}{' '}
            starting capital
          </p>
          <p>
            {ctx.rooms
              .filter((r) => b.rooms.includes(r._id))
              .map((r) => r.name)
              .join(' · ')}
          </p>
          {b.summary && <Metrics counts={b.summary} />}
          {b.reset && (
            <p>Operational records removed on {when(b.reset)}. Final reports remain available.</p>
          )}
          {pending === b._id ? (
            <div className="stack">
              <p>
                {b.status === 'ACTIVE'
                  ? 'Complete this batch? Trading and submissions will close. The final reports will be frozen. End active markets and exams first.'
                  : b.status === 'DRAFT'
                    ? 'Open these classrooms to students?'
                    : 'Archive this completed batch and keep its final reports?'}
              </p>
              <div className="row">
                <button onClick={() => confirm('')}>Cancel</button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api('/data/batches/' + b._id + '/status', 'POST', { status: next[b.status] })
                      confirm('')
                      await client.invalidateQueries()
                      notify('Batch updated')
                    })
                  }
                >
                  Confirm {labels[b.status].toLowerCase()}
                </button>
              </div>
            </div>
          ) : (
            <div className="row wrap">
              {next[b.status] && (
                <button className="primary" onClick={() => confirm(b._id)}>
                  {labels[b.status]}
                </button>
              )}
              <button onClick={() => create(b)}>Reuse settings</button>
              {b.report && (
                <>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const response = await request('/data/batches/' + b._id + '/report')
                        const rows = (await response.text())
                          .trim()
                          .split('\n')
                          .map((line) => JSON.parse(line) as Record<string, unknown>)
                        downloadCSV('batch-' + b._id + '.csv', rows)
                      })
                    }
                  >
                    <Download />
                    Full CSV
                  </button>
                  <button
                    onClick={() =>
                      run(() =>
                        reportPDF(
                          ctx.brand,
                          b.name,
                          { Status: b.status, From: b.start, To: b.end, ...b.summary },
                          true
                        )
                      )
                    }
                  >
                    <FileText />
                    Summary PDF
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      ))}
    </>
  )
}
export default function DataManagement(props: Props) {
  const overview = useData<Overview>(props.page === 'storage' ? '/data/overview' : '/data/info')
  const batches = useData<Batch[]>(overview.data && !overview.data.disabled ? '/data/batches' : '')
  if (overview.error || batches.error)
    return <p role="alert">{overview.error?.message ?? batches.error?.message}</p>
  if (overview.data?.disabled)
    return (
      <p role="alert">
        Data management is disabled. Set <code>TICKROOM_INSTITUTE_ID</code> to the UUID for this
        dedicated database and restart the API. Keep the original UUID if the database is already bound.
      </p>
    )
  if (!overview.data || !batches.data) return <p role="status">Loading institute records…</p>
  const ctx = { ...props, batches: batches.data },
    o = overview.data
  return (
    <div className="data-panel stack">
      <div className="row wrap">
        <ShieldCheck />
        <b>{props.brand.name}</b>
        <span className="muted">{o.institute}</span>
      </div>
      {!o.keyReady && (
        <p role="alert">
          Reset and restore are disabled. Set <code>TICKROOM_BACKUP_KEY</code> to the original 64-digit
          hexadecimal backup key and restart the API.
        </p>
      )}
      {props.page === 'storage' ? (
        <Storage overview={o} batches={ctx.batches} navigate={props.navigate} />
      ) : props.page === 'batches' ? (
        <BatchList {...ctx} />
      ) : props.page === 'backups' ? (
        <BackupManager ctx={ctx} overview={o} />
      ) : props.page === 'reset-history' ? (
        <History />
      ) : (
        <Reset key={props.page} ctx={ctx} />
      )}
    </div>
  )
}
