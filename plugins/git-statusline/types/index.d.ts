export type Line = string | null

declare module 'claude-code' {
  interface PluginState {
    'git-statusline': { line: Line }
  }
}
