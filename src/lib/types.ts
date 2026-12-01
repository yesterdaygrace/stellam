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
  /** A built-in Category, or a category the user created. */
  category: string;
  /** True once the user picked the category by hand; sync never changes it after that. */
  categoryLocked?: boolean;
}
