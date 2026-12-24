import { HttpError, handle, json } from "@/lib/http";
import { overlayPayload } from "@/lib/payload";
import { allowPublic, clientAddress } from "@/lib/rate-limit";
import { serverDeps } from "@/lib/server";
import { CHANNEL_ID } from "@/lib/store";
import { syncChannel } from "@/lib/sync";

export async function GET(request: Request, { params }: { params: Promise<{ channelId: string }> }) {
  return handle(async () => {
    const { channelId } = await params;
    if (!CHANNEL_ID.test(channelId)) throw new HttpError(404, "No such overlay");
    if (!allowPublic(clientAddress(request.headers), Date.now())) throw new HttpError(429, "Too many requests");
    const deps = serverDeps();
    const channel = await syncChannel(deps, channelId);
    if (!channel) throw new HttpError(404, "No such overlay");
    return json(overlayPayload(channel.config, channel.runtime, deps.now()));
  });
}
