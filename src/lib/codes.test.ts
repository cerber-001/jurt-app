// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { memoryStorage } from '../../tests/helpers/memoryStorage'
import { groupCodeOrEmpty, isGroupCode } from './codes'

describe('код группы', () => {
  test('буквы, дефис, 3–5 цифр', () => {
    for (const ok of ['UMRA-0010', 'umra-123', 'A-12345']) expect(isGroupCode(ok), ok).toBe(true)
    for (const bad of ['UMRA-12', 'UMRA-123456', 'UMRA0010', 'UMRA-0010)', 'UMRA-0010,x', 'УМРА-0010', ' UMRA-0010', '']) {
      expect(isGroupCode(bad), bad).toBe(false)
    }
  })
  test('новый вид с хвостом: UMRA-0011-K7QD (4–8 латинских букв/цифр после второго дефиса)', () => {
    for (const ok of ['UMRA-0011-K7QD', 'umra-0011-k7qd', 'UMRA-0011-ABCD1234', 'UMRA-123-0000']) expect(isGroupCode(ok), ok).toBe(true)
    for (const bad of ['UMRA-0011-K7Q', 'UMRA-0011-K7QD12345', 'UMRA-0011-', 'UMRA-0011-K7Q)', 'UMRA-0011-K7QD,x', 'UMRA-0011-К7QD',
      'UMRA-0011-K7QD-1234', 'UMRA-0011_K7QD', 'UMRA-0011-K7 QD']) {
      expect(isGroupCode(bad), bad).toBe(false)
    }
  })
  test('в фильтры Supabase попадают только буквы, цифры и дефис', () => {
    for (const v of ['UMRA-0011-K7QD', 'umra-0010']) expect(groupCodeOrEmpty(v)).toMatch(/^[A-Z0-9-]+$/)
    for (const evil of ['UMRA-0011-K7).or(x', 'UMRA-0011-K7QD.neq.0', 'UMRA-0011-K7QD,id.neq.0']) expect(groupCodeOrEmpty(evil), evil).toBe('')
  })
  test('groupCodeOrEmpty: заглавными, пробелы по краям убирает, мусор — пустая строка', () => {
    expect(groupCodeOrEmpty(' umra-0010 ')).toBe('UMRA-0010')
    expect(groupCodeOrEmpty('x),id.neq.0')).toBe('')
    expect(groupCodeOrEmpty(null)).toBe('')
    expect(groupCodeOrEmpty(' umra-0011-k7qd ')).toBe('UMRA-0011-K7QD')
  })
})

describe('readUrlCodes — ?g= из адреса', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', memoryStorage()) })
  afterEach(() => { history.replaceState(null, '', '/'); vi.unstubAllGlobals() })

  test('настоящий код берётся, не похожее на код — молча пропускается', async () => {
    const { groupCode, readUrlCodes } = await import('./store')
    groupCode.value = ''
    history.replaceState(null, '', '/?g=umra-0010')
    readUrlCodes()
    expect(groupCode.value).toBe('UMRA-0010')
    history.replaceState(null, '', '/?g=' + encodeURIComponent('X),trip_code.neq.0'))
    readUrlCodes()
    expect(groupCode.value).toBe('UMRA-0010')
  })
})
