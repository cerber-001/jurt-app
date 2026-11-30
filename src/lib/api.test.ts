import { afterEach, describe, expect, test, vi } from 'vitest'
import { ApiFail, fetchApp, vote } from './api'
import { FetchTimeout } from './fetchTimeout'

afterEach(() => vi.unstubAllGlobals())

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const stub = (fn: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(fn))
const failOf = async (p: Promise<unknown>) => { try { await p } catch (e) { return e as ApiFail }; throw new Error('не упало') }

describe('fetchApp', () => {
  test('успех отдаёт данные', async () => {
    stub(async () => json({ ok: true, group: { code: 'UMRA-0010' } }))
    await expect(fetchApp({ g: 'umra-0010' })).resolves.toMatchObject({ ok: true })
  })

  test('сервер сказал ok:false — его текст', async () => {
    stub(async () => json({ ok: false, error: 'Личный код не найден' }))
    expect((await failOf(fetchApp({}))).message).toBe('Личный код не найден')
  })

  test('таймаут — понятное «нет связи»', async () => {
    stub(async () => { throw new FetchTimeout(10_000) })
    const e = await failOf(fetchApp({}))
    expect(e).toBeInstanceOf(ApiFail)
    expect(e.kind).toBe('network')
  })

  test('сетевой сбой — «нет связи»', async () => {
    stub(async () => { throw new TypeError('Failed to fetch') })
    expect((await failOf(fetchApp({}))).kind).toBe('network')
  })

  test('HTML вместо JSON — «сервер ответил не тем», без слов «код»/«ссылка» (их store трактует как неверный личный код)', async () => {
    stub(async () => new Response('<html>502</html>', { status: 502 }))
    const e = await failOf(fetchApp({}))
    expect(e.kind).toBe('server')
    expect(e.message).not.toMatch(/код|ссылка/i)
    expect(e.message).toContain('502')
  })

  test('HTTP-ошибка с JSON без поля ok — тоже «не тем»', async () => {
    stub(async () => json({ message: 'boom' }, 500))
    expect((await failOf(fetchApp({}))).kind).toBe('server')
  })

  test('HTTP-ошибка с JSON {ok:false,error} — текст сервера', async () => {
    stub(async () => json({ ok: false, error: 'Нет такой группы' }, 404))
    expect((await failOf(fetchApp({}))).message).toBe('Нет такой группы')
  })

  test('неверный вид личного кода — до запроса', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    await expect(fetchApp({ p: '!!' })).rejects.toBeInstanceOf(ApiFail)
    expect(f).not.toHaveBeenCalled()
  })
})

describe('post (через vote)', () => {
  test('успех', async () => {
    stub(async () => json({ ok: true, polls: [] }))
    await expect(vote('abcdef', '1', 0)).resolves.toMatchObject({ ok: true })
  })
  test('таймаут и не-JSON различаются', async () => {
    stub(async () => { throw new FetchTimeout(10_000) })
    expect((await failOf(vote('abcdef', '1', 0))).kind).toBe('network')
    stub(async () => new Response('nope', { status: 200 }))
    expect((await failOf(vote('abcdef', '1', 0))).kind).toBe('server')
  })
})
