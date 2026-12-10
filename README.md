# Claude Code plugins

FiftyThree IT's Claude Code plugins, installable from this private marketplace.

## Plugins

### git-statusline

Shows git info for the session's working directory in Claude Code's status line:

```
📦 my-repo  🌿 feature/x ↑2 | 1 staged 3 modified 2 untracked  🔗 my-org/my-repo  🔀 PR #42
```

- Repo name and branch (or short commit hash when detached).
- ↑/↓ commits ahead of/behind the upstream; for unpushed branches, compared against `origin/main` (or `origin/HEAD`).
- Staged, modified and untracked file counts, or `clean`.
- A clickable link to the remote repository (the branch's remote, else `origin`), for GitHub, GitLab, Bitbucket and other hosts.
- Clickable links to open pull requests for the checked-out branch, on GitHub. This needs the [GitHub CLI](https://cli.github.com) (`gh`), signed in. PRs are looked up at most once a minute.

It refreshes at the start of a session, after each tool call, at the end of each turn, and every 15 seconds.

It adds its own line to the status line rather than taking it over, so it composes with your own `statusLine` command and with other status-line plugins. Each plugin's line carries an invisible sort key so the rows always stack in the same order (git-statusline uses key 10); a user's own status output has no key and sits on top.

### context-statusline

Shows how full the main session's context window is, on its own line below the git line:

```
🧠 84k/200k 42%
```

- Measures the input tokens of the most recent main-session response (uncached + cache-read + cache-written) out of the model's raw context window — not cumulative session usage, and not subagents.
- Dim below 60% full, yellow from 60%, red from 85%.
- Updates after every main-session response, including mid-turn.
- Hidden until the first response, and again right after `/clear` (no estimates).

It composes with `git-statusline`: when both are installed the context line always sits below the git line, whichever plugin's hook runs first.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install <plugin-name> --marketplace fiftythree-it/claude-code-plugins
```

Answer `y` to add the marketplace, then pick a scope (user scope = every session).

From a shell:

```
claude plugin install <plugin-name> --marketplace fiftythree-it/claude-code-plugins
```

In the desktop app: click **+** next to the prompt box → **Plugins** → **Add marketplace** with `fiftythree-it/claude-code-plugins`, then **Add plugin**.

This repository is private: installing needs read access on GitHub and a git credential for `https://github.com` on your machine. Released plugins are fetched over https, so an SSH key alone is not enough. Set it up once with the [GitHub CLI](https://cli.github.com):

```
gh auth login
gh auth setup-git
```

## Updating

Run `/plugin marketplace update fiftythree-it` in a session, or turn on auto-update for the marketplace under **Marketplaces** in `/plugin`. Then run `/reload-plugins`, or start a new session.

## Releasing

Each plugin is released on its own. `main` holds work in progress at an `X.Y.Z-SNAPSHOT` version; the marketplace points every plugin at its latest release tag, `<plugin>--vX.Y.Z`, so users only get released versions.

To release, open **Actions** → **Release plugin** → **Run workflow** on GitHub, pick the plugin, and leave the version empty to release the current snapshot (or enter `X.Y.Z`). From a shell: `gh workflow run release-plugin.yml -f plugin=<plugin>`.

The workflow:

1. Sets the plugin's version to `X.Y.Z`, commits, tags `<plugin>--vX.Y.Z` and publishes a GitHub release listing the commits that touched the plugin since its last release.
2. Points the plugin's entry in `.claude-plugin/marketplace.json` at the new tag.
3. Bumps the plugin on `main` to the next minor snapshot, e.g. `0.3.0-SNAPSHOT`.

When you add a plugin, add its folder name to the `plugin` options in `.github/workflows/release-plugin.yml`.

## Tests

Pure helpers have unit tests under `test/`, run with Node's built-in runner (no dependencies):

```
node --test "test/**/*.test.ts"
```

## Uninstall

At the prompt of a Claude Code terminal session:

```
/plugin uninstall <plugin-name>@fiftythree-it
```

From a shell:

```
claude plugin uninstall <plugin-name>@fiftythree-it
```

If you installed it in project or local scope, add `--scope project` or `--scope local` to the shell command, and run it from that project's directory.

In the desktop app: click **+** next to the prompt box → **Plugins**, find the plugin and remove it.

To switch it off for a while without uninstalling, use `disable` instead of `uninstall` (and `enable` to turn it back on).

The status line goes back to the default in new sessions. Restart any session that's already open.

To also remove the marketplace (do this once every plugin from it is uninstalled):

```
/plugin marketplace remove fiftythree-it
```

