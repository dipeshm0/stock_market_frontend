import { useState, type ReactNode } from 'react'
import type { Branding, Room } from './contracts/contracts'
export type Counts = Record<string, number>
export type Batch = {
  _id: string
  name: string
  status: 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED'
  rooms: string[]
  start: string
  end: string
  capital: number
  summary?: Counts
  report?: string
  reset?: string
}
export type Overview = {
  disabled?: boolean
  counts: Counts
  sizes: Counts
  lastBackup?: string
  lastReset?: string
  retention: number
  institute: string
  bytes?: number
  keyReady: boolean
}
export type Props = {
  page: string
  brand: Branding
  rooms: (Room & { batch?: string })[]
  navigate: (page: string) => void
}
export type Context = Props & { batches: Batch[] }
export const when = (value?: string) => (value ? new Date(value).toLocaleString() : 'None recorded')
export const sum = (counts: Counts) => Object.values(counts).reduce((a, b) => a + b, 0)
export function useAction() {
  const [busy, set] = useState(false),
    [error, fail] = useState('')
  async function run(work: () => Promise<void>) {
    if (busy) return
    set(true)
    fail('')
    try {
      await work()
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e))
    } finally {
      set(false)
    }
  }
  return {
    busy,
    run,
    notice: error ? <p role="alert">{error}</p> : busy ? <p role="status">Working…</p> : null,
  }
}
export function SelectBatch({
  items,
  value,
  change,
  empty = 'Select a batch',
}: {
  items: Batch[]
  value: string
  change: (id: string) => void
  empty?: string
}) {
  return (
    <label>
      Batch
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{empty}</option>
        {items.map((b) => (
          <option key={b._id} value={b._id}>
            {b.name} · {b.status} · {b.start}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Check({
  children,
  value,
  change,
}: {
  children: ReactNode
  value: boolean
  change: (v: boolean) => void
}) {
  return (
    <label className="data-check">
      <input type="checkbox" checked={value} onChange={(e) => change(e.target.checked)} />
      {children}
    </label>
  )
}
export function Metrics({ counts }: { counts: Counts }) {
  return (
    <dl className="data-metrics">
      {Object.entries(counts).map(([k, n]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{n.toLocaleString()}</dd>
        </div>
      ))}
    </dl>
  )
}
