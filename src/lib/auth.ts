import { createHmac, scrypt, timingSafeEqual } from "node:crypto";
import type { Kv } from "./kv";

export const SESSION_COOKIE = "overlay_session";
export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const EPOCH_KEY = "session:epoch";

/** Hash format: scrypt:N:r:p:salt:hash (base64url). There is no "$", because .env files expand it. */
export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [, n, r, p, salt, hash] = stored.split(":") as [string, string, string, string, string, string];
  const expected = Buffer.from(hash, "base64url");
  const actual = await new Promise<Buffer>((resolve, reject) =>
    scrypt(password, Buffer.from(salt, "base64url"), expected.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: 128 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key))),
  );
  return timingSafeEqual(actual, expected);
}

export interface AuthKeys {
  passwordHash: string;
  sessionSecret: string;
}

/** The password hash is part of the key, so a password change ends every old session. */
function sign(payload: string, keys: AuthKeys): string {
  return createHmac("sha256", keys.sessionSecret).update(`${keys.passwordHash}\n${payload}`).digest("base64url");
}

const readEpoch = async (kv: Kv) => (await kv.get<number>(EPOCH_KEY)) ?? 0;

export async function createSession(kv: Kv, keys: AuthKeys, now: number): Promise<string> {
  const payload = `${now + SESSION_MS}.${await readEpoch(kv)}`;
  return `${payload}.${sign(payload, keys)}`;
}

export async function isValidSession(kv: Kv, keys: AuthKeys, token: string | undefined, now: number): Promise<boolean> {
  const match = /^((\d{1,16})\.(\d{1,10}))\.([\w-]{43})$/.exec(token ?? "");
  if (!match) return false;
  const [, payload, expires, epoch, signature] = match as unknown as [string, string, string, string, string];
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(sign(payload, keys)))) return false;
  return Number(expires) > now && Number(epoch) === (await readEpoch(kv));
}

/** Ends all sessions. A signed cookie alone cannot be cancelled, so the counter is kept in storage. */
export async function endSessions(kv: Kv): Promise<void> {
  await kv.set(EPOCH_KEY, (await readEpoch(kv)) + 1);
}
