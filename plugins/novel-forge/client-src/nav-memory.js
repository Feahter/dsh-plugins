// 视图记忆：每本书记住上次停在哪个阶段，从书架再进来直接回到原处。
// 只存阶段 id，不存输入中的正文；损坏或不可用的 localStorage 一律静默忽略。
import { STAGES } from './strings.js'

export const VIEW_KEY_PREFIX = 'novel-forge:view:'

export function isKnownView(id) {
  return id === 'overview' || id === 'canon' || STAGES.some(stage => stage.id === id)
}

export function readView(projectId, storage) {
  if (!projectId) return null
  try {
    // storage getter 在部分宿主会抛 SecurityError，所以取用也放进 try。
    const store = storage ?? globalThis.localStorage
    if (!store) return null
    const raw = store.getItem(`${VIEW_KEY_PREFIX}${projectId}`)
    if (!raw) return null
    const value = JSON.parse(raw)
    return isKnownView(value?.stage) ? value.stage : null
  } catch {
    return null
  }
}

export function writeView(projectId, stage, storage) {
  if (!projectId || !isKnownView(stage)) return false
  try {
    const store = storage ?? globalThis.localStorage
    if (!store) return false
    store.setItem(`${VIEW_KEY_PREFIX}${projectId}`, JSON.stringify({ stage }))
    return true
  } catch {
    return false
  }
}
