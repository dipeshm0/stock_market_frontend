import { useEffect } from 'react'
import { create } from 'zustand'
import { io } from 'socket.io-client'
import type { Candle, Room, User } from './contracts/contracts'
import type { Snapshot, Update } from './contracts/live'
import { account, value, type Book, type Order } from './contracts/book'
import { api, notify, useApp } from './api'
import { format } from './contracts/region'
import { client } from './api'
export const pct = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%'
export const tone = (n: number) => (n < 0 ? 'down' : n > 0 ? 'up' : 'muted')
export const frameName = (f: number) =>
  f < 60 ? f + 's' : f < 3600 ? f / 60 + 'm' : f === 3600 ? '1h' : '1D'
export type Context = {
  user: User
  room: Room
  base: string
  exam?: import('./contracts/exam').ExamView
  attempt?: string
}
type State = {
  external?: import('./contracts/analysis').Drawing[]
  sharedSymbol?: string
  live?: Snapshot | null
  book?: Book
  connected: boolean
  symbol: string
  frame: number
  revision: number
  sparks: Record<string, number[]>
  marker?: string
  ticket?: Order
}
const blank = {
  external: undefined,
  sharedSymbol: undefined,
  live: undefined,
  book: undefined,
  symbol: '',
  frame: 60,
  connected: false,
  revision: 0,
  sparks: {},
  marker: undefined,
  ticket: undefined,
}
export const useLive = create<State>(() => blank)
const updates = new Set<(u: Update) => void>()
export function subscribeChart(fn: (u: Update) => void) {
  updates.add(fn)
  return () => {
    updates.delete(fn)
  }
}
export function useConnection({ user, base, room, exam, attempt }: Context) {
  useEffect(() => {
    let active = true
    const socket = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
      withCredentials: true,
      transports: ['websocket'],
      auth: { room: room._id, exam: exam?.id, attempt, csrf: useApp.getState().login?.csrf },
    })
    useLive.setState({ ...blank, symbol: room.symbols[0] })
    const sync = async (live: Snapshot | null) => {
      if (!active) return
      const state = useLive.getState()
      const same = live && state.live?.id === live.id
      if (same && state.connected && state.live?.seq === live.seq) {
        useLive.setState({ live })
        return
      }
      const held = same ? state.book : undefined
      useLive.setState({
        live,
        connected: true,
        sparks: same ? state.sparks : {},
        book: held,
        symbol: live?.quotes.some((q) => q.symbol === state.symbol)
          ? state.symbol
          : (live?.quotes[0]?.symbol ?? room.symbols[0]),
        revision: state.revision + 1,
      })
      if (live && user.role === 'student')
        try {
          const book = await api<Book>(base + '/portfolio')
          if (active && book.run === useLive.getState().live?.id && useLive.getState().book === held)
            useLive.setState({ book })
        } catch (e) {
          notify(String(e))
        }
    }
    socket.on('trading:mistake-detected', (flag: { user: string; description: string }) => {
      if (flag.user === user._id) notify('Review · ' + flag.description)
    })
    socket.on('trading:feedback-added', () => notify('New feedback in Trading Insights'))
    socket.on('data:updated', () => {
      useLive.setState({ ...blank, symbol: room.symbols[0] })
      void client.invalidateQueries()
      notify('Classroom data changed. Refreshing your workspace.')
    })
    socket.on('settings:updated', () => client.invalidateQueries({ queryKey: ['/settings'] }))
    for (const event of [
      'started',
      'scheduled',
      'edited',
      'paused',
      'resumed',
      'submitted',
      'ended',
      'results-published',
      'participant-updated',
      'archived',
    ]) {
      socket.on(
        'examination:' + event,
        (data: { exam: string; status: string; server: number; remaining: number }) => {
          if (attempt && exam?.id === data.exam && ['paused', 'resumed'].includes(event)) {
            client.setQueryData(
              ['/rooms/' + room._id + '/exams/' + exam.id],
              (prev?: Context['exam']) =>
                prev && { ...prev, status: data.status, server: data.server, remaining: data.remaining }
            )
          }
          if (event !== 'participant-updated') notify('Examination · ' + event.replaceAll('-', ' '))
          if (event !== 'participant-updated' || user.role === 'student')
            void client.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).includes('/exams') })
        }
      )
    }
    socket.on('examination:announcement', (a: { text: string }) => notify(a.text))
    socket.on(attempt ? 'examination:snapshot' : 'market:snapshot', (v: Snapshot | null) =>
      sync(v && attempt ? { ...v, id: attempt } : v)
    )
    socket.on(attempt ? 'examination:tick' : 'market:tick', (update: Update) => {
      const u = attempt ? { ...update, id: attempt } : update
      const { live, sparks } = useLive.getState()
      if (!live || live.id !== u.id || u.seq !== live.seq + 1) {
        socket.emit('market:sync')
        return
      }
      const next = { ...sparks }
      for (const q of u.quotes) next[q.symbol] = [...(next[q.symbol] ?? [q.prev]), q.price].slice(-34)
      useLive.setState({ live: u, sparks: next })
      updates.forEach((fn) => fn(u))
    })
    socket.on(attempt ? 'examination:portfolio' : 'portfolio:updated', (book: Book) => {
      if (book.run === useLive.getState().live?.id) useLive.setState({ book })
    })
    if (!attempt)
      socket.on('order:executed', (o: Order) =>
        notify(o.side + ' ' + o.qty + ' ' + o.symbol + ' at ' + format(room.region).money(o.price!))
      )
    if (!attempt)
      socket.on(
        'teacher:drawings',
        (data: { symbol: string; drawings: import('./contracts/analysis').Drawing[] }) => {
          if (user.role === 'student') {
            useLive.setState({ external: data.drawings, sharedSymbol: data.symbol })
            notify('Teacher shared drawings on ' + data.symbol)
          }
        }
      )
    socket.on('teacher:announcement', (a: { text: string }) => notify(a.text))
    socket.on('disconnect', (reason) => {
      useLive.setState({ connected: false })
      if (reason === 'io server disconnect')
        setTimeout(() => {
          if (active) location.reload()
        }, 600)
    })
    socket.on('connect_error', () => useLive.setState({ connected: false }))
    return () => {
      active = false
      socket.disconnect()
      useLive.setState(blank)
    }
  }, [base, user._id, room._id])
}
export function useBalance(room: Room) {
  const book = useLive((s) => s.book),
    live = useLive((s) => s.live)
  return value(book ?? account('', '', room.capital), room, live?.quotes ?? [])
}
export function joinBars(a: Candle[], list: Candle[]) {
  for (const bar of list)
    if (!a.length || bar.time > a.at(-1)!.time) a.push(bar)
    else if (bar.time === a.at(-1)!.time) a[a.length - 1] = bar
}
