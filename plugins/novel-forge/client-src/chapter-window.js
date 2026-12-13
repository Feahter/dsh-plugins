export const CHAPTER_WINDOW_SIZE = 80

/** Return the first window plus any selected/current rows, without losing their original order. */
export function visibleChapters(chapters, { limit = CHAPTER_WINDOW_SIZE, selectedId, currentId } = {}) {
  const list = Array.isArray(chapters) ? chapters : []
  const size = Math.max(0, Math.floor(Number(limit) || 0))
  const visible = new Set(list.slice(0, size))
  for (const chapter of list) {
    if (chapter?.id === selectedId || chapter?.id === currentId) visible.add(chapter)
  }
  return list.filter(chapter => visible.has(chapter))
}
