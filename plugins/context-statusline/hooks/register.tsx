import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'
import type { Context } from '../types'
import { insertStatusLine } from './statusline'

/** This plugin's row in the shared status line. See statusline.ts. */
const SORT_KEY = 20

const context = atom(
  { plugin: 'context-statusline', key: 'context' } as const,
  null as Context,
)

/** Rounds a token count to the nearest thousand, e.g. 84000 -> "84k". */
const fmtK = (n: number) => `${Math.round(n / 1000)}k`

// SGR styles rendered by StatusLine.text.
const DIM = '\x1b[2m'
const YELLOW = '\x1b[33m'
const RED = '\x1b[31m'
const RESET = '\x1b[0m'

/** Hardcoded thresholds for v1: dim < 60%, yellow >= 60%, red >= 85%. */
function colorFor(percent: number): string {
  if (percent >= 85) return RED
  if (percent >= 60) return YELLOW
  return DIM
}

/** The status line, e.g. `🧠 84k/200k 42%`, coloured by fill. */
function renderLine(value: NonNullable<Context>): string {
  const percent = Math.round((value.tokens / value.window) * 100)
  const text = `🧠 ${fmtK(value.tokens)}/${fmtK(value.window)} ${percent}%`
  return `${colorFor(percent)}${text}${RESET}`
}

/**
 * Reads the main session's current context fill. `context.tokens` is absent
 * before the first response and right after `/clear`; in that case we store
 * null so the line hides (no estimates). Never show subagent usage.
 */
async function refresh($: EngineInterface) {
  const c = (await $.session.usage())?.context
  const next: Context =
    c && typeof c.tokens === 'number' && typeof c.window === 'number' && c.window > 0
      ? { tokens: c.tokens, window: c.window }
      : null
  if (JSON.stringify(next) !== JSON.stringify(await read($, context))) {
    await update($, context, () => next)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    void refresh($)
    return started
  })

  // Fires after each main-session step, including mid-turn. turn.step streams,
  // so the hook is an async generator that delegates the chunks. Skip subagent
  // steps (those carry an agentId).
  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    if (!e.agentId) void refresh($)
    return result
  })

  // Fires after each main-thread turn.
  on('session.measure', async ($, e, next) => {
    const result = await next(e)
    void refresh($)
    return result
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const value = await read($, context)
    if (value === null) return next(e)
    const text = insertStatusLine(e.props.text, SORT_KEY, renderLine(value))
    return next({ ...e, props: { ...e.props, text } })
  })
}
