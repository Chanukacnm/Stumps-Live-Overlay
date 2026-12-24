import type { Kv } from "./kv";

const LOGIN_WINDOW_MS = 10 * 60_000;
export const LOGIN_PER_ADDRESS = 8;
export const LOGIN_TOTAL = 100;

/** Only an address set by the platform is trusted. Elsewhere all visitors share one counter. */
export const clientAddress = (headers: Headers) => (process.env.VERCEL ? headers.get("x-real-ip") : null) ?? "shared";

/** Counts this try first, then says if it is allowed. A storage error is thrown, so login stays closed. */
export async function allowLogin(kv: Kv, address: string): Promise<boolean> {
  if ((await kv.increment(`rl:login:${address}`, LOGIN_WINDOW_MS)) > LOGIN_PER_ADDRESS) return false;
  // Refused tries are not in the total. If they were, one address could lock out the admin.
  return (await kv.increment("rl:login-total", LOGIN_WINDOW_MS)) <= LOGIN_TOTAL;
}

export const clearLogin = (kv: Kv, address: string) => kv.delete(`rl:login:${address}`);

const PUBLIC_PER_MINUTE = 150;
const hits = new Map<string, { count: number; until: number }>();

/** Light limit for public reads, kept in memory so that it costs no Redis calls. */
export function allowPublic(address: string, now: number): boolean {
  if (hits.size > 5_000) for (const [key, hit] of hits) if (hit.until <= now) hits.delete(key);
  const hit = hits.get(address);
  if (!hit || hit.until <= now) {
    hits.set(address, { count: 1, until: now + 60_000 });
    return true;
  }
  return ++hit.count <= PUBLIC_PER_MINUTE;
}
