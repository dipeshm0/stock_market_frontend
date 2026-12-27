import { useState } from 'react'
import { actions, categories, standard, type Rules } from './contracts/rules'
import type { Room } from './contracts/contracts'
import { save } from './api'
export const labels = {
  earliest: 'First entry (seconds from open)',
  latest: 'Last entry (seconds, 0 off)',
  minHold: 'Planned hold (seconds)',
  plannedQty: 'Planned quantity (0 off)',
  breakoutPlan: 'Require two breakout closes',
  avoidNews: 'Avoid synthetic events',
  riskPct: 'Risk per entry (%)',
  minReward: 'Minimum reward / risk',
  slippageBps: 'Estimated slippage (bps)',
  includeFees: 'Include round-trip fees',
  mandatoryStop: 'Require protective stop',
  maxPositions: 'Open positions',
  stockPct: 'Per stock (%)',
  exposurePct: 'Total exposure (%)',
  combinedPct: 'Combined risk (%)',
  dailyLossPct: 'Daily loss (%)',
  lossPct: 'Session loss (%)',
  drawdownPct: 'Drawdown (%)',
  lossStreak: 'Consecutive losses',
  cooldown: 'Cooldown (simulated seconds)',
  suspend: 'Suspend on loss limits',
  period: 'Window (seconds)',
  entries: 'Entries per window',
  dailyEntries: 'Entries per day',
  repeat: 'Same stock entries',
  rapid: 'Rapid re-entry (seconds)',
  riskMultiple: 'Risk multiplier',
  candles: 'Recent 5s candles',
  roundTrips: 'Round trips per window',
  atrMultiple: 'Move / ATR (0 off)',
  averagePct: 'Distance from mean (%, 0 off)',
  movePct: 'Rapid move (%)',
  volumeMultiple: 'Volume spike multiplier',
  stopChanges: 'Stop changes',
}
export function RuleFields({
  value,
  onChange,
  exam = false,
}: {
  value: Rules
  onChange: (x: Rules) => void
  exam?: boolean
}) {
  return (
    <>
      <label>
        Assigned side
        <select
          value={value.planSide ?? 'Either'}
          onChange={(e) => onChange({ ...value, planSide: e.target.value as Rules['planSide'] })}
        >
          {['Either', 'Buy', 'Sell'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <div className="fields">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <label key={k}>
            {labels[k]}
            {typeof standard[k] === 'boolean' ? (
              <input
                type="checkbox"
                checked={!!value[k]}
                onChange={(e) => onChange({ ...value, [k]: e.target.checked })}
              />
            ) : (
              <input
                type="number"
                step="any"
                value={Number(value[k] ?? standard[k])}
                onChange={(e) => onChange({ ...value, [k]: +e.target.value })}
              />
            )}
          </label>
        ))}
      </div>
      <details>
        <summary>Response to each finding</summary>
        <p>
          Required stops and trading limits always apply. Rejection prevents new exposure. Loss limits
          can suspend entries while exits stay available.
          {exam ? ' Each deduction costs two discipline marks. Failure locks new entries.' : ''}
        </p>
        <div className="fields">
          {categories.map((k) => (
            <label key={k}>
              {k}
              <select
                value={value.actions[k] ?? 'Warn'}
                onChange={(e) =>
                  onChange({ ...value, actions: { ...value.actions, [k]: e.target.value } })
                }
              >
                {actions
                  .filter((a) => !['Premature exit', 'Repeated rejections'].includes(k) || a === 'Warn')
                  .filter((a) => exam || ['Warn', 'Reject'].includes(a))
                  .map((a) => (
                    <option key={a}>{a}</option>
                  ))}
              </select>
            </label>
          ))}
        </div>
      </details>
    </>
  )
}
export function TradingRules({ room }: { room: Room }) {
  const [v, set] = useState(room.rules ?? standard)
  return (
    <>
      <p>
        {room.name} · Changes take effect in the next practice session. Examinations keep their own
        rules.
      </p>
      <RuleFields value={v} onChange={set} />
      <button className="primary" onClick={() => save('/rooms/' + room._id + '/rules', v, 'PUT')}>
        Save trading rules
      </button>
    </>
  )
}
