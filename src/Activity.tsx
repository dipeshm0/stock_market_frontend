import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { avg } from './contracts/book'
import { format } from './contracts/region'
import { useBalance, useLive, type Context, tone } from './live'
import { sendOrder } from './Ticket'
export function Activity({ room, base, edit }: Context & { edit: () => void }) {
  const { money, price, time: exchangeTime } = format(room.region)
  const book = useLive((s) => s.book),
    live = useLive((s) => s.live),
    v = useBalance(room),
    [tab, set] = useState('Positions'),
    [hidden, hide] = useState(false)
  const orders =
    book?.orders
      .filter((o) => (tab === 'Pending' ? o.status === 'pending' : o.status !== 'pending'))
      .reverse() || []
  const trades = book?.trades.filter((t) => (tab === 'Closed' ? t.closed : true)).reverse() || []
  const square = (symbol?: string) => {
    if (confirm('Square off ' + (symbol || 'all positions') + ' and cancel pending orders?'))
      void sendOrder(base, { action: 'square', symbol })
  }
  return (
    <section className={'activity panel ' + (hidden ? 'collapsed' : '')}>
      <nav className="row tabs">
        {['Positions', 'Pending', 'Orders', 'Trades', 'Closed', 'P&L'].map((t) => (
          <button
            key={t}
            className={tab === t ? 'chosen' : ''}
            onClick={() => {
              set(t)
              hide(false)
            }}
          >
            {t}
            {t === 'Positions' && <i>{book?.positions.length ?? 0}</i>}
            {t === 'Pending' && <i>{book?.orders.filter((o) => o.status === 'pending').length ?? 0}</i>}
          </button>
        ))}
        <button className="ml-auto" onClick={() => hide(!hidden)}>
          {hidden ? <ChevronUp /> : <ChevronDown />}
        </button>
      </nav>
      <div className="scroll">
        {tab === 'Positions' ? (
          <table>
            <thead>
              <tr>
                <th>Instrument</th>
                <th>Qty</th>
                <th>Avg. price</th>
                <th>LTP</th>
                <th>P&L</th>
                <th>
                  <button disabled={!book?.positions.length} onClick={() => square()}>
                    Exit all
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {book?.positions.map((p) => {
                const px = live?.quotes.find((q) => q.symbol === p.symbol)?.price ?? 0,
                  pnl = (px - avg(p)) * p.qty * (room.region?.multiplier ?? 1)
                return (
                  <tr key={p.symbol}>
                    <td>{p.symbol}</td>
                    <td>{p.qty}</td>
                    <td>{money(avg(p))}</td>
                    <td>{money(px)}</td>
                    <td className={tone(pnl)}>{money(pnl)}</td>
                    <td>
                      <button onClick={() => square(p.symbol)}>Exit</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : tab === 'Pending' || tab === 'Orders' ? (
          <table>
            <thead>
              <tr>
                {['Time', 'Symbol', 'Side', 'Type', 'Qty', 'Price', 'Status', ''].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>{exchangeTime(o.time)}</td>
                  <td>{o.symbol}</td>
                  <td>{o.side}</td>
                  <td>{o.type}</td>
                  <td>{o.qty}</td>
                  <td>{money(o.price ?? o.limit ?? o.trigger ?? 0)}</td>
                  <td>{o.reason || o.status}</td>
                  <td>
                    {o.status === 'pending' && (
                      <>
                        {o.oco && o.type === 'Stop market' && o.trigger && (
                          <button
                            onClick={() => {
                              const amount = prompt('Protective stop for ' + o.symbol, price(o.trigger!))
                              if (amount)
                                void sendOrder(base, {
                                  action: 'protect',
                                  id: o.id,
                                  trigger: Math.round(+amount * 100),
                                })
                            }}
                          >
                            Adjust stop
                          </button>
                        )}
                        {!o.oco && (
                          <button
                            onClick={() => {
                              useLive.setState({ ticket: o, symbol: o.symbol })
                              edit()
                            }}
                          >
                            Edit
                          </button>
                        )}
                        <button onClick={() => sendOrder(base, { action: 'cancel', id: o.id })}>
                          Cancel
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : tab === 'P&L' ? (
          <div className="row wrap p-5">
            {Object.entries(v).map(([k, n]) => (
              <div className="stat" key={k}>
                {k}
                <b>{money(n)}</b>
              </div>
            ))}
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                {['Time', 'Symbol', 'Side', 'Qty', 'Price', 'Fee', 'Gross P&L'].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {trades.map((t) => (
                <tr key={t.id}>
                  <td>{exchangeTime(t.time)}</td>
                  <td>{t.symbol}</td>
                  <td>{t.side}</td>
                  <td>{tab === 'Closed' ? t.closed : t.qty}</td>
                  <td>{money(t.price)}</td>
                  <td>{money(t.fee)}</td>
                  <td className={tone(t.pnl)}>{money(t.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tab !== 'P&L' &&
          !(tab === 'Positions'
            ? book?.positions.length
            : tab === 'Pending' || tab === 'Orders'
              ? orders.length
              : trades.length) && (
            <p className="empty">
              No {tab === 'Closed' ? 'closed trades' : tab.toLowerCase()} in this session
            </p>
          )}
      </div>
    </section>
  )
}
