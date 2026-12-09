# Claude Code plugins

FiftyThree IT's Claude Code plugins, installable from this private marketplace.

## Plugins

### git-statusline

Shows git info for the session's working directory in Claude Code's status line:

```
📦 my-repo  🌿 feature/x ↑2 | 1 staged 3 modified 2 untracked
```

- Repo name and branch (or short commit hash when detached).
- ↑/↓ commits ahead of/behind the upstream; for unpushed branches, compared against `origin/main` (or `origin/HEAD`).
- Staged, modified and untracked file counts, or `clean`.

It refreshes at the start of a session, after each tool call, at the end of each turn, and every 15 seconds.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install git-statusline --marketplace fiftythree-it/claude-code-plugins
```

Answer `y` to add the marketplace, then pick a scope (user scope = every session).

From a shell:

```
claude plugin install git-statusline --marketplace fiftythree-it/claude-code-plugins
```

In the desktop app: click **+** next to the prompt box → **Plugins** → **Add marketplace** with `fiftythree-it/claude-code-plugins`, then **Add plugin**.

This repository is private: installing needs read access on GitHub and a git credential for github.com already on your machine (an SSH key, or `gh auth login` followed by `gh auth setup-git`).
