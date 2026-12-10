import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'
import type { Info, PullRequest, RepoLink } from '../types'

const info = atom({ plugin: 'git-statusline', key: 'info' } as const, null as Info)

const PR_TTL_MS = 60000

let running = false
let prCache: { key: string; at: number; prs: PullRequest[] } | null = null

async function run($: EngineInterface, cwd: string, argv: string[], timeoutMs = 5000) {
  try {
    const r = await $.process.run(argv, { cwd, timeoutMs })
    return { ok: r.exitCode === 0, out: r.stdout.trim() }
  } catch {
    return { ok: false, out: '' }
  }
}

const git = ($: EngineInterface, cwd: string, args: string[]) =>
  run($, cwd, ['git', '--no-optional-locks', ...args])

const baseName = (p: string) => p.replace(/\/+$/, '').split('/').pop() ?? p

async function aheadBehind($: EngineInterface, cwd: string, ref: string) {
  const r = await git($, cwd, ['rev-list', '--left-right', '--count', `${ref}...HEAD`])
  if (!r.ok) return null
  const [behind = 0, ahead = 0] = r.out.split(/\s+/).map(Number)
  return { ahead, behind }
}

/** Turns a git remote URL (https, ssh://, or scp-style git@host:path) into a web URL. */
function webUrl(remote: string): RepoLink | null {
  let host: string
  let path: string
  const scp = /^(?:[^@/]+@)?([^:/]+):(?!\/)(.+)$/.exec(remote)
  if (/^[a-z+]+:\/\//i.test(remote)) {
    try {
      const u = new URL(remote)
      if (u.protocol === 'file:') return null
      host = u.hostname
      path = u.pathname
    } catch {
      return null
    }
  } else if (scp) {
    host = scp[1] ?? ""
    path = scp[2] ?? ""
  } else {
    return null
  }
  path = path.replace(/^\/+/, '').replace(/\/+$/, '').replace(/\.git$/, '')
  if (!host || !path) return null
  return { label: path, href: `https://${host}/${path}` }
}

async function remoteLink($: EngineInterface, cwd: string, branch: string | null) {
  let name = branch ? (await git($, cwd, ['config', `branch.${branch}.remote`])).out : ''
  if (!name || name === '.') {
    const remotes = (await git($, cwd, ['remote'])).out.split('\n').filter(Boolean)
    name = remotes.includes('origin') ? 'origin' : (remotes[0] ?? '')
  }
  if (!name) return null
  const url = await git($, cwd, ['remote', 'get-url', name])
  return url.ok ? webUrl(url.out) : null
}

async function openPrs($: EngineInterface, cwd: string, remote: RepoLink, branch: string) {
  if (!remote.href.startsWith('https://github.com/')) return []
  const key = `${remote.href}#${branch}`
  if (prCache && prCache.key === key && Date.now() - prCache.at < PR_TTL_MS) return prCache.prs
  const r = await run(
    $,
    cwd,
    ['gh', 'pr', 'list', '--repo', remote.href, '--head', branch, '--state', 'open',
      '--json', 'number,url,title'],
    10000,
  )
  let prs: PullRequest[] = []
  if (r.ok) {
    try {
      prs = JSON.parse(r.out) as PullRequest[]
    } catch {
      prs = []
    }
  }
  prCache = { key, at: Date.now(), prs }
  return prs
}

async function describeRepo($: EngineInterface, cwd: string): Promise<Info> {
  const top = await git($, cwd, ['rev-parse', '--show-toplevel'])
  if (!top.ok) return { text: `📁 ${baseName(cwd)} (not a git repo)`, remote: null, prs: [] }

  const sym = await git($, cwd, ['symbolic-ref', '--short', '-q', 'HEAD'])
  const branch = sym.ok ? sym.out : null
  const shown = branch ?? (await git($, cwd, ['rev-parse', '--short', 'HEAD'])).out
  let out = `📦 ${baseName(top.out)}  🌿 ${shown}`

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

  const remote = await remoteLink($, cwd, branch)
  const prs = remote && branch ? await openPrs($, cwd, remote, branch) : []

  return { text: `${out} | ${changes.length ? changes.join(' ') : 'clean'}`, remote, prs }
}

async function refresh($: EngineInterface) {
  if (running) return
  running = true
  try {
    const cwd = await $.session.cwd()
    const next = await describeRepo($, cwd)
    if (JSON.stringify(next) !== JSON.stringify(await read($, info))) {
      await update($, info, () => next)
    }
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
    const value = await read($, info)
    if (value === null) return next(e)
    if (!value.remote && value.prs.length === 0) {
      return next({ ...e, props: { ...e.props, text: value.text } })
    }
    const { Box, Text, Link } = $.ui.resolve(e)
    const parts: RenderChildren[] = [value.text]
    if (value.remote) {
      parts.push('  🔗 ', <Link href={value.remote.href}>{value.remote.label}</Link>)
    }
    if (value.prs.length > 0) parts.push('  🔀 PR')
    for (const pr of value.prs) parts.push(' ', <Link href={pr.url}>{`#${pr.number}`}</Link>)
    return (
      <Box>
        <Text dimColor>{parts}</Text>
      </Box>
    )
  })
}
