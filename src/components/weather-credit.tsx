/* Подпись источника погоды: данные Open-Meteo (CC BY 4.0) требуют указания источника рядом с показом */
import { t } from '../lib/i18n'

export function WeatherCredit() {
  return (
    <p class="muted"><small><a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">{t('today.wxsrc')}</a></small></p>
  )
}
