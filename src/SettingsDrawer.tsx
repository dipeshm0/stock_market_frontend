import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import {
  ChartCandlestick,
  ChartNoAxesCombined,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  Database,
  Settings,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { Role } from './contracts/contracts'

type MenuItem = {
  id: string
  label: string
  icon?: LucideIcon
  roles: Role[]
  needsRoom?: boolean
  action: 'manage' | 'exam' | 'rules' | 'analytics' | 'mistakes' | 'data'
}

type MenuGroup = {
  id: string
  label: string
  icon: LucideIcon
  children: MenuItem[]
}

const admin: Role[] = ['admin']
const staff: Role[] = ['admin', 'teacher']
const student: Role[] = ['student']
const everyone: Role[] = [...staff, ...student]

const menu: MenuGroup[] = [
  {
    id: 'workspace',
    label: 'Workspace',
    icon: LayoutDashboard,
    children: [
      { id: 'classrooms', label: 'Classrooms', roles: staff, action: 'manage' },
      { id: 'accounts', label: 'Accounts', roles: admin, action: 'manage' },
      { id: 'institute', label: 'Institute Settings', roles: admin, action: 'manage' },
    ],
  },
  {
    id: 'market',
    label: 'Market Management',
    icon: ChartCandlestick,
    children: [
      { id: 'stocks', label: 'Stocks', roles: admin, action: 'manage' },
      { id: 'international', label: 'International Settings', roles: admin, action: 'manage' },
      { id: 'presets', label: 'Market Presets', roles: admin, action: 'manage' },
      { id: 'rules', label: 'Trading Rules', roles: staff, needsRoom: true, action: 'rules' },
    ],
  },
  {
    id: 'examinations',
    label: 'Examinations',
    icon: ClipboardList,
    children: [
      {
        id: 'exam-list',
        label: 'Examination Management',
        roles: staff,
        needsRoom: true,
        action: 'exam',
      },
      { id: 'my-exams', label: 'My Examinations', roles: student, needsRoom: true, action: 'exam' },
      { id: 'create-exam', label: 'Create Examination', roles: staff, needsRoom: true, action: 'exam' },
      { id: 'live-exam', label: 'Live Examination', roles: staff, needsRoom: true, action: 'exam' },
      { id: 'results', label: 'Examination Results', roles: everyone, needsRoom: true, action: 'exam' },
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics & Reports',
    icon: ChartNoAxesCombined,
    children: [
      {
        id: 'behaviour',
        label: 'Behaviour Analytics',
        roles: staff,
        needsRoom: true,
        action: 'analytics',
      },
      {
        id: 'student-mistakes',
        label: 'Student Mistakes',
        roles: staff,
        needsRoom: true,
        action: 'mistakes',
      },
      {
        id: 'insights',
        label: 'Trading Insights',
        roles: student,
        needsRoom: true,
        action: 'analytics',
      },
      { id: 'my-mistakes', label: 'My Mistakes', roles: student, needsRoom: true, action: 'mistakes' },
    ],
  },
  {
    id: 'data',
    label: 'Data Management',
    icon: Database,
    children: [
      { id: 'storage', label: 'Storage Overview', roles: admin, action: 'data' },
      { id: 'batches', label: 'Batch Management', roles: admin, action: 'data' },
      { id: 'trading-reset', label: 'Trading Data Reset', roles: admin, action: 'data' },
      { id: 'batch-reset', label: 'Batch Reset', roles: admin, action: 'data' },
      { id: 'factory-reset', label: 'Factory Reset', roles: admin, action: 'data' },
      { id: 'backups', label: 'Backup & Restore', roles: admin, action: 'data' },
      { id: 'reset-history', label: 'Reset History', roles: admin, action: 'data' },
    ],
  },
  {
    id: 'system',
    label: 'System',
    icon: Settings,
    children: [{ id: 'audit', label: 'Audit Logs', roles: admin, action: 'manage' }],
  },
]

export function settingsFor(role: Role, hasRoom: boolean) {
  return menu
    .map((group) => ({
      ...group,
      children: group.children.filter(
        (item) => item.roles.includes(role) && (hasRoom || !item.needsRoom)
      ),
    }))
    .filter((group) => group.children.length > 0)
}

export function useSettingsSelection(userId: string) {
  const key = 'tickroom.settings.' + userId
  const [selected, select] = useState(() => {
    try {
      return sessionStorage.getItem(key) ?? ''
    } catch {
      return ''
    }
  })
  useEffect(() => {
    try {
      if (!selected) return
      const storage = sessionStorage
      storage.setItem(key, selected)
      // The workspace unmounts on sign-out and session expiry.
      return () => storage.removeItem(key)
    } catch {
      // In-memory selection still works with browser storage disabled.
    }
  }, [key, selected])
  return [selected, select] as const
}

export function SettingsDrawer({
  groups,
  selected,
  onDismiss,
}: {
  groups: MenuGroup[]
  selected: string
  onDismiss: (destination?: string) => void
}) {
  const id = useId()
  const drawer = useRef<HTMLDialogElement>(null)
  const [expanded, expand] = useState<string>()
  const activeGroup = groups.find((group) => group.children.some((item) => item.id === selected))
  const current = expanded ?? (activeGroup ?? groups[0])?.id
  useLayoutEffect(() => {
    const dialog = drawer.current!
    dialog.showModal()
    dialog.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus()
    return () => dialog.close()
  }, [])

  async function dismiss(destination?: string) {
    const dialog = drawer.current!
    if (dialog.classList.contains('closing')) return
    dialog.classList.add('closing')
    // Wait for the panel to leave before mounting the destination dialog.
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished))
    if (dialog.open) onDismiss(destination)
  }

  return (
    <dialog
      ref={drawer}
      aria-labelledby={id}
      className="settings-drawer"
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss()
      }}
    >
      <div className="settings-panel">
        <div className="settings-heading row">
          <h2 id={id}>Settings</h2>
          <button className="ml-auto" aria-label="Close settings" onClick={() => dismiss()}>
            <X aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Settings">
          {groups.map(({ id: groupId, label, icon: Icon, children }) => {
            const open = groupId === current
            const panel = id + '-' + groupId
            return (
              <div key={groupId}>
                <button
                  className="settings-group"
                  aria-expanded={open}
                  aria-controls={panel}
                  onClick={() => expand(open ? '' : groupId)}
                >
                  <Icon aria-hidden="true" />
                  {label}
                  <ChevronRight aria-hidden="true" className="ml-auto" />
                </button>
                <div className="settings-children" id={panel} inert={!open}>
                  <div>
                    {children.map(({ id: childId, label, icon: ChildIcon }) => (
                      <button
                        key={childId}
                        aria-current={selected === childId ? 'page' : undefined}
                        onClick={() => dismiss(childId)}
                      >
                        {ChildIcon && <ChildIcon aria-hidden="true" />}
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </nav>
      </div>
    </dialog>
  )
}
