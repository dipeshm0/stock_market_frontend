import { lazy, Suspense, useState } from 'react'
import { Mark } from './Login'
import { useApp, client, useData, save, type Login } from './api'
import { Fields, Manage, Modal } from './Manage'
import { ExamHub, ExamTerminal } from './Exams'
import { useLocation } from 'react-router-dom'
import { Insights } from './Insights'
import './training.css'
import './settings.css'
import { TradingRules } from './Rules'
import { BookOpen, Settings, LogOut, ChevronDown } from 'lucide-react'
import { SettingsDrawer, settingsFor, useSettingsSelection } from './SettingsDrawer'
import type { Room, Branding } from './contracts/contracts'
import './terminal.css'
import { Utilities } from './Reports'
import './report.css'
import { Summary, Terminal } from './Terminal'
const DataManagement = lazy(() => import('./DataManagement'))
const Simulation = lazy(() => import('./Simulation').then((m) => ({ default: m.Simulation })))
export default function Shell({ brand, login }: { brand: Branding; login: Login }) {
  const user = login.user,
    staff = user.role !== 'student'
  const hash = useLocation().hash.split('/')
  const rooms = useData<Room[]>('/rooms', 30000)
  const [dialog, open] = useState(''),
    id = useApp((s) => s.room),
    select = (room: string) => useApp.setState({ room })
  const room =
    rooms.data?.find((r) => r._id === id) ?? rooms.data?.find((r) => !r.archived) ?? rooms.data?.[0]
  const groups = settingsFor(user.role, !!room)
  const [selected, remember] = useSettingsSelection(user._id)
  const page = groups.flatMap((group) => group.children).find((item) => item.id === dialog)
  const close = () => open('')
  function navigate(destination = '') {
    if (destination) remember(destination)
    open(destination)
  }
  if (
    !staff &&
    hash[0] === '#exam' &&
    hash.length === 4 &&
    hash.slice(1).every((x) => /^[a-f0-9-]{36}$/.test(x))
  ) {
    const chosen = rooms.data?.find((r) => r._id === hash[1])
    if (rooms.isLoading) return <div className="welcome">Restoring classroom…</div>
    if (chosen)
      return (
        <ExamTerminal
          room={chosen}
          user={user}
          id={hash[2]}
          attempt={hash[3]}
          exit={() => {
            select(chosen._id)
            location.hash = ''
            navigate('my-exams')
          }}
        />
      )
  }
  function leave() {
    useApp.setState({ login: undefined, room: '' })
    client.clear()
  }
  return (
    <div className="workspace">
      <header className="row">
        <Mark brand={brand} />
        <select
          className="room"
          value={room?._id}
          aria-label="Classroom"
          onChange={(e) => select(e.target.value)}
        >
          {rooms.data?.map((r) => (
            <option value={r._id} key={r._id}>
              {r.name}
            </option>
          ))}
        </select>
        {room && <Summary room={room} student={!staff} />}
        <div className="ml-auto row">
          {room && (
            <button
              title="Market simulation"
              aria-label="Market simulation"
              onClick={() => open('simulation')}
            >
              <BookOpen />
            </button>
          )}
          {room && <Utilities ctx={{ user, room, base: '/rooms/' + room._id }} />}
          {groups.length > 0 && (
            <button
              title="Workspace settings"
              aria-label="Settings"
              aria-haspopup="dialog"
              aria-expanded={dialog === 'settings'}
              onClick={() => open('settings')}
            >
              <Settings aria-hidden="true" />
            </button>
          )}
          <button className="profile" onClick={() => open('account')}>
            <b>
              {user.name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')}
            </b>
            <ChevronDown />
          </button>
        </div>
      </header>
      {room ? (
        <Terminal key={room._id} ctx={{ user, room, base: '/rooms/' + room._id }} />
      ) : (
        <div className="welcome">
          {rooms.isLoading
            ? 'Loading classrooms…'
            : rooms.error?.message ||
              (staff ? 'Create a classroom to begin.' : 'Your teacher can enrol you in a classroom.')}
          {staff && (
            <button className="primary" aria-haspopup="dialog" onClick={() => open('settings')}>
              Workspace settings
            </button>
          )}
        </div>
      )}

      {dialog === 'simulation' && room && (
        <Suspense fallback={<div role="status">Opening market simulation…</div>}>
          <Simulation ctx={{ room, user, base: '/rooms/' + room._id }} close={close} />
        </Suspense>
      )}
      {dialog === 'settings' && (
        <SettingsDrawer groups={groups} selected={selected} onDismiss={navigate} />
      )}
      {page?.action === 'data' && user.role === 'admin' && (
        <Modal title={page.label} close={close}>
          <Suspense fallback={<p role="status">Opening data management…</p>}>
            <DataManagement page={page.id} rooms={rooms.data ?? []} brand={brand} navigate={navigate} />
          </Suspense>
        </Modal>
      )}
      {page?.action === 'manage' && (
        <Manage page={page.label} rooms={rooms.data || []} user={user} select={select} close={close} />
      )}
      {room && page?.action === 'exam' && (
        <ExamHub ctx={{ user, room, base: '/rooms/' + room._id }} view={page.label} close={close} />
      )}
      {room && (page?.action === 'analytics' || page?.action === 'mistakes') && (
        <Modal title={page.label} close={close}>
          <Insights
            ctx={{ user, room, base: '/rooms/' + room._id }}
            close={close}
            detail={page.action === 'mistakes'}
          />
        </Modal>
      )}
      {room && page?.action === 'rules' && (
        <Modal title={page.label} close={close}>
          <TradingRules room={room} />
        </Modal>
      )}
      {dialog === 'account' && (
        <Modal title={user.name} close={close}>
          <p>
            {user.email} · {user.role}
          </p>
          <Fields
            initial={{ current: '', password: '' }}
            button="Change password and sign out"
            onSave={async (v) => {
              if (await save('/password', v)) leave()
            }}
          />
          <button
            onClick={async () => {
              if (await save('/logout', {}, 'POST', '')) leave()
            }}
          >
            <LogOut />
            Sign out
          </button>
        </Modal>
      )}
    </div>
  )
}
