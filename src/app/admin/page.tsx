import { redirect } from "next/navigation";
import { Dashboard } from "@/components/admin/dashboard";
import { isLoggedIn } from "@/lib/admin";
import { ServerConfigError } from "@/lib/env";
import "@/components/admin/admin.css";

// Must run on every request. A page made at build time would not know the session or the settings.
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const loggedIn = await isLoggedIn().catch((error) => {
    if (error instanceof ServerConfigError) return false;
    throw error;
  });
  if (!loggedIn) redirect("/login");
  return <Dashboard />;
}
