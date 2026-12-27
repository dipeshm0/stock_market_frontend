import { useState, useEffect } from 'react'
import type { Branding, Stock, Room } from './contracts/contracts'
import {
  currencies,
  locales,
  zones,
  india,
  preset,
  profiles,
  format,
  validZone,
  profile,
  digits,
} from './contracts/region'
import { save } from './api'

export function MarketFields({
  m,
  set,
  locked = false,
}: {
  m: typeof india
  set: (m: typeof india) => void
  locked?: boolean
}) {
  const update = (part: Partial<typeof india>) => set({ ...m, ...part })
  return (
    <>
      <div className="fields">
        <label>
          Country
          <input value={m.country} onChange={(e) => update({ country: e.target.value })} />
        </label>
        <label>
          Currency
          <select
            disabled={locked}
            value={m.currency}
            onChange={(e) =>
              update({
                currency: e.target.value as typeof m.currency,
                tick: e.target.value === 'JPY' ? 100 : m.tick,
              })
            }
          >
            {currencies.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Time zone
          <input list="zones" value={m.zone} onChange={(e) => update({ zone: e.target.value })} />
          <datalist id="zones">
            {zones.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
        </label>
        <label>
          Number format
          <select
            value={m.locale}
            onChange={(e) => update({ locale: e.target.value as typeof m.locale })}
          >
            {locales.map((x) => (
              <option key={x} value={x}>
                {x} · {(1234567.89).toLocaleString(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date format
          <select value={m.date} onChange={(e) => update({ date: e.target.value as typeof m.date })}>
            {['DMY', 'MDY', 'YMD'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Clock
          <select value={+m.hour12} onChange={(e) => update({ hour12: !!+e.target.value })}>
            <option value="0">24-hour</option>
            <option value="1">12-hour</option>
          </select>
        </label>
        <label>
          Tick ({m.currency})
          <input
            type="number"
            step={digits(m) ? '.01' : 1}
            placeholder="Catalogue"
            value={m.tick ? m.tick / 100 : ''}
            onChange={(e) =>
              update({ tick: e.target.value ? Math.round(+e.target.value * 100) : undefined })
            }
          />
        </label>
        <label>
          Minimum quantity
          <input type="number" value={m.minQty} onChange={(e) => update({ minQty: +e.target.value })} />
        </label>
        <label>
          Volatility multiplier
          <input
            type="number"
            step=".1"
            value={m.volatility}
            onChange={(e) => update({ volatility: +e.target.value })}
          />
        </label>
      </div>
      <details>
        <summary>Educational execution assumptions</summary>
        <p>These are classroom settings. Verify venue rules separately. Zero disables a restriction.</p>
        <div className="fields">
          {(
            [
              ['lot', 'Lot size'],
              ['multiplier', 'Contract multiplier'],
              ['latency', 'Latency (ms)'],
              ['exchangeBps', 'Exchange fee (bps)'],
              ['taxBps', 'Tax (bps)'],
              ['maintenance', 'Liquidation (% of margin)'],
              ['circuit', '60s halt after move (%)'],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                min={['lot', 'multiplier'].includes(key) ? 1 : 0}
                value={m[key] ?? ''}
                onChange={(e) => update({ [key]: e.target.value === '' ? undefined : +e.target.value })}
              />
            </label>
          ))}
          <label>
            Holidays (ISO dates separated by commas)
            <input
              value={m.holidays?.join(',') ?? ''}
              onChange={(e) =>
                update({
                  holidays: e.target.value ? e.target.value.split(',').map((x) => x.trim()) : [],
                })
              }
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={m.partial ?? false}
              onChange={(e) => update({ partial: e.target.checked })}
            />{' '}
            Depth-limited entry fills
          </label>
        </div>
      </details>
      <div className="row wrap">
        Trading days{' '}
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
          <button
            type="button"
            key={d}
            aria-pressed={m.weekdays.includes(i)}
            className={m.weekdays.includes(i) ? 'active' : ''}
            onClick={() =>
              update({
                weekdays: m.weekdays.includes(i)
                  ? m.weekdays.filter((x) => x !== i)
                  : [...m.weekdays, i],
              })
            }
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          disabled={m.breaks.length >= 6}
          onClick={() => update({ breaks: [...m.breaks, ['12:00', '13:00']] })}
        >
          + Break
        </button>
      </div>
      {m.breaks.map((pair, i) => (
        <div key={i} className="row">
          {pair.map((t, j) => (
            <input
              key={j}
              type="time"
              aria-label={j ? 'Break end' : 'Break start'}
              value={t}
              onChange={(e) => {
                const breaks = structuredClone(m.breaks)
                breaks[i][j] = e.target.value
                update({ breaks })
              }}
            />
          ))}
          <button type="button" onClick={() => update({ breaks: m.breaks.filter((_, k) => i !== k) })}>
            Remove
          </button>
        </div>
      ))}
    </>
  )
}

export function International({ brand, stocks }: { brand: Branding; stocks: Stock[] }) {
  const [m, set] = useState(brand.region ?? india),
    [capital, change] = useState(brand.capital),
    [now, time] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => time(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const preview = validZone(m.zone) ? format(m) : null
  return (
    <>
      <p>
        Synthetic market presets for new classrooms. Existing balances and sessions keep their original
        currency.
      </p>
      <label>
        Market preset
        <select
          value={m.preset}
          onChange={(e) => {
            const p = preset(e.target.value as typeof m.preset)
            set(p.region)
            change(p.capital)
          }}
        >
          {profiles.map((x) => (
            <option key={x} value={x}>
              {x} Market
            </option>
          ))}
        </select>
      </label>
      <MarketFields m={m} set={set} />
      <div className="fields">
        <label>
          Starting virtual capital ({m.currency})
          <input
            type="number"
            value={capital / 100}
            onChange={(e) => change(Math.round(+e.target.value * 100))}
          />
        </label>
        {(['open', 'close'] as const).map((k) => (
          <label key={k}>
            {k}
            <input type="time" value={m[k]} onChange={(e) => set({ ...m, [k]: e.target.value })} />
          </label>
        ))}
        <label>
          Brokerage ({m.currency})
          <input
            type="number"
            step=".01"
            value={m.brokerage / 100}
            onChange={(e) => set({ ...m, brokerage: Math.round(+e.target.value * 100) })}
          />
        </label>
        <label>
          Fee (basis points)
          <input type="number" value={m.bps} onChange={(e) => set({ ...m, bps: +e.target.value })} />
        </label>
      </div>
      <details>
        <summary>Default symbols · {m.symbols.length || 'All'}</summary>
        {stocks.map(({ symbol: x }) => (
          <button
            key={x}
            className={m.symbols.includes(x) ? 'active' : ''}
            onClick={() =>
              set({
                ...m,
                symbols: m.symbols.includes(x) ? m.symbols.filter((s) => s !== x) : [...m.symbols, x],
              })
            }
          >
            {x}
          </button>
        ))}
      </details>
      {preview ? (
        <div className="metrics">
          {Object.entries({
            'Stock price': preview.money(123456),
            'Portfolio balance': preview.money(capital),
            'Market time': preview.stamp(now),
          }).map(([a, b]) => (
            <div key={a} className="stat">
              {a}
              <b>{b}</b>
            </div>
          ))}
        </div>
      ) : (
        <p role="alert">Select a valid IANA time zone.</p>
      )}
      <button
        disabled={!preview}
        className="primary"
        onClick={() => save('/settings', { ...brand, capital, region: m }, 'PUT')}
      >
        Save international settings
      </button>
    </>
  )
}

export function classroomDefaults(brand: Branding, room?: Room) {
  const region = room
    ? {
        ...india,
        ...room.region,
        open: room.open,
        close: room.close,
        brokerage: room.brokerage,
        bps: room.bps,
      }
    : (brand.region ?? india)
  return { region, capital: room?.capital ?? brand.capital }
}
export const classroomRegion = (m: typeof india) => ({ ...profile(m), symbols: [] })
