import { randomBytes, scryptSync } from "node:crypto";

/** Fresh random secrets for every test run. Nothing here is used outside tests. */
export function makeTestSecrets() {
  const password = randomBytes(12).toString("base64url");
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32, { N: 1024, r: 8, p: 1 });
  return {
    password,
    env: {
      ADMIN_PASSWORD_HASH: `scrypt:1024:8:1:${salt.toString("base64url")}:${hash.toString("base64url")}`,
      SESSION_SECRET: randomBytes(32).toString("base64url"),
    },
  };
}
