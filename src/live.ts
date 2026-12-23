import { useEffect } from 'react'
import { create } from 'zustand'
import { io } from 'socket.io-client'
import type { Candle, Room, User } from './contracts/contracts'
import type { Snapshot, Update } from './contracts/live'
import { account, value, type Book, type Order } from './contracts/book'
import { api, notify, useApp } from './api'
export const money = (n: number) =>
  '₹' + (n / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const price = (n: number) => (n / 100).toFixed(2)
export const pct = (n: number) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%'
export const tone = (n: number) => (n < 0 ? 'down' : n > 0 ? 'up' : 'muted')
export const frameName = (f: number) =>
  f < 60 ? f + 's' : f < 3600 ? f / 60 + 'm' : f === 3600 ? '1h' : '1D'
export type Context = { user: User; room: Room; base: string }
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
export function useConnection({ user, base, room }: Context) {
  useEffect(() => {
    let active = true
    const socket = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
      withCredentials: true,
      transports: ['websocket'],
      auth: { room: room._id, csrf: useApp.getState().login?.csrf },
    })
    useLive.setState({ ...blank, symbol: room.symbols[0] })
    const sync = async (live: Snapshot | null) => {
      const state = useLive.getState()
      useLive.setState({
        live,
        connected: true,
        sparks: {},
        book: undefined,
        symbol: live?.quotes.some((q) => q.symbol === state.symbol)
          ? state.symbol
          : (live?.quotes[0]?.symbol ?? room.symbols[0]),
        revision: state.revision + 1,
      })
      if (live && user.role === 'student')
        try {
          const book = await api<Book>(base + '/portfolio')
          if (active && book.run === useLive.getState().live?.id && !useLive.getState().book)
            useLive.setState({ book })
        } catch (e) {
          notify(String(e))
        }
    }
    socket.on('market:snapshot', sync)
    socket.on('market:tick', (u: Update) => {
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
    socket.on('portfolio:updated', (book: Book) => {
      if (book.run === useLive.getState().live?.id) useLive.setState({ book })
    })
    socket.on('order:executed', (o: Order) =>
      notify(o.side + ' ' + o.qty + ' ' + o.symbol + ' at ' + money(o.price!))
    )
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
