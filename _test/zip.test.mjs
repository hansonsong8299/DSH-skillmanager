import { createZip, readZip } from '../lib/zip.js'
const data = Buffer.from('hello 世界\n'.repeat(50))
const zip = createZip([
  { name: 'skill/SKILL.md', data },
  { name: 'skill/参考/说明.txt', data: Buffer.from('中文内容') },
  { name: 'skill/empty.txt', data: Buffer.alloc(0) },
])
console.log('zip bytes', zip.length)
const back = readZip(zip)
for (const e of back) console.log(JSON.stringify(e.name), 'dir=' + e.isDir, 'declared=' + e.size, 'actual=' + e.read().length)
const round = back.find(e => e.name === 'skill/SKILL.md').read()
console.log('roundtrip ok:', round.equals(data))
try { readZip(Buffer.from('not a zip at all........')) } catch (e) { console.log('reject bad ok:', e.message) }
