import { adminState, requireAdmin } from "@/lib/admin";
import { handle, json } from "@/lib/http";

export async function GET(request: Request) {
  return handle(async () => json(await adminState(await requireAdmin(request))));
}
