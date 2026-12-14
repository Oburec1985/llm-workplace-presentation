# Сборка

## Условия

Для этой ветки требуется предоставленный автором PNG `src/assets/signalstudio.png` (1920×1019); см. [проект дополнения](PROJECT_SLIDES_DRAFT.md). Новый сборщик ожидает 14 слайдов; опубликованные бинарные файлы ещё не обновлены.

Проверенная среда этой версии: Windows, Codex presentation runtime, `@oai/artifact-tool` 2.8.250, Arial и Microsoft PowerPoint для PDF/PNG. Библиотека помечена `private` и не входит в репозиторий. Для просмотра и ручной правки готовых файлов она не нужна.

Сборщик сначала ищет установленный `@oai/artifact-tool` обычным разрешением модулей Node, затем в каталоге `RUNTIME_NODE_MODULES`. Presentation helpers ищутся среди установленных версий плагина Codex. Зависимости и символические ссылки на чужое рабочее место в Git не хранятся.

## Windows с установленной средой Codex

Из корня репозитория:

```powershell
$presentationRuntime = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies'
& (Join-Path $presentationRuntime 'node\bin\node.exe') src/build_v4.mjs --finalize
if ($LASTEXITCODE -ne 0) { throw 'Сборка не прошла' }
& ./src/export_powerpoint_v4.ps1
if (-not $?) { throw 'Экспорт PowerPoint не прошёл' }
python src/export_slides.py
```

`--finalize` проверяет структуру, размеры слайдов, геометрию, шрифты, заметки, нативную таблицу на слайде 6 и повторный импорт. Проверенный PPTX копируется в `output/`. Без этого флага результат остаётся в `.build-v4/candidate.pptx` и не заменяет публикуемый PPTX.

PowerPoint-скрипт открывает файл только для чтения, создаёт PDF рядом с ним, PNG в `.build-v4/powerpoint/` и отчёт о высоте текстовых блоков. Ручной просмотр всех слайдов обязателен: геометрические проверки не заменяют оценку читаемости. После проверки перенесите PNG в `previews/slide-01.png` … `slide-14.png` с тем же порядком.

## Другое размещение runtime

| Переменная | Значение |
| --- | --- |
| `RUNTIME_NODE_MODULES` | Каталог `node_modules`, содержащий установленный пакет |
| `PRESENTATIONS_SKILL_DIR` | Каталог skill с `container_tools/artifact_tool_utils.mjs` и валидаторами |
| `PRESENTATIONS_PYTHON` | Полный путь к Python с зависимостями валидаторов |
| `RUNTIME_NODE` / `RUNTIME_PYTHON` | Исполняемые файлы для вспомогательных процессов |

Пути по умолчанию вычисляются от домашнего каталога текущего пользователя. На другой ОС задайте переменные явно; экспорт через COM требует Windows и PowerPoint. Другой редактор может создать PDF, но его результат нужно визуально проверить.

## Текстовый экспорт без runtime

```powershell
python src/export_slides.py
```

Скрипт использует только стандартную библиотеку Python 3 и читает OOXML из готового PPTX. Он не строит слайды, не рисует превью и не подтверждает отсутствие визуальных дефектов.
