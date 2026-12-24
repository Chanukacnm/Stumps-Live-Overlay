import { randomBytes, randomUUID } from "node:crypto";
import { configSchema, defaultConfig, type ChannelConfig } from "./config-schema";
import type { Kv } from "./kv";
import type { Runtime } from "./types";

export const CHANNEL_ID = /^[a-f0-9]{32}$/;
const LOCK_MS = 20_000;

export const configKey = (id: string) => `config:${id}`;
export const runtimeKey = (id: string) => `runtime:${id}`;

export function emptyRuntime(): Runtime {
  return {
    matches: [], matchesAt: 0, matchId: null, manual: false, phase: "waiting", resultSince: null, state: null, meta: null,
    metaTriedAt: 0, events: [], eventIds: [], seq: 0, lastAttemptAt: 0, lastSuccessAt: 0, failures: 0, retryAt: 0, rateLimitedUntil: 0, error: null,
    appliedSelectionRev: 0, appliedResetRev: 0, appliedRefreshRev: 0, sourceKey: "",
  };
}

export async function loadChannel(kv: Kv, id: string): Promise<{ config: ChannelConfig; runtime: Runtime } | null> {
  if (!CHANNEL_ID.test(id)) return null;
  const [config, runtime] = await kv.getMany([configKey(id), runtimeKey(id)]);
  if (!config) return null;
  return { config: configSchema.parse(config), runtime: (runtime as Runtime | null) ?? emptyRuntime() };
}

/** One app has one channel. It is created on the first admin visit and never changes. */
export async function getOrCreateChannelId(kv: Kv, now: number): Promise<string> {
  const existing = await kv.get<string>("channel:default");
  if (existing) return existing;
  const id = randomBytes(16).toString("hex");
  await kv.set(configKey(id), defaultConfig(now));
  if (await kv.setIfAbsent("channel:default", id)) return id;
  await kv.delete(configKey(id));
  return (await kv.get<string>("channel:default"))!;
}

/** Runs `work` only if nobody else holds the lock. Null when the lock is busy. */
export async function withLock<T>(kv: Kv, key: string, work: () => Promise<T>): Promise<T | null> {
  const token = randomUUID();
  if (!(await kv.setIfAbsent(`lock:${key}`, token, LOCK_MS))) return null;
  try {
    return await work();
  } finally {
    await kv.deleteIfEqual(`lock:${key}`, token);
  }
}

/** Read, change and save the settings, one writer at a time. */
export async function updateConfig(kv: Kv, id: string, change: (config: ChannelConfig) => ChannelConfig): Promise<ChannelConfig> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const saved = await withLock(kv, `config:${id}`, async () => {
      const config = configSchema.parse(await kv.get(configKey(id)));
      const next = configSchema.parse(change(config));
      await kv.set(configKey(id), next);
      return next;
    });
    if (saved) return saved;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Settings are busy, try again");
}
