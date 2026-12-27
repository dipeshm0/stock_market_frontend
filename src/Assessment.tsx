import { useState } from 'react'
import { topics, type Config, type Question } from './contracts/exam'
import { useData, save } from './api'
import type { Scenario } from './contracts/scenario'

export function AssessmentEditor({
  base,
  value,
  update,
}: {
  base: string
  value: Config
  update: (x: Partial<Config>) => void
}) {
  const history = useData<import('./contracts/live').RunInfo[]>(base + '/runs')
  const templates = useData<{ name: string; config: Scenario }[]>(base + '/scenarios')
  const a = value.assessment
  const questions = a?.questions ?? []
  const change = (x: Partial<NonNullable<Config['assessment']>>) =>
    update({ assessment: { weight: 30, minimum: 1, shuffle: true, questions, ...a, ...x } })
  const set = (i: number, x: Partial<Question>) =>
    change({ questions: questions.map((q, j) => (i === j ? { ...q, ...x } : q)) })
  return (
    <details>
      <summary>Scenario sequence and identification tasks · {questions.length}</summary>
      <div className="stack">
        <label>
          Historical replay
          <select
            value={value.replayRun ?? ''}
            onChange={(e) => update({ replayRun: e.target.value || undefined })}
          >
            <option value="">New simulation</option>
            {history.data
              ?.filter((r) => r.status === 'ended')
              .map((r) => (
                <option key={r._id} value={r._id}>
                  {new Date(r.createdAt).toLocaleString()}
                </option>
              ))}
          </select>
        </label>
        {value.replayRun && (
          <p>
            Replays the original stream from the opening bell. Match its instruments and currency. The
            replay supersedes the selected sequence.
          </p>
        )}
        <label>
          Saved classroom sequence
          <select
            value=""
            onChange={(e) => {
              if (e.target.value === 'clear')
                return update({ scenario: { ...value.scenario, lessons: undefined } })
              const { start, end, ...config } = templates.data![+e.target.value].config
              update({ scenario: config })
            }}
          >
            <option value="" disabled>
              Choose a template
            </option>
            <option value="clear">Use basic market conditions</option>
            {templates.data?.map(
              (t, i) =>
                t.config.lessons && (
                  <option key={i} value={i}>
                    {t.name}
                  </option>
                )
            )}
          </select>
        </label>
        {value.scenario.lessons?.map((l, i) => (
          <p key={i}>
            {i + 1}. {l.id} · {l.outcome} · {l.bars} × {l.frame}s
          </p>
        ))}
        <small>
          Use the simulation builder to save a sequence. Write questions about the visible chart or your
          trading plan. Use a consistent answer across randomized outcomes.
        </small>
        {a && (
          <div className="fields">
            <label>
              Task weight (%)
              <input
                type="number"
                min="1"
                max="100"
                value={a.weight}
                onChange={(e) => change({ weight: +e.target.value })}
              />
            </label>
            <label>
              Minimum responses
              <input
                type="number"
                min="1"
                max={questions.length}
                value={a.minimum}
                onChange={(e) => change({ minimum: +e.target.value })}
              />
            </label>
            <label>
              Shuffle questions
              <input
                type="checkbox"
                checked={a.shuffle}
                onChange={(e) => change({ shuffle: e.target.checked })}
              />
            </label>
          </div>
        )}
        {questions.map((q, i) => (
          <fieldset className="stack" key={i}>
            <legend>Task {i + 1}</legend>
            <label>
              Topic
              <select
                value={q.topic}
                onChange={(e) => set(i, { topic: e.target.value as Question['topic'] })}
              >
                {topics.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Prompt
              <input value={q.prompt} onChange={(e) => set(i, { prompt: e.target.value })} />
            </label>
            <label>
              Choices, one per line
              <textarea
                rows={4}
                value={q.choices.join('\n')}
                onChange={(e) => set(i, { choices: e.target.value.split('\n') })}
              />
            </label>
            <label>
              Correct answer
              <select value={q.correct} onChange={(e) => set(i, { correct: +e.target.value })}>
                {q.choices.map((c, j) => (
                  <option key={j} value={j}>
                    {c || 'Choice ' + (j + 1)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Review explanation
              <input value={q.explanation} onChange={(e) => set(i, { explanation: e.target.value })} />
            </label>
            <button
              type="button"
              onClick={() =>
                questions.length === 1
                  ? update({ assessment: undefined })
                  : change({ questions: questions.filter((_, j) => i !== j) })
              }
            >
              Remove task
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          disabled={questions.length >= 20}
          onClick={() =>
            change({
              questions: [
                ...questions,
                { topic: 'Chart', prompt: '', choices: ['', ''], correct: 0, explanation: '' },
              ],
            })
          }
        >
          Add task
        </button>
      </div>
    </details>
  )
}
export function Tasks({ base }: { base: string }) {
  const query = useData<{
    questions: { prompt: string; choices: string[]; selected?: number; id: number }[]
    weight: number
    minimum: number
  }>(base + '/tasks')
  const [busy, wait] = useState(false)
  if (!query.data) return <p>{query.error?.message ?? 'Loading tasks…'}</p>
  const { questions, minimum, weight } = query.data
  return (
    <>
      <p>
        {questions.filter((q) => q.selected != null).length} answered · {minimum} required · {weight}% of
        total marks
      </p>
      {questions.map((q, i) => (
        <fieldset className="stack" key={q.id}>
          <legend>
            {i + 1}. {q.prompt}
          </legend>
          {q.choices.map((c, j) => (
            <button
              key={j}
              aria-pressed={q.selected === j}
              disabled={busy}
              className={q.selected === j ? 'active' : ''}
              style={{ whiteSpace: 'normal' }}
              onClick={async () => {
                wait(true)
                try {
                  await save(base + '/tasks', { id: q.id, choice: j }, 'POST', 'Answer saved')
                } finally {
                  wait(false)
                }
              }}
            >
              {q.selected === j ? '✓ ' : ''}
              {c}
            </button>
          ))}
        </fieldset>
      ))}
    </>
  )
}
