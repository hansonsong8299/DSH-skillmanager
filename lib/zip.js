/**
 * Minimal, dependency-free ZIP reader/writer (store + deflate only).
 *
 * Why hand-rolled: the DSH profile may run without network access, and the
 * built-in `zlib` already gives us raw deflate. Windows' Expand-Archive and
 * Compress-Archive take seconds to start, mangle UTF-8 names without the
 * language-for-UTF8 flag, and cannot be unit-tested. ~150 lines buys an exact
 * contract: we write the UTF-8 flag (bit 11) and we refuse any entry that could
 * escape the destination directory.
 */
import { deflateRawSync, inflateRawSync } from 'node:zlib'

const SIG_LOCAL = 0x04034b50
const SIG_CENTRAL = 0x02014b50
const SIG_EOCD = 0x06054b50
const FLAG_UTF8 = 0x0800

/** CRC-32 (IEEE 802.3) with a precomputed table. */
const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[i] = c
  }
  return table
})()

export function crc32(buffer) {
  let c = 0 ^ -1
  for (let i = 0; i < buffer.length; i += 1) c = (c >>> 8) ^ CRC_TABLE[(c ^ buffer[i]) & 0xff]
  return (c ^ -1) >>> 0
}

/** DOS date/time pair for a JS date. */
function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear())
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  return { time, day }
}

/**
 * Build a ZIP archive.
 *
 * @param entries Array of `{ name, data, mtime? }`. `name` uses forward
 *   slashes; a trailing slash marks a directory entry (no data).
 * @returns {Buffer}
 */
export function createZip(entries) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const entry of entries) {
    const isDir = entry.name.endsWith('/')
    const raw = isDir ? Buffer.alloc(0) : Buffer.from(entry.data || new Uint8Array())
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const date = entry.mtime instanceof Date ? entry.mtime : new Date()
    const { time, day } = dosDateTime(date)
    const crc = crc32(raw)
    const deflated = isDir ? raw : deflateRawSync(raw, { level: 6 })
    // Only pay for deflate when it actually wins; already-compressed files fall back to STORE.
    const useDeflate = !isDir && deflated.length < raw.length
    const payload = useDeflate ? deflated : raw
    const method = useDeflate ? 8 : 0

    const local = Buffer.alloc(30)
    local.writeUInt32LE(SIG_LOCAL, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(FLAG_UTF8, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(day, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(payload.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)
    locals.push(local, nameBuf, payload)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(SIG_CENTRAL, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(FLAG_UTF8, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt16LE(time, 12)
    central.writeUInt16LE(day, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(payload.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, nameBuf)

    offset += local.length + nameBuf.length + payload.length
  }
  const centralBuf = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(SIG_EOCD, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(centrals.length / 2, 8)
  eocd.writeUInt16LE(centrals.length / 2, 10)
  eocd.writeUInt32LE(centralBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...locals, centralBuf, eocd])
}

/** Reject names that could escape the destination (zip-slip). */
export function assertSafeEntryName(name) {
  if (typeof name !== 'string' || name === '') throw new Error('zip entry has an empty name')
  if (name.includes('\0')) throw new Error(`zip entry name contains NUL: ${JSON.stringify(name)}`)
  const normalised = name.replace(/\\/g, '/')
  if (normalised.startsWith('/')) throw new Error(`zip entry uses an absolute path: ${name}`)
  if (/^[a-zA-Z]:/.test(normalised)) throw new Error(`zip entry uses a drive letter: ${name}`)
  for (const part of normalised.split('/')) {
    if (part === '..') throw new Error(`zip entry escapes the destination: ${name}`)
  }
  return normalised
}

/**
 * Read the central directory of a ZIP buffer.
 *
 * @returns {{name: string, isDir: boolean, read: () => Buffer}[]}
 */
export function readZip(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i -= 1) {
    if (buf.readUInt32LE(i) === SIG_EOCD) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('not a zip archive (no end-of-central-directory record)')
  const total = buf.readUInt16LE(eocd + 10)
  let pointer = buf.readUInt32LE(eocd + 16)
  const entries = []
  for (let index = 0; index < total; index += 1) {
    if (pointer + 46 > buf.length) throw new Error('zip central directory is truncated')
    if (buf.readUInt32LE(pointer) !== SIG_CENTRAL) throw new Error('zip central directory is corrupt')
    const method = buf.readUInt16LE(pointer + 10)
    const compSize = buf.readUInt32LE(pointer + 20)
    const nameLen = buf.readUInt16LE(pointer + 28)
    const extraLen = buf.readUInt16LE(pointer + 30)
    const commentLen = buf.readUInt16LE(pointer + 32)
    const localOffset = buf.readUInt32LE(pointer + 42)
    const name = buf.toString('utf8', pointer + 46, pointer + 46 + nameLen)
    const isDir = name.endsWith('/')
    entries.push({
      name: assertSafeEntryName(name),
      isDir,
      size: buf.readUInt32LE(pointer + 24),
      read() {
        if (localOffset + 30 > buf.length) throw new Error(`zip entry ${name} is truncated`)
        if (buf.readUInt32LE(localOffset) !== SIG_LOCAL) throw new Error(`zip entry ${name} has a bad header`)
        const localNameLen = buf.readUInt16LE(localOffset + 26)
        const localExtraLen = buf.readUInt16LE(localOffset + 28)
        const start = localOffset + 30 + localNameLen + localExtraLen
        const raw = buf.subarray(start, start + compSize)
        if (method === 0) return Buffer.from(raw)
        if (method === 8) return inflateRawSync(raw)
        throw new Error(`zip entry ${name} uses unsupported compression method ${method}`)
      },
    })
    pointer += 46 + nameLen + extraLen + commentLen
  }
  return entries
}
