/* fetch со сроком ожидания: без него запрос на плохой сети висит минутами и экран «грузится» вечно.
   Срок вышел — бросаем FetchTimeout, чтобы вызывающий отличил «нет ответа» от «ответили не то». */

/** Срок по умолчанию для обычных запросов (данные группы, погода, контент) */
export const DEFAULT_TIMEOUT_MS = 10_000

export class FetchTimeout extends Error {
  readonly ms: number
  constructor(ms: number) { super('timeout ' + ms / 1000 + ' s'); this.name = 'FetchTimeout'; this.ms = ms }
}

export async function fetchTimeout(input: RequestInfo | URL, init: RequestInit = {}, ms = DEFAULT_TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(input, { ...init, signal: ctrl.signal })
  } catch (e) {
    throw ctrl.signal.aborted ? new FetchTimeout(ms) : e
  } finally {
    clearTimeout(timer)
  }
}
