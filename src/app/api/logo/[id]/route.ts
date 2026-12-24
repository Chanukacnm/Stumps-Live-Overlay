import { HttpError, handle } from "@/lib/http";
import { readLogo } from "@/lib/images";
import { allowPublic, clientAddress } from "@/lib/rate-limit";
import { serverDeps } from "@/lib/server";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    if (!allowPublic(clientAddress(request.headers), Date.now())) throw new HttpError(429, "Too many requests");
    const logo = await readLogo(serverDeps().kv, (await params).id);
    if (!logo) throw new HttpError(404, "No such logo");
    return new Response(new Uint8Array(logo.bytes), {
      headers: {
        "Content-Type": logo.type,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      },
    });
  });
}
