import { z } from "zod";

export class ServerConfigError extends Error {}

const blank = (v: unknown) => (v === "" ? undefined : v);
const schema = z.object({
  ADMIN_PASSWORD_HASH: z.string().regex(/^scrypt:\d+:\d+:\d+:[\w-]{22,}:[\w-]{43,}$/, "is not valid. Make it with: npm run hash-password"),
  SESSION_SECRET: z.string().min(43, "must be at least 32 random bytes. Make it with: npm run hash-password"),
  STUMPS_API_KEY: z.preprocess(blank, z.string().trim().regex(/^[\x21-\x7e]+$/, "has characters that are not allowed").optional()),
  UPSTASH_REDIS_REST_URL: z.preprocess(blank, z.url({ protocol: /^https$/ }).optional()),
  UPSTASH_REDIS_REST_TOKEN: z.preprocess(blank, z.string().optional()),
  ALLOW_MEMORY_STORE: z.preprocess(blank, z.enum(["true", "false"]).default("false")),
  DEMO_STEP_MS: z.preprocess(blank, z.coerce.number().int().min(50).max(60_000).default(4_000)),
});

export interface Env {
  passwordHash: string;
  sessionSecret: string;
  stumpsApiKey: string | null;
  redis: { url: string; token: string } | null;
  demoStepMs: number;
}

/** Reads and checks the settings. There are no default secrets, in any mode. */
export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse({
    ...source,
    // The Vercel Marketplace integration for Upstash uses the KV_ names.
    UPSTASH_REDIS_REST_URL: source.UPSTASH_REDIS_REST_URL || source.KV_REST_API_URL,
    UPSTASH_REDIS_REST_TOKEN: source.UPSTASH_REDIS_REST_TOKEN || source.KV_REST_API_TOKEN,
  });
  if (!parsed.success) {
    // Only names and rules go in the message, never values.
    throw new ServerConfigError(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  }
  const e = parsed.data;
  const redis = e.UPSTASH_REDIS_REST_URL && e.UPSTASH_REDIS_REST_TOKEN ? { url: e.UPSTASH_REDIS_REST_URL, token: e.UPSTASH_REDIS_REST_TOKEN } : null;
  if (!redis && source.NODE_ENV === "production" && e.ALLOW_MEMORY_STORE !== "true") {
    throw new ServerConfigError("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production");
  }
  return { passwordHash: e.ADMIN_PASSWORD_HASH, sessionSecret: e.SESSION_SECRET, stumpsApiKey: e.STUMPS_API_KEY ?? null, redis, demoStepMs: e.DEMO_STEP_MS };
}
