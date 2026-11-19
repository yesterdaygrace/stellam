export const CATEGORIES = ["mcp", "skill", "design", "app", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Repo {
  id: number;
  owner: string;
  name: string;
  avatarUrl: string;
  url: string;
  description: string | null;
  topics: string[];
  stars: number;
  starredAt: string;
  pushedAt: string;
  category: Category;
}
