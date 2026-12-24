import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { isLoggedIn } from "@/lib/admin";
import { ServerConfigError } from "@/lib/env";
import "@/components/admin/admin.css";

// Must run on every request. A page made at build time would not know the session or the settings.
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  let ready = true;
  let loggedIn = false;
  try {
    loggedIn = await isLoggedIn();
  } catch (error) {
    if (!(error instanceof ServerConfigError)) throw error;
    console.error(`Server settings are not valid: ${error.message}`);
    ready = false;
  }
  if (loggedIn) redirect("/admin");
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold">Live Cricket Overlay</h1>
      {ready ? <LoginForm /> : <p className="card">The server is not set up yet. Open the server log to see which setting is missing.</p>}
    </main>
  );
}
