import { randomBytes } from "node:crypto";
import { logoId } from "./config-schema";
import { HttpError } from "./http";
import type { Kv } from "./kv";
import { withLock } from "./store";

export const MAX_LOGO_BYTES = 300 * 1024;
const MAX_LOGOS = 60;
const INDEX_KEY = "logo-index";
const logoKey = (id: string) => `logo:${id}`;

interface StoredLogo {
  type: string;
  data: string;
}

/** Finds the type from the file content. The browser's own claim is not used. SVG is not accepted. */
export function imageType(bytes: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0x89 && ascii(1, 8) === "PNG\r\n\x1a\n") return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function saveLogo(kv: Kv, bytes: Uint8Array, inUse: Set<string>): Promise<string> {
  const type = imageType(bytes);
  if (!type) throw new HttpError(415, "Use a PNG, JPEG or WebP image");
  const id = randomBytes(16).toString("hex");
  const saved = await withLock(kv, "logos", async () => {
    let index = (await kv.get<string[]>(INDEX_KEY)) ?? [];
    if (index.length >= MAX_LOGOS) {
      // Make space with old logos that no setting uses. The newest ones may be waiting to be saved.
      const unused = index.slice(0, -5).filter((old) => !inUse.has(old));
      await Promise.all(unused.map((old) => kv.delete(logoKey(old))));
      index = index.filter((old) => !unused.includes(old));
    }
    if (index.length >= MAX_LOGOS) throw new HttpError(409, "Too many logos. Remove some first");
    await kv.set(logoKey(id), { type, data: Buffer.from(bytes).toString("base64") } satisfies StoredLogo);
    await kv.set(INDEX_KEY, [...index, id]);
    return id;
  });
  if (!saved) throw new HttpError(409, "Another upload is running. Try again");
  return saved;
}

export async function readLogo(kv: Kv, id: string): Promise<{ type: string; bytes: Buffer } | null> {
  if (!logoId.safeParse(id).success) return null;
  const logo = await kv.get<StoredLogo>(logoKey(id));
  return logo && { type: logo.type, bytes: Buffer.from(logo.data, "base64") };
}
