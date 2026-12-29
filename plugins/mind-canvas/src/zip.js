// 最小 ZIP 读取器：从 XMind / iThoughts 容器里按需取文本条目，不依赖第三方库。
import { inflateRawSync } from 'node:zlib'

const EOCD_SIG = 0x06054b50
const CD_SIG = 0x02014b50
const LOCAL_SIG = 0x04034b50
const MAX_ENTRY_BYTES = 64 * 1024 * 1024

function findEndOfCentralDirectory(buffer) {
  const min = Math.max(0, buffer.length - 65557)
  for (let offset = buffer.length - 22; offset >= min; offset -= 1) {
    if (buffer.readUInt32LE(offset) === EOCD_SIG) return offset
  }
  throw new Error('不是有效的 ZIP 文件（找不到目录结束标记）')
}

/** 打开一个 ZIP 缓冲区，返回条目列表与按名读取的方法。 */
export function openZip(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) throw new Error('不是有效的 ZIP 文件')
  const eocd = findEndOfCentralDirectory(buffer)
  const total = buffer.readUInt16LE(eocd + 10)
  const cdSize = buffer.readUInt32LE(eocd + 12)
  const cdOffset = buffer.readUInt32LE(eocd + 16)
  if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new Error('暂不支持 ZIP64 格式')
  }
  if (cdOffset + cdSize > buffer.length) throw new Error('ZIP 目录超出文件范围')
  const entries = new Map()
  let cursor = cdOffset
  for (let index = 0; index < total; index += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== CD_SIG) {
      throw new Error('ZIP 目录条目不完整')
    }
    const flags = buffer.readUInt16LE(cursor + 8)
    const method = buffer.readUInt16LE(cursor + 10)
    const compressedSize = buffer.readUInt32LE(cursor + 20)
    const size = buffer.readUInt32LE(cursor + 24)
    const nameLen = buffer.readUInt16LE(cursor + 28)
    const extraLen = buffer.readUInt16LE(cursor + 30)
    const commentLen = buffer.readUInt16LE(cursor + 32)
    const localOffset = buffer.readUInt32LE(cursor + 42)
    const nameStart = cursor + 46
    const nameEnd = nameStart + nameLen
    if (nameEnd > buffer.length) throw new Error('ZIP 条目名超出文件范围')
    const name = buffer.toString('utf8', nameStart, nameEnd)
    entries.set(name, { flags, method, compressedSize, size, localOffset })
    cursor = nameEnd + extraLen + commentLen
  }
  const read = name => {
    const entry = entries.get(name)
    if (!entry) throw new Error('ZIP 里缺少条目：' + name)
    if (entry.flags & 0x1) throw new Error('不支持加密的 ZIP 条目：' + name)
    if (entry.size > MAX_ENTRY_BYTES || entry.compressedSize > MAX_ENTRY_BYTES) {
      throw new Error('ZIP 条目过大：' + name)
    }
    const local = entry.localOffset
    if (local + 30 > buffer.length || buffer.readUInt32LE(local) !== LOCAL_SIG) {
      throw new Error('ZIP 本地文件头损坏：' + name)
    }
    const localNameLen = buffer.readUInt16LE(local + 26)
    const localExtraLen = buffer.readUInt16LE(local + 28)
    const start = local + 30 + localNameLen + localExtraLen
    const end = start + entry.compressedSize
    if (end > buffer.length) throw new Error('ZIP 条目数据超出文件范围：' + name)
    const data = buffer.subarray(start, end)
    if (entry.method === 0) return Buffer.from(data)
    if (entry.method === 8) return inflateRawSync(data)
    throw new Error('不支持的 ZIP 压缩方式：' + entry.method)
  }
  return { names: () => [...entries.keys()], has: name => entries.has(name), read }
}
