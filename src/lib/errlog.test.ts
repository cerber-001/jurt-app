// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { memoryStorage } from '../../tests/helpers/memoryStorage'

const rpc = vi.fn(async () => ({ error: null }))
vi.mock('./supabase', () => ({ getSupabase: vi.fn(async () => ({ rpc })) }))

const KEY = 'jurt.errlog'
const flush = () => new Promise<void>(r => setTimeout(r, 0))

async function load() {
  vi.resetModules()
  return await import('./errlog')
}
const fire = (message: string, filename = 'https://app.jurt.kz/assets/index-abc.js?v=1', lineno = 7) =>
  window.dispatchEvent(new ErrorEvent('error', { message, filename, lineno }))

/* каждый тест заново импортирует модуль и вешает обработчики на тот же window — снимаем их после теста */
const added: [string, EventListenerOrEventListenerObject][] = []
beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage()); rpc.mockClear(); rpc.mockResolvedValue({ error: null })
  const orig = window.addEventListener.bind(window)
  vi.spyOn(window, 'addEventListener').mockImplementation((type: string, l: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => { added.push([type, l]); orig(type, l, o) })
})
afterEach(() => {
  for (const [type, l] of added.splice(0)) window.removeEventListener(type, l)
  vi.restoreAllMocks(); vi.unstubAllGlobals(); history.replaceState(null, '', '/')
})

describe('scrub — вырезание личного', () => {
  test('p=, k=, g= в тексте и в адресе', async () => {
    const { scrub } = await load()
    expect(scrub('fail https://x.kz/?p=abc123xyz&g=UMRA-0010&k=secretsecret1 end')).not.toMatch(/abc123xyz|UMRA-0010|secretsecret1/)
    expect(scrub('bad #more?k=KEY123456789')).not.toContain('KEY123456789')
  })
  test('код группы вида UMRA-0010 и с хвостом', async () => {
    const { scrub } = await load()
    expect(scrub('group UMRA-0011-K7QD broke')).not.toMatch(/UMRA-0011|K7QD/)
  })
  test('обрезает до 300 знаков', async () => {
    const { scrub } = await load()
    expect(scrub('a'.repeat(1000)).length).toBe(300)
  })
})

describe('initErrorLog', () => {
  test('ловит window error: запись без query и без лишнего', async () => {
    const { initErrorLog, readErrorLog } = await load()
    initErrorLog()
    history.replaceState(null, '', '/?p=mycode123#more/faq?k=zzzzzzzzzzzzzzzz')
    fire('Boom ?p=mycode123')
    const [r] = readErrorLog()
    expect(r.msg).not.toContain('mycode123')
    expect(r.file).toBe('https://app.jurt.kz/assets/index-abc.js')
    expect(r.line).toBe(7)
    expect(r.route).toBe('#more/faq')
    expect(r.lang).toBe('ru')
    expect(typeof r.at).toBe('number')
    expect(JSON.stringify(r)).not.toMatch(/mycode123|zzzzzzzz/)
  })

  test('ловит unhandledrejection', async () => {
    const { initErrorLog, readErrorLog } = await load()
    initErrorLog()
    const ev = new Event('unhandledrejection') as Event & { reason: unknown }
    ev.reason = new Error('promise fail')
    window.dispatchEvent(ev)
    expect(readErrorLog()[0].msg).toContain('promise fail')
  })

  test('повторный вызов не вешает второй обработчик', async () => {
    const { initErrorLog, readErrorLog } = await load()
    initErrorLog(); initErrorLog()
    fire('once')
    expect(readErrorLog()).toHaveLength(1)
  })

  test('в localStorage не больше 20 записей, новые в конце', async () => {
    const { initErrorLog, readErrorLog } = await load()
    initErrorLog()
    for (let i = 0; i < 25; i++) fire('e' + i, 'f.js', i)
    const log = readErrorLog()
    expect(log).toHaveLength(20)
    expect(log[19].msg).toBe('e24')
    expect(JSON.parse(localStorage.getItem(KEY)!)).toHaveLength(20)
  })

  test('отправка: не больше 5 за сессию, одинаковые подряд не шлются', async () => {
    const { initErrorLog } = await load()
    initErrorLog()
    fire('same'); fire('same'); fire('same')
    await flush()
    expect(rpc).toHaveBeenCalledTimes(1)
    for (let i = 0; i < 10; i++) fire('uniq' + i)
    await flush()
    expect(rpc).toHaveBeenCalledTimes(5)
  })

  test('RPC client_error_log с payload до 4000 байт', async () => {
    const { initErrorLog } = await load()
    initErrorLog()
    fire('x'.repeat(5000))
    await flush()
    const [name, args] = rpc.mock.calls[0] as unknown as [string, { payload: Record<string, unknown> }]
    expect(name).toBe('client_error_log')
    expect(JSON.stringify(args.payload).length).toBeLessThan(4000)
    expect(Object.keys(args.payload).every(k => ['at', 'build', 'file', 'lang', 'line', 'msg', 'route', 'ua'].includes(k))).toBe(true)
  })

  test('сбой отправки тихий и не порождает новых записей', async () => {
    rpc.mockRejectedValue(new Error('offline'))
    const { initErrorLog, readErrorLog } = await load()
    initErrorLog()
    fire('first')
    await flush()
    expect(readErrorLog()).toHaveLength(1)
  })

  test('localStorage недоступен — не падает', async () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('x') }, setItem() { throw new Error('x') } })
    const { initErrorLog } = await load()
    initErrorLog()
    expect(() => fire('no storage')).not.toThrow()
  })
})
