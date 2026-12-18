import plugin from "@opencode/plugin"
import ui from "@opencode/ui"
import { download } from "./download"

export default plugin.defineWindow(ctx => {
  const workspace = ctx.GetService("Workspace")
  const app = ctx.GetService("App")
  const server = ctx.GetService("Server")
  const changed = ctx.CreateSignal()
  let navigation = 0
  app.RouteChanged.Connect(() => { navigation++ })
  let busy = false
  let result = { key: "", message: "", size: "" }

  ctx.AddFileViewer({
    id: "download",
    title: "Скачать файл",
    extensions: ["cfe", "cf", "epf", "erf", "zip", "7z"],
    render(view, props) {
      const { sessionId, directory, path } = props
      // Rune 2.6.4 supplies an absolute viewer path, but Workspace reads relative paths.
      const prefix = directory.endsWith("/") ? directory : directory + "/"
      const relative = directory && path.startsWith(prefix) ? path.slice(prefix.length) : ""
      const origin = app.Route().server
      const key = JSON.stringify([origin, sessionId, directory, path])
      const isCurrent = () => {
        const route = app.Route()
        return server.IsLive() && !!origin && route.server === origin && route.directory === directory
          && route.sessionId === sessionId && route.kind === "session"
      }
      return view.Memo(key, String(changed.Version()), () => ui.col({
        w: "full", h: "full", center: true, gap: 12, pad: 16,
      }, [
        ui.text(path.split("/").pop() ?? path, { weight: "semibold" }),
        ui.text("Двоичный файл · " + (result.key === key && result.size || "лимит 32 МиБ"), { color: "text-weak" }),
        ui.button({
          text: busy ? "Подождите..." : "Скачать файл",
          disabled: busy,
          onPress: view.Handler(async () => {
            if (busy) return
            const started = navigation
            busy = true
            result = { key, message: "", size: "" }
            changed.Fire()
            try {
              const saved = await download(relative, workspace, () => navigation === started && isCurrent(), bytes => {
                result.size = bytes + " Б"
                changed.Fire()
              })
              result.message = saved ? "Файл сохранён" : "Файл не сохранён"
            } catch (error) {
              result.message = error instanceof Error ? error.message : "Ошибка скачивания"
            } finally {
              busy = false
              changed.Fire()
            }
          }),
        }),
        ui.text(result.key === key ? result.message : "", { color: "text-weak" }),
      ]))
    },
  })
})
