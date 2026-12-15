import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {
  buildState, installSkill, deleteSkill, exportAll, createGroup, updateGroup, assignSkill, updateSkill,
  moveGroup, moveSkill, cleanupTrash, readCatalog, skillsRoot, parseFrontmatter, CATALOG_FILE, TRASH_DIR,
} from '../lib/skills.js'
import { createZip, readZip } from '../lib/zip.js'

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'skillsel-test-'))
const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'skillsel-src-'))
const out = await fs.mkdtemp(path.join(os.tmpdir(), 'skillsel-out-'))
let passed = 0
const check = (label, cond) => { assert.ok(cond, label); passed += 1; console.log('  ok', label) }

const md = (name, description) => `---\nname: ${name}\ndescription: ${description}\n---\n\n# body\n`

try {
  // --- fixture: one valid skill, one folder without SKILL.md
  await fs.mkdir(path.join(root, 'alpha'), { recursive: true })
  await fs.writeFile(path.join(root, 'alpha', 'SKILL.md'), md('alpha', '甲技能。做点什么。'), 'utf8')
  await fs.writeFile(path.join(root, 'alpha', 'ref.txt'), 'x'.repeat(100), 'utf8')
  await fs.mkdir(path.join(root, 'h3-director'), { recursive: true })
  await fs.writeFile(path.join(root, 'h3-director', 'SKILL.md'), md('h3-director', '剧组导演岗。'), 'utf8')
  await fs.mkdir(path.join(root, 'broken'), { recursive: true })

  console.log('state:')
  const state = await buildState(root)
  check('three folders seen', state.counts.folders === 3)
  check('two valid', state.counts.valid === 2)
  check('known skill keeps its group', state.skills.find((s) => s.name === 'h3-director').groupId === 'crew')
  check('unknown skill starts uncategorised', state.skills.find((s) => s.name === 'alpha').groupId === 'uncategorised')
  check('broken has valid=false', state.skills.find((s) => s.name === 'broken').valid === false)
  check('uncategorised group appears', state.groups.some((g) => g.id === 'uncategorised' && g.count === 2))
  check('catalog file written', (await fs.readdir(root)).includes(CATALOG_FILE))
  check('files/bytes measured', state.skills.find((s) => s.name === 'alpha').files === 2)

  // --- install from folder
  console.log('install from folder:')
  const srcDir = path.join(outside, 'beta')
  await fs.mkdir(srcDir, { recursive: true })
  await fs.writeFile(path.join(srcDir, 'SKILL.md'), md('beta', '乙技能。测试安装。'), 'utf8')
  await fs.writeFile(path.join(srcDir, 'notes.md'), 'note', 'utf8')
  const installed = await installSkill(root, srcDir, 'crew')
  check('installed as beta', installed.name === 'beta')
  check('lands on disk', (await fs.readdir(path.join(root, 'beta'))).includes('SKILL.md'))
  check('assigned to crew', (await readCatalog(root)).assign.beta === 'crew')
  check('staging cleaned', !(await fs.readdir(root)).includes('.staging') || (await fs.readdir(path.join(root, '.staging'))).length === 0)

  // --- duplicate
  console.log('duplicate:')
  await assert.rejects(() => installSkill(root, srcDir, 'crew'), (err) => err.code === 'EEXIST')
  check('EEXIST on duplicate', true)
  const overwritten = await installSkill(root, srcDir, 'crew', { overwrite: true })
  check('overwrite works', overwritten.ok === true)
  check('old copy went to trash', (await fs.readdir(path.join(root, TRASH_DIR))).length === 1)

  // --- install from zip (root-level SKILL.md)
  console.log('install from zip:')
  const zipPath = path.join(outside, 'gamma.zip')
  await fs.writeFile(zipPath, createZip([
    { name: 'SKILL.md', data: Buffer.from(md('gamma', '丙技能。压缩包来源。')) },
    { name: 'refs/说明.md', data: Buffer.from('中文', 'utf8') },
  ]))
  const fromZip = await installSkill(root, zipPath, 'minimax-h3')
  check('installed from zip', fromZip.name === 'gamma' && fromZip.files === 2)
  check('utf8 nested file survived', (await fs.readFile(path.join(root, 'gamma', 'refs', '说明.md'), 'utf8')) === '中文')

  // --- zip with a leading folder
  const zip2 = path.join(outside, 'delta.zip')
  await fs.writeFile(zip2, createZip([{ name: 'delta/SKILL.md', data: Buffer.from(md('delta', '丁技能。带外层目录。')) }]))
  const fromZip2 = await installSkill(root, zip2, 'crew')
  check('nested folder zip installed as delta', fromZip2.name === 'delta')

  // --- zip-slip is refused and leaves nothing behind
  console.log('zip-slip:')
  const evil = path.join(outside, 'evil.zip')
  await fs.writeFile(evil, createZip([{ name: '../escape/SKILL.md', data: Buffer.from('x') }]))
  await assert.rejects(() => installSkill(root, evil, 'crew'), /越界|escapes|zip entry/)
  check('zip-slip rejected', true)
  check('no escape dir created', !(await fs.readdir(outside)).includes('escape'))

  // --- missing SKILL.md
  const empty = path.join(outside, 'noskill')
  await fs.mkdir(empty, { recursive: true })
  await fs.writeFile(path.join(empty, 'readme.txt'), 'no skill here', 'utf8')
  await assert.rejects(() => installSkill(root, empty, 'crew'), /找不到 SKILL\.md/)
  check('non-skill folder rejected', true)

  // --- groups
  console.log('groups:')
  const made = await createGroup(root, '写作与文案')
  check('group created', made.group.title === '写作与文案')
  await assert.rejects(() => createGroup(root, '写作与文案'), /已存在/)
  await updateGroup(root, { kind: 'rename', id: made.group.id, title: '写作' })
  check('group renamed', (await readCatalog(root)).groups.some((g) => g.id === made.group.id && g.title === '写作'))
  await assignSkill(root, 'gamma', made.group.id)
  check('skill moved', (await readCatalog(root)).assign.gamma === made.group.id)
  const deletedGroup = await updateGroup(root, { kind: 'delete', id: made.group.id })
  const afterDelete = await readCatalog(root)
  check('non-empty group deleted', !afterDelete.groups.some((g) => g.id === made.group.id) && afterDelete.groups.length === 2)
  check('skills in deleted group move to uncategorised', afterDelete.assign.gamma === 'uncategorised' && deletedGroup.movedSkills === 1)

  // --- intro + updateSkill
  console.log('intro:')
  const installedWithIntro = await installSkill(root, srcDir, 'crew', { overwrite: true, intro: '  乙技能的   自定义简介  ' })
  check('install stores intro', installedWithIntro.intro === '乙技能的 自定义简介')
  let introState = await buildState(root)
  check('custom summary wins', introState.skills.find((s) => s.name === 'beta').summary === '乙技能的 自定义简介')
  check('auto summary kept', introState.skills.find((s) => s.name === 'beta').autoSummary === '乙技能。测试安装。')
  const edited = await updateSkill(root, { name: 'beta', intro: '换一句简介' })
  check('updateSkill changes intro', edited.intro === '换一句简介')
  const movedByEdit = await updateSkill(root, { name: 'beta', groupId: 'minimax-h3' })
  check('updateSkill moves group', movedByEdit.groupId === 'minimax-h3' && (await readCatalog(root)).assign.beta === 'minimax-h3')
  await updateSkill(root, { name: 'beta', intro: '' })
  introState = await buildState(root)
  check('empty intro falls back', introState.skills.find((s) => s.name === 'beta').summary === '乙技能。测试安装。')
  check('cleared intro is not persisted', !(('beta') in ((await readCatalog(root)).intro || {})))
  await assert.rejects(() => updateSkill(root, { name: 'nope', intro: 'x' }), /不存在/)
  await assert.rejects(() => updateSkill(root, { name: 'beta', groupId: 'ghost' }), /目录/)

  // --- drag and drop: directory tree
  console.log('moveGroup:')
  const parentGroup = await createGroup(root, '父目录')
  const childGroup = await createGroup(root, '子目录', parentGroup.group.id)
  const otherGroup = await createGroup(root, '其他目录')
  check('child group stores parent', (await readCatalog(root)).groups.find((g) => g.id === childGroup.group.id).parent === parentGroup.group.id)
  await moveGroup(root, { id: childGroup.group.id, parent: '', index: 0 })
  const rootAfterOut = await readCatalog(root)
  check('child moved to root', !rootAfterOut.groups.find((g) => g.id === childGroup.group.id).parent)
  await moveGroup(root, { id: childGroup.group.id, parent: parentGroup.group.id, index: 0 })
  check('child moved back under parent', (await readCatalog(root)).groups.find((g) => g.id === childGroup.group.id).parent === parentGroup.group.id)
  await assert.rejects(() => moveGroup(root, { id: parentGroup.group.id, parent: otherGroup.group.id, index: 0 }), /子目录/)
  await assert.rejects(() => moveGroup(root, { id: parentGroup.group.id, parent: childGroup.group.id, index: 0 }), /自己|子目录|两级/)
  await assert.rejects(() => moveGroup(root, { id: childGroup.group.id, parent: childGroup.group.id, index: 0 }), /自己/)
  await assert.rejects(() => moveGroup(root, { id: parentGroup.group.id, parent: 'ghost', index: 0 }), /不存在/)
  await assignSkill(root, 'gamma', childGroup.group.id)
  const cascaded = await updateGroup(root, { kind: 'delete', id: parentGroup.group.id })
  const afterCascade = await readCatalog(root)
  check('deleting parent removes its subtree', !afterCascade.groups.some((g) => g.id === parentGroup.group.id || g.id === childGroup.group.id) && cascaded.deletedIds.length === 2)
  check('skills in deleted subtree move to uncategorised', afterCascade.assign.gamma === 'uncategorised' && cascaded.movedSkills === 1)

  // --- drag and drop: skill order
  console.log('moveSkill:')
  await assignSkill(root, 'alpha', 'crew')
  const movedSkill = await moveSkill(root, { name: 'alpha', groupId: 'crew', index: 0 })
  check('skill moved to front of group', movedSkill.index === 0 && (await readCatalog(root)).skillOrder.crew[0] === 'alpha')
  await moveSkill(root, { name: 'alpha', groupId: 'minimax-h3', index: 0 })
  const afterSkillMove = await readCatalog(root)
  check('skill moved to another group', afterSkillMove.assign.alpha === 'minimax-h3' && afterSkillMove.skillOrder['minimax-h3'][0] === 'alpha')
  check('skill order leaves old group clean', !(afterSkillMove.skillOrder.crew || []).includes('alpha'))
  await assignSkill(root, 'alpha', 'crew')
  await assert.rejects(() => moveSkill(root, { name: 'alpha', groupId: 'ghost', index: 0 }), /目录/)
  await assert.rejects(() => moveSkill(root, { name: 'nope', groupId: 'crew', index: 0 }), /不存在/)

  // --- preview persistence
  console.log('preview:')
  const catalogText = await fs.readFile(path.join(root, CATALOG_FILE), 'utf8')
  const catalogDoc = JSON.parse(catalogText)
  catalogDoc.preview = { alpha: '  功能预览正文  ' }
  await fs.writeFile(path.join(root, CATALOG_FILE), JSON.stringify(catalogDoc, null, 2), 'utf8')
  const previewState = await buildState(root)
  check('preview survives buildState', previewState.skills.find((s) => s.name === 'alpha').preview === '功能预览正文')

  // --- export
  console.log('export:')
  const exportResult = await exportAll(root, out)
  check('zip written', (await fs.stat(exportResult.file)).size === exportResult.bytes)
  const entries = readZip(await fs.readFile(exportResult.file))
  const names = entries.map((entry) => entry.name)
  check('contains skill file', names.includes('alpha/SKILL.md'))
  check('contains catalog', names.includes('.selector.json'))
  check('no trash in export', names.every((name) => !name.startsWith(TRASH_DIR)))

  // --- delete + trash
  console.log('delete:')
  const removed = await deleteSkill(root, 'broken')
  check('deleted into trash', removed.trashed.includes('broken'))
  check('gone from disk', !(await fs.readdir(root)).includes('broken'))
  check('assignment dropped', !('broken' in (await readCatalog(root)).assign))
  const cleaned = await cleanupTrash(root, 0)
  check('trash cleanup removed', cleaned.removed >= 2)

  // --- state after everything
  const finalState = await buildState(root)
  check('final counts', finalState.counts.valid === 5 && finalState.counts.folders === 5)

  // --- parseFrontmatter edge cases
  check('fm quoted', parseFrontmatter('---\nname: "q"\n---\n').name === 'q')
  check('fm missing', Object.keys(parseFrontmatter('# no frontmatter')).length === 0)

  // --- skillsRoot honours DSH_HOME
  check('skillsRoot uses DSH_HOME', skillsRoot({ DSH_HOME: 'C:/tmp/home' }).endsWith(path.join('home', 'skills')))
  check('skillsRoot falls back to homedir', skillsRoot({}).startsWith(os.homedir()))

  console.log(`\nALL PASSED (${passed} assertions)`)
} finally {
  await fs.rm(root, { recursive: true, force: true })
  await fs.rm(outside, { recursive: true, force: true })
  await fs.rm(out, { recursive: true, force: true })
}
