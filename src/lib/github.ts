import { fetch } from "@tauri-apps/plugin-http";

const API = "https://api.github.com";
const PER_PAGE = 100;

export type GitHubErrorKind = "auth" | "rate_limit" | "network" | "http";

export class GitHubError extends Error {
  constructor(
    readonly kind: GitHubErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

/** One item of `GET /user/starred` when asked for the star+json media type. */
export interface StarredItem {
  starred_at: string;
  repo: {
    id: number;
    name: string;
    html_url: string;
    description: string | null;
    topics?: string[];
    stargazers_count: number;
    pushed_at: string | null;
    owner: { login: string; avatar_url: string };
  };
}

async function request(token: string, path: string, accept: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      headers: {
        Accept: accept,
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "stellam",
      },
    });
  } catch (e) {
    throw new GitHubError("network", `could not reach GitHub: ${String(e)}`);
  }
  if (res.status === 401) throw new GitHubError("auth", "the GitHub token was rejected");
  if (res.status === 429 || (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0")) {
    throw new GitHubError("rate_limit", "GitHub rate limit reached, try again later");
  }
  return res;
}

/** Fetches starred repos, newest star first; stops after the first page where `stop` returns true. */
export async function fetchStarred(
  token: string,
  stop?: (page: StarredItem[]) => boolean,
): Promise<StarredItem[]> {
  const items: StarredItem[] = [];
  for (let page = 1; ; page++) {
    const res = await request(
      token,
      `/user/starred?per_page=${PER_PAGE}&page=${page}`,
      "application/vnd.github.star+json",
    );
    if (!res.ok) throw new GitHubError("http", `GitHub returned ${res.status}`);
    const batch = (await res.json()) as StarredItem[];
    items.push(...batch);
    if (batch.length < PER_PAGE || stop?.(batch)) return items;
  }
}

/** First `maxChars` of a repo's README, or null when it has none. */
export async function fetchReadme(
  token: string,
  owner: string,
  name: string,
  maxChars = 2000,
): Promise<string | null> {
  const res = await request(token, `/repos/${owner}/${name}/readme`, "application/vnd.github.raw+json");
  if (res.status === 404) return null;
  if (!res.ok) throw new GitHubError("http", `GitHub returned ${res.status}`);
  return (await res.text()).slice(0, maxChars);
}
