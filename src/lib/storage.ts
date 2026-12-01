import { load, type Store } from "@tauri-apps/plugin-store";
import type { Repo } from "./types";

export interface Cache {
  repos: Repo[];
  syncedAt: string | null;
  /** Last full re-list; incremental syncs don't update it. */
  fullSyncedAt: string | null;
  /** Categories the user created, in creation order; built-in ones are not stored. */
  categories: string[];
}

// shortcut: token is stored as plain text in the app data folder, upgrade to the OS keychain if the machine is shared.
let store: Promise<Store> | undefined;
const open = () => (store ??= load("stellam.json", { defaults: {}, autoSave: false }));

export async function getToken(): Promise<string | null> {
  return (await (await open()).get<string>("token")) ?? null;
}

export async function setToken(token: string): Promise<void> {
  const s = await open();
  await s.set("token", token);
  await s.save();
}

export async function loadCache(): Promise<Cache> {
  const s = await open();
  return {
    repos: (await s.get<Repo[]>("repos")) ?? [],
    syncedAt: (await s.get<string>("syncedAt")) ?? null,
    fullSyncedAt: (await s.get<string>("fullSyncedAt")) ?? null,
    categories: (await s.get<string[]>("categories")) ?? [],
  };
}

export async function saveCache(cache: Cache): Promise<void> {
  const s = await open();
  await s.set("repos", cache.repos);
  await s.set("syncedAt", cache.syncedAt);
  await s.set("fullSyncedAt", cache.fullSyncedAt);
  await s.set("categories", cache.categories);
  await s.save();
}
