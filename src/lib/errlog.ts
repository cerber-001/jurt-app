/* Сбор ошибок на устройстве паломника: последние 20 лежат в localStorage, до 5 за сессию уходят в Supabase
   (RPC client_error_log, supabase/0005_client_errors.sql). Чтобы журнал не стал утечкой, в запись попадает
   только: сообщение (до 300 знаков, без p=/k=/g= и кодов групп), файл и строка, маршрут, язык, сборка,
   user agent, время. Ни личных кодов, ни ключей, ни содержимого localStorage. */
import { getSupabase } from './supabase'
import { lang } from './store'

const LS_KEY = 'jurt.errlog'
const KEEP = 20
const MAX_SENT = 5
const MSG_MAX = 300
const FIELD_MAX = 200

export interface ErrRecord {
  msg: string; file: string; line: number; route: string; lang: string; build: string; ua: string; at: number
}

/** ?p=… &k=… #g=… (в любом месте строки) и коды групп UMRA-0010 / UMRA-0011-K7QD */
const SECRET_PARAM = /([?&#;\s]|^)(p|k|g)=[^&\s#'")]*/gi
const GROUP_CODE = /\b[A-Za-z]+-\d{3,5}(?:-[A-Za-z0-9]{4,8})?\b/g

/** Сообщение без личного, не длиннее 300 знаков */
export function scrub(s: string): string {
  return s.replace(SECRET_PARAM, '$1$2=…').replace(GROUP_CODE, '[группа]').slice(0, MSG_MAX)
}

const cut = (s: string) => scrub(s).slice(0, FIELD_MAX)
const noQuery = (u: string) => u.split(/[?#]/)[0].slice(0, FIELD_MAX)

function buildId(): string {
  const v = (import.meta.env as Record<string, string | undefined>).VITE_BUILD_ID
  return v ? String(v).slice(0, 40) : ''
}

function toRecord(message: string, file: string, line: number): ErrRecord {
  return {
    msg: scrub(message || 'error'),
    file: noQuery(file || ''),
    line: Number.isFinite(line) ? line : 0,
    route: (typeof location === 'undefined' ? '' : location.hash.split('?')[0]).slice(0, FIELD_MAX),
    lang: lang.value,
    build: buildId(),
    ua: cut(typeof navigator === 'undefined' ? '' : navigator.userAgent),
    at: Date.now(),
  }
}

export function readErrorLog(): ErrRecord[] {
  try {
    const a: unknown = JSON.parse(localStorage.getItem(LS_KEY) || '[]')
    return Array.isArray(a) ? (a as ErrRecord[]) : []
  } catch { return [] /* испорченный журнал — как пустой */ }
}

function store(rec: ErrRecord) {
  try { localStorage.setItem(LS_KEY, JSON.stringify([...readErrorLog(), rec].slice(-KEEP))) }
  catch { /* хранилище недоступно или переполнено — журнал на устройстве необязателен */ }
}

let sent = 0
let lastKey = ''

function send(rec: ErrRecord) {
  const key = rec.msg + '|' + rec.file + '|' + rec.line
  if (sent >= MAX_SENT || key === lastKey) return
  lastKey = key
  sent++
  const payload = { ...rec, build: rec.build || undefined }
  // сбой отправки (нет сети, нет прав, нет функции) — тихо: ошибку ошибок логировать нельзя, это рекурсия
  void getSupabase().then(c => c.rpc('client_error_log', { payload })).catch(() => undefined)
}

/** Записать и отправить; сам не бросает */
export function recordError(message: string, file = '', line = 0) {
  try {
    const rec = toRecord(message, file, line)
    store(rec)
    send(rec)
  } catch { /* обработчик ошибок не должен сам ронять страницу */ }
}

let started = false

export function initErrorLog() {
  if (started || typeof window === 'undefined') return
  started = true
  window.addEventListener('error', e => recordError(e.message, e.filename, e.lineno))
  window.addEventListener('unhandledrejection', e => {
    const r = (e as PromiseRejectionEvent).reason as unknown
    recordError(r instanceof Error ? r.message : String(r))
  })
}
