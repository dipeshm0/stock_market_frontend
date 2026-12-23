const { calculate, names } = require('../.test-dist/analysis')
const { point } = require('../.test-dist/candles')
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
