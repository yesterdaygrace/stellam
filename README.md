# Stellam

A personal desktop app that shows your GitHub starred repos on one page, each with an auto-detected category (`mcp`, `skill`, `design`, `app`, `other`).

Built with Tauri 2, SvelteKit (SPA), Svelte 5, Tailwind and shadcn-svelte (bits-ui).

## Features

- Starred repos with owner, name, description, stars, starred date and last-pushed date
- One category per repo, detected from topics, description and README
- Category filter chips with counts
- Sort by starred date, newest or oldest first
- Local cache: the saved list still shows when you are offline or rate-limited
- Click a card to open the repo in your browser

## Setup

You need Node, pnpm, Rust and the Tauri Linux prerequisites.

```bash
# Fedora system packages (full list: https://tauri.app/start/prerequisites/)
sudo dnf install webkit2gtk4.1-devel librsvg2-devel gcc openssl-devel

# Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

pnpm install
pnpm tauri dev
```

On first launch, paste a GitHub personal access token. Use a fine-grained, read-only token; starred public repos need no extra permissions. The token is stored as plain text in the app data folder on this machine only.

## Commands

| Command | What it does |
|---|---|
| `pnpm tauri dev` | Run the desktop app |
| `pnpm tauri build` | Build a release bundle |
| `pnpm test` | Run the classifier tests (Vitest) |
| `pnpm check` | Type-check the frontend |

## How it works

- **Sync:** Refresh lists all stars (100 per page, with the `starred_at` date) and replaces the saved list, so unstarred repos disappear. A README is fetched only for new repos that can't be classified from topics and description, and only the first 2000 characters are read.
- **Categories:** the first match wins in the order `mcp`, `skill`, `design`, `app`. Anything with no match is `other`. The keyword lists are in `src/lib/classify.ts`; edit them to tune detection.
- **Network:** requests go only to `https://api.github.com/*`, enforced in `src-tauri/capabilities/default.json`.
- **Storage:** token and cached repos are saved in `stellam.json` through `tauri-plugin-store`.

## Layout

```
src/routes/+page.svelte   the single page
src/lib/classify.ts       category rules (+ classify.test.ts)
src/lib/github.ts         GitHub API calls
src/lib/sync.ts           merge stars into the saved list
src/lib/storage.ts        token and cache
src-tauri/                Tauri shell: plugin registration and permissions
```

## Limits

- No manual category editing: wrong categories can't be corrected by hand.
- The token is stored in plain text, not in the OS keychain.
- Single user, local only, no deployment.
