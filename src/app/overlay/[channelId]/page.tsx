import { notFound } from "next/navigation";
import { Overlay } from "@/components/overlay/overlay";
import { CHANNEL_ID } from "@/lib/store";
import "@/components/overlay/overlay.css";

interface Props {
  params: Promise<{ channelId: string }>;
  searchParams: Promise<{ layout?: string | string[] }>;
}

export default async function OverlayPage({ params, searchParams }: Props) {
  const { channelId } = await params;
  if (!CHANNEL_ID.test(channelId)) notFound();
  const layout = (await searchParams).layout === "landscape" ? "landscape" : "portrait";
  return <Overlay channelId={channelId} layout={layout} />;
}
