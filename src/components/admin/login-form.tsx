"use client";
import { useState, type FormEvent } from "react";

export function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      if (response.ok) return window.location.assign("/admin");
      setError((await response.json()).error);
    } catch {
      setError("No connection. Try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="card grid gap-3">
      <label className="grid gap-1 text-sm font-medium">
        Admin password
        <input className="field" name="password" type="password" autoComplete="current-password" required />
      </label>
      <button className="btn" disabled={busy}>{busy ? "Checking…" : "Log in"}</button>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
    </form>
  );
}
