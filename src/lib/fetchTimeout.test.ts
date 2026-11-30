import { afterEach, describe, expect, test, vi } from 'vitest'
import { FetchTimeout, fetchTimeout } from './fetchTimeout'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

/** fetch, который не отвечает, пока его не оборвут через signal */
function hangingFetch() {
  return vi.fn((_u: unknown, init?: RequestInit) => new Promise<Response>((_res, rej) => {
    init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))
  }))
}

describe('fetchTimeout', () => {
  test('отдаёт ответ, если успел', async () => {
    const r = new Response('ok')
    vi.stubGlobal('fetch', vi.fn(async () => r))
    await expect(fetchTimeout('/x')).resolves.toBe(r)
  })

  test('по умолчанию обрывает через 10 с и бросает FetchTimeout', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', hangingFetch())
    const p = fetchTimeout('/x')
    const caught = p.catch(e => e)
    await vi.advanceTimersByTimeAsync(9_999)
    let settled = false
    void caught.then(() => { settled = true })
    await Promise.resolve()
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(2)
    const e = await caught
    expect(e).toBeInstanceOf(FetchTimeout)
    expect((e as FetchTimeout).ms).toBe(10_000)
  })

  test('свой срок и параметры fetch передаются', async () => {
    vi.useFakeTimers()
    const f = hangingFetch()
    vi.stubGlobal('fetch', f)
    const caught = fetchTimeout('/x', { method: 'POST' }, 500).catch(e => e)
    await vi.advanceTimersByTimeAsync(501)
    expect(await caught).toBeInstanceOf(FetchTimeout)
    expect(f.mock.calls[0][1]?.method).toBe('POST')
  })

  test('обычная сетевая ошибка пробрасывается как есть', async () => {
    const boom = new TypeError('Failed to fetch')
    vi.stubGlobal('fetch', vi.fn(async () => { throw boom }))
    await expect(fetchTimeout('/x')).rejects.toBe(boom)
  })
})
