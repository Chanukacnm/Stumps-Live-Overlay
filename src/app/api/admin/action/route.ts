import { z } from "zod";
import { adminState, requireAdmin } from "@/lib/admin";
import { stumpsId } from "@/lib/config-schema";
import { handle, json, readJson } from "@/lib/http";
import { updateConfig } from "@/lib/store";

const actionSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("selectMatch"), matchId: stumpsId }),
  z.strictObject({ type: z.enum(["automatic", "refresh", "reset", "restartDemo"]) }),
]);

export async function POST(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin(request);
    const action = await readJson(request, actionSchema);
    await updateConfig(admin.deps.kv, admin.channelId, (c) => {
      const select = (matchId: string | null) => ({ matchId, rev: c.selection.rev + 1 });
      switch (action.type) {
        case "selectMatch": return { ...c, selection: select(action.matchId) };
        case "automatic": return { ...c, autoSwitch: true, selection: select(null) };
        case "refresh": return { ...c, refreshRev: c.refreshRev + 1 };
        case "reset": return { ...c, resetRev: c.resetRev + 1, selection: select(null) };
        case "restartDemo": return { ...c, demoStartedAt: admin.deps.now(), selection: select(null) };
      }
    });
    return json(await adminState(admin));
  });
}
