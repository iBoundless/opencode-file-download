import plugin from "@opencode/plugin"
import ui from "@opencode/ui"
import { download } from "./download"

type Source = { server?: string, sessionId?: string, directory?: string }

export default plugin.defineWindow(ctx => {
  const workspace = ctx.GetService("Workspace")
  const app = ctx.GetService("App")
  const server = ctx.GetService("Server")
  const changed = ctx.CreateSignal()
  let navigation = 0
  app.RouteChanged.Connect(() => { navigation++ })
  let busy = false
  let result = { key: "", message: "", size: "" }

  const layout = ctx.GetService("Layout")
  const toast = ctx.GetService("Toast")
  const dialog = ctx.GetService("Dialog")
  let stage = ""

  function visibleFiles(sessionId: string) {
    // Rune stores raw paths, not percent-encoded URLs. Skip file:open and hidden tabs.
    return layout.StoredPanels(sessionId).filter(tab =>
      tab.startsWith("file://") && tab.length > 7 && layout.PanelState(tab, sessionId) === "visible"
    ).map(tab => tab.slice(7))
  }

  async function save(source: Source, key: string, path: string, fromToolbar = false) {
    if (busy) return
    const { directory, sessionId, server: origin } = source
    const started = navigation
    const sameSession = () => {
      const route = app.Route()
      return started === navigation && !!origin && route.server === origin
        && route.directory === directory && route.sessionId === sessionId && route.kind === "session"
    }
    const isCurrent = () => sameSession() && server.IsLive()
    busy = true
    stage = "Чтение файла..."
    result = { key, message: "", size: "" }
    changed.Fire()
    try {
      if (!sessionId || !directory || !isCurrent()) throw new Error("Откройте файл в активном проекте")
      const prefix = directory.endsWith("/") ? directory : directory + "/"
      const relative = path.startsWith(prefix) ? path.slice(prefix.length) : path
      const saved = await download(relative, workspace, isCurrent, bytes => {
        stage = "Сохранение..."
        result.size = bytes + " Б"
        changed.Fire()
      })
      result.message = saved ? "Файл сохранён" : "Файл не сохранён"
      if (fromToolbar && sameSession()) toast.Info(result.message, relative)
    } catch (error) {
      result.message = error instanceof Error ? error.message : "Ошибка скачивания"
      if (fromToolbar && sameSession()) toast.Error(result.message)
    } finally {
      busy = false
      changed.Fire()
    }
  }

  ctx.AddDialog<{ files: string[], source: Source, generation: number }>({
    id: "choose-file",
    title: "Какой файл сохранить?",
    render(view, { data }) {
      if (!data) return null
      const { source, files, generation } = data
      return ui.col({ pad: 16, gap: 8 }, [
        ...files.map(path => ui.button({
          text: path,
          onPress: view.Handler(() => {
            dialog.Close()
            if (generation !== navigation || !source.sessionId) return
            if (!visibleFiles(source.sessionId).includes(path)) {
              toast.Error("Выбранная вкладка уже закрыта или скрыта")
              return
            }
            return save(source, "toolbar", path, true)
          }),
        })),
        ui.button({ text: "Отмена", onPress: view.Handler(() => dialog.Close()) }),
      ])
    },
  })

  ctx.AddSlot({
    id: "download-tab",
    at: "session.panel.end",
    render(view, props) {
      if (!props.sessionId) return null
      const key = `download-tab-${props.pane}`
      const shown = visibleFiles(props.sessionId)
      const version = JSON.stringify([props.sessionId, changed.Version(), shown])
      return view.Memo(key, version, () => ui.button({
        key, icon: "download", size: "small", variant: "ghost",
        text: busy ? stage : "Сохранить как…",
        label: "Скачать файл сессии", help: shown.length === 1 ? shown[0] : "Выбрать файл сессии для скачивания",
        disabled: busy,
        onPress: view.Handler(() => {
          const route = app.Route()
          if (route.kind !== "session" || !route.sessionId || route.sessionId !== props.sessionId || !route.server || !route.directory) {
            toast.Error("Не удалось определить активный проект. Откройте файл заново.")
            return
          }
          if (busy) return
          const files = visibleFiles(route.sessionId)
          if (!files.length) return toast.Error("Откройте файл для скачивания")
          if (files.length === 1 && shown.length === 1 && files[0] === shown[0])
            return save(route, key, files[0], true)
          dialog.Open("choose-file", { files, source: route, generation: navigation })
        }),
      }))
    },
  })

  ctx.AddFileViewer({
    id: "download",
    title: "Скачать файл",
    extensions: ["cfe", "cf", "epf", "erf", "zip", "7z"],
    render(view, props) {
      const { sessionId, directory, path } = props
      const origin = app.Route().server
      const key = JSON.stringify([origin, sessionId, directory, path])
      return view.Memo(key, String(changed.Version()), () => ui.col({
        w: "full", h: "full", center: true, gap: 12, pad: 16,
      }, [
        ui.text(path.split("/").pop() ?? path, { weight: "semibold" }),
        ui.text("Двоичный файл · " + (result.key === key && result.size || "лимит 32 МиБ"), { color: "text-weak" }),
        ui.button({
          text: busy ? stage : "Скачать файл",
          disabled: busy,
          onPress: view.Handler(() => save({ server: origin, sessionId, directory }, key, path)),
        }),
        ui.text(result.key === key ? result.message : "", { color: "text-weak" }),
      ]))
    },
  })
})
