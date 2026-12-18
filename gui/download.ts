type Workspace = Pick<WorkspaceService, "ReadBytesAsync" | "SaveFileAsAsync">

export async function download(
  path: string, workspace: Workspace, isCurrent: () => boolean, onSize?: (bytes: number) => void,
): Promise<boolean> {
  const parts = path.split("/")
  if (path.trim() !== path || /[\\:\0]/.test(path) || parts.some(p => !p || p === "." || p === "..")) {
    throw new Error("Некорректный путь файла")
  }
  if (!isCurrent()) throw new Error("Откройте файл в активном проекте")
  const bytes = await workspace.ReadBytesAsync(path)
  if (!isCurrent()) throw new Error("Проект или сессия изменились")
  if (bytes == null) throw new Error("Файл недоступен. Проверьте соединение и размер (до 32 МиБ).")
  onSize?.(bytes.byteLength)
  return workspace.SaveFileAsAsync(parts[parts.length - 1], bytes)
}
