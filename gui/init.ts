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

  function visibleFiles(sessionId: string) {
    // Rune stores raw paths, not percent-encoded URLs. Skip file:open and hidden tabs.
    return layout.StoredPanels(sessionId).filter(tab =>
      tab.startsWith("file://") && tab.length > 7 && layout.PanelState(tab, sessionId) === "visible"
    ).map(tab => tab.slice(7))
  }

  async function save(source: Source, key: string, viewerPath?: string) {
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
    result = { key, message: "", size: "" }
    changed.Fire()
    try {
      if (!sessionId || !directory || !isCurrent()) throw new Error("Откройте файл в активном проекте")
      let path = viewerPath
      if (path === undefined) {
        const files = visibleFiles(sessionId)
        if (!files.length) throw new Error("Откройте файл для скачивания")
        // Each pane has a button, but Rune reports visible files for the whole session.
        const selected = await ctx.GetService("Menu").OpenAsync({
          anchorKey: key,
          items: files.map((title, i) => ({ id: String(i), title })),
        })
        if (selected == null) return
        path = files[Number(selected)]
        if (!path || !isCurrent() || !visibleFiles(sessionId).includes(path))
          throw new Error("Выбранная вкладка уже закрыта или скрыта")
      }
      const prefix = directory.endsWith("/") ? directory : directory + "/"
      const relative = path.startsWith(prefix) ? path.slice(prefix.length) : path
      const saved = await download(relative, workspace, isCurrent, bytes => {
        result.size = bytes + " Б"
        changed.Fire()
      })
      result.message = saved ? "Файл сохранён" : "Файл не сохранён"
      if (!viewerPath && sameSession()) toast.Info(result.message, relative)
    } catch (error) {
      result.message = error instanceof Error ? error.message : "Ошибка скачивания"
      if (!viewerPath && sameSession()) toast.Error(result.message)
    } finally {
      busy = false
      changed.Fire()
    }
  }

  ctx.AddSlot({
    id: "download-tab",
    at: "session.panel.end",
    render(view, props) {
      if (!props.sessionId) return null
      const key = `download-tab-${props.pane}`
      const version = JSON.stringify([props.sessionId, changed.Version()])
      return view.Memo(key, version, () => ui.button({
        key, icon: "download", size: "small", variant: "ghost",
        text: busy ? "Подождите..." : "Сохранить как…",
        label: "Скачать файл сессии", help: busy ? "Подождите..." : "Выбрать файл сессии для скачивания",
        disabled: busy,
        onPress: view.Handler(() => {
          const route = app.Route()
          if (route.kind !== "session" || route.sessionId !== props.sessionId || !route.server || !route.directory) {
            toast.Error("Не удалось определить активный проект. Откройте файл заново.")
            return
          }
          return save(route, key)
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
          text: busy ? "Подождите..." : "Скачать файл",
          disabled: busy,
          onPress: view.Handler(() => save({ server: origin, sessionId, directory }, key, path)),
        }),
        ui.text(result.key === key ? result.message : "", { color: "text-weak" }),
      ]))
    },
  })
})
