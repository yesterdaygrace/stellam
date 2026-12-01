# Stellam

A personal desktop app that shows your GitHub starred repos on one page. Each repo gets one auto-detected category: `mcp`, `skill`, `design`, `app` or `other`.

## Features

- Starred repos with owner avatar, name, description, star count, starred date and last-pushed date
- One category per repo, detected from its topics, description and README
- Category filter chips with counts
- Change any repo's category from the dropdown on its card; sync never overwrites your choice
- Create your own categories: each one gets a filter tab and appears in every card's dropdown
- Sort by starred date, newest or oldest first
- Local cache: the saved list still shows when you are offline or rate-limited
- Responsive card grid: 1, 2 or 3 columns depending on window width
- Pagination: 9 repos per page; changing the filter or sort goes back to page 1
- Fast incremental refresh, with an automatic weekly full resync
- Click a card to open the repo in your browser

## Tech stack

| Layer | Technology | Used for |
|---|---|---|
| Desktop shell | [Tauri 2](https://tauri.app) (Rust, edition 2024) | Native window, plugins, permission sandbox |
| Frontend framework | [SvelteKit 2](https://svelte.dev/docs/kit) + [Svelte 5](https://svelte.dev) (runes) | UI, built as a static SPA with `adapter-static` |
| Language | TypeScript 6 | All frontend code |
| Build tool | [Vite 8](https://vite.dev) | Dev server (port 1420) and bundling |
| Styling | [Tailwind CSS 4](https://tailwindcss.com) + `tw-animate-css` | Utility styles |
| UI components | [shadcn-svelte](https://shadcn-svelte.com) on [bits-ui](https://bits-ui.com) | Alert, badge, button, card, input, select, separator, toggle |
| Icons / font | `@lucide/svelte`, Geist (`@fontsource-variable/geist`) | Icons and typeface |
| HTTP | `@tauri-apps/plugin-http` | GitHub API calls from the Rust side (no CORS limits) |
| Storage | `@tauri-apps/plugin-store` | Token and repo cache in a local JSON file |
| Links | `@tauri-apps/plugin-opener` | Open repos in the system browser |
| Tests | [Vitest 5](https://vitest.dev) | Classifier unit tests |
| Package manager | pnpm | Dependencies and scripts |

## Folder structure

```
stellam/
├── src/                          # Frontend (SvelteKit)
│   ├── app.html                  # HTML shell
│   ├── app.css                   # Tailwind entry and theme tokens
│   ├── routes/
│   │   ├── +layout.svelte        # Root layout, loads global CSS
│   │   ├── +layout.ts            # Disables SSR (Tauri needs a pure SPA)
│   │   └── +page.svelte          # The single page: list, filters, sort, token form
│   └── lib/
│       ├── types.ts              # Repo and Category types, CATEGORIES list
│       ├── github.ts             # GitHub API: starred list (paged) and README fetch
│       ├── classify.ts           # Category rules (keyword lists)
│       ├── classify.test.ts      # Vitest tests for the classifier
│       ├── sync.ts               # Merges fresh stars into the cached list
│       ├── storage.ts            # Token and cache via plugin-store
│       ├── utils.ts              # cn() class helper and shadcn types
│       └── components/ui/        # shadcn-svelte components (generated)
├── src-tauri/                    # Desktop shell (Rust)
│   ├── src/
│   │   ├── main.rs               # Binary entry point
│   │   └── lib.rs                # Registers the opener, http and store plugins
│   ├── capabilities/
│   │   └── default.json          # Permissions: HTTP allowed only to api.github.com
│   ├── icons/                    # App icons
│   ├── tauri.conf.json           # App id, window size, dev/build commands
│   ├── Cargo.toml                # Rust dependencies
│   └── build.rs                  # Tauri build script
├── static/                       # Static assets served as-is
├── components.json               # shadcn-svelte config
├── svelte.config.js              # SvelteKit config (adapter-static)
├── vite.config.js                # Vite config (fixed port 1420)
├── tsconfig.json
└── package.json
```

## Setup

You need Node, pnpm, Rust and the Tauri system prerequisites for your OS.

```bash
# Fedora system packages (other distros: https://tauri.app/start/prerequisites/)
sudo dnf install webkit2gtk4.1-devel librsvg2-devel gcc openssl-devel

# Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

pnpm install
pnpm tauri dev
```

### GitHub token

The app needs a personal access token to read your stars.

1. Open https://github.com/settings/personal-access-tokens/new
2. **Repository access:** Public repositories. Leave repository permissions empty.
3. **Account permissions:** set **Starring** to **Read-only**.
4. Click **Generate token** and copy the value (it starts with `github_pat_`).
5. Paste it into the **Connect GitHub** box in the app and click **Save**.

Paste the token itself, not a GitHub URL; the app refuses values that look like links. The token is saved as plain text in `~/.local/share/dev.local.starredrepos/stellam.json` (Linux) on this machine only. Never put it in the project folder.

## Commands

| Command | What it does |
|---|---|
| `pnpm tauri dev` | Run the desktop app with hot reload |
| `pnpm tauri build` | Build a release bundle |
| `pnpm test` | Run the classifier tests (Vitest) |
| `pnpm check` | Type-check the frontend (svelte-check) |

## How it works

- **Refresh (incremental):** GitHub returns stars newest first, 100 per page. Refresh stops after the first page that holds an already-saved repo, so a normal refresh is one request. New stars go to the top; older saved repos keep their saved data.
- **Full resync:** re-lists every star and replaces the saved list, so unstarred repos disappear and star counts update. It runs automatically when the last full resync is over 7 days old, or on demand with the **Full resync** button.
- **READMEs:** fetched only for new repos that can't be classified from topics and description, and only the first 2000 characters are read.
- **Categories:** the first match wins in the order `mcp`, `skill`, `design`, `app`; anything else is `other`. Edit the keyword lists in `src/lib/classify.ts` to tune detection.
- **Network:** requests go only to `https://api.github.com/*`, enforced in `src-tauri/capabilities/default.json`.
- **Storage:** the token, cached repos and your own category names live in `stellam.json` through `tauri-plugin-store`. A hand-picked category is saved on the repo and kept by every sync.
- **Deleting a category** you created moves its repos back to `other`; the next sync may auto-detect a better one.
- **Errors:** a rejected token (HTTP 401) brings the token form back; rate limits and network failures show a banner and keep the cached list.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| `Port 1420 is already in use` | Another dev server is still running. Stop it (`pkill -f "vite dev"`) and run `pnpm tauri dev` again. |
| "the GitHub token was rejected" | The token is wrong, expired or lacks **Starring: Read-only**. Create a new one (see above) and paste it in. |
| `Cannot read properties of undefined (reading 'invoke')` | You opened `http://127.0.0.1:1420` in a normal browser. The app only works inside the Tauri window. |
| "GitHub rate limit reached" | Wait until the limit resets; the cached list keeps showing meanwhile. |

## Limits

- A repo has exactly one category.
- Built-in categories (`mcp`, `skill`, `design`, `app`, `other`) can't be deleted or renamed.
- The token is stored in plain text, not in the OS keychain.
- Single user, local only, no deployment.

## License

MIT
