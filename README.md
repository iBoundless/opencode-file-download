# OpenCode File Download

При работе с OpenCode Desktop через SSH файлы проекта находятся на удалённом сервере. Штатный интерфейс не позволяет скачивать файлы любых форматов, поэтому приходится использовать сторонние инструменты для их переноса.

**OpenCode File Download** решает эту проблему, добавляя кнопку «Сохранить как…» в панель вкладок. Плагин позволяет скачивать файлы любых форматов на локальный компьютер через существующее SSH-подключение, не покидая OpenCode Desktop.

## Как скачать файл

1. Откройте файл проекта и нажмите **«Сохранить как…»** справа от вкладок.
2. Если одновременно видны несколько файлов, выберите нужный по пути.
3. Укажите место сохранения на компьютере.

Проверено в OpenCode Desktop 2.6.4 (Rune). Лимит - 32 МиБ на файл. Если сервер не ответит за 60 секунд, скачивание можно повторить.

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

Для проверки с SSH отмените сохранение, затем скачайте текстовый файл и ZIP-архив. Сравните SHA-256 каждого оригинала (`sha256sum "путь"`) и копии (`Get-FileHash "путь" -Algorithm SHA256` в PowerShell). При смене сессии во время чтения диалог не должен появляться. Desktop возвращает одинаковый результат при отмене и ошибке записи: «Файл не сохранён».

## Лицензия

[MIT](LICENSE)
