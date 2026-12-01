<script lang="ts">
  import { onMount } from "svelte";
  import { isTauri } from "@tauri-apps/api/core";
  import { openUrl } from "@tauri-apps/plugin-opener";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import Star from "@lucide/svelte/icons/star";
  import ArrowDownUp from "@lucide/svelte/icons/arrow-down-up";
  import Plus from "@lucide/svelte/icons/plus";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Trash from "@lucide/svelte/icons/trash-2";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Settings from "@lucide/svelte/icons/settings";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import * as Alert from "$lib/components/ui/alert";
  import * as Card from "$lib/components/ui/card";
  import * as Select from "$lib/components/ui/select";
  import * as ToggleGroup from "$lib/components/ui/toggle-group";
  import { GitHubError } from "$lib/github";
  import { getToken, loadCache, saveCache, setToken } from "$lib/storage";
  import { syncStars } from "$lib/sync";
  import { CATEGORIES, type Repo } from "$lib/types";

  let repos = $state<Repo[]>([]);
  let syncedAt = $state<string | null>(null);
  let fullSyncedAt = $state<string | null>(null);
  let token = $state<string | null>(null);
  let tokenInput = $state("");
  let customCategories = $state<string[]>([]);
  let newCategory = $state("");
  let filter = $state("all");
  let newestFirst = $state(true);
  let syncing = $state(false);
  let error = $state<string | null>(null);

  const allCategories = $derived([...CATEGORIES, ...customCategories]);

  const counts = $derived.by(() => {
    const c: Record<string, number> = { all: repos.length };
    for (const r of repos) c[r.category] = (c[r.category] ?? 0) + 1;
    return c;
  });

  // 3 columns x 3 rows.
  const PAGE_SIZE = 9;
  let page = $state(1);

  // A new filter or sort order starts again at page 1.
  $effect(() => {
    void filter;
    void newestFirst;
    page = 1;
  });

  function goTo(n: number) {
    page = n;
    window.scrollTo({ top: 0 });
  }

  const visible = $derived.by(() => {
    const list = filter === "all" ? repos : repos.filter((r) => r.category === filter);
    const sign = newestFirst ? -1 : 1;
    return [...list].sort((a, b) => sign * a.starredAt.localeCompare(b.starredAt));
  });

  const pageCount = $derived(Math.max(1, Math.ceil(visible.length / PAGE_SIZE)));
  // Clamped so the page stays valid when repos leave the current filter (e.g. after a re-categorise).
  const current = $derived(Math.min(page, pageCount));
  const shown = $derived(visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE));

  const persist = () => saveCache({ repos, syncedAt, fullSyncedAt, categories: customCategories });

  async function save() {
    try {
      await persist();
    } catch (e) {
      error = `could not save: ${String(e)}`;
    }
  }

  function setCategory(repo: Repo, category: string) {
    if (!category || category === repo.category) return;
    repo.category = category;
    repo.categoryLocked = true;
    save();
  }

  function addCategory() {
    const name = newCategory.trim().toLowerCase();
    // "all" is the filter value for every repo.
    if (!name || name === "all" || allCategories.includes(name)) return;
    customCategories.push(name);
    newCategory = "";
    filter = name;
    save();
  }

  let showSettings = $state(false);
  // The custom category being renamed, or null.
  let renaming = $state<string | null>(null);
  let renameInput = $state("");

  function renameCategory(old: string) {
    renaming = null;
    const name = renameInput.trim().toLowerCase();
    // Same rules as addCategory: "all" is the filter value for every repo.
    if (!name || name === old || name === "all" || allCategories.includes(name)) return;
    customCategories = customCategories.map((c) => (c === old ? name : c));
    for (const r of repos) if (r.category === old) r.category = name;
    if (filter === old) filter = name;
    save();
  }

  function deleteCategory(name: string) {
    // Repos are not deleted: they go back to "other" and auto-detection may move them on the next sync.
    customCategories = customCategories.filter((c) => c !== name);
    for (const r of repos)
      if (r.category === name) {
        r.category = "other";
        r.categoryLocked = false;
      }
    filter = "all";
    save();
  }

  const thisYear = new Date().getFullYear();
  // "Aug 10", or "Mar 31, 2024" when the year isn't the current one.
  const date = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: d.getFullYear() === thisYear ? undefined : "numeric",
    });
  };
  const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

  async function refresh() {
    if (!token || syncing) return;
    syncing = true;
    error = null;
    try {
      // Always a full sync: re-lists every star and drops repos you unstarred.
      repos = await syncStars(token, repos, true);
      syncedAt = fullSyncedAt = new Date().toISOString();
      await persist();
    } catch (e) {
      // Keep showing the cached list; the banner explains why the refresh failed.
      error = e instanceof GitHubError ? e.message : `refresh failed: ${String(e)}`;
      // Rejected token: show the token form again so it can be replaced.
      if (e instanceof GitHubError && e.kind === "auth") token = null;
    } finally {
      syncing = false;
    }
  }

  async function saveToken() {
    const value = tokenInput.trim();
    if (!value) return;
    // GitHub tokens never contain spaces, slashes or colons; this catches a pasted URL or profile link.
    if (/[\s/:]/.test(value)) {
      error = "that is not a GitHub token. Create one at github.com/settings/tokens and paste the token itself (it starts with github_pat_ or ghp_)";
      return;
    }
    await setToken(value);
    token = value;
    tokenInput = "";
    await refresh();
  }

  // The dev server page can also be opened in a normal browser, where Tauri APIs don't exist.
  const inApp = isTauri();

  onMount(async () => {
    if (!inApp) return;
    try {
      ({ repos, syncedAt, fullSyncedAt, categories: customCategories } = await loadCache());
      token = await getToken();
    } catch (e) {
      error = `could not read saved data: ${String(e)}`;
    }
    if (token && repos.length === 0) await refresh();
  });
</script>

{#if !inApp}
  <main class="mx-auto flex max-w-md flex-col gap-2 p-6 pt-24 text-center">
    <h1 class="text-xl font-semibold">Stellam runs in its own window</h1>
    <p class="text-sm text-muted-foreground">
      This browser tab is only the dev server. Close it and use the “stellam” app window that
      <code>pnpm tauri dev</code> opened.
    </p>
  </main>
{:else}
<main class="mx-auto flex max-w-6xl flex-col gap-4 p-6">
  <header class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
    <div>
      <h1 class="text-xl font-semibold tracking-tight">Stellam</h1>
      <p class="text-sm text-muted-foreground tabular-nums">
        {#if syncedAt}{repos.length} starred repos · synced {date(syncedAt)}{:else}Your starred repos{/if}
      </p>
    </div>
    <div class="flex gap-2">
      <Button
        onclick={refresh}
        disabled={!token || syncing}
        title="Re-list every star and drop repos you unstarred"
      >
        <RefreshCw class={syncing ? "animate-spin" : ""} /> {syncing ? "Syncing…" : "Refresh"}
      </Button>
    </div>
  </header>

  {#if error}
    <Alert.Root variant="destructive">
      <Alert.Title>{repos.length ? "Showing saved list" : "Could not load stars"}</Alert.Title>
      <Alert.Description>{error}</Alert.Description>
    </Alert.Root>
  {/if}

  {#if !token}
    <Card.Root>
      <Card.Header>
        <Card.Title>Connect GitHub</Card.Title>
        <Card.Description>
          Paste a read-only personal access token. It is stored only on this machine.
        </Card.Description>
      </Card.Header>
      <Card.Content>
        <form class="flex gap-2" onsubmit={(e) => (e.preventDefault(), saveToken())}>
          <Input type="password" placeholder="github_pat_…" bind:value={tokenInput} />
          <Button type="submit" disabled={!tokenInput.trim()}>Save</Button>
        </form>
      </Card.Content>
    </Card.Root>
  {:else}
    <div class="flex flex-wrap items-center gap-2">
      <ToggleGroup.Root
        type="single"
        variant="outline"
        value={filter}
        onValueChange={(v) => (filter = v || "all")}
        class="flex-wrap justify-start"
      >
        {#each ["all", ...allCategories] as c (c)}
          <ToggleGroup.Item value={c} class="capitalize">{c} ({counts[c] ?? 0})</ToggleGroup.Item>
        {/each}
      </ToggleGroup.Root>
      <form class="flex" onsubmit={(e) => (e.preventDefault(), addCategory())}>
        <Input
          class="h-8 w-36 rounded-r-none"
          placeholder="New category"
          aria-label="New category name"
          bind:value={newCategory}
        />
        <Button
          type="submit"
          variant="outline"
          size="icon"
          class="h-8 w-8 rounded-l-none border-l-0"
          disabled={!newCategory.trim()}
          aria-label="Add category"
        >
          <Plus />
        </Button>
      </form>
      <Button
        variant={showSettings ? "secondary" : "ghost"}
        size="icon-sm"
        class="ml-auto text-muted-foreground"
        title="Edit categories"
        aria-label="Edit categories"
        aria-expanded={showSettings}
        onclick={() => ((showSettings = !showSettings), (renaming = null))}
      >
        <Settings />
      </Button>
      <Button variant="ghost" size="sm" onclick={() => (newestFirst = !newestFirst)}>
        <ArrowDownUp /> {newestFirst ? "Newest first" : "Oldest first"}
      </Button>
    </div>

    {#if showSettings}
      <Card.Root>
        <Card.Header>
          <Card.Title>Your categories</Card.Title>
          <Card.Description>
            Built-in categories (mcp, skill, design, app, other) can't be changed. Deleting a category moves its repos to “other”.
          </Card.Description>
        </Card.Header>
        <Card.Content>
          {#if customCategories.length === 0}
            <p class="text-sm text-muted-foreground">No custom categories yet. Add one with the “New category” box.</p>
          {:else}
            <ul class="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {#each customCategories as c (c)}
                <li class="flex h-9 items-center gap-1">
                  {#if renaming === c}
                    <form class="flex-1" onsubmit={(e) => (e.preventDefault(), renameCategory(c))}>
                      <Input
                        class="h-8"
                        aria-label="New name for {c}"
                        bind:value={renameInput}
                        {@attach (el) => el.select()}
                        onkeydown={(e) => e.key === "Escape" && (renaming = null)}
                      />
                    </form>
                  {:else}
                    <span class="flex-1 truncate text-sm capitalize">
                      {c} <span class="text-muted-foreground tabular-nums">({counts[c] ?? 0})</span>
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      class="text-muted-foreground"
                      title="Rename “{c}”"
                      aria-label="Rename “{c}”"
                      onclick={() => ((renameInput = c), (renaming = c))}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      class="text-muted-foreground hover:text-destructive"
                      title="Delete “{c}”"
                      aria-label="Delete “{c}”"
                      onclick={() => deleteCategory(c)}
                    >
                      <Trash />
                    </Button>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </Card.Content>
      </Card.Root>
    {/if}

    <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {#each shown as repo (repo.id)}
        <li>
          <Card.Root class="h-full">
            <Card.Content class="flex h-full flex-col gap-3">
              <div class="flex items-start gap-3">
                <img
                  src={repo.avatarUrl}
                  alt=""
                  width="36"
                  height="36"
                  loading="lazy"
                  class="size-9 shrink-0 rounded-full bg-muted"
                />
                <div class="min-w-0 flex-1">
                  <button
                    class="block max-w-full truncate text-left font-medium underline-offset-4 outline-none hover:underline focus-visible:underline"
                    onclick={() => openUrl(repo.url)}
                    title="Open {repo.owner}/{repo.name} on GitHub"
                  >
                    {repo.name}
                  </button>
                  <p class="truncate text-xs text-muted-foreground">{repo.owner}</p>
                </div>
                <Select.Root
                  type="single"
                  value={repo.category}
                  onValueChange={(v) => setCategory(repo, v)}
                >
                  <Select.Trigger size="sm" class="shrink-0 capitalize" aria-label="Category">
                    {repo.category}
                  </Select.Trigger>
                  <Select.Content>
                    {#each allCategories as c (c)}
                      <Select.Item value={c} label={c} class="capitalize">{c}</Select.Item>
                    {/each}
                  </Select.Content>
                </Select.Root>
              </div>
              {#if repo.description}
                <p class="line-clamp-2 text-sm text-muted-foreground">{repo.description}</p>
              {:else}
                <p class="text-sm text-muted-foreground/60 italic">No description</p>
              {/if}
              <p class="mt-auto flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                <span class="inline-flex items-center gap-1" title="{repo.stars.toLocaleString()} stars">
                  <Star class="size-3" />{compact.format(repo.stars)}
                </span>
                <span>Starred {date(repo.starredAt)}</span>
                <span>Pushed {date(repo.pushedAt)}</span>
              </p>
            </Card.Content>
          </Card.Root>
        </li>
      {:else}
        <li class="col-span-full py-8 text-center text-sm text-muted-foreground">
          {syncing ? "Loading your stars…" : "No repos match these filters."}
        </li>
      {/each}
    </ul>

    {#if pageCount > 1}
      <nav class="flex items-center justify-center gap-3" aria-label="Pages">
        <Button variant="outline" size="sm" disabled={current === 1} onclick={() => goTo(current - 1)}>
          <ChevronLeft /> Previous
        </Button>
        <span class="text-sm text-muted-foreground tabular-nums">
          Page {current} of {pageCount}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={current === pageCount}
          onclick={() => goTo(current + 1)}
        >
          Next <ChevronRight />
        </Button>
      </nav>
    {/if}
  {/if}
</main>
{/if}
