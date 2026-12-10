// Helpers for composing a multi-line Claude Code status line out of several
// plugins' rows. Pure string manipulation — no `claude-code` import — so it can
// be unit-tested with `node --test`.
//
// Each plugin owns one line in `StatusLine.text`. A line carries an invisible
// "sort key" so the rows always stack in a fixed order no matter which plugin's
// `ui.render` hook runs first. The key is an OSC escape that `StatusLine.text`
// does not render (it draws only SGR styles and OSC 8 links), so it never shows.
//
// Convention: git-statusline = 10, context-statusline = 20. Leave gaps.

const KEY_RE = /\x1b\]5353;statusline-key=(\d+)\x07/

/** The invisible marker that tags a status line with its sort key. */
export function keyMarker(key: number): string {
  return `\x1b]5353;statusline-key=${key}\x07`
}

/** The sort key of an existing line; lines without a marker count as 0. */
function keyOf(line: string): number {
  const m = KEY_RE.exec(line)
  return m ? Number(m[1]) : 0
}

/**
 * Inserts `content` as a keyed line into the existing status-line `text`,
 * keeping lines ordered by sort key. The new line goes before the first line
 * with a higher key (so lines with an equal key stay above it). The result is
 * independent of the order in which plugins insert their lines.
 */
export function insertStatusLine(
  text: string | null | undefined,
  key: number,
  content: string,
): string {
  const marked = keyMarker(key) + content
  if (!text) return marked
  const lines = text.split('\n')
  let i = lines.findIndex(line => keyOf(line) > key)
  if (i === -1) i = lines.length
  lines.splice(i, 0, marked)
  return lines.join('\n')
}

/** An OSC 8 hyperlink that `StatusLine.text` renders as a clickable link. */
export function osc8(href: string, label: string): string {
  return `\x1b]8;;${href}\x07${label}\x1b]8;;\x07`
}
