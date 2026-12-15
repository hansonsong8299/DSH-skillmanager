/**
 * Native Windows pickers + Explorer reveal for the Skill 管理器.
 *
 * A browser file input cannot hand the host an absolute path (and `webkitdirectory`
 * cannot either), so the picker is opened by the host process through PowerShell
 * and the chosen absolute path is returned over the authenticated route. Every
 * script writes its answer to a UTF-8 file rather than stdout, because the console
 * code page mangles Chinese paths on this machine.
 */
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'

const DIALOG_TIMEOUT_MS = 10 * 60 * 1000

function powershellScript(kind, outFile, title, initialDir) {
  const escapedOut = outFile.replace(/'/g, "''")
  const escapedTitle = String(title || '').replace(/'/g, "''")
  const escapedDir = String(initialDir || '').replace(/'/g, "''")
  const body = kind === 'folder'
    ? `
$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = '${escapedTitle}'
$dlg.ShowNewFolderButton = $true
if ('${escapedDir}' -ne '' -and (Test-Path -LiteralPath '${escapedDir}')) { $dlg.SelectedPath = '${escapedDir}' }
$result = $dlg.ShowDialog()
if ($result -eq [System.Windows.Forms.DialogResult]::OK -and $dlg.SelectedPath) {
  [IO.File]::WriteAllText('${escapedOut}', $dlg.SelectedPath, (New-Object System.Text.UTF8Encoding $false))
} else {
  [IO.File]::WriteAllText('${escapedOut}', '', (New-Object System.Text.UTF8Encoding $false))
}`
    : `
$dlg = New-Object System.Windows.Forms.OpenFileDialog
$dlg.Title = '${escapedTitle}'
$dlg.Filter = '技能压缩包 (*.zip)|*.zip'
$dlg.CheckFileExists = $true
if ('${escapedDir}' -ne '' -and (Test-Path -LiteralPath '${escapedDir}')) { $dlg.InitialDirectory = '${escapedDir}' }
$result = $dlg.ShowDialog()
if ($result -eq [System.Windows.Forms.DialogResult]::OK -and $dlg.FileName) {
  [IO.File]::WriteAllText('${escapedOut}', $dlg.FileName, (New-Object System.Text.UTF8Encoding $false))
} else {
  [IO.File]::WriteAllText('${escapedOut}', '', (New-Object System.Text.UTF8Encoding $false))
}`
  return [
    'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
    body,
    'exit 0',
  ].join('\r\n')
}

/**
 * @param {'folder'|'zip'} kind
 * @returns {Promise<{path: string, cancelled: boolean}>}
 */
export async function pickPath(kind, options = {}) {
  if (process.platform !== 'win32') throw new Error('该功能依赖 Windows 资源管理器对话框，当前系统不受支持')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'skillsel-pick-'))
  const script = path.join(dir, 'pick.ps1')
  const outFile = path.join(dir, 'result.txt')
  try {
    // BOM so Windows PowerShell 5.1 reads the Chinese title correctly.
    await fs.writeFile(script, '\uFEFF' + powershellScript(kind, outFile, options.title, options.initialDir), 'utf8')
    await new Promise((resolve, reject) => {
      const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', script], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      let stderr = ''
      child.stdout.on('data', () => {})
      child.stderr.on('data', (chunk) => { stderr += String(chunk) })
      const timer = setTimeout(() => {
        child.kill()
        reject(new Error('对话框等待超时（10 分钟），已取消'))
      }, DIALOG_TIMEOUT_MS)
      child.on('error', (err) => {
        clearTimeout(timer)
        reject(new Error(`无法启动 PowerShell：${err.message}`))
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve(undefined)
        else reject(new Error(`对话框异常退出（code ${code}）：${stderr.trim().slice(0, 200)}`))
      })
    })
    const chosen = (await fs.readFile(outFile, 'utf8').catch(() => '')).trim()
    if (chosen === '') return { path: '', cancelled: true }
    return { path: chosen, cancelled: false }
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

/** Open Explorer with the skill folder selected. */
export async function revealPath(target) {
  if (process.platform !== 'win32') throw new Error('该功能仅支持 Windows')
  const stat = await fs.stat(target).catch(() => null)
  if (stat === null) throw new Error(`路径不存在：${target}`)
  const args = stat.isDirectory() ? [target] : ['/select,', target]
  const child = spawn('explorer.exe', args, { detached: true, stdio: 'ignore', windowsHide: false })
  child.unref()
  return { ok: true }
}
