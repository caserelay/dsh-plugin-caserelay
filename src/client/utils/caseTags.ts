// 仅拆分本次输入，保留从 Markdown 读取或从列表选中的完整标签。
export function appendTags(tags: string[], input: string) {
  const names = input
    .split(/[,，]/)
    .map((name) => name.trim())
    .filter(Boolean)
  return names.length ? [...new Set([...tags, ...names])] : tags
}
