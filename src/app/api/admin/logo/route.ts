import { requireAdmin } from "@/lib/admin";
import { handle, json, readLimited } from "@/lib/http";
import { MAX_LOGO_BYTES, saveLogo } from "@/lib/images";
import { loadChannel } from "@/lib/store";

export async function POST(request: Request) {
  return handle(async () => {
    const { deps, channelId } = await requireAdmin(request);
    const bytes = await readLimited(request, MAX_LOGO_BYTES);
    const branding = (await loadChannel(deps.kv, channelId))?.config.branding;
    const inUse = new Set([branding?.tournamentLogo, ...Object.values(branding?.teamLogos ?? {}), ...(branding?.sponsors ?? []).map((s) => s.logo)].filter((x) => typeof x === "string"));
    return json({ id: await saveLogo(deps.kv, bytes, inUse) }, 201);
  });
}
