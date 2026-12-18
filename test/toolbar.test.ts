import test from "node:test"
import assert from "node:assert/strict"
import { registerHooks } from "node:module"

const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (id === "@opencode/plugin" || id === "@opencode/ui")
      return { shortCircuit: true, url: "data:text/javascript,export default globalThis.rune" }
    return next(id === "./download" ? "./download.ts" : id, ctx)
  },
})
globalThis.rune = { defineWindow: fn => fn, button: props => props }
const setup = (await import("../gui/init.ts")).default
hooks.deregister()
delete globalThis.rune

function host(...paths: string[]) {
  const route = { kind: "session", directory: "/work", server: "ssh", sessionId: "a" }
  const visible = new Set(paths.map(p => "file://" + p))
  const reads: string[] = []
  const saved: string[] = []
  const messages: string[] = []
  const services = {
    Layout: {
      StoredPanels: () => ["file:open", "terminal:1", "file://hidden.md", ...visible],
      PanelState: key => visible.has(key) ? "visible" : "listed",
    },
    App: { Route: () => route, RouteChanged: { Connect() {} } },
    Server: { IsLive: () => true },
    Workspace: {
      async ReadBytesAsync(path) { reads.push(path); return Uint8Array.of(255, 0) },
      async SaveFileAsAsync(name) { saved.push(name); return true },
    },
    Toast: { Error: text => messages.push(text), Info: text => messages.push(text), Success: text => messages.push(text) },
    Menu: { OpenAsync: async spec => spec.items.at(-1).id },
  }
  let slot
  setup({
    GetService: name => services[name], AddFileViewer() {}, AddSlot: s => { slot = s },
    CreateSignal: () => ({ Fire() {}, Version: () => 0 }),
  })
  assert.equal(slot?.at, "session.panel.end")
  const button = slot.render({ Handler: fn => fn, Memo: (_, __, fn) => fn() }, { ...route, pane: "side" })
  return { button, reads, saved, messages, services, route, visible }
}

test("downloads the visible file without filtering by extension or decoding its path", async () => {
  for (const path of ["a/Док 1.pdf", "a/data.xyz", "image.png", "a/LICENSE", ".env", "x%20#?.md", "/work/a/main.ts"]) {
    const { button, reads, saved } = host(path)
    assert.deepEqual(reads, [])
    await Promise.all([button.onPress(), button.onPress()])
    assert.deepEqual(reads, [path.replace(/^\/work\//, "")])
    assert.deepEqual(saved, [path.split("/").pop()])
  }
})

test("multiple visible tabs require explicit selection; cancellation and stale selection read nothing", async () => {
  const h = host("a/x.txt", "b/x.txt")
  await h.button.onPress()
  assert.deepEqual(h.reads, ["b/x.txt"])
  h.services.Menu.OpenAsync = async () => null
  await h.button.onPress()
  h.services.Menu.OpenAsync = async spec => { h.visible.clear(); return spec.items[0].id }
  await h.button.onPress()
  assert.deepEqual(h.reads, ["b/x.txt"])
})

test("session action stays discoverable and explains missing file tabs", async () => {
  const h = host()
  assert.equal(h.button?.text, "Сохранить как…")
  await h.button.onPress()
  assert.deepEqual(h.messages, ["Откройте файл для скачивания"])
  assert.deepEqual(h.reads, [])
})

test("never guesses an inactive tab or reads outside the project", async () => {
  for (const path of ["../x", "/work2/y", "a/../../z"]) {
    const h = host(path)
    await h.button?.onPress()
    assert.deepEqual(h.reads, [])
  }
  const h = host()
  await h.button?.onPress()
  assert.deepEqual(h.reads, [])
})

test("a single visible file still requires selection before reading", async () => {
  const h = host("reports/a.pdf")
  let paths = []
  h.services.Menu.OpenAsync = async spec => {
    paths = spec.items.map(item => item.title)
    return null
  }
  await h.button.onPress()
  assert.deepEqual(paths, ["reports/a.pdf"])
  assert.deepEqual(h.reads, [])
})

test("no notification in another project when save dialog returns", async () => {
  const h = host("code.bsl")
  h.services.Workspace.SaveFileAsAsync = async () => {
    h.route.directory = "/other"
    return true
  }
  await h.button.onPress()
  assert.deepEqual(h.reads, ["code.bsl"])
  assert.deepEqual(h.messages, [])
})

test("navigation during toolbar download prevents saving", async () => {
  const h = host("code.bsl")
  const pending = h.button.onPress()
  await Promise.resolve()
  h.route.server = "other"
  await pending
  assert.deepEqual(h.reads, ["code.bsl"])
  assert.deepEqual(h.saved, [])
  assert.deepEqual(h.messages, [])
})
