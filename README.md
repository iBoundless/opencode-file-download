# Скачать файл - OpenCode Desktop 2.6.4 (Rune)

Откройте в активной SSH-сессии файл `.cfe`, `.cf`, `.epf`, `.erf`, `.zip` или `.7z`. Нажмите «Скачать файл» и выберите место на компьютере. До открытия диалога Desktop читает файл целиком через текущее подключение. Предел чтения - 32 МиБ. Сохранение доступно по одному файлу за раз.

До нажатия кнопки карточка показывает лимит, после чтения - фактический размер в байтах. Через SSH Desktop не сообщает размер без чтения файла.

## Установка на компьютере с Desktop

Скачайте [ZIP плагина](https://github.com/iBoundless/opencode-file-download/releases/latest/download/opencode-file-download.zip) и распакуйте в `%APPDATA%\rune-opencode\plugins` на Windows или `~/.config/opencode/plugins/` на Linux и macOS. Внутри должна появиться папка `opencode-file-download` с файлом `plugin.toml`.

Для установки на Windows можно выполнить в PowerShell:

```powershell
$plugins = "$env:APPDATA\rune-opencode\plugins"
$zip = "$env:TEMP\opencode-file-download.zip"
New-Item -ItemType Directory -Force $plugins | Out-Null
Invoke-WebRequest "https://github.com/iBoundless/opencode-file-download/releases/latest/download/opencode-file-download.zip" -OutFile $zip -ErrorAction Stop
Expand-Archive $zip -DestinationPath $plugins -Force
```

Откройте Desktop заново, включите «Скачать файл» в «Настройки > Расширения > Плагины» и разрешите `workspace-write` для системного диалога сохранения. Заново откройте вкладку файла. На сервере устанавливать ничего не нужно. Удаление: отключите плагин и удалите его папку с клиента.

## Проверка

В корне репозитория с Node.js 24: `npm ci`, `npm test`, `npm run typecheck`. Тесты подменяют API Desktop, не открывают настоящий диалог.

Для проверки с SSH отмените сохранение, затем скачайте `.cfe` и `.zip`. Сравните SHA-256 каждого оригинала (`sha256sum "путь"`) и копии (`Get-FileHash "путь" -Algorithm SHA256` в PowerShell). При смене сессии во время чтения диалог не должен появляться. Desktop возвращает одинаковый результат при отмене и ошибке записи: «Файл не сохранён».

## Лицензия

[MIT](LICENSE)
