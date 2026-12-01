import { classify } from "./classify";
import { fetchReadme, fetchStarred, type StarredItem } from "./github";
import type { Repo } from "./types";

const README_CONCURRENCY = 5;

/** Maps API items to repos, keeping the cached category when it was set by hand or when topics and description can't classify. */
export function mergeStars(items: StarredItem[], cached: Repo[]): Repo[] {
  const previous = new Map(cached.map((r) => [r.id, r]));
  return items.map(({ starred_at, repo }) => {
    const topics = repo.topics ?? [];
    const category = classify({ topics, description: repo.description });
    const old = previous.get(repo.id);
    return {
      id: repo.id,
      owner: repo.owner.login,
      name: repo.name,
      avatarUrl: repo.owner.avatar_url,
      url: repo.html_url,
      description: repo.description,
      topics,
      stars: repo.stargazers_count,
      starredAt: starred_at,
      pushedAt: repo.pushed_at ?? starred_at,
      category: old && (old.categoryLocked || category === "other") ? old.category : category,
      categoryLocked: old?.categoryLocked,
    };
  });
}

/**
 * Full sync re-lists every star and drops unstarred repos. Incremental sync reads pages only until
 * one holds an already-saved repo, then puts the new stars in front of the saved list.
 * READMEs are read only for new repos that are still "other".
 */
export async function syncStars(token: string, cached: Repo[], full: boolean): Promise<Repo[]> {
  const known = new Set(cached.map((r) => r.id));
  const items = await fetchStarred(token, full ? undefined : (page) => page.some((i) => known.has(i.repo.id)));
  const fresh = mergeStars(items, cached);
  const updated = new Map(fresh.map((r) => [r.id, r]));
  const repos = full
    ? fresh
    : [...fresh.filter((r) => !known.has(r.id)), ...cached.map((r) => updated.get(r.id) ?? r)];
  const pending = repos.filter((r) => r.category === "other" && !known.has(r.id));

  let next = 0;
  const worker = async () => {
    for (let i = next++; i < pending.length; i = next++) {
      const repo = pending[i];
      try {
        const readme = await fetchReadme(token, repo.owner, repo.name);
        repo.category = classify({ topics: repo.topics, description: repo.description, readme });
      } catch {
        // A missing README only leaves the repo as "other"; it must not fail the whole sync.
      }
    }
  };
  await Promise.all(Array.from({ length: README_CONCURRENCY }, worker));
  return repos;
}
