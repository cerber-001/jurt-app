import { describe, expect, test } from 'vitest'
import { tripEndedByRet } from './tripEnd'

const at = (iso: string) => new Date(iso)

describe('tripEndedByRet — поездка закончилась по дате возврата', () => {
  test('дата возврата раньше сегодняшнего дня — закончилась', () => {
    expect(tripEndedByRet('07.11.2026', at('2026-11-08T09:00:00+03:00'))).toBe(true)
    expect(tripEndedByRet('2026-11-07', at('2026-11-30T09:00:00+03:00'))).toBe(true)
  })
  test('в день возврата и до него — идёт', () => {
    expect(tripEndedByRet('07.11.2026', at('2026-11-07T23:30:00+03:00'))).toBe(false)
    expect(tripEndedByRet('07.11.2026', at('2026-11-01T09:00:00+03:00'))).toBe(false)
  })
  test('нет даты или не разбирается — как раньше (не закончилась)', () => {
    for (const bad of ['', ' ', '—', '-', 'скоро', '31.02.2026', '32.13.2026', undefined, null]) {
      expect(tripEndedByRet(bad, at('2030-01-01T00:00:00Z')), String(bad)).toBe(false)
    }
  })
  test('пробелы по краям не мешают', () => {
    expect(tripEndedByRet(' 07.11.2026 ', at('2026-11-10T00:00:00Z'))).toBe(true)
  })
})
