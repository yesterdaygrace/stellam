import type { Category } from "./types";

interface Rule {
  category: Exclude<Category, "other">;
  topics: string[];
  text: RegExp[];
}

// Order is the priority: the first rule that matches wins, "other" is the fallback.
const RULES: Rule[] = [
  {
    category: "mcp",
    topics: ["mcp", "mcp-server", "model-context-protocol"],
    text: [/model context protocol/i, /\bmcp\b/i],
  },
  {
    category: "skill",
    topics: ["claude-skills", "agent-skills", "claude-code", "claude-code-skills"],
    text: [/skill\.md/i, /claude skills?/i, /agent skills?/i],
  },
  {
    category: "design",
    topics: ["design", "ui", "ux", "design-system", "figma", "shadcn", "tailwind"],
    text: [/design system/i, /ui kit/i, /component library/i],
  },
  {
    category: "app",
    topics: ["app", "desktop-app", "tauri", "electron", "cli"],
    text: [/web app/i, /desktop app/i],
  },
];

export interface ClassifyInput {
  topics: string[];
  description: string | null;
  /** First part of the README; only passed when topics and description gave no answer. */
  readme?: string | null;
}

/** Picks exactly one category from topics, description and README text. */
export function classify({ topics, description, readme }: ClassifyInput): Category {
  const topicSet = new Set(topics.map((t) => t.toLowerCase()));
  const text = `${description ?? ""}\n${readme ?? ""}`;
  for (const rule of RULES) {
    if (rule.topics.some((t) => topicSet.has(t)) || rule.text.some((re) => re.test(text))) {
      return rule.category;
    }
  }
  return "other";
}
