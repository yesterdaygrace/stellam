import { describe, expect, it } from "vitest";
import { classify } from "./classify";

const repo = (topics: string[], description: string | null, readme?: string) => ({
  topics,
  description,
  readme,
});

describe("classify", () => {
  it("detects each category from topics", () => {
    expect(classify(repo(["mcp-server"], null))).toBe("mcp");
    expect(classify(repo(["claude-skills"], null))).toBe("skill");
    expect(classify(repo(["figma"], null))).toBe("design");
    expect(classify(repo(["tauri"], null))).toBe("app");
  });

  it("detects categories from description text", () => {
    expect(classify(repo([], "A Model Context Protocol server for Postgres"))).toBe("mcp");
    expect(classify(repo([], "A component library for Svelte"))).toBe("design");
    expect(classify(repo([], "My desktop app for notes"))).toBe("app");
  });

  it("uses the README when provided", () => {
    expect(classify(repo([], null, "Put a SKILL.md in your project"))).toBe("skill");
  });

  it("applies the priority mcp > skill > design > app", () => {
    expect(classify(repo(["tauri", "figma", "claude-skills", "mcp"], null))).toBe("mcp");
    expect(classify(repo(["tauri", "figma", "claude-skills"], null))).toBe("skill");
    expect(classify(repo(["tauri", "figma"], null))).toBe("design");
  });

  it("falls back to other", () => {
    expect(classify(repo([], null))).toBe("other");
    expect(classify(repo(["rust"], "A fast hash map"))).toBe("other");
  });

  it("matches words, not substrings, and ignores case", () => {
    expect(classify(repo([], "Handles SIMCPS records"))).toBe("other");
    expect(classify(repo(["MCP"], null))).toBe("mcp");
  });
});
