import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StarredItem } from "./github";
import type { Repo } from "./types";

// 250 stars on GitHub, newest first, served 100 per page like the real API.
const remote: StarredItem[] = Array.from({ length: 250 }, (_, i) => ({
  starred_at: new Date(Date.UTC(2026, 0, 1) - i * 1000).toISOString(),
  repo: {
    id: 1000 - i,
    name: `repo${1000 - i}`,
    html_url: `https://github.com/o/repo${1000 - i}`,
    description: "a tauri desktop app",
    topics: [],
    stargazers_count: 5,
    pushed_at: null,
    owner: { login: "o", avatar_url: "" },
  },
}));

const pagesRead = { count: 0 };

vi.mock("./github", () => ({
  fetchStarred: async (_token: string, stop?: (page: StarredItem[]) => boolean) => {
    const items: StarredItem[] = [];
    for (let p = 0; ; p++) {
      const batch = remote.slice(p * 100, p * 100 + 100);
      pagesRead.count++;
      items.push(...batch);
      if (batch.length < 100 || stop?.(batch)) return items;
    }
  },
  fetchReadme: async () => null,
}));

const { syncStars } = await import("./sync");

const saved = (id: number): Repo => ({
  id,
  owner: "o",
  name: `repo${id}`,
  avatarUrl: "",
  url: "",
  description: "old description",
  topics: [],
  stars: 1,
  starredAt: "2025-01-01T00:00:00Z",
  pushedAt: "2025-01-01T00:00:00Z",
  category: "app",
});

describe("syncStars", () => {
  beforeEach(() => {
    pagesRead.count = 0;
  });

  it("incremental: reads one page, prepends new stars, keeps older saved repos", async () => {
    // Saved: every star except the 3 newest, plus one repo since unstarred on GitHub.
    const cached = [...remote.slice(3).map((i) => saved(i.repo.id)), saved(1)];
    const repos = await syncStars("t", cached, false);

    expect(pagesRead.count).toBe(1);
    expect(repos.slice(0, 3).map((r) => r.id)).toEqual([1000, 999, 998]);
    expect(repos).toHaveLength(3 + 247 + 1);
    expect(repos.at(-1)?.id).toBe(1); // unstarred repo survives until a full sync
    expect(repos[3].stars).toBe(5); // saved repos on the fetched page get fresh data
    expect(repos[200].stars).toBe(1); // saved repos past that page keep their saved data
  });

  it("full: reads every page and drops unstarred repos", async () => {
    const repos = await syncStars("t", [saved(1), saved(1000)], true);

    expect(pagesRead.count).toBe(3);
    expect(repos).toHaveLength(250);
    expect(repos.some((r) => r.id === 1)).toBe(false);
  });
});

describe("syncStars keeps user choices", () => {
  it("never overwrites a hand-picked category, built-in or user-created", async () => {
    const picked: Repo = { ...saved(1000), category: "design", categoryLocked: true };
    const custom: Repo = { ...saved(998), category: "Read later", categoryLocked: true };
    const repos = await syncStars("t", [picked, custom], true);
    const repo = repos.find((r) => r.id === 1000);

    // The fixture description says "tauri desktop app", so auto-detection alone would pick "app".
    expect(repo?.category).toBe("design");
    expect(repos.find((r) => r.id === 998)?.category).toBe("Read later");
    expect(repos.find((r) => r.id === 999)?.category).toBe("app");
  });
});
