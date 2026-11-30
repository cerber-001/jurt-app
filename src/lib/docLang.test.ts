// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { memoryStorage } from '../../tests/helpers/memoryStorage'

afterEach(() => vi.unstubAllGlobals())

test('document.documentElement.lang следует выбранному языку: при старте и при смене', async () => {
  vi.stubGlobal('localStorage', memoryStorage())
  localStorage.setItem('jurt.lang', 'kk')
  vi.resetModules()
  await import('./i18n')
  const { lang } = await import('./store')
  expect(document.documentElement.lang).toBe('kk')
  lang.value = 'en'
  expect(document.documentElement.lang).toBe('en')
  lang.value = 'ru'
  expect(document.documentElement.lang).toBe('ru')
})
