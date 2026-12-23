import { useState, type FormEvent } from 'react'
import { ArrowLeft, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import type { Room, User } from './contracts/contracts'
import { api, client, notify } from './api'
import './accounts.css'

type View = { mode: 'add' } | { mode: 'edit' | 'delete'; user: User }

export function Accounts({ users, rooms }: { users: User[]; rooms: Room[] }) {
  const [view, setView] = useState<View>()
  const [role, filter] = useState('all')
  const [search, find] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const selected = view && view.mode !== 'add' ? view.user : undefined
  const assigned = rooms.filter((r) => r.teacher === selected?._id)
  const choices = users.filter((u) => u.role === 'teacher' && u.active && u._id !== selected?._id)
  const directory = users.filter((u) => u.role !== 'admin')
  const visible = directory.filter(
    (u) =>
      (role === 'all' || role === u.role) &&
      (u.name + ' ' + u.email).toLowerCase().includes(search.trim().toLowerCase())
  )
  function open(next?: View) {
    setError('')
    setView(next)
  }
  async function run(action: () => Promise<void>) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete the request')
    } finally {
      setPending(false)
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!view) return
    const data = new FormData(event.currentTarget)
    void run(async () => {
      const path = selected ? '/users/' + selected._id : '/users'
      if (view.mode === 'delete') {
        await api(path, 'DELETE', { replacement: data.get('replacement') || undefined })
      } else {
        const fields = {
          name: data.get('name'),
          email: data.get('email'),
          password: data.get('password') || undefined,
        }
        if (view.mode === 'add') await api(path, 'POST', { ...fields, role: data.get('role') })
        else await api(path, 'PATCH', { ...fields, active: data.get('active') === 'true' })
      }
      await client.invalidateQueries()
      if (view.mode !== 'delete') {
        find('')
        filter('all')
      }
      open()
      notify(
        view.mode === 'add'
          ? 'Account created'
          : view.mode === 'edit'
            ? 'Account updated'
            : 'Account deleted'
      )
    })
  }

  return (
    <section className="accounts stack">
      {view ? (
        <form key={view.mode} className="stack" onSubmit={submit}>
          <div className="row">
            <button type="button" disabled={pending} onClick={() => open()}>
              <ArrowLeft />
              Accounts
            </button>
            <h4>
              {view.mode === 'add'
                ? 'Add account'
                : (view.mode === 'edit' ? 'Edit ' : 'Delete ') + selected?.role}
            </h4>
          </div>
          {view.mode === 'delete' ? (
            <>
              <div className="account-warning stack">
                <strong>
                  Delete {view.user.name} ({view.user.email})?
                </strong>
                <p>
                  This permanently removes sign-in access and ends all sessions.{' '}
                  {view.user.role === 'student' && 'The student will be removed from every classroom. '}
                  Past trading records and report names will be kept.
                </p>
                {assigned.length > 0 && (
                  <>
                    <p>
                      Assigned classrooms including archives · {assigned.map((r) => r.name).join(', ')}
                    </p>
                    {choices.length ? (
                      <label>
                        Transfer classrooms to
                        <select name="replacement" required defaultValue="">
                          <option value="" disabled>
                            Choose an active teacher
                          </option>
                          {choices.map((u) => (
                            <option key={u._id} value={u._id}>
                              {u.name} · {u.email}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <p role="alert">
                        Add or activate another teacher first to take over these classrooms.
                      </p>
                    )}
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="fields">
                <label>
                  Full name
                  <input
                    name="name"
                    defaultValue={selected?.name}
                    required
                    minLength={2}
                    maxLength={90}
                    autoComplete="off"
                  />
                </label>
                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    defaultValue={selected?.email}
                    required
                    maxLength={180}
                    autoComplete="off"
                  />
                </label>
              </div>
              <div className="fields">
                {view.mode === 'add' ? (
                  <label>
                    Role
                    <select name="role" defaultValue={role === 'student' ? 'student' : 'teacher'}>
                      <option value="teacher">Teacher</option>
                      <option value="student">Student</option>
                    </select>
                  </label>
                ) : (
                  <label>
                    Account status
                    <select name="active" defaultValue={String(view.user.active)}>
                      <option value="true">Active</option>
                      <option value="false">Inactive</option>
                    </select>
                  </label>
                )}
                <label>
                  {selected ? 'New password (optional)' : 'Password'}
                  <input
                    type="password"
                    name="password"
                    required={!selected}
                    minLength={12}
                    maxLength={128}
                    placeholder={
                      selected ? 'Leave blank to keep current password' : 'At least 12 characters'
                    }
                    autoComplete="new-password"
                  />
                </label>
              </div>
              {selected && <p>Saving changes signs this {selected.role} out on all devices.</p>}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="row justify-end">
            <button type="button" disabled={pending} onClick={() => open()}>
              Cancel
            </button>
            <button
              className={view.mode === 'delete' ? 'account-danger' : 'primary'}
              disabled={pending || (view.mode === 'delete' && !!assigned.length && !choices.length)}
            >
              {pending
                ? 'Saving…'
                : view.mode === 'delete'
                  ? 'Delete account'
                  : view.mode === 'edit'
                    ? 'Save changes'
                    : 'Create account'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="row wrap account-toolbar">
            <div className="field">
              <Search />
              <input
                aria-label="Search accounts"
                placeholder="Search name or email"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
            </div>
            <select aria-label="Filter accounts" value={role} onChange={(e) => filter(e.target.value)}>
              <option value="all">All roles</option>
              <option value="teacher">Teachers</option>
              <option value="student">Students</option>
            </select>
            <button className="primary" onClick={() => open({ mode: 'add' })}>
              <Plus />
              Add account
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          {!visible.length && (
            <p className="empty">
              {directory.length ? 'No matching accounts' : 'Add your first teacher or student.'}
            </p>
          )}
          <div className="account-list">
            {visible.map((u) => (
              <article key={u._id} className="account-item" aria-label={u.name}>
                <div className="account-info">
                  <div className="row wrap">
                    <b>{u.name}</b>
                    <span className="tag">{u.role}</span>
                    <span className={u.active ? 'up' : 'muted'}>{u.active ? 'Active' : 'Inactive'}</span>
                  </div>
                  <p>{u.email}</p>
                </div>
                <div className="row wrap account-actions">
                  <button onClick={() => open({ mode: 'edit', user: u })} disabled={pending}>
                    <Pencil />
                    Edit
                  </button>
                  <button
                    disabled={pending}
                    onClick={() =>
                      run(async () => {
                        await api('/users/' + u._id, 'PATCH', { active: !u.active })
                        await client.invalidateQueries()
                        notify(u.active ? 'Account deactivated' : 'Account activated')
                      })
                    }
                  >
                    {u.active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    disabled={pending}
                    onClick={() =>
                      run(async () => {
                        const { token } = await api<{ token: string }>(
                          '/users/' + u._id + '/reset',
                          'POST'
                        )
                        prompt('Send privately · single use · expires in 15 minutes', token)
                      })
                    }
                  >
                    Issue reset code
                  </button>
                  <button
                    className="down"
                    disabled={pending}
                    onClick={() => open({ mode: 'delete', user: u })}
                  >
                    <Trash2 />
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
