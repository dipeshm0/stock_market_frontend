import { useState } from 'react'
import { Pause, Play, Square, StepForward, Radio, SlidersHorizontal } from 'lucide-react'
import { kinds, presets, type Kind, type Scenario } from './contracts/scenario'
import { format, india } from './contracts/region'
import { speeds } from './contracts/contracts'
import type { RunInfo } from './contracts/live'
import { api, notify, save, useData } from './api'
import { frameName, useLive, type Context } from './live'
export function Controls({ base, room }: Context) {
  const live = useLive((s) => s.live),
    frame = useLive((s) => s.frame),
    active = live && live.status !== 'ended',
    paused = live?.status === 'paused'
  const [kind, change] = useState<Kind>('Market crash'),
    [preset, load] = useState<Partial<Scenario>>({}),
    [pending, wait] = useState(false)
  const scenarios = useData<{ name: string; config: Scenario }[]>(base + '/scenarios')
  const runs = useData<RunInfo[]>(!active ? base + '/runs' : '')
  async function control(action: string, data: object = {}) {
    if (pending) return
    if (
      ['restart', 'end', 'reset'].includes(action) &&
      !confirm(
        action === 'end'
          ? 'End this session and close all positions?'
          : 'Close all positions and start a separate practice run with fresh capital?'
      )
    )
      return
    wait(true)
    try {
      await api(base + '/control', 'POST', { ...data, action, confirm: true })
      if (action === 'scenario') notify('Scenario queued')
      if (action === 'end') runs.refetch()
    } catch (e) {
      notify(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel ticket stack">
      <div className="row">
        <Radio />
        <h4>Market controls</h4>
      </div>
      {active ? (
        <>
          <div className="row">
            <button
              className="primary flex-1"
              disabled={pending}
              onClick={() => control(paused ? 'resume' : 'pause')}
            >
              {paused ? <Play /> : <Pause />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              onClick={() => control('step', { frame })}
              disabled={!paused}
              title={'Advance ' + frameName(frame)}
            >
              <StepForward />
            </button>
            <button className="down" onClick={() => control('end')}>
              <Square /> End
            </button>
          </div>
          <label>
            Playback speed
            <select value={live.speed} onChange={(e) => control('speed', { speed: +e.target.value })}>
              {speeds.map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <button
          disabled={pending || room.archived || live === undefined}
          className="primary"
          onClick={() => control('start')}
        >
          <Play />
          Start market
        </button>
      )}
      <h4 className="row">
        <SlidersHorizontal />
        Scenario
      </h4>
      {!!scenarios.data?.filter((s) => !s.config.lessons).length && (
        <select
          aria-label="Saved scenarios"
          value=""
          onChange={(e) => {
            const c = scenarios.data![+e.target.value].config
            change(c.kind)
            load(c)
          }}
        >
          <option value="" disabled>
            Load saved scenario
          </option>
          {scenarios.data.map(
            (s, i) =>
              !s.config.lessons && (
                <option key={s.name} value={i}>
                  {s.name}
                </option>
              )
          )}
        </select>
      )}
      <select
        aria-label="Scenario"
        value={kind}
        onChange={(e) => {
          change(e.target.value as Kind)
          load({})
        }}
      >
        {kinds.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <form
        className="stack"
        key={kind + JSON.stringify(preset)}
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          const data = Object.fromEntries(
            [...fd.entries()]
              .filter(([, v]) => v !== '')
              .map(([k, v]) => [
                k,
                ['start', 'end', 'symbol'].includes(k)
                  ? v
                  : k === 'target'
                    ? Math.round(Number(v) * 100)
                    : Number(v),
              ])
          )
          if ((e.nativeEvent as SubmitEvent).submitter?.id === 'save') {
            const name = prompt('Preset name')
            if (name) void save(base + '/scenarios', { kind, name, ...data })
          } else void control('scenario', { ...data, kind })
        }}
      >
        <select name="symbol" aria-label="Scope" defaultValue={preset.symbol}>
          <option value="*">Entire market</option>
          {room.symbols.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <div className="pair">
          <label>
            Move (%)
            <input
              type="number"
              name="move"
              min="-90"
              max="500"
              step="any"
              defaultValue={preset.move ?? presets[kind][0]}
            />
          </label>
          <label>
            Duration (sec)
            <input type="number" min="5" name="duration" defaultValue={preset.duration ?? 300} />
          </label>
        </div>
        <details>
          <summary>Advanced & scheduling</summary>
          <div className="pair">
            {(
              [
                'target',
                'volatility',
                'strength',
                'pullback',
                'volume',
                'liquidity',
                'spread',
                'start',
                'end',
              ] as const
            ).map((k) => (
              <label key={k}>
                {k === 'target' ? 'Target (' + (room.region ?? india).currency + ')' : k}
                <input
                  type={['start', 'end'].includes(k) ? 'time' : 'number'}
                  name={k}
                  step="any"
                  defaultValue={
                    k === 'target' && preset.target
                      ? preset.target / 100
                      : (preset[k] ?? (['start', 'end', 'target'].includes(k) ? '' : 1))
                  }
                />
              </label>
            ))}
          </div>
        </details>
        <button className="primary" disabled={!active || pending}>
          Apply scenario
        </button>
        <button id="save">Save preset</button>
      </form>
      {active ? (
        <div className="row">
          <button onClick={() => control('restart')}>Restart</button>
          <button onClick={() => control('reset')}>Reset session</button>
        </div>
      ) : (
        runs.data
          ?.filter((r) => r.status === 'ended')
          .map((r) => (
            <button key={r._id} onClick={() => control('replay', { run: r._id })}>
              Replay {format(r.settings?.region).stamp(r.createdAt)}
            </button>
          ))
      )}
    </section>
  )
}
