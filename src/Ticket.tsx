import { useState, useEffect, useRef } from 'react'
import { ArrowDownRight, ArrowUpRight, ShieldCheck, X } from 'lucide-react'
import { fee, types, type Ticket as OrderInput, type Book } from './contracts/book'
import { format, india, digits } from './contracts/region'
import { useLive, useBalance, type Context } from './live'
import { api, notify } from './api'
export async function sendOrder(base: string, payload: object) {
  const run = useLive.getState().live?.id
  try {
    const book = await api<Book>(base + '/orders', 'POST', { ...payload, run, key: crypto.randomUUID() })
    if (run === book.run) useLive.setState({ book })
    return true
  } catch (e) {
    notify(String(e))
    return false
  }
}
export function Ticket({ room, base, close, exam }: Context & { close: () => void }) {
  const { money, price } = format(room.region),
    unit = digits(room.region) ? '.01' : '1',
    currency = (room.region ?? india).currency
  const live = useLive((s) => s.live),
    symbol = useLive((s) => s.symbol),
    existing = useLive((s) => s.ticket),
    connected = useLive((s) => s.connected)
  const q = live?.quotes.find((q) => q.symbol === symbol)
  const [side, choose] = useState<'Buy' | 'Sell'>('Buy'),
    [type, kind] = useState<OrderInput['type']>('Market'),
    [qty, size] = useState('10'),
    [review, set] = useState<OrderInput>(),
    [busy, wait] = useState(false)
  const [limit, at] = useState('')
  const lot = room.region?.lot ?? 1
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    set(undefined)
    form.current?.reset()
    choose(existing?.side ?? 'Buy')
    kind(existing?.type ?? exam?.orderTypes[0] ?? 'Market')
    size(
      String(
        existing?.qty ??
          Math.min(
            Math.floor(room.maxQty / lot),
            Math.ceil(Math.max(room.region?.minQty ?? 1, Math.min(10, room.maxQty)) / lot)
          ) * lot
      )
    )
    at(existing?.limit ? price(existing.limit) : '')
  }, [symbol, existing, live?.id])
  const buy = side === 'Buy',
    balance = useBalance(room),
    isLimit = ['Limit', 'Stop limit', 'Target'].includes(type),
    px = (isLimit && limit ? Math.round(+limit * 100) : buy ? q?.ask : q?.bid) ?? 0
  const pos = useLive((s) => s.book?.positions.find((p) => p.symbol === symbol)?.qty ?? 0)
  const opening = Math.max(0, +qty - Math.max(0, buy ? -pos : pos)),
    estimate = fee(room, px * +qty * (room.region?.multiplier ?? 1))
  const marginCall = useLive((s) => s.book?.marginCall)
  const allowed = !q?.halted && connected && live?.status === 'running' && !!q
  function field(k: 'trigger' | 'stop' | 'target' | 'trail', label: string, required = true) {
    return (
      <label>
        {label}
        <input
          key={k}
          name={k}
          type="number"
          min={unit}
          step={unit}
          placeholder={currency}
          defaultValue={existing?.[k] ? price(existing[k]!) : ''}
          required={required}
        />
      </label>
    )
  }
  return (
    <div className="panel ticket stack">
      <div className="row">
        <h4>{existing ? 'Modify order' : 'Order ticket'}</h4>
        <span className="ml-auto tag">VIRTUAL</span>
        <button className="mobile" onClick={close}>
          <X />
        </button>
      </div>
      {q?.halted && <strong role="status">Trading halted</strong>}
      {marginCall && <strong role="alert">Margin call · review exposure</strong>}
      <div className="sides">
        {(['Buy', 'Sell'] as const).map((s) => (
          <button
            disabled={!!review}
            key={s}
            className={(s === 'Buy' ? 'bull' : 'bear') + (s === side ? ' on' : '')}
            onClick={() => choose(s)}
          >
            {s === 'Buy' ? <ArrowUpRight /> : <ArrowDownRight />}
            {s}
          </button>
        ))}
      </div>
      <div className="row">
        <strong>{symbol}</strong>
        <span className="ml-auto muted">{buy ? 'Ask' : 'Bid'}</span>
        <strong>{q ? money(buy ? q.ask : q.bid) : '—'}</strong>
      </div>
      <form
        ref={form}
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          if (review) {
            wait(true)
            const ok = await sendOrder(base, {
              action: existing ? 'modify' : 'submit',
              id: existing?.id,
              ticket: review,
            })
            wait(false)
            if (ok) {
              useLive.setState({ ticket: undefined })
              set(undefined)
              close()
            }
            return
          }
          const fd = new FormData(e.currentTarget)
          const values = Object.fromEntries(
            [...fd.entries()].filter(([, v]) => v).map(([k, v]) => [k, Math.round(Number(v) * 100)])
          )
          set({ key: crypto.randomUUID(), symbol, type, side, qty: +qty, ...values })
        }}
      >
        <fieldset className="stack" disabled={!!review}>
          <label>
            Order type
            <select value={type} onChange={(e) => kind(e.target.value as typeof type)}>
              {(exam?.orderTypes ?? types).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Quantity
            <div className="field step">
              <button type="button" onClick={() => size(String(Math.max(lot, +qty - lot)))}>
                −
              </button>
              <input
                type="number"
                min={lot}
                step={lot}
                max={room.maxQty}
                required
                value={qty}
                onChange={(e) => size(e.target.value)}
              />
              <button type="button" onClick={() => size(String(+qty + lot))}>
                +
              </button>
            </div>
          </label>
          {isLimit && (
            <label>
              Limit price
              <input
                name="limit"
                required
                type="number"
                step={unit}
                min={unit}
                placeholder={currency}
                value={limit}
                onChange={(e) => at(e.target.value)}
              />
            </label>
          )}
          {type.startsWith('Stop') && field('trigger', 'Trigger price')}
          {type === 'Trailing stop' && field('trail', 'Trailing distance')}
          {!['Target', 'Trailing stop'].includes(type) && (
            <div className="pair">
              {field('stop', 'Stop-loss', type === 'Bracket')}
              {field('target', 'Target', type === 'Bracket')}
            </div>
          )}
        </fieldset>
        <div className="costs">
          <p>
            Required capital
            <b>
              {money(Math.ceil(opening * px * (room.region?.multiplier ?? 1) * (buy ? 1 : room.margin)))}
            </b>
          </p>
          <p>
            Est. charges<b>{money(estimate)}</b>
          </p>
          <p>
            Available<b>{money(balance.available)}</b>
          </p>
        </div>
        {review && (
          <div className="row">
            <ShieldCheck /> {review.side} {review.qty} {symbol} · {review.type}
            <button type="button" onClick={() => set(undefined)}>
              Edit
            </button>
          </div>
        )}
        <button disabled={busy || !allowed} className={'submit on ' + (buy ? 'bull' : 'bear')}>
          {!allowed
            ? 'Trading unavailable'
            : review
              ? 'Confirm ' + side.toLowerCase()
              : 'Review ' + side.toLowerCase() + ' order'}
        </button>
        {existing && (
          <button type="button" onClick={() => useLive.setState({ ticket: undefined })}>
            Discard change
          </button>
        )}
      </form>
      <p className="fine">Simulation only · No real funds</p>
    </div>
  )
}
