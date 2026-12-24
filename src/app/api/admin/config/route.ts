import { adminState, requireAdmin } from "@/lib/admin";
import { applyPatch, configPatchSchema } from "@/lib/config-schema";
import { handle, json, readJson } from "@/lib/http";
import { updateConfig } from "@/lib/store";

export async function PATCH(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin(request);
    const patch = await readJson(request, configPatchSchema);
    await updateConfig(admin.deps.kv, admin.channelId, (old) => {
      const next = applyPatch(old, patch);
      // Tournament IDs of one club mean nothing for another club.
      if (next.clubId !== old.clubId && patch.tournamentId === undefined) next.tournamentId = null;
      const newSource = next.provider !== old.provider || next.clubId !== old.clubId || next.tournamentId !== old.tournamentId;
      if (newSource) next.selection = { matchId: null, rev: old.selection.rev + 1 };
      if (next.provider === "demo" && old.provider !== "demo") next.demoStartedAt = admin.deps.now();
      return next;
    });
    return json(await adminState(admin));
  });
}
