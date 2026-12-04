/* «Урок дня»: номер урока по дням с первого открытия, предел 30, проверка формата lessons.json */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { memoryStorage } from '../../tests/helpers/memoryStorage'
import { LESSON_COUNT, isLessons, lessonNumber, lessonOfDay, lessonTitle, localIso, readLessonStart } from './lessons'
import { lang } from './store'

beforeEach(() => { vi.stubGlobal('localStorage', memoryStorage()) })
afterEach(() => { vi.unstubAllGlobals(); lang.value = 'ru' })

describe('номер урока дня', () => {
  test('первый день — урок 1, дальше по дню', () => {
    expect(lessonNumber('2026-11-20', '2026-11-20')).toBe(1)
    expect(lessonNumber('2026-11-20', '2026-11-21')).toBe(2)
    expect(lessonNumber('2026-11-20', '2026-12-04')).toBe(15)
  })

  test('не больше 30 и не меньше 1 (часы переведены назад)', () => {
    expect(lessonNumber('2026-11-20', '2026-12-19')).toBe(30)
    expect(lessonNumber('2026-11-20', '2027-06-01')).toBe(LESSON_COUNT)
    expect(lessonNumber('2026-11-20', '2026-11-01')).toBe(1)
    expect(lessonNumber('мусор', '2026-11-20')).toBe(1)
  })

  test('дата старта ставится при первом показе и дальше не меняется', () => {
    expect(readLessonStart()).toBe('')
    expect(lessonOfDay('2026-11-20', true)).toBe(1)
    expect(localStorage.getItem('jurt.lesson.start')).toBe('2026-11-20')
    expect(lessonOfDay('2026-11-23', true)).toBe(4)
    expect(localStorage.getItem('jurt.lesson.start')).toBe('2026-11-20')
  })

  test('без права старта (просто посмотреть номер) дата не ставится', () => {
    expect(lessonOfDay('2026-11-20', false)).toBe(1)
    expect(localStorage.getItem('jurt.lesson.start')).toBeNull()
  })

  test('испорченная дата старта — начинаем заново с сегодня', () => {
    localStorage.setItem('jurt.lesson.start', 'вчера')
    expect(lessonOfDay('2026-11-20', true)).toBe(1)
    expect(localStorage.getItem('jurt.lesson.start')).toBe('2026-11-20')
  })

  test('сегодняшняя дата — по часам телефона', () => {
    expect(localIso(new Date(2026, 10, 5, 23, 59))).toBe('2026-11-05')
  })
})

describe('формат уроков', () => {
  test('готовящийся урок и готовый урок с проверкой — подходят', () => {
    expect(isLessons([{ n: 1, title: null, status: 'preparing' }])).toBe(true)
    expect(isLessons([{ n: 1, title: 'А', status: 'ready', paragraphs: ['п'], sources: ['и'], check: { q: 'в', options: ['а', 'б'], answer: 1, explain: 'п' } }])).toBe(true)
  })

  test('испорченное — не подходит', () => {
    expect(isLessons(null)).toBe(false)
    expect(isLessons([{ n: '1', title: null, status: 'preparing' }])).toBe(false)
    expect(isLessons([{ n: 1, title: null, status: 'done' }])).toBe(false)
    expect(isLessons([{ n: 1, title: 'А', status: 'ready', check: { q: 'в', options: ['а'], answer: 3, explain: '' } }])).toBe(false)
  })

  test('название: своё или «Урок N»', () => {
    expect(lessonTitle({ n: 16, title: null, status: 'preparing' })).toBe('Урок 16')
    expect(lessonTitle({ n: 2, title: 'Намерение', status: 'preparing' })).toBe('Намерение')
    lang.value = 'kk'
    expect(lessonTitle({ n: 16, title: null, status: 'preparing' })).toBe('16-сабақ')
  })
})

describe('файлы уроков в public/content', () => {
  const load = (rel: string) => JSON.parse(readFileSync(new URL('../../public/content/' + rel, import.meta.url), 'utf8')) as unknown
  test.each(['lessons.json', 'kk/lessons.json'])('%s: 30 уроков по порядку, верный формат', f => {
    const l = load(f)
    expect(isLessons(l)).toBe(true)
    const list = l as { n: number }[]
    expect(list.map(x => x.n)).toEqual(Array.from({ length: 30 }, (_, k) => k + 1))
  })

  // 04.12.2026: арабский текст аятов — только побайтная копия эталона (Tanzil Uthmani 1.1, файл ayat.fixture.json).
  // Изменился хоть один байт (в том числе «нормализацией» Unicode) — тест падает. Эталон руками не править.
  test.each(['lessons.json', 'kk/lessons.json'])('%s: арабский текст аятов побайтно равен эталону', f => {
    const ayat = (JSON.parse(readFileSync(new URL('./ayat.fixture.json', import.meta.url), 'utf8')) as { ayat: Record<string, string> }).ayat
    const list = load(f) as { n: number; sources?: string[] }[]
    const pattern = /^(?:Коран|Құран),\s*(\d+):(\d+)(?:[–-](\d+))?:\s*(.*?)\s*\((?:смысл|мағынасы)/
    let count = 0
    for (const x of list) {
      for (const s of x.sources ?? []) {
        if (!/^(Коран|Құран)/.test(s)) continue
        const m = pattern.exec(s)
        expect(m, `${x.n}: ${s.slice(0, 40)}`).not.toBeNull()
        const [, sura, first, last, fragment] = m as RegExpExecArray
        const length = Number(last ?? first) - Number(first) + 1
        const full = Array.from({ length }, (_, k) => ayat[`${sura}:${Number(first) + k}`]).join(' ')
        expect(fragment.length, `${x.n} ${sura}:${first}`).toBeGreaterThan(0)
        expect(full.includes(fragment), `${x.n} ${sura}:${first}`).toBe(true)
        count++
      }
    }
    expect(count).toBe(36)
  })

  // 30.11.2026: уроки сверяются по источникам пачками. Готовый урок обязан иметь текст, источники и вопрос;
  // неготовый — не должен нести ни строчки текста (чтобы несверенное не попало на экран).
  test.each(['lessons.json', 'kk/lessons.json'])('%s: готовый урок — с текстом, источниками и вопросом; неготовый — без текста', f => {
    const list = load(f) as { n: number; status: string; paragraphs?: string[]; sources?: string[]; check?: { options: string[]; answer: number } }[]
    for (const x of list) {
      if (x.status === 'ready') {
        expect(x.paragraphs?.length ?? 0, String(x.n)).toBeGreaterThan(3)
        expect(x.sources?.length ?? 0, String(x.n)).toBeGreaterThan(1)
        expect(x.check?.options[x.check.answer], String(x.n)).toBeTruthy()
      } else {
        expect(x.status, String(x.n)).toBe('preparing')
        expect(x.paragraphs, String(x.n)).toBeUndefined()
        expect(x.sources, String(x.n)).toBeUndefined()
        expect(x.check, String(x.n)).toBeUndefined()
      }
    }
  })

  test('готовые уроки идут подряд с первого и одинаковы в ru и kk', () => {
    const ready = (f: string) => (load(f) as { n: number; status: string }[]).filter(x => x.status === 'ready').map(x => x.n)
    const ru = ready('lessons.json')
    expect(ru).toEqual(Array.from({ length: ru.length }, (_, k) => k + 1))
    expect(ready('kk/lessons.json')).toEqual(ru)
  })

  test('названия есть у всех 30 уроков (ru и kk)', () => {
    for (const f of ['lessons.json', 'kk/lessons.json']) {
      const list = load(f) as { n: number; title: string | null }[]
      expect(list.filter(x => x.n <= 30).every(x => typeof x.title === 'string' && x.title.length > 3), f).toBe(true)
    }
  })
})
