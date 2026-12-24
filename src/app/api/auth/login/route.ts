import { cookies } from "next/headers";
import { z } from "zod";
import { checkPassword, createSession, SESSION_COOKIE, SESSION_MS } from "@/lib/auth";
import { handle, HttpError, json, readJson, requireSameOrigin } from "@/lib/http";
import { allowLogin, clearLogin, clientAddress } from "@/lib/rate-limit";
import { serverDeps } from "@/lib/server";

const bodySchema = z.strictObject({ password: z.string().min(1).max(200) });

export async function POST(request: Request) {
  return handle(async () => {
    requireSameOrigin(request);
    const { kv, env, now } = serverDeps();
    const { password } = await readJson(request, bodySchema);
    const address = clientAddress(request.headers);
    if (!(await allowLogin(kv, address))) throw new HttpError(429, "Too many tries. Wait 10 minutes");
    if (!(await checkPassword(password, env.passwordHash))) throw new HttpError(401, "Wrong password");
    await clearLogin(kv, address);
    (await cookies()).set(SESSION_COOKIE, await createSession(kv, env, now()), {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: SESSION_MS / 1000,
    });
    return json({ ok: true });
  });
}
