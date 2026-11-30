#!/usr/bin/env bash
# Откат выкладки: вернуть gh-pages на прежний коммит (копии лежат в refs/backup/*).
# Без флага --yes ничего не отправляет: только показывает, что будет сделано, и печатает команду.
#   tools/rollback.sh                            — список копий
#   tools/rollback.sh gh-pages-before-1a         — показать (имя ссылки из refs/backup/ или хэш коммита)
#   tools/rollback.sh gh-pages-before-1a --yes   — выполнить откат (принудительная отправка в gh-pages)
set -euo pipefail
cd "$(dirname "$0")/.."

if [ $# -eq 0 ]; then
  echo "Копии выкладок (refs/backup/*), новые внизу:"
  git for-each-ref --sort=committerdate --format='  %(refname:strip=2)  %(objectname:short)  %(committerdate:format:%d.%m.%Y %H:%M)  %(subject)' refs/backup
  echo "Пример: tools/rollback.sh <имя>   (с --yes — выполнить)"
  exit 0
fi

target="$1"; shift
yes=0
for a in "$@"; do
  case "$a" in
    --yes) yes=1 ;;
    *) echo "Неизвестный параметр: $a" >&2; exit 2 ;;
  esac
done

# имя ссылки из refs/backup/, полный путь ссылки или хэш; только коммит
rev=""
for cand in "refs/backup/$target" "$target"; do
  if rev=$(git rev-parse --verify --quiet "$cand^{commit}"); then break; fi
  rev=""
done
if [ -z "$rev" ]; then echo "Не нашёл коммит «$target». Список: tools/rollback.sh" >&2; exit 1; fi

echo "Откат gh-pages на коммит:"
git log -1 --format='  %H%n  %cd%n  %s' --date=format:'%d.%m.%Y %H:%M' "$rev"
echo "Сейчас на сервере (origin/gh-pages):"
if git fetch -q origin gh-pages 2>/dev/null; then
  git log -1 --format='  %H%n  %cd%n  %s' --date=format:'%d.%m.%Y %H:%M' origin/gh-pages
else
  echo "  (не удалось обновить origin/gh-pages — проверьте сеть)"
fi
echo "Команда:"
echo "  git push --force origin $rev:gh-pages"

if [ "$yes" -ne 1 ]; then
  echo "Ничего не отправлено. Чтобы выполнить: добавьте --yes"
  exit 0
fi
git push --force origin "$rev:gh-pages"
echo "gh-pages ← $rev (откат выполнен; открытые приложения подхватят версию через «Обновить»)"
