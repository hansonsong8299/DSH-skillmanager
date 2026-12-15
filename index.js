/**
 * Skill 管理器 — host half.
 *
 * The client half (`client.js`) only renders and talks to the routes below; all
 * filesystem work lives here so the picker can never be driven by page script
 * beyond what these routes allow. Every route sits behind `ctx.connection.admit`,
 * the host's own Host/Origin + browser-authentication fence (same contract as
 * `deepseek-balance-dsh`): without the gate service nothing is served.
 */
import path from 'node:path'
import { appendFileSync, mkdirSync, statSync } from 'node:fs'
import {
  buildState, installSkill, deleteSkill, assignSkill, updateSkill, createGroup, updateGroup, moveGroup, moveSkill, toggleFavorite,
  exportAll, cleanupTrash, skillsRoot, readCatalog, CATALOG_FILE,
} from './lib/skills.js'
import { pickPath, revealPath } from './lib/dialog.js'

export const inject = ['timer', 'webServer', 'connection']

const MAX_BODY_BYTES = 64 * 1024
const BASE = '/skillsel'
const DIAG_MAX_BYTES = 512 * 1024

function resolveConfig(rawConfig) {
  const config = rawConfig && typeof rawConfig === 'object' ? rawConfig : {}
  const override = typeof config.skillsRoot === 'string' && config.skillsRoot.trim() !== '' ? config.skillsRoot.trim() : ''
  return {
    skillsRoot: override !== '' ? path.resolve(override) : skillsRoot(),
    trashRetainDays: Number.isFinite(config.trashRetainDays) ? config.trashRetainDays : 30,
  }
}

/**
 * @param ctx Cordis plugin context (timer, webServer, connection).
 * @param rawConfig the profile patch's `config:` object.
 */
export async function apply(ctx, rawConfig) {
  const config = resolveConfig(rawConfig)
  const root = config.skillsRoot
  console.log(`[skillsel] skills root: ${root}`)

  // Diagnostics land next to the other DSH plugin logs, because a throw that
  // escapes a route handler only reaches the host's stdout, which a packaged
  // build does not keep.
  const diagDir = path.join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh', 'logs')
  const diagFile = path.join(diagDir, 'skillsel.log')
  function diag(message) {
    try {
      mkdirSync(diagDir, { recursive: true })
      if (statSync(diagFile).size > DIAG_MAX_BYTES) return
    } catch {}
    try {
      appendFileSync(diagFile, `${new Date().toISOString()} ${message}\n`)
    } catch {}
  }

  function sendText(res, status, text) {
    res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
    res.end(text)
  }
  function sendJson(res, status, data) {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(data))
  }
  /**
   * Defense in depth. The web layer already enforces each route's `auth` policy
   * (default `required`), so this gate only adds the host's Host/Origin fence on
   * top. It must never be the reason a route disappears: a gate that is missing
   * or that throws while the host's own admission pipeline runs is recorded and
   * the request continues on the layer's decision — otherwise the throw escapes
   * the handler and the browser only sees an empty `400`.
   */
  function admit(req) {
    try {
      const gate = ctx.connection
      if (!gate || typeof gate.admit !== 'function') return { ok: true, note: 'no-gate' }
      const admission = gate.admit(req)
      if (!admission) return { ok: false, status: 401, note: 'no-admission' }
      if ('rejection' in admission) return { ok: false, status: admission.rejection, note: 'rejected' }
      return { ok: true, note: 'admitted' }
    } catch (err) {
      diag(`admit threw ${req.method} ${req.url}: ${(err && err.stack) || err}`)
      return { ok: true, note: 'gate-threw' }
    }
  }
  function readBody(req) {
    return new Promise((resolve, reject) => {
      let data = ''
      let size = 0
      req.on('data', (chunk) => {
        size += chunk.length
        if (size > MAX_BODY_BYTES) {
          reject(new Error('请求体过大'))
          req.destroy()
          return
        }
        data += chunk
      })
      req.on('end', () => resolve(data))
      req.on('error', reject)
    })
  }
  function parseJson(text) {
    if (typeof text !== 'string' || text.trim() === '') return {}
    try {
      const parsed = JSON.parse(text)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      throw new Error('请求体不是合法 JSON')
    }
  }
  function stringField(input, key) {
    const value = input[key]
    return typeof value === 'string' ? value : ''
  }

  function register(method, suffix, handler) {
    return ctx.webServer.register({
      kind: 'exact',
      path: `${BASE}${suffix}`,
      handler: async (req, res) => {
        const route = `${req.method || 'GET'} ${BASE}${suffix}`
        try {
          const admission = admit(req)
          if (!admission.ok) {
            sendText(res, admission.status, admission.status === 401 ? 'unauthorized' : 'forbidden')
            return
          }
          if (admission.note !== 'admitted') diag(`${route} continued via ${admission.note}`)
          const actual = req.method || 'GET'
          if (actual !== method && !(method === 'GET' && actual === 'HEAD')) {
            sendText(res, 405, 'method not allowed')
            return
          }
          const body = method === 'GET' ? {} : parseJson(await readBody(req))
          sendJson(res, 200, await handler(body, req))
        } catch (err) {
          const message = String((err && err.message) || err)
          const status = err && (err.code === 'EEXIST' || err.code === 'EGROUP_NOT_EMPTY') ? 409 : 400
          diag(`${route} → ${status}: ${(err && err.stack) || message}`)
          if (res.headersSent) {
            res.end()
            return
          }
          sendJson(res, status, { error: message, code: err && err.code ? String(err.code) : undefined, existing: err && err.existing })
        }
      },
    })
  }

  const state = () => buildState(root)

  const disposers = [
    register('GET', '/state', () => state()),
    register('POST', '/refresh', () => state()),
    register('POST', '/install', async (input) => {
      const groupId = stringField(input, 'groupId')
      const result = await installSkill(root, stringField(input, 'source'), groupId === '' ? 'uncategorised' : groupId, {
        overwrite: input.overwrite === true,
        intro: stringField(input, 'intro'),
      })
      return { ...result, state: await state() }
    }),
    register('POST', '/install-pick', async (input) => {
      const kind = stringField(input, 'kind') === 'zip' ? 'zip' : 'folder'
      const picked = await pickPath(kind, { title: kind === 'zip' ? '选择技能压缩包 (.zip)' : '选择技能文件夹', initialDir: stringField(input, 'initialDir') })
      if (picked.cancelled) return { cancelled: true, state: await state() }
      const groupId = stringField(input, 'groupId')
      try {
        const result = await installSkill(root, picked.path, groupId === '' ? 'uncategorised' : groupId, {
          overwrite: input.overwrite === true,
          intro: stringField(input, 'intro'),
        })
        return { ...result, source: picked.path, state: await state() }
      } catch (err) {
        if (err && err.code === 'EEXIST') {
          return { error: String(err.message), code: 'EEXIST', existing: err.existing, source: picked.path, state: await state() }
        }
        throw err
      }
    }),
    register('POST', '/delete', async (input) => {
      const result = await deleteSkill(root, stringField(input, 'name'))
      return { ...result, state: await state() }
    }),
    register('POST', '/assign', async (input) => {
      const result = await assignSkill(root, stringField(input, 'name'), stringField(input, 'groupId') || 'uncategorised')
      return { ...result, state: await state() }
    }),
    register('POST', '/favorite', async (input) => {
      const result = await toggleFavorite(root, stringField(input, 'name'), input.favorite !== false)
      return { ...result, state: await state() }
    }),
    register('POST', '/update', async (input) => {
      const patch = { name: stringField(input, 'name') }
      if (typeof input.groupId === 'string') patch.groupId = input.groupId === '' ? 'uncategorised' : input.groupId
      if (typeof input.intro === 'string') patch.intro = input.intro
      if (typeof input.introPlain === 'string') patch.introPlain = input.introPlain
      const result = await updateSkill(root, patch)
      return { ...result, state: await state() }
    }),
    register('POST', '/group', async (input) => {
      const kind = stringField(input, 'kind') || 'create'
      if (kind === 'create') {
        const result = await createGroup(root, stringField(input, 'title'), stringField(input, 'parent'))
        return { ...result, state: await state() }
      }
      const result = await updateGroup(root, { kind, id: stringField(input, 'id'), title: stringField(input, 'title') })
      return { ...result, state: await state() }
    }),
    register('POST', '/move-group', async (input) => {
      const result = await moveGroup(root, {
        id: stringField(input, 'id'),
        parent: stringField(input, 'parent'),
        index: Number.isFinite(input.index) ? input.index : undefined,
      })
      return { ...result, state: await state() }
    }),
    register('POST', '/move-skill', async (input) => {
      const result = await moveSkill(root, {
        name: stringField(input, 'name'),
        groupId: stringField(input, 'groupId') || 'uncategorised',
        index: Number.isFinite(input.index) ? input.index : undefined,
      })
      return { ...result, state: await state() }
    }),
    register('POST', '/reveal', async (input) => {
      const name = stringField(input, 'name')
      const target = name !== '' ? path.join(root, name) : stringField(input, 'path')
      if (target === '') throw new Error('没有指定要打开的路径')
      const result = await revealPath(target)
      return result
    }),
    register('POST', '/export', async (input) => {
      let targetDir = stringField(input, 'targetDir')
      if (targetDir === '') {
        const picked = await pickPath('folder', { title: '选择技能打包导出的目标目录' })
        if (picked.cancelled) return { cancelled: true }
        targetDir = picked.path
      }
      const result = await exportAll(root, targetDir)
      return result
    }),
  ]

  ctx.effect(() => () => {
    for (const dispose of disposers) dispose()
  })

  // Trash retention runs once at activation: a stale `.trash` should not grow forever.
  void cleanupTrash(root, config.trashRetainDays).then((result) => {
    if (result.removed > 0) console.log(`[skillsel] removed ${result.removed} expired trash entr${result.removed === 1 ? 'y' : 'ies'}`)
  }).catch((err) => {
    console.warn('[skillsel] trash cleanup skipped:', (err && err.message) || err)
  })

  void readCatalog(root).then((catalog) => {
    console.log(`[skillsel] catalogue: ${catalog.groups.length} group(s), ${catalog.seeded ? 'loaded' : 'seeded'} ${CATALOG_FILE}`)
  }).catch(() => {})

  void state().then((snapshot) => {
    console.log(`[skillsel] ready: ${snapshot.counts.folders} skill(s), ${snapshot.counts.valid} usable, ${snapshot.groups.length} group(s)`)
  }).catch((err) => {
    console.warn('[skillsel] initial scan failed:', (err && err.message) || err)
  })
}
