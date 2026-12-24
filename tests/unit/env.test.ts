import { expect, it } from "vitest";
import { readEnv } from "@/lib/env";
import { imageType } from "@/lib/images";
import { makeTestSecrets } from "../test-env";

const { env } = makeTestSecrets();
const redis = { UPSTASH_REDIS_REST_URL: "https://example.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" };

it("production needs every secret", () => {
  const full = { ...env, ...redis, NODE_ENV: "production" };
  expect(readEnv(full)).toMatchObject({ stumpsApiKey: null, redis: { url: redis.UPSTASH_REDIS_REST_URL } });
  for (const name of ["ADMIN_PASSWORD_HASH", "SESSION_SECRET", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
    expect(() => readEnv({ ...full, [name]: "" }), name).toThrow();
  }
  expect(() => readEnv({ ...full, SESSION_SECRET: "short" })).toThrow(/SESSION_SECRET/);
  expect(() => readEnv({ ...full, ADMIN_PASSWORD_HASH: "my-password" })).toThrow(/^ADMIN_PASSWORD_HASH: is not valid/);
});
it("development also has no default password", () => expect(() => readEnv({ NODE_ENV: "development" })).toThrow());
it("accepts the names that Vercel gives", () => {
  expect(readEnv({ ...env, NODE_ENV: "production", KV_REST_API_URL: "https://a.upstash.io", KV_REST_API_TOKEN: "t" }).redis?.token).toBe("t");
});
it("never puts a value in the error message", () => {
  expect(() => readEnv({ ...env, SESSION_SECRET: "leaked-value" })).toThrow(expect.objectContaining({ message: expect.not.stringContaining("leaked-value") }));
});
it("knows images by content", () => {
  expect(imageType(Buffer.from("89504e470d0a1a0a", "hex"))).toBe("image/png");
  expect(imageType(Buffer.from("ffd8ffe0", "hex"))).toBe("image/jpeg");
  expect(imageType(Buffer.from("RIFF0000WEBP"))).toBe("image/webp");
  expect(imageType(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  expect(imageType(new Uint8Array())).toBeNull();
});
