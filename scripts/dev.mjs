// Chạy đồng thời backend (NestJS, cổng 3000) và frontend (Vite, cổng 5173) khi phát triển.
// Dùng: npm run dev   (Ctrl+C để dừng cả hai)
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const isWin = process.platform === 'win32'

const tasks = [
  { name: 'api', color: 35, dir: 'backend', script: 'start:dev' },
  { name: 'web', color: 36, dir: 'frontend', script: 'dev' },
]

for (const t of tasks) {
  if (!existsSync(join(root, t.dir, 'node_modules'))) {
    console.error(`Thiếu ${t.dir}/node_modules – hãy chạy "npm run install:all" trước.`)
    process.exit(1)
  }
}

let stopping = false
const children = []

function stopAll(code) {
  if (stopping) return
  stopping = true
  for (const child of children) {
    if (child.exitCode !== null || !child.pid) continue
    try {
      if (isWin) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
      else process.kill(-child.pid, 'SIGTERM')
    } catch {
      // tiến trình đã tự thoát
    }
  }
  process.exit(code)
}

function prefixLines(stream, out, tag) {
  let buffer = ''
  stream.setEncoding('utf8')
  stream.on('data', (chunk) => {
    buffer += chunk
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    for (const line of lines) out.write(`${tag} ${line}\n`)
  })
}

for (const t of tasks) {
  const tag = `\x1b[${t.color}m[${t.name}]\x1b[0m`
  const child = spawn('npm', ['run', t.script], {
    cwd: join(root, t.dir),
    shell: isWin, // npm trên Windows là npm.cmd, cần shell
    detached: !isWin, // Linux/macOS: tách nhóm tiến trình để dừng gọn cả cây
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '1' },
  })
  prefixLines(child.stdout, process.stdout, tag)
  prefixLines(child.stderr, process.stderr, tag)
  child.on('exit', (code) => {
    if (stopping) return
    console.log(`${tag} đã dừng (mã ${code ?? 0}) – dừng luôn tiến trình còn lại`)
    stopAll(code ?? 1)
  })
  children.push(child)
}

process.on('SIGINT', () => stopAll(0))
process.on('SIGTERM', () => stopAll(0))
