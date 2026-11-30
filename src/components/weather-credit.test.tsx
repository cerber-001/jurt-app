// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { render } from 'preact'
import { act } from 'preact/test-utils'
import { lang } from '../lib/store'
import { WeatherCredit } from './weather-credit'

afterEach(() => { lang.value = 'ru' })

test('подпись «Погода: Open-Meteo» — ссылка на источник, на трёх языках', async () => {
  const root = document.createElement('div')
  await act(() => { render(<WeatherCredit />, root) })
  const a = root.querySelector('a')!
  expect(a.textContent).toBe('Погода: Open-Meteo')
  expect(a.getAttribute('href')).toBe('https://open-meteo.com/')
  expect(a.getAttribute('rel')).toContain('noopener')
  lang.value = 'en'
  await act(() => { render(<WeatherCredit />, root) })
  expect(root.querySelector('a')!.textContent).toBe('Weather: Open-Meteo')
  lang.value = 'kk'
  await act(() => { render(<WeatherCredit />, root) })
  expect(root.querySelector('a')!.textContent).toBe('Ауа райы: Open-Meteo')
})
