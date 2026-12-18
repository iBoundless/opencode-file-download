import test from "node:test"
import assert from "node:assert/strict"
import { registerHooks } from "node:module"

const path = "b/Мой файл.cfe"
const binary = Uint8Array.of(0, 255, 128)
const files = new Map([["a/Мой файл.cfe", Uint8Array.of(1)], [path, binary]])

function fixture() {
  const saved: { name: string, bytes: Uint8Array }[] = []
  const workspace = {
    async ReadBytesAsync(file: string) { return files.get(file) ?? null },
    async SaveFileAsAsync(name: string, bytes: Uint8Array) {
      saved.push({ name, bytes })
      return true
    },
  }
  return { saved, workspace }
}

test("uses the selected subfolder, preserves raw bytes and Cyrillic basename", async () => {
  const { download } = await import("../gui/download.ts")
  const { saved, workspace } = fixture()
  assert.equal(await download(path, workspace, () => true), true)
  assert.deepEqual(saved, [{ name: "Мой файл.cfe", bytes: Uint8Array.of(0, 255, 128) }])
})

test("rejects unsafe paths before reading", async () => {
  const { download } = await import("../gui/download.ts")
  const { workspace } = fixture()
  let reads = 0
  workspace.ReadBytesAsync = async () => { reads++; return binary }
  for (const file of ["", "/a.cf", "a/../b.cf", "C:\\a.cf", "a//b.cf", " a.cf", "x\0.zip"]) {
    await assert.rejects(download(file, workspace, () => true))
  }
  assert.equal(reads, 0)
})

test("no dialog on stale session, missing file or failed connection", async () => {
  const { download } = await import("../gui/download.ts")
  const { workspace, saved } = fixture()
  await assert.rejects(download("missing.zip", workspace, () => true))
  let current = true
  workspace.ReadBytesAsync = async () => { current = false; return binary }
  await assert.rejects(download(path, workspace, () => current))
  workspace.ReadBytesAsync = async () => { throw Error("offline") }
  await assert.rejects(download(path, workspace, () => true))
  assert.deepEqual(saved, [])
})

test("cancel is not success", async () => {
  const { download } = await import("../gui/download.ts")
  const { workspace, saved } = fixture()
  workspace.SaveFileAsAsync = async () => false
  assert.equal(await download(path, workspace, () => true), false)
  assert.deepEqual(saved, [])
})

test("one button on reopen, double click and navigation cannot save stale data", async () => {
  const hooks = registerHooks({
    resolve(id, ctx, next) {
      if (id === "@opencode/plugin" || id === "@opencode/ui")
        return { shortCircuit: true, url: "data:text/javascript,export default globalThis.runeStub" }
      if (id === "./download") id += ".ts"
      return next(id, ctx)
    },
  })
  const buttons: any[] = []
  globalThis.runeStub = {
    defineWindow: fn => fn, col: (_, children) => children, text: text => text,
    button: opts => { buttons.push(opts); return opts },
  }
  try {
    const setup = (await import("../gui/init.ts")).default
    const { workspace, saved } = fixture()
    const route = { kind: "session", server: "ssh", sessionId: "s", directory: "/p" }
    let navigate = () => {}
    const services = {
      Workspace: workspace,
      App: { Route: () => route, RouteChanged: { Connect(fn) { navigate = fn } } },
      Server: { IsLive: () => true },
    }
    const viewers: any[] = []
    setup({
      AddSlot() {},
      AddDialog() {},
      GetService: key => services[key], AddFileViewer: viewer => viewers.push(viewer),
      CreateSignal: () => ({ Fire() {}, Version: () => 0 }),
    })
    assert.equal(viewers.length, 1)
    assert.deepEqual(viewers[0].extensions.sort(), ["7z","cf","cfe","epf","erf","zip"])
    let card: any[]
    const render = (absolute = "/p/" + path) => {
      buttons.length = 0
      card = viewers[0].render({ Handler: fn => fn, Memo: (_, __, fn) => fn() }, { ...route, path: absolute })
      assert.equal(buttons.length, 1)
      return buttons[0]
    }
    await render("/p-other/" + path).onPress()
    assert.equal(saved.length, 0)
    const button = render()
    await Promise.all([button.onPress(), button.onPress()])
    assert.equal(saved.length, 1)
    const pending = render().onPress()
    route.sessionId = "other"
    await pending
    assert.equal(saved.length, 1)
    route.sessionId = "s"
    const stale = render().onPress()
    route.sessionId = "other"
    navigate()
    route.sessionId = "s"
    navigate()
    await stale
    assert.equal(saved.length, 1, "A-B-A should invalidate the download")
    await render().onPress()
    render()
    assert.equal(card[1], "Двоичный файл · 3 Б")
  } finally {
    hooks.deregister()
    delete globalThis.runeStub
  }
})
