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
globalThis.rune = { defineWindow: fn => fn, button: props => props, col: (_, children) => children }
const setup = (await import("../gui/init.ts")).default
hooks.deregister()
delete globalThis.rune

function host(...paths: string[]) {
  const route = { kind: "session", directory: "/work", server: "ssh", sessionId: "a" }
  const visible = new Set(paths.map(p => "file://" + p))
  const reads: string[] = []
  const saved: string[] = []
  const messages: string[] = []
  const view = { Handler: fn => fn, Memo: (_, __, fn) => fn() }
  let dialog, choices = []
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
    Menu: { OpenAsync: () => new Promise(() => {}) },
    Dialog: {
      Open: (_, data) => { choices = dialog.render(view, { data }) },
      Close: () => { choices = [] },
    },
  }
  let slot
  setup({
    AddDialog: d => { dialog = d },
    GetService: name => services[name], AddFileViewer() {}, AddSlot: s => { slot = s },
    CreateSignal: () => ({ Fire() {}, Version: () => 0 }),
  })
  assert.equal(slot?.at, "session.panel.end")
  const render = () => slot.render(view, { ...route, pane: "side" })
  return { button: render(), render, reads, saved, messages, services, route, visible, choices: () => choices }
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
  h.button.onPress()
  assert.deepEqual(h.choices().map(c => c.text), ["a/x.txt", "b/x.txt", "Отмена"])
  assert.equal(h.render().disabled, false)
  await h.choices()[1].onPress()
  assert.deepEqual(h.reads, ["b/x.txt"])
  h.button.onPress()
  h.choices()[2].onPress()
  h.button.onPress()
  h.visible.clear()
  await h.choices()[0].onPress()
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

test("single file starts reading immediately even if the host menu never resolves", async () => {
  const h = host("reports/a.pdf")
  const pending = h.button.onPress()
  assert.deepEqual(h.reads, ["reports/a.pdf"])
  await pending
  assert.deepEqual(h.saved, ["a.pdf"])
})

test("timeout releases the button and late bytes never open a dialog", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const h = host("x.pdf")
  const read = Promise.withResolvers()
  h.services.Workspace.ReadBytesAsync = () => read.promise
  const pending = h.button.onPress()
  t.mock.timers.tick(60000)
  await pending
  assert.equal(h.render().disabled, false)
  assert.match(h.messages[0], /60/)
  read.resolve(Uint8Array.of(1))
  await Promise.resolve()
  assert.deepEqual(h.saved, [])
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
