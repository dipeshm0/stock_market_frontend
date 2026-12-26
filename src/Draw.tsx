import { useState, useEffect, useRef, type PointerEvent } from 'react'
import { Eye, EyeOff, Lock, Unlock, Trash2, Undo2, Redo2, PencilRuler } from 'lucide-react'
import { tools, type Drawing, type Point, type Tool } from './contracts/analysis'
import type { ChartView } from './Chart'
import type { Logical } from 'lightweight-charts'
import { client, api, notify, useData } from './api'
export function Overlay({
  view,
  path,
  money,
  external = [],
}: {
  view: ChartView
  path: string
  money: (n: number) => string
  external?: Drawing[]
}) {
  const query = useData<Drawing[]>(path)
  const [items, set] = useState<Drawing[]>(),
    [past, back] = useState<Drawing[][]>([]),
    [future, next] = useState<Drawing[][]>([])
  const drawings = items ?? query.data ?? []
  const [tool, select] = useState<Tool>('Cursor'),
    [selected, pick] = useState(''),
    [locked, lock] = useState(false),
    [hidden, hide] = useState(false),
    [draft, preview] = useState<Drawing>()
  const queue = useRef(Promise.resolve()),
    [size, resize] = useState([1, 1, 0, 0, 0, 0])
  const { chart, series, bars, frame } = view
  useEffect(() => {
    let id = 0,
      last = ''
    function update() {
      if (!view.alive()) return
      const range = chart.timeScale().getVisibleLogicalRange(),
        pane = chart.paneSize(0)
      const value = [
        pane.width,
        pane.height,
        range?.from ?? 0,
        range?.to ?? 0,
        series.coordinateToPrice(0) ?? 0,
        series.coordinateToPrice(100) ?? 0,
      ]
      if (value.join() !== last) {
        last = value.join()
        resize(value)
      }
      id = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(id)
  }, [view])
  const [width, height] = size
  function store(a: Drawing[]) {
    set(a)
    client.setQueryData([path], a)
    pick('')
    queue.current = queue.current
      .then(async () => {
        await api(path, 'PUT', a)
      })
      .catch((e) => notify('Drawing save failed. ' + e))
  }
  function commit(a: Drawing[]) {
    back([...past.slice(-30), drawings])
    next([])
    store(a)
  }
  function point(e: PointerEvent<SVGSVGElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect(),
      n = Number(chart.timeScale().coordinateToLogical(e.clientX - rect.left))
    const i = Math.min(bars.length - 1, Math.max(0, Math.floor(n)))
    return {
      time: bars[i].time + (n - i) * frame,
      price: Number(series.coordinateToPrice(e.clientY - rect.top)),
    }
  }
  function project(p: Point) {
    let a = 0,
      b = bars.length
    while (a + 1 < b) {
      const m = (a + b) >> 1
      if (bars[m].time <= p.time) a = m
      else b = m
    }
    const n = a + (p.time - bars[a].time) / frame
    return [
      Number(chart.timeScale().logicalToCoordinate(n as Logical)),
      Number(series.priceToCoordinate(p.price)),
    ]
  }
  function render(d: Drawing, shared = false) {
    const pts = d.points.map(project),
      [x, y] = pts[0],
      [u, v] = pts.at(-1)!,
      dx = u - x,
      dy = v - y
    const color = shared
      ? '#b79cff'
      : d.id === selected
        ? '#ffd259'
        : d.tool === 'Resistance zone'
          ? '#f86d83'
          : d.tool === 'Support zone'
            ? '#3ad3a8'
            : '#6bafff'
    const label = (a: number, b: number, t: string) => (
      <text x={a} y={b} stroke="none" fill={color} fontSize={12}>
        {t}
      </text>
    )
    const line = (a = x, b = y, c = u, f = v) => <line x1={a} y1={b} x2={c} y2={f} />
    const rect = (a: number, b: number, c: number, f: number, fill = color) => (
      <rect
        x={Math.min(a, c)}
        y={Math.min(b, f)}
        width={Math.abs(c - a)}
        height={Math.abs(f - b)}
        fill={fill}
        fillOpacity=".16"
        stroke={fill}
      />
    )
    function shape() {
      switch (d.tool) {
        case 'Text':
          return label(x, y, d.text)
        case 'Horizontal':
          return (
            <>
              {line(0, y, width, y)}
              {label(6, y - 4, money(d.points[0].price * 100))}
            </>
          )
        case 'Vertical':
          return line(x, 0, x, height)
        case 'Rectangle':
          return rect(x, y, u, v)
        case 'Support zone':
        case 'Resistance zone':
          return rect(x, y, width, v)
        case 'Ray': {
          const end = dx > 0 ? width : 0
          return dx ? line(x, y, end, y + (dy * (end - x)) / dx) : line(x, y, x, dy > 0 ? height : 0)
        }
        case 'Fibonacci':
          return [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map((n) => (
            <g key={n}>
              {line(x, y + n * dy, u, y + n * dy)}
              {label(x + 3, y + n * dy - 2, String(n))}
            </g>
          ))
        case 'Long position':
        case 'Short position': {
          const h = (d.tool === 'Long position' ? 1 : -1) * Math.abs(dy)
          return (
            <>
              {rect(x, y, u, y + h, '#f35c75')}
              {rect(x, y, u, y - h * 2, '#22c69b')}
              {label(
                x,
                y - 4,
                '2:1 · ' + money(Math.abs(d.points[0].price - d.points.at(-1)!.price) * 100) + ' risk'
              )}
            </>
          )
        }
        case 'Measure': {
          const p = d.points[0].price,
            k = d.points.at(-1)!.price - p
          return (
            <>
              {line()}
              {label(x, y - 4, money(k * 100) + ' (' + ((k / p) * 100).toFixed(2) + '%)')}
            </>
          )
        }
        case 'Freehand':
          return <polyline points={pts.map((p) => p.join(',')).join(' ')} />
        default:
          return line()
      }
    }
    return (
      <g
        key={d.id}
        data-tool={d.tool}
        stroke={color}
        fill="none"
        strokeWidth={d.id === selected ? 2.7 : 1.6}
        style={{
          pointerEvents: !locked && !shared && tool === 'Cursor' ? 'visiblePainted' : 'none',
          cursor: 'pointer',
        }}
        onClick={() => pick(d.id)}
      >
        {shape()}
      </g>
    )
  }
  return (
    <>
      <div className="drawingbar row">
        <PencilRuler size={15} />
        <select
          aria-label="Drawing tool"
          value={tool}
          disabled={locked || hidden}
          onChange={(e) => select(e.target.value as Tool)}
        >
          {tools.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button
          title="Undo"
          disabled={!past.length || locked}
          onClick={() => {
            next([drawings, ...future])
            store(past.at(-1)!)
            back(past.slice(0, -1))
          }}
        >
          <Undo2 />
        </button>
        <button
          title="Redo"
          disabled={!future.length || locked}
          onClick={() => {
            back([...past, drawings])
            store(future[0])
            next(future.slice(1))
          }}
        >
          <Redo2 />
        </button>
        <button
          title="Lock drawings"
          onClick={() => {
            lock(!locked)
            select('Cursor')
          }}
        >
          {locked ? <Lock /> : <Unlock />}
        </button>
        <button
          title="Hide drawings"
          onClick={() => {
            hide(!hidden)
            select('Cursor')
          }}
        >
          {hidden ? <EyeOff /> : <Eye />}
        </button>
        <button
          title="Delete selected"
          disabled={!selected || locked}
          onClick={() => commit(drawings.filter((d) => d.id !== selected))}
        >
          <Trash2 />
        </button>
        <button
          disabled={locked || !drawings.length}
          onClick={() => confirm('Clear drawings for this symbol?') && commit([])}
        >
          Clear
        </button>
      </div>
      {!hidden && (
        <svg
          className="overlay"
          width={width}
          height={height}
          style={{ pointerEvents: tool === 'Cursor' ? 'none' : 'auto', touchAction: 'none' }}
          onPointerDown={(e) => {
            if (tool === 'Cursor' || locked) return
            e.currentTarget.setPointerCapture(e.pointerId)
            const start = point(e)
            preview({ id: crypto.randomUUID(), tool, text: '', points: [start] })
          }}
          onPointerMove={(e) => {
            if (!draft) return
            const p = point(e)
            preview({
              ...draft,
              points: tool === 'Freehand' ? [...draft.points.slice(0, 499), p] : [draft.points[0], p],
            })
          }}
          onPointerCancel={() => preview(undefined)}
          onPointerUp={(e) => {
            if (!draft) return
            const d = {
              ...draft,
              points: tool === 'Freehand' ? draft.points : [draft.points[0], point(e)],
            }
            if (tool === 'Text') d.text = prompt('Annotation')?.slice(0, 120) ?? ''
            if (tool !== 'Text' || d.text) {
              commit([...drawings, d])
              pick(d.id)
            }
            preview(undefined)
            select('Cursor')
          }}
        >
          {external.map((d) => render(d, true))}
          {drawings.map((d) => render(d))}
          {draft && render(draft)}
        </svg>
      )}
    </>
  )
}
