import { z } from "zod";
import { ServerConfigError } from "./env";

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** Turns every error into a safe answer. Details go only to the server log, and never hold secrets. */
export async function handle(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      return json({ error: `${issue?.path.join(".") || "Request"}: ${issue?.message ?? "not valid"}` }, 400);
    }
    if (error instanceof ServerConfigError) {
      console.error(`Server settings are not valid: ${error.message}`);
      return json({ error: "The server is not set up. Check the server log." }, 503);
    }
    console.error("Request failed:", error instanceof Error ? `${error.name}: ${error.message}` : "unknown error");
    return json({ error: "Something went wrong. Try again." }, 500);
  }
}

/** Refuses requests that another website makes in the admin's browser. */
export function requireSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || !URL.canParse(origin) || new URL(origin).host !== host) throw new HttpError(403, "This request came from another site");
}

/** Reads the body, and stops as soon as it is too large. */
export async function readLimited(request: Request, limit: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new HttpError(413, "This is too large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readJson<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const text = Buffer.from(await readLimited(request, 50_000)).toString("utf8");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new HttpError(400, "The request is not valid JSON");
  }
  return schema.parse(body);
}
