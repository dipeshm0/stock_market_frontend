import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, X, Plus, Settings2 } from 'lucide-react'
import { defaults, type Room, type User, type Stock, type Branding } from './contracts/contracts'
import { International, MarketFields, classroomDefaults, classroomRegion } from './Region'
import { format, india } from './contracts/region'
import { Accounts } from './Accounts'
import { useData, notify, save, useBrand } from './api'
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const closeButton = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const trigger = document.activeElement
    closeButton.current?.focus()
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus()
    }
  }, [])
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
        if (e.key !== 'Tab') return
        const controls = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>(
            'button, input, select, textarea, summary, a[href], [tabindex]'
          )
        ).filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length)
        const boundary = e.shiftKey ? controls[0] : controls.at(-1)
        if (e.target === boundary) {
          e.preventDefault()
          const next = e.shiftKey ? controls.at(-1) : controls[0]
          next?.focus()
        }
      }}
    >
      <section role="dialog" aria-modal="true" tabIndex={-1} aria-label={title} className="modal stack">
        <div className="row">
          <h3>{title}</h3>
          <button ref={closeButton} className="ml-auto" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}
type Values = Record<string, string | number | boolean>
const captions: Record<string, string> = {
  capital: 'Capital',
  interval: 'Tick interval (ms)',
  maxQty: 'Max quantity',
  maxTrades: 'Max fills',
  maxLoss: 'Max loss',
  bps: 'Fee (basis points)',
  margin: 'Short margin fraction',
  short: 'Allow shorts',
  initial: 'Starting price',
  tick: 'Tick size',
  min: 'Minimum',
  max: 'Maximum',
  brokerage: 'Brokerage',
  spread: 'Spread (ticks)',
  beta: 'Market sensitivity',
  volume: 'Mean tick volume',
  drawdownWeight: 'Drawdown weight',
  primary: 'Accent colour',
}
export function Fields({
  initial,
  options = {},
  cash = [],
  onSave,
  button = 'Save',
  children,
}: {
  initial: Values
  options?: Record<string, string[][]>
  cash?: string[]
  onSave: (values: Values) => Promise<unknown>
  button?: string
  children?: ReactNode
}) {
  const [pending, set] = useState(false)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (pending) return
        const form = e.currentTarget,
          fd = new FormData(form),
          values: Values = {}
        for (const [k, v] of Object.entries(initial)) {
          const s = String(fd.get(k) ?? '')
          values[k] =
            typeof v === 'boolean'
              ? fd.has(k)
              : cash.includes(k)
                ? Math.round(+s * 100)
                : typeof v === 'number'
                  ? +s
                  : s
        }
        try {
          set(true)
          if (await onSave(values)) form.reset()
        } catch (e) {
          notify(String(e))
        } finally {
          set(false)
        }
      }}
    >
      <div className="fields">
        {Object.entries(initial).map(([k, v]) => (
          <label key={k}>
            {captions[k] || k.replace(/([A-Z])/g, ' $1')}
            {options[k] ? (
              <select name={k} defaultValue={String(v)} required>
                {options[k].map(([key, label]) => (
                  <option value={key} key={key}>
                    {label}
                  </option>
                ))}
              </select>
            ) : typeof v === 'boolean' ? (
              <input type="checkbox" defaultChecked={v} name={k} />
            ) : (
              <input
                name={k}
                required={!['contact'].includes(k)}
                type={
                  k.toLowerCase().includes('password') || k === 'current'
                    ? 'password'
                    : k === 'email'
                      ? 'email'
                      : k === 'primary'
                        ? 'color'
                        : k === 'close' || k === 'open'
                          ? 'time'
                          : typeof v === 'number'
                            ? 'number'
                            : 'text'
                }
                step={cash.includes(k) ? '.01' : 'any'}
                defaultValue={cash.includes(k) ? Number(v) / 100 : v}
              />
            )}
          </label>
        ))}
      </div>
      {children}
      <button className="primary" disabled={pending}>
        {pending ? 'Saving…' : button}
      </button>
    </form>
  )
}
export function Membership({ room }: { room: Room }) {
  const base = '/rooms/' + room._id + '/members',
    members = useData<(User & { blocked: boolean })[]>(base)
  return (
    <div className="stack">
      <h4>Enrol student</h4>
      <form
        className="row wrap"
        onSubmit={async (e) => {
          e.preventDefault()
          const f = e.currentTarget
          if (await save(base, Object.fromEntries([...new FormData(f)].filter(([, v]) => v)))) f.reset()
        }}
      >
        <input name="email" type="email" required placeholder="Email" />
        <input name="name" placeholder="Name if new" />
        <input type="password" name="password" placeholder="Password if new (12+)" />
        <button className="primary">Enrol</button>
      </form>
      <label>
        Import CSV · email,name,password (up to 100)
        <input
          type="file"
          accept=".csv"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (file && file.size <= 100000 && file.name.endsWith('.csv'))
              await save(base, { csv: await file.text() })
            else notify('Select a CSV under 100 KB')
          }}
        />
      </label>
      {members.data?.map((u) => (
        <div className="row" key={u._id}>
          {u.name}
          <span className="muted">{u.email}</span>
          <button
            className="ml-auto"
            onClick={() => save(base + '/' + u._id, { blocked: !u.blocked }, 'PATCH')}
          >
            {u.blocked ? 'Enable' : 'Disable'} trading
          </button>
          <button
            className="down"
            onClick={() =>
              confirm('Remove student from classroom?') && save(base + '/' + u._id, undefined, 'DELETE')
            }
          >
            Remove
          </button>
        </div>
      ))}
      {!members.data?.length && <p>{members.isLoading ? 'Loading…' : 'No students enrolled'}</p>}
    </div>
  )
}
function BrandingPanel({ brand }: { brand: Branding }) {
  const { name, title, primary, capital, drawdownWeight, contact } = brand
  const [logo, update] = useState({ logo: brand.logo, favicon: brand.favicon })
  return (
    <Fields
      initial={{ name, title, primary, drawdownWeight, contact }}
      cash={['capital']}
      onSave={(v) => save('/settings', { ...v, ...logo, capital, region: brand.region }, 'PUT')}
    >
      {(['logo', 'favicon'] as const).map((k) => (
        <label key={k}>
          {k} · PNG, JPEG or WebP under 250 KB
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (!f || f.size > 256000) return notify('Maximum 250 KB')
              const r = new FileReader()
              r.onload = () => update({ ...logo, [k]: r.result as string })
              r.readAsDataURL(f)
            }}
          />
          {logo[k] && (
            <button type="button" onClick={() => update({ ...logo, [k]: '' })}>
              Clear {k}
            </button>
          )}
        </label>
      ))}
    </Fields>
  )
}
function Catalog({ stocks }: { stocks: Stock[] }) {
  const [s, set] = useState(stocks[0])
  if (!s) return <p>Run the database seed first.</p>
  const {
    symbol,
    name,
    sector,
    initial,
    tick,
    volatility,
    trend,
    liquidity,
    volume,
    spread,
    beta,
    min,
    max,
  } = s
  return (
    <>
      <select value={symbol} onChange={(e) => set(stocks.find((x) => x.symbol === e.target.value)!)}>
        {stocks.map((x) => (
          <option key={x.symbol}>{x.symbol}</option>
        ))}
      </select>
      <p>Enter a new symbol to add a stock. Changes take effect next session.</p>
      <Fields
        key={symbol}
        initial={{
          symbol,
          name,
          sector,
          initial,
          tick,
          volatility,
          trend,
          liquidity,
          volume,
          spread,
          beta,
          min,
          max,
        }}
        cash={['initial', 'tick', 'min', 'max']}
        onSave={(v) => save('/stocks', v, 'PUT')}
      />
    </>
  )
}
function Audit() {
  const fmt = format(useBrand().data?.region)
  const [page, set] = useState(0)
  const log = useData<
    { _id: string; createdAt: string; actor: string; action: string; subject: string }[]
  >('/audit?page=' + page)
  return (
    <>
      {log.data?.map((l) => (
        <p key={l._id}>
          {fmt.stamp(l.createdAt)} · <b>{l.action}</b>
          <br />
          {l.actor} → {l.subject}
        </p>
      ))}
      <div className="row">
        <button disabled={!page} onClick={() => set(page - 1)}>
          Previous
        </button>
        <button disabled={log.data?.length !== 50} onClick={() => set(page + 1)}>
          Next
        </button>
      </div>
    </>
  )
}
export function Manage({
  page,
  user,
  rooms,
  select,
  close,
}: {
  user: User
  page: string
  rooms: Room[]
  select: (id: string) => void
  close: () => void
}) {
  const admin = user.role === 'admin',
    brand = useBrand().data || defaults
  const accounts = useData<User[]>(admin ? '/users' : '')
  const users = accounts.data || [],
    catalog = useData<Stock[]>('/stocks'),
    stocks = catalog.data || []
  const [section, change] = useState(page),
    [market, setMarket] = useState(brand.region ?? india),
    [initialCapital, setCapital] = useState(brand.capital),
    [editing, edit] = useState<Room>(),
    [symbols, choose] = useState<string[]>([])
  const {
    name,
    teacher,
    capital,
    interval,
    open,
    close: end,
    short,
    margin,
    maxQty,
    maxTrades,
    maxLoss,
    brokerage,
    bps,
    archived,
  } = editing || {
    name: '',
    teacher: user._id,
    capital: initialCapital,
    interval: 500,
    open: market.open,
    close: market.close,
    short: true,
    margin: 0.5,
    maxQty: 5000,
    maxTrades: 100,
    maxLoss: Math.max(100, Math.round(initialCapital / 1000) * 100),
    brokerage: market.brokerage,
    bps: market.bps,
    archived: false,
  }
  function start(r?: Room) {
    edit(r)
    const d = classroomDefaults(brand, r)
    setMarket(d.region)
    setCapital(d.capital)
    choose(r?.symbols || (d.region.symbols.length ? d.region.symbols : stocks.map((x) => x.symbol)))
    change(r ? 'Edit classroom' : 'New classroom')
  }
  return (
    <Modal title={page} close={close}>
      {section !== page && (
        <button className="self-start" onClick={() => change('Classrooms')}>
          <ArrowLeft aria-hidden="true" /> Back to Classrooms
        </button>
      )}
      {section === 'Classrooms' ? (
        <>
          <button onClick={() => start()} className="primary" disabled={!stocks.length}>
            <Plus />
            Create classroom
          </button>
          {rooms.map((r) => (
            <div key={r._id} className="row wrap">
              <b>{r.name}</b>
              <span className="muted">
                {r.code} {r.archived && '• Archived'}
              </span>
              <button
                className="ml-auto"
                onClick={() => {
                  edit(r)
                  change('Students')
                }}
              >
                Students
              </button>
              <button onClick={() => start(r)}>
                <Settings2 />
                Edit
              </button>
              <button
                onClick={() => {
                  select(r._id)
                  close()
                }}
              >
                Open
              </button>
            </div>
          ))}
        </>
      ) : section === 'Students' && editing ? (
        <Membership room={editing} />
      ) : section === 'Accounts' ? (
        accounts.isLoading ? (
          <p>Loading accounts…</p>
        ) : accounts.error ? (
          <div className="row">
            <p role="alert">{accounts.error.message}</p>
            <button onClick={() => accounts.refetch()}>Retry</button>
          </div>
        ) : (
          <Accounts users={users} rooms={rooms} />
        )
      ) : section === 'Stocks' ? (
        catalog.data ? (
          <Catalog stocks={stocks} />
        ) : (
          <p>{catalog.error?.message ?? 'Loading stocks…'}</p>
        )
      ) : section === 'Institute Settings' ? (
        <BrandingPanel brand={brand} />
      ) : ['International Settings', 'Market Presets'].includes(section) ? (
        <International brand={brand} stocks={stocks} />
      ) : section === 'Audit Logs' ? (
        <Audit />
      ) : (
        <>
          <h4>
            {section} · {market.currency}
          </h4>
          <MarketFields m={market} set={setMarket} locked={!!editing} />
          <Fields
            initial={{
              name,
              ...(admin ? { teacher } : {}),
              capital,
              open,
              close: end,
              interval,
              short,
              margin,
              maxQty,
              maxTrades,
              maxLoss,
              brokerage,
              bps,
              archived,
            }}
            options={{
              teacher: users.filter((u) => u.role === 'teacher' && u.active).map((u) => [u._id, u.name]),
            }}
            cash={['capital', 'maxLoss', 'brokerage']}
            onSave={async (v) => {
              if (
                await save(
                  '/rooms' + (editing ? '/' + editing._id : ''),
                  { teacher, ...v, symbols, region: classroomRegion(market) },
                  editing ? 'PUT' : 'POST'
                )
              )
                change('Classrooms')
            }}
          >
            <div className="row wrap">
              {stocks.map((s) => (
                <button
                  className={symbols.includes(s.symbol) ? 'active' : ''}
                  key={s.symbol}
                  type="button"
                  onClick={() =>
                    choose(
                      symbols.includes(s.symbol)
                        ? symbols.filter((x) => x !== s.symbol)
                        : [...symbols, s.symbol]
                    )
                  }
                >
                  {s.symbol}
                </button>
              ))}
            </div>
          </Fields>
        </>
      )}
    </Modal>
  )
}
