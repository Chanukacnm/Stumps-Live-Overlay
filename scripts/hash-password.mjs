// Makes the two secret values for the server. The password is read from the keyboard, not from the command line.
import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline/promises";

const io = createInterface({ input: process.stdin, output: process.stderr });
const password = (await io.question("New admin password (at least 12 characters, shown while you type): ")).trim();
io.close();
if (password.length < 12) {
  console.error("The password is too short.");
  process.exit(1);
}
const [N, r, p] = [32768, 8, 1];
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 32, { N, r, p, maxmem: 128 * 1024 * 1024 });
console.log(`ADMIN_PASSWORD_HASH=scrypt:${N}:${r}:${p}:${salt.toString("base64url")}:${hash.toString("base64url")}`);
console.log(`SESSION_SECRET=${randomBytes(32).toString("base64url")}`);
