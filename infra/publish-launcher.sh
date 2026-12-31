#!/usr/bin/env bash
# Публикует релиз лаунчера на сайт: копирует установщики в ./downloads и пишет latest.json (страница /download)
# и updater.json (автообновление лаунчера).
#
# Использование:
#   SITE_URL=https://osmic.example infra/publish-launcher.sh 0.1.0 /путь/к/артефактам "Заметки к релизу"
#
# Артефакты берутся из GitHub Actions (launcher-windows, launcher-linux) или из launcher/src-tauri/target/release/bundle.
set -euo pipefail

VERSION="${1:?Версия, например 0.1.0}"
SRC="${2:?Папка с артефактами сборки}"
NOTES="${3:-}"
SITE_URL="${SITE_URL:?Задайте SITE_URL, например https://osmic.example}"
SITE_URL="${SITE_URL%/}"
DEST="$(cd "$(dirname "$0")/.." && pwd)/downloads"
mkdir -p "$DEST"

json_escape() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' | awk 'BEGIN{ORS="\\n"} {print}' | sed 's/\\n$//'; }
sha()  { sha256sum "$1" | cut -d' ' -f1; }
size() { stat -c%s "$1"; }

# find_one <маска> → первый подходящий файл (кроме .sig)
find_one() { find "$SRC" -type f -name "$1" ! -name '*.sig' | sort | head -n1; }

declare -A FILE_NAME FILE_SHA FILE_SIZE SIGS
add() { # ключ, исходный файл, итоговое имя
  local key="$1" src="$2" name="$3"
  [ -n "$src" ] || return 0
  cp -f "$src" "$DEST/$name"
  FILE_NAME[$key]="$name"; FILE_SHA[$key]="$(sha "$DEST/$name")"; FILE_SIZE[$key]="$(size "$DEST/$name")"
  [ -f "$src.sig" ] && SIGS[$key]="$(tr -d '\n' < "$src.sig")"
  echo "  + $key → $name ($(size "$DEST/$name") байт)"
}

echo "Публикация лаунчера $VERSION в $DEST"
add windows        "$(find_one '*-setup.exe')"   "OSMIC-Launcher_${VERSION}_windows_x64-setup.exe"
add linux-appimage "$(find_one '*.AppImage')"    "OSMIC-Launcher_${VERSION}_linux_amd64.AppImage"
add linux-deb      "$(find_one '*.deb')"         "OSMIC-Launcher_${VERSION}_linux_amd64.deb"
add linux-rpm      "$(find_one '*.rpm')"         "OSMIC-Launcher_${VERSION}_linux_x86_64.rpm"
[ "${#FILE_NAME[@]}" -gt 0 ] || { echo "В $SRC не найдено ни одного установщика" >&2; exit 1; }
chmod 644 "$DEST"/OSMIC-Launcher_* 2>/dev/null || true

NOW="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# latest.json — для страницы сайта /download
{
  printf '{\n  "version": "%s",\n  "date": "%s",\n  "notes": "%s",\n  "files": {' "$VERSION" "$NOW" "$(json_escape "$NOTES")"
  first=1
  for k in "${!FILE_NAME[@]}"; do
    [ $first -eq 1 ] || printf ','
    first=0
    printf '\n    "%s": { "name": "%s", "sha256": "%s", "size": %s }' "$k" "${FILE_NAME[$k]}" "${FILE_SHA[$k]}" "${FILE_SIZE[$k]}"
  done
  printf '\n  }\n}\n'
} > "$DEST/latest.json.tmp"
mv "$DEST/latest.json.tmp" "$DEST/latest.json"

# updater.json — формат Tauri updater (только платформы с подписью .sig)
{
  printf '{\n  "version": "%s",\n  "notes": "%s",\n  "pub_date": "%s",\n  "platforms": {' "$VERSION" "$(json_escape "$NOTES")" "$NOW"
  first=1
  emit() { # платформа Tauri, ключ файла
    [ -n "${SIGS[$2]:-}" ] || return 0
    [ $first -eq 1 ] || printf ','
    first=0
    printf '\n    "%s": { "signature": "%s", "url": "%s/download/file/%s" }' "$1" "${SIGS[$2]}" "$SITE_URL" "${FILE_NAME[$2]}"
  }
  emit windows-x86_64 windows
  emit linux-x86_64 linux-appimage
  printf '\n  }\n}\n'
} > "$DEST/updater.json.tmp"
mv "$DEST/updater.json.tmp" "$DEST/updater.json"

if ! grep -q '"signature"' "$DEST/updater.json"; then
  echo "ВНИМАНИЕ: подписей (.sig) нет — автообновление работать не будет. Соберите с TAURI_SIGNING_PRIVATE_KEY (docs/LAUNCHER.md)." >&2
fi
echo "Готово. Страница: $SITE_URL/download"
