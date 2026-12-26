import { useState } from 'react'
import { Activity, Trash2 } from 'lucide-react'
import { LineSeries, HistogramSeries, type IChartApi, type UTCTimestamp } from 'lightweight-charts'
import { calculate, names, oscillators, type Name, type Study } from './contracts/analysis'
import type { Candle } from './contracts/contracts'
import { Modal } from './Manage'
import { save } from './api'
function make(name: Name): Study {
  const period =
    name === 'MACD'
      ? 12
      : name === 'Ichimoku Cloud'
        ? 9
        : name === 'Pivot Points'
          ? 1
          : name === 'Supertrend'
            ? 10
            : ['SMA', 'EMA', 'Bollinger Bands', 'Donchian', 'CCI', 'Volume'].includes(name)
              ? 20
              : 14
  return {
    id: crypto.randomUUID(),
    name,
    period,
    slow: 26,
    signal: name === 'Ichimoku Cloud' ? 52 : name === 'Stochastic' ? 3 : 9,
    factor: name === 'Supertrend' ? 3 : name === 'Parabolic SAR' ? 0.02 : 2,
    color: name === 'Volume' ? '#6087bc' : '#f5b955',
    width: 1,
    enabled: true,
  }
}
export const defaultStudies = [make('Volume')]
export function Studies({
  items,
  base,
  allowed = names,
}: {
  items: Study[]
  base: string
  allowed?: readonly Name[]
}) {
  const [open, show] = useState(false),
    [draft, set] = useState(items)
  return (
    <>
      <button
        title="Indicators"
        onClick={() => {
          set(items)
          show(true)
        }}
      >
        <Activity />
        Indicators
      </button>
      {open && (
        <Modal title="Indicators" close={() => show(false)}>
          <div className="row wrap">
            {allowed.map((n) => (
              <button key={n} disabled={draft.length >= 16} onClick={() => set([...draft, make(n)])}>
                + {n}
              </button>
            ))}
          </div>
          {draft.map((s) => {
            function change(p: Partial<Study>) {
              set(draft.map((i) => (i === s ? { ...s, ...p } : i)))
            }
            return (
              <div key={s.id} className="study row wrap">
                <input
                  aria-label="Enabled"
                  type="checkbox"
                  checked={s.enabled}
                  onChange={() => change({ enabled: !s.enabled })}
                />
                <b>{s.name}</b>
                {!['OBV', 'Parabolic SAR', 'VWAP'].includes(s.name) && (
                  <label>
                    Period
                    <input
                      type="number"
                      value={s.period}
                      onChange={(e) => change({ period: +e.target.value })}
                    />
                  </label>
                )}
                {['MACD', 'Ichimoku Cloud'].includes(s.name) && (
                  <label>
                    Slow
                    <input
                      type="number"
                      value={s.slow}
                      onChange={(e) => change({ slow: +e.target.value })}
                    />
                  </label>
                )}
                {['MACD', 'Stochastic', 'Ichimoku Cloud'].includes(s.name) && (
                  <label>
                    {s.name === 'Ichimoku Cloud' ? 'Span B' : 'Signal'}
                    <input
                      type="number"
                      value={s.signal}
                      onChange={(e) => change({ signal: +e.target.value })}
                    />
                  </label>
                )}
                {['Supertrend', 'Bollinger Bands', 'Parabolic SAR'].includes(s.name) && (
                  <label>
                    Factor
                    <input
                      type="number"
                      step=".01"
                      value={s.factor}
                      onChange={(e) => change({ factor: +e.target.value })}
                    />
                  </label>
                )}
                <label>
                  Colour
                  <input
                    type="color"
                    value={s.color}
                    onChange={(e) => change({ color: e.target.value })}
                  />
                </label>
                <label>
                  Width
                  <select
                    value={s.width}
                    onChange={(e) => change({ width: +e.target.value as Study['width'] })}
                  >
                    {[1, 2, 3, 4].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <button title="Remove" onClick={() => set(draft.filter((d) => d.id !== s.id))}>
                  <Trash2 />
                </button>
              </div>
            )
          })}
          <button
            className="primary"
            onClick={async () => {
              if (await save(base + '/studies', draft, 'PUT')) show(false)
            }}
          >
            Apply indicators
          </button>
        </Modal>
      )}
    </>
  )
}
export function plotStudies(chart: IChartApi, items: Study[], bars: Candle[], zone?: string) {
  let pane = 0
  const updates = items
    .filter((s) => s.enabled)
    .map((s) => {
      const index = oscillators.includes(s.name) ? ++pane : 0
      const initial = calculate(bars, s, zone)
      const lines = initial.map((values, j) => {
        const hist = (s.name === 'Volume' && j === 0) || (s.name === 'MACD' && j === 2)
        const color = [s.color, '#56b4f9', '#e881a1', '#9d80ee'][j]
        const params = {
          priceLineVisible: false,
          lastValueVisible: false,
          title: j ? '' : s.name,
          color,
          lineWidth: s.width,
          crosshairMarkerVisible: false,
        }
        const line = hist
          ? chart.addSeries(HistogramSeries, { ...params, priceFormat: { type: 'volume' } }, index)
          : chart.addSeries(LineSeries, params, index)
        const datum = (v: number, i: number) => {
          const time = bars[i].time as UTCTimestamp
          if (!Number.isFinite(v)) return { time }
          return hist
            ? {
                time,
                value: v,
                color: (s.name === 'Volume' ? bars[i].close >= bars[i].open : v >= 0)
                  ? '#197765'
                  : '#893d50',
              }
            : { time, value: v }
        }
        line.setData(values.map(datum))
        return (values: number[], from: number) => {
          for (let i = from; i < values.length; i++) line.update(datum(values[i], i))
        }
      })
      return (from: number) => calculate(bars, s, zone).forEach((v, j) => lines[j](v, from))
    })
  chart.panes()[0].setStretchFactor(5)
  return (from: number) => updates.forEach((update) => update(from))
}
