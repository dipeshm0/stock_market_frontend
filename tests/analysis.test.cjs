const { calculate, names } = require('../.test-dist/contracts/analysis')
const { point } = require('../.test-dist/contracts/candles')
const data = [1, 2, 3, 4, 5, 6, 8, 7, 10, 9, 11, 8, 9, 8, 9, 10, 9, 8, 7, 10]
const bars = data.map((x, i) => point(50000 + i * 60, x * 100, i + 1))
function series(name, rows = bars, period = 3) {
  return calculate(rows, { name, period, slow: 5, signal: 2, factor: 2 })
}
test('manual moving average, VWAP, OBV, RSI, MACD, Bollinger and Wilder values', () => {
  expect(series('SMA')[0][2]).toBe(2)
  expect(series('EMA')[0][6]).toBe(6.5)
  expect(series('VWAP')[0][2]).toBeCloseTo(14 / 6)
  expect(series('OBV')[0][7]).toBe(20)
  expect(series('MACD')[0][4]).toBe(1)
  expect(series('Bollinger Bands')[1][2]).toBeCloseTo(2 + 2 * Math.sqrt(2 / 3))
  expect(series('ATR')[0][2]).toBeCloseTo(2 / 3)
  const classic = [
    44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28,
    46.28,
  ]
  expect(
    series(
      'RSI',
      classic.map((x, i) => point(i, x * 100, 1)),
      14
    )[0][14]
  ).toBeCloseTo(70.46, 2)
})
test.each(names)('%s does not use future bars', (name) => {
  const prefix = series(name, bars.slice(0, 17))
  series(name).forEach((a, i) => expect(a.slice(0, 17)).toEqual(prefix[i]))
})

test('VWAP and daily candles reset at local midnight on a DST transition', () => {
  const { aggregate } = require('../.test-dist/contracts/candles')
  const rows = ['2026-03-08T04:59:00Z', '2026-03-08T05:00:00Z', '2026-03-08T07:00:00Z'].map((iso, i) =>
    point(Date.parse(iso) / 1000, 100 * (i + 1), 1)
  )
  expect(calculate(rows, { name: 'VWAP' }, 'America/New_York')[0]).toEqual([1, 2, 2.5])
  expect(calculate(rows, { name: 'VWAP' }, 'Asia/Kolkata')[0]).toEqual([1, 1.5, 2])
  expect(aggregate(rows, 86400, rows[0].time, 'America/New_York').map((x) => x.volume)).toEqual([1, 2])
  expect(aggregate(rows, 86400, rows[0].time, 'Asia/Kolkata').map((x) => x.volume)).toEqual([3])
})

test('weighted, flow, channel, profile and swing studies use observed prices and volume', () => {
  expect(series('WMA')[0][2]).toBeCloseTo(14 / 6)
  expect(series('Money Flow Index')[0][3]).toBe(100)
  expect(series('Keltner Channels')[1][2]).toBeCloseTo(2 + 4 / 3)
  expect(series('Volume Profile')[0][2]).toBeGreaterThan(2.9)
  expect(series('Fibonacci Retracement')[2][2]).toBe(2)
  expect(series('Fibonacci Extension')[1][2]).toBeCloseTo(4.236)
})
