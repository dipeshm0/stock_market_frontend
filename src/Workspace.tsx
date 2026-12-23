import { useState } from 'react'
import { Mark } from './Login'
import { useApp, client, useData, save, type Login } from './api'
import { Fields, Manage, Modal } from './Manage'
import { Settings, LogOut, ChevronDown } from 'lucide-react'
import type { Room, Branding } from './contracts/contracts'
import './terminal.css'
import { Utilities } from './Reports'
import './report.css'
import { Summary, Terminal } from './Terminal'
export default function Shell({ brand, login }: { brand: Branding; login: Login }) {
  const user = login.user,
    staff = user.role !== 'student'
  const rooms = useData<Room[]>('/rooms', 30000)
  const [dialog, open] = useState(''),
    id = useApp((s) => s.room),
    select = (room: string) => useApp.setState({ room })
  const room =
    rooms.data?.find((r) => r._id === id) ?? rooms.data?.find((r) => !r.archived) ?? rooms.data?.[0]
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
          {room && <Utilities ctx={{ user, room, base: '/rooms/' + room._id }} />}
          {staff && (
            <button title="Workspace settings" onClick={() => open('manage')}>
              <Settings />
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
            <button className="primary" onClick={() => open('manage')}>
              Workspace settings
            </button>
          )}
        </div>
      )}
      {dialog === 'manage' && staff && (
        <Manage rooms={rooms.data || []} user={user} select={select} close={() => open('')} />
      )}
      {dialog === 'account' && (
        <Modal title={user.name} close={() => open('')}>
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
