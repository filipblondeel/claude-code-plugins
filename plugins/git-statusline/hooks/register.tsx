import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Line } from '../types'

const line = atom({ plugin: 'git-statusline', key: 'line' } as const, null as Line)

let running = false

async function git($: EngineInterface, cwd: string, args: string[]) {
  try {
    const r = await $.process.run(['git', '--no-optional-locks', ...args], {
      cwd,
      timeoutMs: 5000,
    })
    return { ok: r.exitCode === 0, out: r.stdout.trim() }
  } catch {
    return { ok: false, out: '' }
  }
}

const baseName = (p: string) => p.replace(/\/+$/, '').split('/').pop() ?? p

async function aheadBehind($: EngineInterface, cwd: string, ref: string) {
  const r = await git($, cwd, ['rev-list', '--left-right', '--count', `${ref}...HEAD`])
  if (!r.ok) return null
  const [behind = 0, ahead = 0] = r.out.split(/\s+/).map(Number)
  return { ahead, behind }
}

async function describeRepo($: EngineInterface, cwd: string): Promise<string> {
  const top = await git($, cwd, ['rev-parse', '--show-toplevel'])
  if (!top.ok) return `📁 ${baseName(cwd)} (not a git repo)`

  const sym = await git($, cwd, ['symbolic-ref', '--short', '-q', 'HEAD'])
  const branch = sym.ok ? sym.out : (await git($, cwd, ['rev-parse', '--short', 'HEAD'])).out

  let out = `📦 ${baseName(top.out)}  🌿 ${branch}`

  const up = await aheadBehind($, cwd, '@{upstream}')
  if (up) {
    if (up.ahead > 0) out += ` ↑${up.ahead}`
    if (up.behind > 0) out += ` ↓${up.behind}`
  } else {
    const head = await git($, cwd, ['symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD'])
    let base: string | null = head.ok ? head.out : null
    if (!base && (await git($, cwd, ['rev-parse', '-q', '--verify', 'origin/main'])).ok) {
      base = 'origin/main'
    }
    const vs = base ? await aheadBehind($, cwd, base) : null
    out += vs ? ` (not pushed) vs ${base}: ↑${vs.ahead} ↓${vs.behind}` : ' (not pushed)'
  }

  const status = await git($, cwd, ['status', '--porcelain'])
  const rows = status.out ? status.out.split('\n') : []
  const staged = rows.filter(r => /^[MADRC]/.test(r)).length
  const modified = rows.filter(r => /^.[MD]/.test(r)).length
  const untracked = rows.filter(r => r.startsWith('??')).length

  const changes: string[] = []
  if (staged) changes.push(`${staged} staged`)
  if (modified) changes.push(`${modified} modified`)
  if (untracked) changes.push(`${untracked} untracked`)

  return `${out} | ${changes.length ? changes.join(' ') : 'clean'}`
}

async function refresh($: EngineInterface) {
  if (running) return
  running = true
  try {
    const cwd = await $.session.cwd()
    const text = await describeRepo($, cwd)
    if (text !== (await read($, line))) await update($, line, () => text)
  } finally {
    running = false
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    void refresh($)
    $.clock.every(15000, () => void refresh($))
    return started
  })

  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    void refresh($)
    return result
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    void refresh($)
    return result
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const text = await read($, line)
    return text === null ? next(e) : next({ ...e, props: { ...e.props, text } })
  })
}
