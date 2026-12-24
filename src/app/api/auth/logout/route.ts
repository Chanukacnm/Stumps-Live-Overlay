import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/admin";
import { endSessions, SESSION_COOKIE } from "@/lib/auth";
import { handle, json } from "@/lib/http";

export async function POST(request: Request) {
  return handle(async () => {
    const { deps } = await requireAdmin(request);
    await endSessions(deps.kv);
    (await cookies()).delete(SESSION_COOKIE);
    return json({ ok: true });
  });
}
