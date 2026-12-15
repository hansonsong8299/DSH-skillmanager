/**
 * Route-level test: drives the real `apply()` with a fake Cordis context so the
 * HTTP glue (method check, auth fence, JSON parsing, status codes) is exercised
 * without starting DSH. Native dialogs are never touched — the export route is
 * called with an explicit `targetDir`, and `/reveal` / `/install-pick` are left
 * out because they would open windows on the developer's desktop.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import { apply } from '../index.js'

const skillsRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'skillsel-host-'))
const exportDir = await fs.mkdtemp(path.join(os.tmpdir(), 'skillsel-host-out-'))
const srcDir = await fs.mkdtemp(path.join(os.tmpdir(), 'skillsel-host-src-'))
let passed = 0
const check = (label, cond) => { assert.ok(cond, label); passed += 1; console.log('  ok', label) }

await fs.writeFile(path.join(srcDir, 'SKILL.md'), '---\nname: routed\ndescription: 路由测试。\n---\nbody\n', 'utf8')

function fakeContext() {
  const routes = new Map()
  const ctx = {
    // Fail closed exactly like the real gate: no admission object means 401.
    connection: { admit: (req) => (req && req.admitted === false ? null : {}) },
    webServer: { register: ({ path: routePath, handler }) => { routes.set(routePath, handler); return () => routes.delete(routePath) } },
    timer: { interval: () => () => {} },
    effect: () => () => {},
  }
  return { ctx, routes }
}

function fakeReq(method, body, admitted) {
  const listeners = {}
  const req = {
    method,
    admitted,
    on(event, listener) { (listeners[event] = listeners[event] || []).push(listener); return req },
  }
  setImmediate(() => {
    if (body !== undefined) (listeners.data || []).forEach((listener) => listener(Buffer.from(body, 'utf8')))
    ;(listeners.end || []).forEach((listener) => listener())
  })
  return req
}

function call(routes, routePath, { method = 'POST', body, admitted = true } = {}) {
  const handler = routes.get(routePath)
  if (handler === undefined) throw new Error(`route not registered: ${routePath}`)
  const outcome = { status: 0, headers: {}, body: '' }
  const res = {
    writeHead(status, headers) { outcome.status = status; outcome.headers = headers || {} },
    end(text) { outcome.body = text === undefined ? '' : String(text) },
  }
  return handler(fakeReq(method, body === undefined ? undefined : JSON.stringify(body), admitted), res)
    .then(() => outcome)
}

try {
  const { ctx, routes } = fakeContext()
  await apply(ctx, { skillsRoot, trashRetainDays: 30 })

  console.log('registration:')
  const expected = ['/skillsel/state', '/skillsel/install', '/skillsel/install-pick', '/skillsel/delete', '/skillsel/assign', '/skillsel/group', '/skillsel/reveal', '/skillsel/export', '/skillsel/refresh', '/skillsel/update']
  check('all routes registered', expected.every((route) => routes.has(route)))

  console.log('auth fence:')
  const denied = await call(routes, '/skillsel/state', { method: 'GET', admitted: false })
  check('unauthenticated GET is 401', denied.status === 401)
  check('401 body is plain text', denied.body === 'unauthorized')

  console.log('state:')
  const state = await call(routes, '/skillsel/state', { method: 'GET' })
  check('state is 200', state.status === 200)
  const snapshot = JSON.parse(state.body)
  check('state has default groups', snapshot.groups.some((group) => group.id === 'minimax-h3') && snapshot.groups.some((group) => group.id === 'crew'))
  check('state reports the root', snapshot.root === skillsRoot)

  console.log('method guard:')
  const wrongMethod = await call(routes, '/skillsel/install', { method: 'GET' })
  check('GET on a POST route is 405', wrongMethod.status === 405)

  console.log('install:')
  const installed = JSON.parse((await call(routes, '/skillsel/install', { body: { source: srcDir, groupId: 'crew' } })).body)
  check('install ok', installed.ok === true && installed.name === 'routed')
  check('install returns fresh state', installed.state.skills.some((skill) => skill.name === 'routed'))
  check('route reports the assigned group', installed.groupId === 'crew')

  const duplicate = await call(routes, '/skillsel/install', { body: { source: srcDir, groupId: 'crew' } })
  check('duplicate is 409', duplicate.status === 409)
  check('duplicate names the skill', JSON.parse(duplicate.body).existing === 'routed')

  const overwrite = JSON.parse((await call(routes, '/skillsel/install', { body: { source: srcDir, groupId: 'crew', overwrite: true } })).body)
  check('overwrite ok', overwrite.ok === true)

  console.log('groups:')
  const created = JSON.parse((await call(routes, '/skillsel/group', { body: { kind: 'create', title: '路由目录' } })).body)
  check('group create ok', created.group.title === '路由目录')
  const renamed = JSON.parse((await call(routes, '/skillsel/group', { body: { kind: 'rename', id: created.group.id, title: '改名后' } })).body)
  check('group rename ok', renamed.ok === true)

  console.log('assign:')
  const assigned = JSON.parse((await call(routes, '/skillsel/assign', { body: { name: 'routed', groupId: created.group.id } })).body)
  check('assign ok', assigned.ok === true)
  check('assign reflected in state', assigned.state.skills.find((skill) => skill.name === 'routed').groupId === created.group.id)
  const badAssign = await call(routes, '/skillsel/assign', { body: { name: 'routed', groupId: 'nope' } })
  check('unknown group is 400', badAssign.status === 400)

  console.log('group delete:')
  const deletedGroup = await call(routes, '/skillsel/group', { body: { kind: 'delete', id: created.group.id } })
  const deletedGroupBody = JSON.parse(deletedGroup.body)
  check('non-empty group can be deleted', deletedGroup.status === 200 && deletedGroupBody.ok === true && deletedGroupBody.movedSkills === 1)
  check('delete returns state with moved skill', deletedGroupBody.state.skills.find((skill) => skill.name === 'routed').groupId === 'uncategorised')
  check('deleted group is gone', !deletedGroupBody.state.groups.some((group) => group.id === created.group.id))

  console.log('update:')
  const updated = JSON.parse((await call(routes, '/skillsel/update', { body: { name: 'routed', intro: '改过的简介' } })).body)
  check('update ok', updated.ok === true && updated.intro === '改过的简介')
  check('update returns fresh state', updated.state.skills.find((skill) => skill.name === 'routed').summary === '改过的简介')
  const alsoMoved = JSON.parse((await call(routes, '/skillsel/update', { body: { name: 'routed', groupId: 'crew', intro: '改过的简介' } })).body)
  check('update moves the group too', alsoMoved.groupId === 'crew')
  const badUpdate = await call(routes, '/skillsel/update', { body: { name: 'ghost', intro: 'x' } })
  check('unknown skill is 400', badUpdate.status === 400)

  console.log('export:')
  const exported = JSON.parse((await call(routes, '/skillsel/export', { body: { targetDir: exportDir } })).body)
  check('export ok', exported.ok === true && exported.skills === 1)
  check('export file exists', (await fs.stat(exported.file)).size > 0)

  console.log('delete:')
  const removed = JSON.parse((await call(routes, '/skillsel/delete', { body: { name: 'routed' } })).body)
  check('delete ok', removed.ok === true)
  check('delete returns state without the skill', !removed.state.skills.some((skill) => skill.name === 'routed'))

  console.log('bad input:')
  const badJson = await call(routes, '/skillsel/install', { body: undefined })
  check('empty body is 400 (missing source)', badJson.status === 400)
  const noSource = await call(routes, '/skillsel/install', { body: { groupId: 'crew' } })
  check('missing source is 400', noSource.status === 400 && /来源/.test(JSON.parse(noSource.body).error))

  console.log(`\nALL PASSED (${passed} assertions)`)
} finally {
  await fs.rm(skillsRoot, { recursive: true, force: true })
  await fs.rm(exportDir, { recursive: true, force: true })
  await fs.rm(srcDir, { recursive: true, force: true })
}
