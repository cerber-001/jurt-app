/* Закончилась ли поездка группы по дате возврата (поле ret: «дд.мм.гггг», у v3 бывает и ISO «гггг-мм-дд»).
   Поездка идёт до конца дня возврата включительно; день заканчиваем по самому позднему поясу (UTC+3, Мекка),
   чтобы не объявить конец раньше времени. Даты нет или она не разбирается — «не закончилась», как раньше. */
const DMY = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/

function parts(s: string): [number, number, number] | null {
  const dmy = DMY.exec(s)
  if (dmy) return [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])]
  const ymd = YMD.exec(s)
  return ymd ? [Number(ymd[1]), Number(ymd[2]), Number(ymd[3])] : null
}

export function tripEndedByRet(ret: string | null | undefined, now: Date = new Date()): boolean {
  const p = parts((ret ?? '').trim())
  if (!p) return false
  const [y, m, d] = p
  const probe = new Date(Date.UTC(y, m - 1, d))
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return false
  const endOfDay = Date.UTC(y, m - 1, d, 23, 59, 59) - 3 * 3600_000
  return now.getTime() > endOfDay
}
