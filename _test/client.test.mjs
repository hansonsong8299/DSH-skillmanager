/**
 * Render smoke test for the client half, without a browser.
 *
 * The plugin file is a `window.__ModuleLoader__` script, so the harness supplies a
 * fake loader, a minimal hook-capable React stand-in and a fake `fetch`. That is
 * enough to catch the failures that matter before a page reload: a render-time
 * exception, a wrong prop name, a dead click handler, a missing branch. It does
 * not test pixels — layout has to be checked in the real app.
 */
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const pluginFile = path.join(here, '..', 'client.js')

let passed = 0
const check = (label, cond) => { assert.ok(cond, label); passed += 1; console.log('  ok', label) }

// ------------------------------------------------------------- React stub ----
const hooks = { index: 0, cells: new Map() }
const fakeButtonRect = { getBoundingClientRect: () => ({ top: 420, left: 120, bottom: 448 }), focus() {}, contains: () => false }

const React = {
  Fragment: 'Fragment',
  createElement(type, props, ...children) {
    return { type, props: { ...(props || {}), children: children.length <= 1 ? children[0] : children } }
  },
  useState(initial) {
    const index = hooks.index
    hooks.index += 1
    if (!hooks.cells.has(index)) hooks.cells.set(index, typeof initial === 'function' ? initial() : initial)
    const setter = (value) => {
      hooks.cells.set(index, typeof value === 'function' ? value(hooks.cells.get(index)) : value)
    }
    return [hooks.cells.get(index), setter]
  },
  useEffect() { return undefined },
  useCallback(fn) { return fn },
  useRef(initial) {
    const index = 10_000 + hooks.index
    hooks.index += 1
    if (!hooks.cells.has(index)) {
      hooks.cells.set(index, initial === null || initial === undefined ? { current: null } : { current: initial })
    }
    const ref = hooks.cells.get(index)
    // The chip's bounding rect decides whether the panel may open; stand in for it.
    if (ref.current === null || ref.current === undefined) ref.current = { ...fakeButtonRect }
    return ref
  },
}

// ------------------------------------------------------------- globals -------
let loaded = null
globalThis.window = {
  innerWidth: 1280,
  innerHeight: 900,
  addEventListener() {},
  removeEventListener() {},
  __ModuleLoader__: { load: (definition) => { loaded = definition } },
}

const state = {
  root: 'C:\\Users\\user\\.dsh\\skills',
  hostReady: true,
  groups: [
    { id: 'minimax-h3', title: 'Minimax H3', desc: '视频创作', count: 1 },
    { id: 'crew', title: '剧组', desc: '编剧 / 导演', count: 1 },
  ],
  skills: [
    { name: 'h3-director', dir: 'C:\\Users\\user\\.dsh\\skills\\h3-director', files: 3, bytes: 4096, valid: true, title: '剧组导演岗手册', summary: '把中文分镜转成 H3 提示词', autoSummary: '剧组导演岗。', intro: '', groupId: 'crew', preview: '把中文分镜转成导演可直接使用的英文 H3 提示词，覆盖分镜转译、采样参数、排队出片和故障排查。' },
    { name: 'write-minimax-h3-prompts', dir: 'C:\\Users\\user\\.dsh\\skills\\write-minimax-h3-prompts', files: 2, bytes: 2048, valid: true, title: '写 H3 提示词', summary: 'quick mode / director mode', groupId: 'minimax-h3' },
    { name: 'broken-one', dir: 'C:\\Users\\user\\.dsh\\skills\\broken-one', files: 1, bytes: 12, valid: false, title: 'broken-one', summary: '缺少可解析的 SKILL.md', groupId: 'minimax-h3' },
  ],
  counts: { folders: 3, valid: 2, bytes: 6156 },
  trash: { count: 0, files: 0, bytes: 0, latest: [] },
}

const calls = []
globalThis.fetch = async (url) => {
  calls.push(url)
  return { ok: true, status: 200, async text() { return JSON.stringify(state) } }
}

// ------------------------------------------------------------- load ----------
await import(pathToFileURL(pluginFile).href)
check('module registered itself with the loader', loaded !== null && loaded.id === 'dsh-minimax-h3-skills')

const moduleExports = loaded.factory((name) => {
  if (name === 'react') return React
  if (name === 'react-dom') return { createPortal: null }
  throw new Error(`unexpected require(${name})`)
})
check('exports apply + inject', typeof moduleExports.apply === 'function' && Array.isArray(moduleExports.inject))

const registered = []
moduleExports.apply({
  effect: () => () => {},
  slots: {
    // Mirrors the real shape: `inject(name, factory)` runs the factory, and the
    // factory's own `register(...)` call supplies the component.
    inject: (slotName, factory) => {
      const entry = { slotName, meta: null, component: null }
      registered.push(entry)
      const returned = factory()
      if (entry.component === null) entry.component = returned
      return () => {}
    },
    register: (meta, component) => {
      const entry = registered[registered.length - 1]
      entry.meta = meta
      entry.component = component
      return component
    },
  },
})
check('registers into conversation.input.left', registered.length === 1 && registered[0].slotName === 'conversation.input.left')
check('slot registration keeps the old id', registered[0].meta.id === 'minimax-h3-skills')

const SkillSelector = registered[0].component
const inputActions = {
  captureInsertion() { return { start: 0, end: 0 } },
  insertText(text) { this.lastInsert = text; return true },
}
const props = { inputActions, useInput: () => '', locked: false }

// ------------------------------------------------------------- walk helpers --
let nestedSeq = 0
function walk(node, visit) {
  if (node === null || node === undefined || typeof node === 'boolean') return
  if (typeof node === 'string' || typeof node === 'number') { visit({ text: String(node) }); return }
  if (Array.isArray(node)) { node.forEach((child) => walk(child, visit)); return }
  if (typeof node !== 'object' || node.type === undefined) return

  // Function components must actually run — otherwise their markup is invisible
  // and assertions about their text silently fail.
  if (typeof node.type === 'function') {
    const saved = hooks.index
    hooks.index = 50_000 + nestedSeq++
    let rendered = null
    try { rendered = node.type(node.props) } finally { hooks.index = saved }
    visit({ type: node.type, props: node.props })
    walk(rendered, visit)
    return
  }
  visit({ type: node.type, props: node.props })
  walk(node.props ? node.props.children : undefined, visit)
}

function collect(node) {
  const texts = []
  const nodes = []
  walk(node, (item) => {
    if (item.text !== undefined) texts.push(item.text)
    else nodes.push(item)
  })
  return { texts, nodes, text: texts.join(' ') }
}

const byClass = (tree, className) => collect(tree).nodes.filter((node) => node.props && node.props.className === className)
const byTitlePrefix = (tree, prefix) => collect(tree).nodes.find((node) => typeof node.props?.title === 'string' && node.props.title.startsWith(prefix))
const byPlaceholder = (tree, placeholder) => collect(tree).nodes.find((node) => node.props && node.props.placeholder === placeholder)
const textOf = (node) => collect(node).text

let tree
const render = () => { hooks.index = 0; tree = SkillSelector(props); return tree }
const openPanel = async () => {
  const chip = byClass(render(), 'skp_chip')[0]
  if (chip.props['aria-expanded'] === 'true') return tree
  chip.props.onClick()
  await new Promise((resolve) => setTimeout(resolve, 5))
  return render()
}

// ------------------------------------------------------------- first render --
let view = collect(render())
check('chip renders the new label', view.text.includes('Skill 管理器'))
check('chip is a button', byClass(tree, 'skp_chip').length === 1)
check('nothing is fetched before the panel opens', calls.length === 0)

// ------------------------------------------------------------- open panel ----
view = collect(await openPanel())
check('opening fetches the catalogue', calls.length === 1 && calls[0] === '/skillsel/state')
check('panel is rendered', byClass(tree, 'skp_panel').length === 1)
check('both directories are listed', view.text.includes('Minimax H3') && view.text.includes('剧组'))
check('header shows counts', view.text.includes('2 个目录') && view.text.includes('2 个技能'))
check('root path is shown in the footer', view.text.includes('user'))

// ------------------------------------------------------------- level two ----
const dirRows = byClass(tree, 'skp_dir')
check('one row per directory', dirRows.length === 2)
check('no directory is selected before clicking', byClass(tree, 'skp_dirline').filter((line) => line.props['data-selected'] === 'true').length === 0)
check('empty right pane guides the click', view.text.includes('点击左侧目录'))
const crewRow = dirRows.find((node) => textOf(node).includes('剧组'))
crewRow.props.onClick()
view = collect(render())
check('clicking a directory selects it', byClass(tree, 'skp_dirline').filter((line) => line.props['data-selected'] === 'true').length === 1)
check('picking a directory shows only its skills on the right', view.text.includes('剧组导演岗手册') && !view.text.includes('写 H3 提示词'))
check('the left tree stays visible', byClass(tree, 'skp_dir').length === 2)
check('right pane shows breadcrumbs instead of a back button', byClass(tree, 'skp_crumb').length >= 1 && !view.text.includes('返回'))
check('skill row offers the path and delete actions', byTitlePrefix(tree, '在资源管理器中打开') !== undefined && byTitlePrefix(tree, '删除到 .trash') !== undefined)
check('skill row has a favorite star button', byClass(tree, 'skp_favbtn').length === 1)
await byClass(tree, 'skp_favbtn')[0].props.onClick({ stopPropagation() {} })
await new Promise((resolve) => setTimeout(resolve, 5))
check('favorite posts to the favorite route', calls.includes('/skillsel/favorite'))

// ------------------------------------------------------------- skin toggle ---
check('skin starts light', byClass(tree, 'skp_panel')[0].props['data-skin'] === 'light')
byTitlePrefix(tree, '切换到夜间模式').props.onClick()
view = collect(render())
check('skin toggles to dark', byClass(tree, 'skp_panel')[0].props['data-skin'] === 'dark' && byTitlePrefix(tree, '切换到白天模式') !== undefined)
byTitlePrefix(tree, '切换到白天模式').props.onClick()
render()
check('skin toggles back to light', byClass(tree, 'skp_panel')[0].props['data-skin'] === 'light')

// ------------------------------------------------------------- preview ------
check('skill row offers a preview button', byClass(tree, 'skp_previewbtn').length === 1)
byClass(tree, 'skp_previewbtn')[0].props.onClick({ stopPropagation() {}, currentTarget: fakeButtonRect })
view = collect(render())
check('preview dialog opens', view.text.includes('把中文分镜转成导演可直接使用的英文 H3 提示词'))
check('preview dialog is a labelled dialog', collect(render()).nodes.some((node) => node.props?.role === 'dialog' && typeof node.props['aria-label'] === 'string' && node.props['aria-label'].startsWith('功能预览：')))
byClass(tree, 'skp_previewbtn')[0].props.onClick({ stopPropagation() {}, currentTarget: fakeButtonRect })
render()

// ------------------------------------------------------------- edit mode ----
byTitlePrefix(tree, '编辑模式').props.onClick()
render()
check('edit mode toggles on', byTitlePrefix(tree, '退出编辑模式') !== undefined && byClass(tree, 'skp_grip').length >= 1)
byTitlePrefix(tree, '退出编辑模式').props.onClick()
render()
check('edit mode toggles off', byTitlePrefix(tree, '编辑模式') !== undefined)

// ------------------------------------------------------------- insert --------
byClass(tree, 'skp_row')[0].props.onClick()
check('picking a skill inserts its token', inputActions.lastInsert === '/h3-director ')
check('panel closes after inserting', byClass(render(), 'skp_panel').length === 0)

// ------------------------------------------------------------- search --------
await openPanel()
byPlaceholder(tree, '搜索技能名 / 关键词').props.onChange({ target: { value: '导演' } })
view = collect(render())
check('search matches the title', view.text.includes('剧组导演岗手册'))
check('search hides non-matches', !view.text.includes('写 H3 提示词'))

// ------------------------------------------------------------- install ------
await openPanel()
byTitlePrefix(tree, '安装技能').props.onClick()
view = collect(render())
check('wizard asks for a target directory', view.text.includes('安装到哪个目录'))
check('wizard offers folder and zip sources', view.text.includes('浏览文件夹') && view.text.includes('.zip'))
check('wizard can create a new directory', byPlaceholder(tree, '新建目录名（留空则不新建）') !== undefined)
check('wizard has the optional intro box', byPlaceholder(tree, '一句话说明这个技能干什么用，会显示在列表里') !== undefined)
check('install button starts disabled without a source', collect(tree).nodes.some((node) => node.props && node.props.className === 'skp_btn' && node.props.disabled === true))
byPlaceholder(tree, '新建目录名（留空则不新建）').props.onChange({ target: { value: '新目录' } })
render()
check('a directory name can be typed in the wizard', byPlaceholder(tree, '新建目录名（留空则不新建）').props.value === '新目录')

// ------------------------------------------------------------- delete card ---
const cancel = collect(render()).nodes.find((node) => node.props?.className === 'skp_btn' && textOf(node) === '取消')
cancel.props.onClick()
render()
// Leaving the wizard keeps the earlier search term, which turns the first level
// into a filtered skill list; clear it to see the directories again.
byTitlePrefix(tree, '清空').props.onClick()
render()
check('clearing the search restores the directory list', byClass(tree, 'skp_dir').length === 2)
byClass(tree, 'skp_dir').find((node) => textOf(node).includes('剧组')).props.onClick()
render()
byTitlePrefix(tree, '删除到 .trash').props.onClick()
view = collect(render())
check('delete card is shown', view.text.includes('删除技能'))
check('delete card warns about .trash', view.text.includes('.trash'))
check('delete card shows the absolute path', view.text.includes('h3-director'))
check('delete card offers opening the folder', view.text.includes('打开路径'))

// ------------------------------------------------------------- edit card ----
collect(render()).nodes.find((node) => node.props?.className === 'skp_btn' && textOf(node) === '取消').props.onClick()
render()
byTitlePrefix(tree, '编辑技能').props.onClick()
view = collect(render())
check('edit card is shown', view.text.includes('编辑技能') && view.text.includes('技能简介'))
check('edit card repeats the skill and its directory', view.text.includes('剧组导演岗手册') && view.text.includes('剧组'))
check('edit card explains the fallback summary', view.text.includes('剧组导演岗'))
check('edit card offers a directory picker', byClass(tree, 'skp_pillbtn').length === 2)
const introBox = byPlaceholder(tree, '一句话说明这个技能干什么用，会显示在列表里')
check('edit card has an intro textarea', introBox !== undefined && introBox.props.maxLength === 200)
introBox.props.onChange({ target: { value: '我写的简介' } })
render()
check('typing keeps the intro in state', byPlaceholder(tree, '一句话说明这个技能干什么用，会显示在列表里').props.value === '我写的简介')
collect(render()).nodes.find((node) => node.props?.className === 'skp_btn' && textOf(node) === '取消').props.onClick()
view = collect(render())
check('cancelling the edit returns to the directory', view.text.includes('剧组导演岗手册') && !view.text.includes('技能简介'))

// ------------------------------------------------------- directory admin ----
byTitlePrefix(tree, '新增 / 编辑目录').props.onClick()
view = collect(render())
check('directory admin page is shown', view.text.includes('新增 / 编辑目录'))
check('admin lists every directory', byClass(tree, 'skp_adminrow').length === 2)
const adminRows = byClass(tree, 'skp_adminrow')
// The title lives on an input's value, so it is not reachable as text.
const crewAdmin = adminRows.find((node) => collect(node).nodes.some((item) => item.props?.value === '剧组'))
check('admin row shows the directory title', crewAdmin !== undefined)
const adminDelete = collect(crewAdmin).nodes.find((node) => node.props?.danger === true)
check('a directory with skills can be deleted', adminDelete.props.disabled !== true)
check('delete action explains what happens', /删除目录/.test(adminDelete.props.title))
adminDelete.props.onClick()
await new Promise((resolve) => setTimeout(resolve, 5))
check('directory delete posts to the group route', calls.includes('/skillsel/group'))
byPlaceholder(tree, '新目录名，例如：后期').props.onChange({ target: { value: '后期' } })
render()
check('a new directory name can be typed', byPlaceholder(tree, '新目录名，例如：后期').props.value === '后期')

// ------------------------------------------------------------- tree model ---
// Hierarchical fixture: a single root with two child directories, one of which
// has a subdirectory. The client derives the whole tree from flat `groups`.
state.groups = [
  { id: 'potato', title: 'potato编程', desc: 'poteto 技能集合', count: 0, order: 1 },
  { id: 'potato/t1', title: '第一梯队', parent: 'potato', count: 2, order: 1 },
  { id: 'potato/t2', title: '第二梯队', parent: 'potato', count: 1, order: 2 },
  { id: 'potato/t1/sub', title: '子目录', parent: 'potato/t1', count: 0, order: 1 },
]
state.skills = [
  { name: 'h3-director', dir: 'C:\\Users\\user\\.dsh\\skills\\h3-director', files: 3, bytes: 4096, valid: true, title: '剧组导演岗手册', summary: '把中文分镜转成 H3 提示词', groupId: 'potato/t1' },
  { name: 'write-minimax-h3-prompts', dir: 'C:\\Users\\user\\.dsh\\skills\\write-minimax-h3-prompts', files: 2, bytes: 2048, valid: true, title: '写 H3 提示词', summary: 'quick mode / director mode', groupId: 'potato/t1/sub' },
  { name: 'broken-one', dir: 'C:\\Users\\user\\.dsh\\skills\\broken-one', files: 1, bytes: 12, valid: false, title: 'broken-one', summary: '缺少可解析的 SKILL.md', groupId: 'potato/t2' },
]
const reopenPanel = async () => {
  const closeBtn = byTitlePrefix(tree, '关闭')
  if (closeBtn !== undefined) closeBtn.props.onClick()
  render()
  return openPanel()
}
view = collect(await reopenPanel())
check('hierarchical tree starts without a selection', view.text.includes('potato编程') && byClass(tree, 'skp_dirline').filter((line) => line.props['data-selected'] === 'true').length === 0)
check('left tree lists only root directories', byClass(tree, 'skp_dir').length === 1 && !view.text.includes('第一梯队') && !view.text.includes('第二梯队'))
byClass(tree, 'skp_dir').find((node) => node.props['data-group'] === 'potato').props.onClick()
view = collect(render())
check('clicking the root selects it', byClass(tree, 'skp_dirline').filter((line) => line.props['data-selected'] === 'true').length === 1)
check('root counts include nested skills', view.text.includes('3 个技能'))
check('tree header counts roots only', view.text.includes('1 个目录 · 2 个技能'))
check('root pane lists both child directories', byClass(tree, 'skp_dircard').length === 2 && byClass(tree, 'skp_dircard').some((node) => textOf(node).includes('第一梯队')) && byClass(tree, 'skp_dircard').some((node) => textOf(node).includes('第二梯队')))
check('left tree still does not add child directory rows', byClass(tree, 'skp_dir').length === 1)
check('root directory has no expand toggle in left tree', byClass(tree, 'skp_dchevbtn').every((node) => typeof node.props?.onClick !== 'function'))
check('root row shows the number of child directories', textOf(byClass(tree, 'skp_dir').find((node) => node.props['data-group'] === 'potato')).includes('（2）'))
check('child directory count is recursive', textOf(byClass(tree, 'skp_dircard')[0]).includes('2'))

const t1Card = byClass(tree, 'skp_dircard').find((node) => textOf(node).includes('第一梯队'))
t1Card.props.onClick({ preventDefault() {} })
view = collect(render())
check('selecting a child shows its subdirectory cards and skills', view.text.includes('子目录') && view.text.includes('剧组导演岗手册') && !view.text.includes('写 H3 提示词'))
check('breadcrumbs show the full chain', byClass(tree, 'skp_crumb').length === 2)
const crumb = byClass(tree, 'skp_crumb').find((node) => textOf(node) === 'potato编程')
crumb.props.onClick()
view = collect(render())
check('clicking a breadcrumb selects the ancestor directory', view.text.includes('第一梯队') && view.text.includes('第二梯队') && !view.text.includes('剧组导演岗手册'))

const t2Card = byClass(tree, 'skp_dircard').find((node) => textOf(node).includes('第二梯队'))
t2Card.props.onClick({ preventDefault() {} })
view = collect(render())
check('sibling directory shows its own skills', view.text.includes('broken-one') && !view.text.includes('剧组导演岗手册'))
check('no nested child directory rows exist in the left tree', byClass(tree, 'skp_dir').length === 1)

console.log(`\nALL PASSED (${passed} assertions)`)
