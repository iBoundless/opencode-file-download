type Workspace = Pick<WorkspaceService, "ReadBytesAsync" | "SaveFileAsAsync">

export async function download(
  path: string, workspace: Workspace, isCurrent: () => boolean, onSize?: (bytes: number) => void,
): Promise<boolean> {
  const parts = path.split("/")
  if (path.trim() !== path || /[\\:\0]/.test(path) || parts.some(p => !p || p === "." || p === "..")) {
    throw new Error("Некорректный путь файла")
  }
  if (!isCurrent()) throw new Error("Откройте файл в активном проекте")
  // Only bound the read. The user can keep the native save dialog open indefinitely.
  let timer: number | undefined
  let bytes: Uint8Array | null
  try {
    bytes = await new Promise<Uint8Array | null>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Нет ответа за 60 секунд. Проверьте соединение.")), 60000)
      workspace.ReadBytesAsync(path).then(resolve, reject)
    })
  } finally {
    clearTimeout(timer)
  }
  if (!isCurrent()) throw new Error("Проект или сессия изменились")
  if (bytes == null) throw new Error("Файл недоступен. Проверьте соединение и размер (до 32 МиБ).")
  onSize?.(bytes.byteLength)
  return workspace.SaveFileAsAsync(parts[parts.length - 1], bytes)
}
