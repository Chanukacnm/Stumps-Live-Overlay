import { Redis } from "@upstash/redis";

/** The few storage actions we need. Values are JSON. */
export interface Kv {
  get<T>(key: string): Promise<T | null>;
  getMany(keys: string[]): Promise<unknown[]>;
  set(key: string, value: unknown): Promise<void>;
  /** Sets only when the key does not exist. True when it was set. */
  setIfAbsent(key: string, value: string, ttlMs?: number): Promise<boolean>;
  /** Deletes only when the stored value is the same. Used to release our own lock. */
  deleteIfEqual(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** Adds one, and starts the expiry on the first call. */
  increment(key: string, ttlMs: number): Promise<number>;
}

export class MemoryKv implements Kv {
  private data = new Map<string, { value: string; expiresAt: number }>();
  constructor(private readonly clock: () => number = Date.now) {}

  private read(key: string): string | null {
    const entry = this.data.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.clock()) {
      this.data.delete(key);
      return null;
    }
    return entry.value;
  }
  private write(key: string, value: unknown, ttlMs = Infinity) {
    this.data.set(key, { value: JSON.stringify(value), expiresAt: this.clock() + ttlMs });
  }
  async get<T>(key: string) {
    const value = this.read(key);
    return value === null ? null : (JSON.parse(value) as T);
  }
  async getMany(keys: string[]) {
    return Promise.all(keys.map((k) => this.get(k)));
  }
  async set(key: string, value: unknown) {
    this.write(key, value);
  }
  async setIfAbsent(key: string, value: string, ttlMs?: number) {
    if (this.read(key) !== null) return false;
    this.write(key, value, ttlMs);
    return true;
  }
  async deleteIfEqual(key: string, value: string) {
    if (this.read(key) === JSON.stringify(value)) this.data.delete(key);
  }
  async delete(key: string) {
    this.data.delete(key);
  }
  async increment(key: string, ttlMs: number) {
    const current = this.read(key);
    const next = Number(current ?? 0) + 1;
    const expiresAt = current === null ? this.clock() + ttlMs : this.data.get(key)!.expiresAt;
    this.data.set(key, { value: String(next), expiresAt });
    return next;
  }
}

const DELETE_IF_EQUAL = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;
const INCREMENT = `local n = redis.call("incr", KEYS[1]) if n == 1 then redis.call("pexpire", KEYS[1], ARGV[1]) end return n`;

export class RedisKv implements Kv {
  private readonly redis: Redis;
  constructor(url: string, token: string) {
    this.redis = new Redis({ url, token, enableTelemetry: false });
  }
  get<T>(key: string) {
    return this.redis.get<T>(key);
  }
  getMany(keys: string[]) {
    return this.redis.mget<unknown[]>(...keys);
  }
  async set(key: string, value: unknown) {
    await this.redis.set(key, value);
  }
  async setIfAbsent(key: string, value: string, ttlMs?: number) {
    const reply = ttlMs ? await this.redis.set(key, value, { nx: true, px: ttlMs }) : await this.redis.set(key, value, { nx: true });
    return reply === "OK";
  }
  async deleteIfEqual(key: string, value: string) {
    await this.redis.eval(DELETE_IF_EQUAL, [key], [value]);
  }
  async delete(key: string) {
    await this.redis.del(key);
  }
  async increment(key: string, ttlMs: number) {
    return (await this.redis.eval(INCREMENT, [key], [String(ttlMs)])) as number;
  }
}
