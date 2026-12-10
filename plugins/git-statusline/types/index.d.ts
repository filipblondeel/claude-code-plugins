export type RepoLink = { label: string; href: string }

export type PullRequest = { number: number; url: string; title: string }

export type Info = {
  text: string
  remote: RepoLink | null
  prs: PullRequest[]
} | null

declare module 'claude-code' {
  interface PluginState {
    'git-statusline': { info: Info }
  }
}
