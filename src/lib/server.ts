import "server-only";
import { readEnv } from "./env";
import { MemoryKv, RedisKv, type Kv } from "./kv";
import type { SyncDeps } from "./sync";

// Route files are bundled separately, so the memory store must be on globalThis to be shared.
const shared = globalThis as typeof globalThis & { __overlayKv?: Kv };

export function serverDeps(): SyncDeps & { env: ReturnType<typeof readEnv> } {
  const env = readEnv();
  shared.__overlayKv ??= env.redis ? new RedisKv(env.redis.url, env.redis.token) : new MemoryKv();
  return { env, kv: shared.__overlayKv, now: Date.now, stumpsApiKey: env.stumpsApiKey, demoStepMs: env.demoStepMs };
}
