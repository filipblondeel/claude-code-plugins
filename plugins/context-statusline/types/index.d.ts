export type Context = { tokens: number; window: number } | null

declare module 'claude-code' {
  interface PluginState {
    'context-statusline': { context: Context }
  }
}
