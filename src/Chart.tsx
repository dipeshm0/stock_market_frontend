import { useEffect, useRef, useState } from 'react'
import {
  createSeriesMarkers,
  ColorType,
  CandlestickSeries,
  createChart,
  CrosshairMode,
  LineStyle,
  type Time,
  type IChartApi,
  type UTCTimestamp,
  type ISeriesApi,
  type IPriceLine,
  HistogramSeries,
} from 'lightweight-charts'
import { Maximize, Minimize, PanelLeft, PanelRight, RotateCcw } from 'lucide-react'
import { frames, type Candle } from './contracts/contracts'
import { avg } from './contracts/book'
import { format, digits, india } from './contracts/region'
import { aggregate } from './contracts/candles'
import { frameName, joinBars, subscribeChart, tone, useLive, type Context } from './live'
import { Overlay } from './Draw'
import { Studies, defaultStudies, plotStudies } from './Studies'
import type { Study } from './contracts/analysis'
import { api, useData, save } from './api'
export type ChartView = {
  chart: IChartApi
  series: ISeriesApi<'Candlestick'>
  bars: Candle[]
  frame: number
  alive: () => boolean
}
const emptyStudies: Study[] = []
const green = '#19bea0',
  red = '#f15870'
const stamp = (time: number) => time as UTCTimestamp
const display = (c: Candle) => ({
  time: stamp(c.time),
  open: c.open / 100,
  high: c.high / 100,
  low: c.low / 100,
  close: c.close / 100,
})
export function Chart({ ctx, left, right }: { ctx: Context; left: () => void; right: () => void }) {
  const { money, time, date, stamp: local } = format(ctx.room.region)
  const items =
    useData<Study[] | null>(ctx.base + '/studies').data ?? (ctx.exam ? emptyStudies : defaultStudies)
  const host = useRef<HTMLDivElement>(null),
    [view, ready] = useState<ChartView>(),
    [error, setError] = useState(''),
    [full, expand] = useState(false)
  const symbol = useLive((s) => s.symbol),
    frame = useLive((s) => s.frame),
    revision = useLive((s) => s.revision),
    book = useLive((s) => s.book)
  const live = useLive((s) => s.live),
    run = live?.id,
    open = live?.open,
    q = live?.quotes.find((q) => q.symbol === symbol)
  const [cross, hover] = useState<Candle>()
  useEffect(() => {
    if (!host.current || !run || !open || !symbol) return
    ready(undefined)
    hover(undefined)
    setError('')
    const chart = createChart(host.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#0e141d' },
        textColor: '#8797ac',
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: 11,
        panes: { separatorColor: '#263040', separatorHoverColor: '#49648b', enableResize: true },
      },
      grid: { vertLines: { color: '#1a2431' }, horzLines: { color: '#1a2431' } },
      crosshair: { mode: CrosshairMode.Normal },
      localization: {
        timeFormatter: (t: Time) => local(+t * 1000),
      },
      timeScale: {
        borderColor: '#212b39',
        timeVisible: true,
        secondsVisible: frame < 60,
        rightOffset: 6,
        barSpacing: 7,
        tickMarkFormatter: (t: Time) =>
          frame === 86400 ? date(new Date(+t * 1000)) : time(+t, frame < 60),
      },
      rightPriceScale: {
        borderColor: '#232e3d',
        minimumWidth: 70,
        scaleMargins: { top: 0.12, bottom: 0.07 },
      },
    })
    const series = chart.addSeries(CandlestickSeries, {
      priceFormat: {
        type: 'custom',
        minMove: digits(ctx.room.region) ? 0.01 : 1,
        formatter: (n: number) => money(n * 100),
      },
      upColor: green,
      downColor: red,
      borderVisible: false,
      wickUpColor: green,
      wickDownColor: red,
      priceLineStyle: LineStyle.Dashed,
    })
    let studies: ((from: number) => void) | undefined
    const raw: Candle[] = [],
      bars: Candle[] = []
    let active = true,
      seq = -1
    const pending: { seq: number; list: Candle[] }[] = []
    function update(n: number, list: Candle[]) {
      if (seq < 0) {
        pending.push({ seq: n, list })
        return
      }
      if (n <= seq || !list) return
      seq = n
      joinBars(raw, list)
      let start = raw.length - list.length - 1
      const from = bars.at(-1)?.time ?? 0
      while (start > 0 && raw[start].time >= from) start--
      const tail = aggregate(
        raw.slice(Math.max(0, start)).filter((c) => c.time >= from),
        frame,
        open!,
        ctx.room.region?.zone
      )
      joinBars(bars, tail)
      for (const bar of tail) series.update(display(bar))
      studies?.(bars.length - tail.length)
    }
    const off = subscribeChart((u) => {
      if (u.id === run) update(u.seq, u.bars[symbol])
    })
    chart.subscribeCrosshairMove((p) => {
      if (!p.time) {
        hover(undefined)
        return
      }
      const bar = bars.find((c) => c.time === p.time)
      hover(bar)
    })
    api<{ seq: number; bars: Candle[] }>(ctx.base + '/history?symbol=' + symbol)
      .then((data) => {
        if (!active) return
        seq = data.seq
        raw.push(...data.bars)
        bars.push(...aggregate(raw, frame, open, ctx.room.region?.zone))
        series.setData(bars.map(display))
        studies = plotStudies(chart, items, bars, ctx.room.region?.zone)
        chart.timeScale().scrollToPosition(6, false)
        for (const entry of pending) update(entry.seq, entry.list)
        pending.length = 0
        ready({ chart, series, bars, frame, alive: () => active })
      })
      .catch((e) => {
        if (active) setError(String(e))
      })
    return () => {
      active = false
      off()
      chart.remove()
    }
  }, [ctx.base, symbol, frame, run, open, revision, items])
  useEffect(() => {
    if (!view?.alive() || !book) return
    const lines: IPriceLine[] = []
    function line(title: string, px: number, color: string) {
      lines.push(
        view!.series.createPriceLine({
          price: px / 100,
          title,
          color,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
        })
      )
    }
    const p = book.positions.find((p) => p.symbol === symbol)
    if (p) line('Entry', avg(p), '#6598ff')
    for (const o of book.orders)
      if (o.status === 'pending' && o.symbol === symbol && (o.trigger || o.limit))
        line(o.type, o.trigger ?? o.limit!, o.trigger ? red : green)
    return () => {
      // The host can already contain a replacement chart after a reconnect.
      if (view.alive()) for (const line of lines) view.series.removePriceLine(line)
    }
  }, [view, book, symbol])
  const selected = useLive((s) => s.marker)
  useEffect(() => {
    const t = book?.trades.find((x) => x.id === selected && x.symbol === symbol)
    if (!view?.alive() || !t) return
    const i = view.bars.findLastIndex((c) => c.time <= t.time)
    if (i < 0) return
    const markers = createSeriesMarkers(view.series, [
      {
        time: stamp(view.bars[i].time),
        position: 'belowBar',
        shape: 'arrowUp',
        color: '#ffc761',
        text: t.side + ' ' + money(t.price),
      },
    ])
    view.chart.timeScale().setVisibleLogicalRange({ from: i - 40, to: i + 12 })
    return () => {
      if (view.alive()) markers.detach()
    }
  }, [selected, book, view, symbol])
  const external = useLive((s) => (s.sharedSymbol === symbol ? s.external : undefined))
  const c = cross ?? view?.bars.at(-1)
  return (
    <section className={'chart panel ' + (full ? 'expanded' : '')}>
      <nav className="tools row">
        <button title="Watchlist" onClick={left}>
          <PanelLeft />
        </button>
        <select
          aria-label="Timeframe"
          value={frame}
          onChange={(e) => useLive.setState({ frame: +e.target.value })}
        >
          {frames.map((f) => (
            <option key={f} value={f}>
              {frameName(f)}
            </option>
          ))}
        </select>
        {!!external?.length && (
          <button onClick={() => useLive.setState({ external: undefined })}>Hide shared</button>
        )}
        <Studies allowed={ctx.exam?.indicators} items={items} base={ctx.base} />
        {ctx.user.role !== 'student' && view && (
          <button
            onClick={() =>
              save(ctx.base + '/broadcast', { symbol }, 'POST', 'Drawings shared with classroom')
            }
          >
            Share drawings
          </button>
        )}
        <div className="ml-auto row">
          <button title="Reset view" onClick={() => view?.chart.timeScale().resetTimeScale()}>
            <RotateCcw />
          </button>
          <button title="Fullscreen" onClick={() => expand(!full)}>
            {full ? <Minimize /> : <Maximize />}
          </button>
          <button title="Order and controls" onClick={right}>
            <PanelRight />
          </button>
        </div>
      </nav>
      <div className="quote row">
        <strong>{symbol}</strong>
        {q && (
          <>
            <b className={tone(q.price - q.prev)}>{money(q.price)}</b>
            <span className="muted">{frameName(frame)} · SIM</span>
          </>
        )}
        {c && (
          <span className="ohlc">
            {(['open', 'high', 'low', 'close'] as const).map((k) => (
              <span key={k}>
                {k[0].toUpperCase()} <b className={tone(c.close - c.open)}>{money(c[k])}</b>{' '}
              </span>
            ))}
            V {c.volume.toLocaleString((ctx.room.region ?? india).locale)}
          </span>
        )}
      </div>
      <div className="graph">
        <div className="canvas" ref={host} />
        {view?.alive() && view.frame === frame && run && (
          <Overlay
            money={money}
            external={external}
            key={symbol + frame + run}
            view={view}
            path={ctx.base + '/drawings?symbol=' + symbol}
          />
        )}
        {!run || !view ? (
          <p className="empty">
            {error ||
              (live === null
                ? 'Waiting for your teacher to start the market…'
                : 'Loading market history…')}
          </p>
        ) : null}
      </div>
    </section>
  )
}
