/**
 * Skill-catalogue domain logic for the Skill 管理器 host half.
 *
 * Everything here is filesystem + plain data, with no Cordis or HTTP types, so
 * it can be unit-tested by importing this module directly (see `_test/`).
 *
 * The single source of truth for "which skills exist" is the skills root on
 * disk. `~/.dsh/skills/.selector.json` only records the parts that are ours:
 * which group a skill belongs to and how groups are named/ordered.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { createZip, readZip } from './zip.js'

export const CATALOG_FILE = '.selector.json'
export const STAGING_DIR = '.staging'
export const TRASH_DIR = '.trash'
export const UNCATEGORISED = 'uncategorised'
export const FAVORITES_GROUP = '__favorites__'
export const MAX_SKILL_BYTES = 64 * 1024 * 1024
const MAX_AUTO_PREVIEW_LENGTH = 280

const DEFAULT_GROUPS = [
  { id: 'minimax-h3', title: 'Minimax H3', desc: '视频创作', order: 0 },
  { id: 'crew', title: '剧组', desc: '编剧 / 导演 / 审片 / 成片流水线', order: 1 },
]

/** Skills installed by this picker's predecessor keep their documented group. */
const KNOWN_GROUPS = {
  // The production line has its own folder: script -> direction -> review.
  'h3-director': 'crew',
  'h3-shot-audit': 'crew',
  'h3-prompt-craft': 'crew',
  'story-studio': 'crew',
  'storyboard-artist': 'crew',
  'storyboard-director': 'crew',
  // Prompt writing for H3 itself belongs next to the model, not in the crew.
  'write-minimax-h3-prompts': 'minimax-h3',
  'h3-prompt-expert': 'minimax-h3',
  'h3-prompt-writing': 'minimax-h3',
  'h3-novel-storyboard': 'minimax-h3',
  'minimax-skill-directory': 'minimax-h3',
}

export function skillsRoot(env = process.env) {
  const home = env.DSH_HOME && env.DSH_HOME.trim() !== ''
    ? env.DSH_HOME
    : path.join(os.homedir(), '.dsh')
  return path.join(home, 'skills')
}

/** Frontmatter is a tiny YAML subset: `key: value`, quotes optional. */
export function parseFrontmatter(text) {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text)
  if (match === null) return {}
  const out = {}
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trimEnd()
    if (line === '' || line.startsWith('#') || /^\s/.test(line)) continue
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const key = line.slice(0, colon).trim()
    let value = line.slice(colon + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (value !== '') out[key] = value
  }
  return out
}

function firstSentence(text) {
  if (typeof text !== 'string') return ''
  const cut = text.split(/[。.!?！？\n]/)[0] || ''
  return cut.trim()
}

function truncate(text, max) {
  if (typeof text !== 'string') return ''
  return text.length <= max ? text : text.slice(0, max - 1) + '…'
}

function cleanMarkdownLine(raw) {
  return String(raw || '')
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~]/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Build a short, plain-text feature preview from SKILL.md. It is deliberately
 * deterministic and dependency-free: the frontmatter description leads, then
 * the first meaningful body lines fill the rest of the budget.
 */
export function autoPreviewFromSkill(text, description) {
  if (typeof text !== 'string' || text.trim() === '') return ''
  const body = text
    .replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
    .replace(/```[\s\S]*?```/g, ' ')
  const parts = []
  const seen = new Set()
  const add = (raw) => {
    const clean = cleanMarkdownLine(raw)
    if (clean === '' || /^[-*_]{3,}$/.test(clean)) return
    const key = clean.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    parts.push(clean)
  }
  if (typeof description === 'string') add(description)
  for (const raw of body.split(/\r?\n/)) {
    if (parts.join(' ').length >= MAX_AUTO_PREVIEW_LENGTH - 1) break
    const trimmed = raw.trim()
    if (trimmed === '' || /^[-*_]{3,}$/.test(trimmed) || trimmed.startsWith('|')) continue
    add(trimmed)
  }
  const result = parts.join(' ').replace(/\s+/g, ' ').trim()
  return result.length <= MAX_AUTO_PREVIEW_LENGTH ? result : result.slice(0, MAX_AUTO_PREVIEW_LENGTH - 1) + '…'
}

async function pathExists(target) {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

/** Recursive size/file count, skipping our own bookkeeping directories. */
async function measure(dir) {
  let files = 0
  let bytes = 0
  const stack = [dir]
  while (stack.length > 0) {
    const current = stack.pop()
    let entries = []
    try {
      entries = await fs.readdir(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (entry.name === TRASH_DIR || entry.name === STAGING_DIR) continue
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
        continue
      }
      if (!entry.isFile()) continue
      try {
        const stat = await fs.stat(full)
        files += 1
        bytes += stat.size
      } catch {
        // A file that vanished mid-scan is not worth failing the whole scan over.
      }
    }
  }
  return { files, bytes }
}

async function readSkillMeta(dir, folderName) {
  const mdPath = path.join(dir, 'SKILL.md')
  let text = ''
  try {
    text = await fs.readFile(mdPath, 'utf8')
  } catch {
    return null
  }
  const fm = parseFrontmatter(text)
  const declared = typeof fm.name === 'string' && fm.name.trim() !== '' ? fm.name.trim() : ''
  const description = typeof fm.description === 'string' ? fm.description.trim() : ''
  return {
    name: folderName,
    declaredName: declared,
    title: truncate(firstSentence(description) || declared || folderName, 40),
    summary: truncate(description, 120),
    description,
    autoPreview: autoPreviewFromSkill(text, description),
    version: typeof fm.version === 'string' ? fm.version : undefined,
  }
}

export async function readCatalog(root) {
  const file = path.join(root, CATALOG_FILE)
  let doc = null
  try {
    doc = JSON.parse(await fs.readFile(file, 'utf8'))
  } catch {
    doc = null
  }
  const groups = Array.isArray(doc?.groups) && doc.groups.length > 0
    ? doc.groups
        .filter((g) => g && typeof g.id === 'string' && typeof g.title === 'string')
        .map((g, index) => ({
          id: g.id,
          title: g.title,
          desc: typeof g.desc === 'string' ? g.desc : '',
          order: Number.isFinite(g.order) ? g.order : index,
          // A group with `parent` is a second-level folder: the picker renders it
          // inside its parent instead of in the top-level list.
          parent: typeof g.parent === 'string' && g.parent !== '' ? g.parent : '',
        }))
    : DEFAULT_GROUPS.map((g) => ({ ...g }))
  const assign = doc && typeof doc.assign === 'object' && doc.assign !== null ? { ...doc.assign } : {}
  // `intro` holds the descriptions typed in the picker. They live here rather
  // than in SKILL.md so the file the provider reads stays untouched.
  const intro = {}
  if (doc && typeof doc.intro === 'object' && doc.intro !== null) {
    for (const [name, text] of Object.entries(doc.intro)) {
      if (typeof text === 'string' && text.trim() !== '') intro[name] = text.trim()
    }
  }
  // `introPlain` is the second, plain-language line of the same note. The first
  // line stays professional; both are shown in the hover card.
  const introPlain = {}
  if (doc && typeof doc.introPlain === 'object' && doc.introPlain !== null) {
    for (const [name, text] of Object.entries(doc.introPlain)) {
      if (typeof text === 'string' && text.trim() !== '') introPlain[name] = text.trim()
    }
  }
  // `preview` holds the longer 200–300 character feature summary shown by the
  // "功能预览" button, kept apart from the short hover intro.
  const preview = {}
  if (doc && typeof doc.preview === 'object' && doc.preview !== null) {
    for (const [name, text] of Object.entries(doc.preview)) {
      if (typeof text === 'string' && text.trim() !== '') preview[name] = text.trim()
    }
  }
  // `skillOrder` records the user's drag-and-drop ordering per group. Skills
  // missing from their group's list fall back to title order.
  const skillOrder = {}
  if (doc && typeof doc.skillOrder === 'object' && doc.skillOrder !== null) {
    for (const [groupId, list] of Object.entries(doc.skillOrder)) {
      if (Array.isArray(list)) skillOrder[groupId] = list.filter((name) => typeof name === 'string' && name !== '')
    }
  }
  const favorites = []
  if (Array.isArray(doc?.favorites)) {
    for (const name of doc.favorites) {
      if (typeof name === 'string' && name !== '' && !favorites.includes(name)) favorites.push(name)
    }
  }
  return {
    schemaVersion: 1,
    groups,
    assign,
    intro,
    introPlain,
    preview,
    skillOrder,
    favorites,
    trashRetainDays: Number.isFinite(doc?.trashRetainDays) ? doc.trashRetainDays : 30,
    seeded: doc !== null,
  }
}

/** Atomic-ish write: temp file in the same directory, then rename. */
export async function writeCatalog(root, catalog) {
  const file = path.join(root, CATALOG_FILE)
  const temp = `${file}.${process.pid}.tmp`
  const body = {
    schemaVersion: 1,
    groups: catalog.groups.map((group) => (group.parent ? { ...group, parent: group.parent } : { ...group, parent: undefined })),
    assign: catalog.assign,
    intro: catalog.intro ?? {},
    introPlain: catalog.introPlain ?? {},
    preview: catalog.preview ?? {},
    skillOrder: catalog.skillOrder ?? {},
    favorites: Array.isArray(catalog.favorites) ? catalog.favorites : [],
    trashRetainDays: catalog.trashRetainDays,
  }
  // Group rows keep their declared shape; `parent` is dropped when empty so the
  // catalogue stays readable for anything that only knows the flat format.
  for (const group of body.groups) {
    if (group.parent === undefined) delete group.parent
  }
  await fs.writeFile(temp, JSON.stringify(body, null, 2) + '\n', 'utf8')
  await fs.rename(temp, file)
}

export async function listSkillDirs(root) {
  let entries = []
  try {
    entries = await fs.readdir(root, { withFileTypes: true })
  } catch {
    return []
  }
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
}

/**
 * Full catalogue snapshot the client renders.
 *
 * @param root skills root
 * @param options.reindex rewrite the catalog so unknown skills land in a group
 */
export async function buildState(root, options = {}) {
  const catalog = await readCatalog(root)
  const folders = await listSkillDirs(root)
  const skills = []
  let assignedChanged = !catalog.seeded
  for (const folder of folders) {
    const dir = path.join(root, folder)
    const meta = await readSkillMeta(dir, folder)
    const { files, bytes } = await measure(dir)
    const autoSummary = meta !== null ? meta.summary : '目录里没有可解析的 SKILL.md，这个技能不会生效'
    const custom = catalog.intro[folder] ?? ''
    const customPlain = catalog.introPlain[folder] ?? ''
    const autoPreview = meta !== null ? meta.autoPreview : ''
    let storedPreview = catalog.preview[folder] ?? ''
    if (storedPreview === '' && autoPreview !== '') {
      storedPreview = autoPreview
      catalog.preview[folder] = autoPreview
      assignedChanged = true
    }
    const entry = {
      name: folder,
      dir,
      files,
      bytes,
      valid: meta !== null,
      title: meta !== null ? meta.title : folder,
      // `summary` is what the row shows: the typed description wins over the
      // frontmatter one. `autoSummary` lets the editor show the original as a hint.
      summary: custom !== '' ? custom : autoSummary,
      autoSummary,
      intro: custom,
      // Second line of the note: plain language, shown under `intro` in the
      // hover card and left empty when the user only wrote the professional one.
      introPlain: customPlain,
      preview: storedPreview,
      autoPreview,
      favorite: catalog.favorites.includes(folder),
      declaredName: meta !== null ? meta.declaredName : '',
      version: meta !== null ? meta.version : undefined,
    }
    let groupId = catalog.assign[folder]
    if (typeof groupId !== 'string' || !catalog.groups.some((g) => g.id === groupId)) {
      // Known skills keep their documented home; anything else starts in 未分类 so
      // a freshly dropped folder is visible instead of silently buried in a group.
      groupId = KNOWN_GROUPS[folder] ?? UNCATEGORISED
      catalog.assign[folder] = groupId
      assignedChanged = true
    }
    entry.groupId = groupId
    skills.push(entry)
  }
  // Drop assignments for skills that are gone, so a deleted skill cannot haunt the file.
  for (const name of Object.keys(catalog.assign)) {
    if (!folders.includes(name)) {
      delete catalog.assign[name]
      assignedChanged = true
    }
  }
  for (const name of Object.keys(catalog.intro)) {
    if (!folders.includes(name)) {
      delete catalog.intro[name]
      assignedChanged = true
    }
  }
  for (const name of Object.keys(catalog.introPlain)) {
    if (!folders.includes(name)) {
      delete catalog.introPlain[name]
      assignedChanged = true
    }
  }
  for (const name of Object.keys(catalog.preview)) {
    if (!folders.includes(name)) {
      delete catalog.preview[name]
      assignedChanged = true
    }
  }
  const keptFavorites = catalog.favorites.filter((name) => folders.includes(name))
  if (keptFavorites.length !== catalog.favorites.length) {
    catalog.favorites = keptFavorites
    assignedChanged = true
  }
  // Drop stale ordering entries (deleted skills or moved groups).
  for (const [groupId, list] of Object.entries(catalog.skillOrder)) {
    const groupExists = catalog.groups.some((group) => group.id === groupId)
    const kept = list.filter((name) => folders.includes(name) && catalog.assign[name] === groupId)
    if (!groupExists || kept.length !== list.length) {
      if (groupExists && kept.length > 0) catalog.skillOrder[groupId] = kept
      else delete catalog.skillOrder[groupId]
      assignedChanged = true
    }
  }
  if (assignedChanged) {
    try {
      await fs.mkdir(root, { recursive: true })
      await writeCatalog(root, catalog)
    } catch {
      // A read-only skills root still renders; it just cannot be reorganised.
    }
  }
  // Two-level folders: a group may name a parent group. Children are rendered
  // inside the parent, so the top level only ever lists groups without one.
  const childIdsOf = (groupId) => catalog.groups
    .filter((group) => group.parent === groupId)
    .map((group) => group.id)
  const descendantCount = (groupId) => {
    const own = skills.filter((skill) => skill.groupId === groupId).length
    return childIdsOf(groupId).reduce((sum, id) => sum + descendantCount(id), own)
  }
  const groups = catalog.groups
    .map((group) => ({
      ...group,
      count: skills.filter((skill) => skill.groupId === group.id).length,
      childCount: childIdsOf(group.id).length,
      // `total` counts the whole subtree, so a parent row can show "28 个技能"
      // without pretending to hold them directly.
      total: descendantCount(group.id),
    }))
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'zh-CN'))
  const uncategorised = skills.filter((skill) => !catalog.groups.some((g) => g.id === skill.groupId))
  if (uncategorised.length > 0) {
    groups.push({ id: UNCATEGORISED, title: '未分类', desc: '手动放进 skills 目录的技能', order: 9999, count: uncategorised.length, virtual: true })
  }
  const favoritesCount = skills.filter((skill) => skill.favorite).length
  groups.unshift({
    id: FAVORITES_GROUP,
    title: '收藏夹',
    desc: '收藏的技能置顶显示',
    order: -10000,
    count: favoritesCount,
    total: favoritesCount,
    childCount: 0,
    virtual: true,
    favorites: true,
  })
  const trash = await readTrash(root)
  // Rank per group from the persisted drag order; unlisted skills keep title order.
  const rank = new Map()
  for (const list of Object.values(catalog.skillOrder)) {
    list.forEach((name, index) => rank.set(name, index))
  }
  skills.sort((a, b) => {
    const ra = rank.has(a.name) ? rank.get(a.name) : Number.POSITIVE_INFINITY
    const rb = rank.has(b.name) ? rank.get(b.name) : Number.POSITIVE_INFINITY
    if (ra !== rb) return ra - rb
    return a.title.localeCompare(b.title, 'zh-CN')
  })
  return {
    root,
    hostReady: true,
    groups,
    skills,
    favorites: [...catalog.favorites],
    counts: {
      folders: skills.length,
      valid: skills.filter((skill) => skill.valid).length,
      bytes: skills.reduce((sum, skill) => sum + skill.bytes, 0),
    },
    trash,
    readOnly: false,
  }
}

async function readTrash(root) {
  const dir = path.join(root, TRASH_DIR)
  let entries = []
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return { count: 0, bytes: 0, latest: [] }
  }
  const { files, bytes } = await measure(dir)
  const latest = entries.slice(0, 5).map((entry) => entry.name)
  return { count: entries.filter((e) => e.isDirectory()).length, files, bytes, latest }
}

function assertSkillName(name) {
  if (typeof name !== 'string' || name === '') throw new Error('技能名不能为空')
  if (name.includes('/') || name.includes('\\') || name.includes('..') || name.startsWith('.')) {
    throw new Error(`非法的技能名：${name}`)
  }
  return name
}

/** Move a directory into `.trash/<timestamp>-<name>` instead of deleting it. */
async function moveToTrash(root, name) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const trashDir = path.join(root, TRASH_DIR)
  await fs.mkdir(trashDir, { recursive: true })
  const target = path.join(trashDir, `${stamp}-${name}`)
  await fs.rename(path.join(root, name), target)
  return target
}

/**
 * Install a skill from a folder or a `.zip`.
 *
 * The new directory is assembled in `.staging`, validated, then renamed into
 * place, so a failure never leaves a half-written skill behind.
 */
export async function installSkill(root, source, groupId, options = {}) {
  const src = typeof source === 'string' ? source.trim() : ''
  if (src === '') throw new Error('请先选择技能来源（文件夹或 .zip）')
  await fs.mkdir(root, { recursive: true })
  const catalog = await readCatalog(root)
  const group = catalog.groups.find((g) => g.id === groupId)
  if (groupId !== UNCATEGORISED && group === undefined) throw new Error('目标目录不存在，请先新建目录')

  const isZip = /\.zip$/i.test(src)
  const staging = path.join(root, STAGING_DIR, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
  await fs.mkdir(staging, { recursive: true })
  let stagedDir = ''
  let nameHint = ''
  try {
    if (isZip) {
      const buf = await fs.readFile(src)
      if (buf.length > MAX_SKILL_BYTES) throw new Error('压缩包超过 64 MB，请改用文件夹来源')
      const entries = readZip(buf)
      for (const entry of entries) {
        const target = path.join(staging, entry.name.split('/').join(path.sep))
        if (!target.startsWith(staging + path.sep) && target !== staging) throw new Error(`压缩包条目越界：${entry.name}`)
        if (entry.isDir) {
          await fs.mkdir(target, { recursive: true })
          continue
        }
        await fs.mkdir(path.dirname(target), { recursive: true })
        await fs.writeFile(target, entry.read())
      }
      stagedDir = await findSkillRoot(staging)
      nameHint = stagedDir === staging ? path.basename(src, path.extname(src)) : path.basename(stagedDir)
    } else {
      const stat = await fs.stat(src)
      if (!stat.isDirectory()) throw new Error('来源不是一个文件夹；.zip 以外的文件不受支持')
      const copyTarget = path.join(staging, 'payload')
      await fs.cp(src, copyTarget, { recursive: true })
      stagedDir = await findSkillRoot(copyTarget)
      nameHint = path.basename(path.resolve(src))
    }
    if (stagedDir === '') throw new Error('来源里找不到 SKILL.md，这不像是技能目录')
    const meta = await readSkillMeta(stagedDir, nameHint)
    if (meta === null) throw new Error('SKILL.md 无法解析')
    // The frontmatter name wins: it is what the provider will report, so the
    // folder must match it or the catalogue would show two different names.
    const name = assertSkillName(meta.declaredName !== '' ? meta.declaredName : nameHint)
    const dest = path.join(root, name)
    if (await pathExists(dest)) {
      if (!options.overwrite) {
        const error = new Error(`技能 ${name} 已存在`)
        error.code = 'EEXIST'
        error.existing = name
        error.declaredName = meta.declaredName
        throw error
      }
      await moveToTrash(root, name)
    }
    const { files, bytes } = await measure(stagedDir)
    if (bytes > MAX_SKILL_BYTES) throw new Error('技能超过 64 MB，拒绝安装')
    await fs.rename(stagedDir, dest)
    catalog.assign[name] = groupId === UNCATEGORISED ? (catalog.groups[0]?.id ?? UNCATEGORISED) : groupId
    const intro = cleanIntro(options.intro)
    if (intro !== '') catalog.intro[name] = intro
    else delete catalog.intro[name]
    const preview = meta.autoPreview ?? ''
    if (preview !== '') catalog.preview[name] = preview
    else delete catalog.preview[name]
    await writeCatalog(root, catalog)
    return { ok: true, name, groupId: catalog.assign[name], files, bytes, declaredName: meta.declaredName, title: meta.title, intro, preview }
  } finally {
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {})
  }
}

/** `SKILL.md` may sit at the archive root or one folder down. */
async function findSkillRoot(dir) {
  if (await pathExists(path.join(dir, 'SKILL.md'))) return dir
  let entries = []
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return ''
  }
  const dirs = entries.filter((entry) => entry.isDirectory())
  if (dirs.length === 1) {
    const nested = path.join(dir, dirs[0].name)
    if (await pathExists(path.join(nested, 'SKILL.md'))) return nested
  }
  return ''
}

export async function deleteSkill(root, name) {
  assertSkillName(name)
  const dir = path.join(root, name)
  if (!(await pathExists(dir))) throw new Error(`技能 ${name} 不存在`)
  const moved = await moveToTrash(root, name)
  const catalog = await readCatalog(root)
  delete catalog.assign[name]
  delete catalog.intro[name]
  delete catalog.introPlain[name]
  delete catalog.preview[name]
  catalog.favorites = catalog.favorites.filter((item) => item !== name)
  for (const [groupId, list] of Object.entries(catalog.skillOrder)) {
    const kept = list.filter((item) => item !== name)
    if (kept.length === 0) delete catalog.skillOrder[groupId]
    else catalog.skillOrder[groupId] = kept
  }
  await writeCatalog(root, catalog).catch(() => {})
  return { ok: true, trashed: path.basename(moved) }
}

export async function toggleFavorite(root, name, favorite) {
  assertSkillName(name)
  if (!(await pathExists(path.join(root, name)))) throw new Error(`技能 ${name} 不存在`)
  const catalog = await readCatalog(root)
  const set = new Set(catalog.favorites)
  const want = favorite !== false
  if (want) set.add(name)
  else set.delete(name)
  catalog.favorites = [...set]
  await writeCatalog(root, catalog)
  return { ok: true, name, favorite: want, favorites: [...catalog.favorites] }
}

export async function assignSkill(root, name, groupId) {
  assertSkillName(name)
  const catalog = await readCatalog(root)
  if (groupId !== UNCATEGORISED && !catalog.groups.some((g) => g.id === groupId)) throw new Error('目标目录不存在')
  catalog.assign[name] = groupId
  await writeCatalog(root, catalog)
  return { ok: true, name, groupId }
}

/** Largest nesting depth: one level of child directories under a top-level folder. */
const MAX_GROUP_DEPTH = 2

function groupDepth(catalog, group) {
  let depth = 1
  let cursor = group
  const seen = new Set()
  while (cursor.parent && !seen.has(cursor.id)) {
    seen.add(cursor.id)
    const parent = catalog.groups.find((item) => item.id === cursor.parent)
    if (parent === undefined) break
    depth += 1
    cursor = parent
  }
  return depth
}

function isDescendantGroup(catalog, ancestorId, candidateId) {
  let cursor = catalog.groups.find((item) => item.id === candidateId)
  const seen = new Set()
  while (cursor !== undefined && cursor.parent && !seen.has(cursor.id)) {
    seen.add(cursor.id)
    if (cursor.parent === ancestorId) return true
    cursor = catalog.groups.find((item) => item.id === cursor.parent)
  }
  return false
}

/**
 * Drag a directory: reorder among its siblings and/or change its parent.
 * `index` is the position among the target parent's children after removing the
 * moved directory.
 */
export async function moveGroup(root, operation) {
  if (operation?.id === FAVORITES_GROUP || operation?.parent === FAVORITES_GROUP) throw new Error('收藏夹是固定目录，不能移动')
  const catalog = await readCatalog(root)
  const group = catalog.groups.find((item) => item.id === operation?.id)
  if (group === undefined) throw new Error('目录不存在')
  const parentId = typeof operation.parent === 'string' ? operation.parent.trim() : ''
  if (parentId !== '') {
    if (parentId === group.id) throw new Error('不能把目录放进它自己')
    const parent = catalog.groups.find((item) => item.id === parentId)
    if (parent === undefined) throw new Error('上级目录不存在')
    if (parent.parent) throw new Error('最多支持两级目录，不能放进二级目录')
    if (isDescendantGroup(catalog, group.id, parentId)) throw new Error('不能把目录放进它的子目录')
    if (catalog.groups.some((item) => item.parent === group.id)) {
      throw new Error('这个目录下面还有子目录，先移走子目录再拖动')
    }
  }
  const siblings = catalog.groups
    .filter((item) => item.id !== group.id && (item.parent || '') === parentId)
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'zh-CN'))
  const requested = Number.isFinite(operation.index) ? Math.trunc(operation.index) : siblings.length
  const at = Math.max(0, Math.min(siblings.length, requested))
  siblings.splice(at, 0, group)
  siblings.forEach((item, index) => {
    item.order = index
  })
  if (parentId === '') delete group.parent
  else group.parent = parentId
  await writeCatalog(root, catalog)
  return { ok: true, id: group.id, parent: parentId, index: at }
}

/**
 * Drag a skill: move it into another group and/or reorder it inside the group.
 * `index` is the position among the target group's skills after removing it.
 */
export async function moveSkill(root, operation) {
  const name = assertSkillName(operation?.name)
  if (!(await pathExists(path.join(root, name)))) throw new Error(`技能 ${name} 不存在`)
  const catalog = await readCatalog(root)
  const targetGroup = typeof operation.groupId === 'string' ? operation.groupId : ''
  if (targetGroup === FAVORITES_GROUP) throw new Error('收藏夹不能作为普通目录接收技能')
  if (targetGroup !== UNCATEGORISED && !catalog.groups.some((group) => group.id === targetGroup)) {
    throw new Error('目标目录不存在')
  }
  const folders = await listSkillDirs(root)
  const groupOf = (skillName) => {
    const assigned = catalog.assign[skillName]
    if (typeof assigned === 'string' && (assigned === UNCATEGORISED || catalog.groups.some((g) => g.id === assigned))) {
      return assigned
    }
    return UNCATEGORISED
  }
  const orderOf = (groupId) => {
    const saved = (catalog.skillOrder[groupId] ?? []).filter((item) => folders.includes(item) && groupOf(item) === groupId)
    const rest = folders
      .filter((item) => groupOf(item) === groupId && !saved.includes(item))
      .sort((a, b) => a.localeCompare(b, 'zh-CN'))
    return [...saved, ...rest]
  }
  const groupIds = [...catalog.groups.map((group) => group.id), UNCATEGORISED]
  const targetList = orderOf(targetGroup).filter((item) => item !== name)
  const requested = Number.isFinite(operation.index) ? Math.trunc(operation.index) : targetList.length
  const at = Math.max(0, Math.min(targetList.length, requested))
  targetList.splice(at, 0, name)
  const nextOrder = {}
  for (const groupId of groupIds) {
    if (groupId === targetGroup) continue
    const list = orderOf(groupId).filter((item) => item !== name)
    if (list.length > 0) nextOrder[groupId] = list
  }
  if (targetList.length > 0) nextOrder[targetGroup] = targetList
  catalog.skillOrder = nextOrder
  catalog.assign[name] = targetGroup
  await writeCatalog(root, catalog)
  return { ok: true, name, groupId: targetGroup, index: at }
}

const MAX_INTRO_LENGTH = 200

function cleanIntro(text) {
  return typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, MAX_INTRO_LENGTH) : ''
}

/**
 * Edit the parts of a skill that belong to this picker: its description and the
 * group it sits in. The skill folder itself is never touched.
 */
export async function updateSkill(root, patch) {
  const name = assertSkillName(patch?.name)
  const catalog = await readCatalog(root)
  if (!(await pathExists(path.join(root, name)))) throw new Error(`技能 ${name} 不存在`)
  if (patch.groupId !== undefined) {
    if (patch.groupId !== UNCATEGORISED && !catalog.groups.some((g) => g.id === patch.groupId)) {
      throw new Error('目标目录不存在')
    }
    catalog.assign[name] = patch.groupId
  }
  if (patch.intro !== undefined) {
    const clean = cleanIntro(patch.intro)
    if (clean === '') delete catalog.intro[name]
    else catalog.intro[name] = clean
  }
  if (patch.introPlain !== undefined) {
    const clean = cleanIntro(patch.introPlain)
    if (clean === '') delete catalog.introPlain[name]
    else catalog.introPlain[name] = clean
  }
  await writeCatalog(root, catalog)
  return {
    ok: true,
    name,
    intro: catalog.intro[name] ?? '',
    introPlain: catalog.introPlain[name] ?? '',
    groupId: catalog.assign[name] ?? '',
  }
}

export async function createGroup(root, title, parent) {
  const clean = typeof title === 'string' ? title.trim().slice(0, 24) : ''
  if (clean === '') throw new Error('目录名不能为空')
  const catalog = await readCatalog(root)
  const parentId = typeof parent === 'string' ? parent.trim() : ''
  if (parentId !== '' && !catalog.groups.some((g) => g.id === parentId)) throw new Error('上级目录不存在')
  if (catalog.groups.some((g) => g.title === clean && g.parent === parentId)) {
    throw new Error(`目录「${clean}」已存在`)
  }
  const base = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'group'
  let id = base
  let index = 2
  while (catalog.groups.some((g) => g.id === id)) {
    id = `${base}-${index}`
    index += 1
  }
  const entry = { id, title: clean, desc: '', order: catalog.groups.length }
  if (parentId !== '') entry.parent = parentId
  catalog.groups.push(entry)
  await writeCatalog(root, catalog)
  return { ok: true, group: { id, title: clean, parent: parentId } }
}

/**
 * Rename or delete a group. Deleting a directory removes its whole subtree and
 * moves every skill placed in it to the built-in 未分类 (uncategorised) bucket.
 */
export async function updateGroup(root, operation) {
  const catalog = await readCatalog(root)
  const index = catalog.groups.findIndex((g) => g.id === operation.id)
  if (index < 0) throw new Error('目录不存在')
  if (operation.kind === 'rename') {
    const clean = typeof operation.title === 'string' ? operation.title.trim().slice(0, 24) : ''
    if (clean === '') throw new Error('目录名不能为空')
    catalog.groups[index].title = clean
  } else if (operation.kind === 'delete') {
    const deleted = new Set([operation.id])
    let grew = true
    while (grew) {
      grew = false
      for (const group of catalog.groups) {
        if (typeof group.parent === 'string' && deleted.has(group.parent) && !deleted.has(group.id)) {
          deleted.add(group.id)
          grew = true
        }
      }
    }
    const remaining = catalog.groups.filter((group) => !deleted.has(group.id))
    if (remaining.length === 0) throw new Error('至少要保留一个目录')
    let moved = 0
    for (const [name, groupId] of Object.entries(catalog.assign)) {
      if (deleted.has(groupId)) {
        catalog.assign[name] = UNCATEGORISED
        moved += 1
      }
    }
    for (const id of deleted) {
      if (catalog.skillOrder && typeof catalog.skillOrder === 'object') delete catalog.skillOrder[id]
    }
    catalog.groups = remaining
    await writeCatalog(root, catalog)
    return { ok: true, deletedIds: [...deleted], movedSkills: moved }
  } else {
    throw new Error(`未知的目录操作：${operation.kind}`)
  }
  await writeCatalog(root, catalog)
  return { ok: true }
}

/**
 * Zip every skill into `targetDir`. `.trash` / `.staging` stay out of the
 * package; the catalogue file rides along so a restore keeps the grouping.
 */
export async function exportAll(root, targetDir) {
  if (typeof targetDir !== 'string' || targetDir.trim() === '') throw new Error('请先选择导出目录')
  const outDir = targetDir.trim()
  const stat = await fs.stat(outDir).catch(() => null)
  if (stat === null || !stat.isDirectory()) throw new Error('导出目录不存在')
  const entries = []
  const folders = await listSkillDirs(root)
  for (const folder of folders) {
    await collectDir(path.join(root, folder), `${folder}/`, entries)
  }
  const catalogPath = path.join(root, CATALOG_FILE)
  if (await pathExists(catalogPath)) {
    entries.push({ name: CATALOG_FILE, data: await fs.readFile(catalogPath), mtime: new Date() })
  }
  const stamp = new Date().toISOString().replace(/[:]/g, '').replace(/\..+$/, '').replace('T', '-')
  const file = path.join(outDir, `skills-${stamp}.zip`)
  const buffer = createZip(entries)
  await fs.writeFile(file, buffer)
  return { ok: true, file, skills: folders.length, bytes: buffer.length }
}

async function collectDir(dir, prefix, out) {
  let entries = []
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push({ name: `${prefix}${entry.name}/`, data: Buffer.alloc(0), mtime: new Date() })
      await collectDir(full, `${prefix}${entry.name}/`, out)
    } else if (entry.isFile()) {
      const stat = await fs.stat(full)
      out.push({ name: `${prefix}${entry.name}`, data: await fs.readFile(full), mtime: stat.mtime })
    }
  }
}

/** Drop trash entries older than `days`. Best-effort: a locked file is skipped. */
export async function cleanupTrash(root, days_) {
  const dir = path.join(root, TRASH_DIR)
  const days = Number.isFinite(days_) ? days_ : 30
  const keepMs = days <= 0 ? 0 : days * 24 * 60 * 60 * 1000
  const cutoff = Date.now() - keepMs
  let removed = 0
  let entries = []
  try {
    entries = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return { removed: 0 }
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    const stat = await fs.stat(full).catch(() => null)
    if (stat === null || stat.mtimeMs > cutoff) continue
    await fs.rm(full, { recursive: true, force: true }).catch(() => {})
    removed += 1
  }
  return { removed }
}
