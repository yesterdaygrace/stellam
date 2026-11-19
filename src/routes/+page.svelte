<script lang="ts">
  import { onMount } from "svelte";
  import { openUrl } from "@tauri-apps/plugin-opener";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import Star from "@lucide/svelte/icons/star";
  import ArrowDownUp from "@lucide/svelte/icons/arrow-down-up";
  import { Button } from "$lib/components/ui/button";
  import { Badge } from "$lib/components/ui/badge";
  import { Input } from "$lib/components/ui/input";
  import * as Alert from "$lib/components/ui/alert";
  import * as Card from "$lib/components/ui/card";
  import * as ToggleGroup from "$lib/components/ui/toggle-group";
  import { GitHubError } from "$lib/github";
  import { getToken, loadCache, saveCache, setToken } from "$lib/storage";
  import { syncStars } from "$lib/sync";
  import { CATEGORIES, type Category, type Repo } from "$lib/types";

  let repos = $state<Repo[]>([]);
  let syncedAt = $state<string | null>(null);
  let token = $state<string | null>(null);
  let tokenInput = $state("");
  let filter = $state<Category | "all">("all");
  let newestFirst = $state(true);
  let syncing = $state(false);
  let error = $state<string | null>(null);

  const counts = $derived.by(() => {
    const c: Record<string, number> = { all: repos.length };
    for (const r of repos) c[r.category] = (c[r.category] ?? 0) + 1;
    return c;
  });

  const visible = $derived.by(() => {
    const list = filter === "all" ? repos : repos.filter((r) => r.category === filter);
    const sign = newestFirst ? -1 : 1;
    return [...list].sort((a, b) => sign * a.starredAt.localeCompare(b.starredAt));
  });

  const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

  async function refresh() {
    if (!token || syncing) return;
    syncing = true;
    error = null;
    try {
      repos = await syncStars(token, repos);
      syncedAt = new Date().toISOString();
      await saveCache({ repos, syncedAt });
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
    await setToken(value);
    token = value;
    tokenInput = "";
    await refresh();
  }

  onMount(async () => {
    try {
      ({ repos, syncedAt } = await loadCache());
      token = await getToken();
    } catch (e) {
      error = `could not read saved data: ${String(e)}`;
    }
    if (token && repos.length === 0) await refresh();
  });
</script>

<main class="mx-auto flex max-w-3xl flex-col gap-4 p-6">
  <header class="flex items-center justify-between gap-4">
    <div>
      <h1 class="text-xl font-semibold">Stellam</h1>
      <p class="text-sm text-muted-foreground">
        {#if syncedAt}Synced {date(syncedAt)}{:else}Your starred repos{/if}
      </p>
    </div>
    <div class="flex gap-2">
      <Button variant="outline" onclick={() => (newestFirst = !newestFirst)}>
        <ArrowDownUp /> {newestFirst ? "Newest starred" : "Oldest starred"}
      </Button>
      <Button onclick={refresh} disabled={!token || syncing}>
        <RefreshCw class={syncing ? "animate-spin" : ""} /> Refresh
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
    <ToggleGroup.Root
      type="single"
      variant="outline"
      value={filter}
      onValueChange={(v) => (filter = (v || "all") as Category | "all")}
      class="flex-wrap justify-start"
    >
      {#each ["all", ...CATEGORIES] as c (c)}
        <ToggleGroup.Item value={c} class="capitalize">{c} ({counts[c] ?? 0})</ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>

    <ul class="flex flex-col gap-2">
      {#each visible as repo (repo.id)}
        <li>
          <button class="block w-full text-left" onclick={() => openUrl(repo.url)}>
            <Card.Root class="transition-colors hover:bg-accent">
              <Card.Content class="flex items-start gap-3">
                <img src={repo.avatarUrl} alt="" class="size-10 rounded-full" />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span class="truncate font-medium">{repo.owner}/{repo.name}</span>
                    <Badge variant="secondary" class="capitalize">{repo.category}</Badge>
                  </div>
                  {#if repo.description}
                    <p class="truncate text-sm text-muted-foreground">{repo.description}</p>
                  {/if}
                  <p class="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                    <span class="inline-flex items-center gap-1">
                      <Star class="size-3" />{repo.stars.toLocaleString()}
                    </span>
                    <span>Starred {date(repo.starredAt)}</span>
                    <span>Pushed {date(repo.pushedAt)}</span>
                  </p>
                </div>
              </Card.Content>
            </Card.Root>
          </button>
        </li>
      {:else}
        <li class="py-8 text-center text-sm text-muted-foreground">
          {syncing ? "Loading your stars…" : "No repos in this category."}
        </li>
      {/each}
    </ul>
  {/if}
</main>
