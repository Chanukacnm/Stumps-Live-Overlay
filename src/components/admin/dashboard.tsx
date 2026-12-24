"use client";
import { useState } from "react";
import type { AdminState } from "@/lib/admin";
import type { FONTS, THEMES } from "@/lib/config-schema";
import type { MatchSummary, SyncErrorCode } from "@/lib/types";
import { Colour, LogoPicker, Range, Select, TextSave, Toggle } from "./inputs";
import { useAdmin, type Admin } from "./use-admin";

const TABS = { live: "Live", matches: "Matches", look: "Look", sponsors: "Logos", setup: "Setup" } as const;
type Tab = keyof typeof TABS;

const PHASES: Record<AdminState["phase"], string> = {
  live: "Showing a match", result: "Showing a result", waiting: "Waiting for the next match", choose: "Two or more matches are live. Choose one",
};
const ERRORS: Record<SyncErrorCode, string> = {
  not_configured: "The Stumps API key is not set on the server. Add STUMPS_API_KEY in Vercel and deploy again.",
  invalid_api_key: "Stumps refused the API key. Check STUMPS_API_KEY in Vercel.",
  not_found: "Stumps does not know this club or match. Check the ID.",
  rate_limited: "Too many requests to Stumps. Trying again soon.",
  upstream_error: "Stumps has a problem. Trying again soon.",
  timeout: "Stumps did not answer in time. Trying again soon.",
  network: "No connection to Stumps. Trying again soon.",
  invalid_response: "Stumps sent an answer that cannot be used. The last score stays on screen.",
};

const teamsOf = (m: MatchSummary) => m.teams.map((t) => t.name ?? "—").join(" v ") || m.matchId;
const ago = (at: number, now: number) => (at === 0 ? "Not yet" : `${Math.max(0, Math.round((now - at) / 1000))} seconds ago`);

export function Dashboard() {
  const admin = useAdmin();
  const [tab, setTab] = useState<Tab>("live");
  const { state, error } = admin;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }

  return (
    <div className="mx-auto max-w-xl pb-24">
      <header className="flex items-center justify-between p-4">
        <h1 className="text-lg font-bold">Live Cricket Overlay</h1>
        <button className="btn btn-light" onClick={logout}>Log out</button>
      </header>
      {error && (
        <div role="alert" className="mx-4 mb-3 flex items-center justify-between gap-3 rounded-xl bg-red-100 p-3 text-sm text-red-900">
          {error}<button className="min-h-11 px-3 font-semibold" onClick={admin.clearError}>Close</button>
        </div>
      )}
      {!state ? <p className="p-4">Loading…</p> : (
        <main className="grid gap-4 px-4">
          {state.config.provider === "demo" && <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950"><b>Demo mode.</b> These matches are not real. Choose Stumps in Setup for real matches.</p>}
          {tab === "live" && <LiveTab state={state} admin={admin} />}
          {tab === "matches" && <MatchesTab state={state} admin={admin} />}
          {tab === "look" && <LookTab state={state} admin={admin} />}
          {tab === "sponsors" && <LogosTab state={state} admin={admin} />}
          {tab === "setup" && <SetupTab state={state} admin={admin} />}
        </main>
      )}
      <nav className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-xl grid-cols-5">
          {(Object.entries(TABS) as [Tab, string][]).map(([key, text]) => (
            <button key={key} aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}
              className={`min-h-14 text-sm ${tab === key ? "font-bold text-slate-900 shadow-[inset_0_3px_0] shadow-slate-900" : "text-slate-600"}`}>{text}</button>
          ))}
        </div>
      </nav>
    </div>
  );
}

interface TabProps {
  state: AdminState;
  admin: Admin;
}

function Preview({ state }: { state: AdminState }) {
  const [layout, setLayout] = useState<"portrait" | "landscape">("portrait");
  const [copied, setCopied] = useState("");
  const path = `/overlay/${state.channelId}?layout=${layout}`;
  async function copy() {
    const url = window.location.origin + path;
    try {
      await navigator.clipboard.writeText(url);
      setCopied("Copied. Paste it into the PRISM web widget.");
    } catch {
      setCopied(`Copy this address: ${url}`);
    }
  }
  return (
    <section className="card grid gap-3">
      <h2 className="!mb-0">Overlay</h2>
      <div className="grid grid-cols-2 gap-2">
        {(["portrait", "landscape"] as const).map((l) => (
          <button key={l} aria-pressed={layout === l} className={`btn capitalize ${layout === l ? "" : "btn-light"}`} onClick={() => { setLayout(l); setCopied(""); }}>{l}</button>
        ))}
      </div>
      <iframe key={layout} title={`${layout} preview`} src={path} className={`mx-auto rounded-xl bg-gradient-to-b from-sky-300 via-green-600 to-green-800 ${layout === "portrait" ? "aspect-[9/16] w-3/5" : "aspect-video w-full"}`} />
      <button className="btn" onClick={copy}>Copy {layout} overlay URL</button>
      {copied && <p role="status" className="hint break-all">{copied}</p>}
    </section>
  );
}

function LiveTab({ state, admin }: TabProps) {
  const current = state.matches.find((m) => m.matchId === state.matchId);
  return (
    <>
      <section className="card grid gap-2">
        <h2 className="!mb-0">{PHASES[state.phase]}</h2>
        {state.matchId && <p className="text-lg font-semibold">{current ? teamsOf(current) : state.title ?? state.matchId}</p>}
        {state.matchId && state.manual && <p className="hint">You chose this match by hand.</p>}
        {state.phase === "live" && state.otherLive > 0 && <p className="text-sm font-medium text-amber-800">Another match of this tournament is also live. This match stays until it is completed. To change now, use Matches.</p>}
        <p className="hint">Connection: <b className={state.error ? "text-red-700" : "text-green-700"}>{state.error ? "Problem" : "Good"}</b> · Last update: {ago(state.lastSuccessAt, state.now)}</p>
        {state.error && <p className="text-sm text-red-700">{ERRORS[state.error.code]}</p>}
        {!state.config.visible && <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950"><b>The scoreboard is hidden.</b> Viewers see only the video. Scores still update.</p>}
        <button className={`btn ${state.config.visible ? "btn-light" : ""}`} onClick={() => admin.save({ visible: !state.config.visible })}>{state.config.visible ? "Hide scoreboard" : "Show scoreboard"}</button>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <button className="btn btn-light" onClick={() => admin.act({ type: "refresh" })}>Refresh now</button>
          <button className="btn btn-danger" onClick={() => { if (window.confirm("Clear the match on screen and start again? Your settings and the URL stay the same.")) void admin.act({ type: "reset" }); }}>Reset overlay</button>
        </div>
        {state.config.provider === "demo" && <button className="btn" onClick={() => admin.act({ type: "restartDemo" })}>Restart demo</button>}
      </section>
      <Preview state={state} />
    </>
  );
}

function MatchesTab({ state, admin }: TabProps) {
  const { config, tournamentId } = state;
  const list = tournamentId ? state.matches.filter((m) => m.tournamentId === tournamentId) : state.matches;
  const groups: [string, MatchSummary[]][] = [
    ["Live now", list.filter((m) => m.status === "in_progress")],
    ["Upcoming", list.filter((m) => m.status === "scheduled").reverse()],
    ["Completed", list.filter((m) => m.status === "completed")],
    ["Status not known", list.filter((m) => m.status === null)],
  ];
  return (
    <>
      <section className="card grid gap-2">
        <h2 className="!mb-0">Match switching</h2>
        <Toggle label="Go to the next match automatically" checked={config.autoSwitch} onChange={(autoSwitch) => admin.save({ autoSwitch })} />
        <Range label="Show the result for" unit=" seconds" min={5} max={300} step={5} value={config.resultSeconds} onChange={(resultSeconds) => admin.save({ resultSeconds })} />
        {state.manual && <button className="btn btn-light" onClick={() => admin.act({ type: "automatic" })}>Back to automatic</button>}
        {!tournamentId && <p className="hint">Choose a tournament in Setup. Automatic switching needs it.</p>}
      </section>
      {groups.map(([title, matches]) => matches.length > 0 && (
        <section key={title} className="card">
          <h2>{title}</h2>
          <ul className="grid gap-3">
            {matches.map((m) => (
              <li key={m.matchId} className="flex items-center gap-3">
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-semibold">{teamsOf(m)}</div>
                  <div className="text-slate-600">{m.result ?? (m.scores.filter(Boolean).join(" · ") || (m.startsAt ? new Date(m.startsAt).toLocaleString() : m.title))}</div>
                </div>
                {m.matchId === state.matchId
                  ? <span className="text-sm font-semibold text-green-700">On screen</span>
                  : <button className="btn btn-light" aria-label={`Show ${teamsOf(m)}`} onClick={() => admin.act({ type: "selectMatch", matchId: m.matchId })}>Show</button>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {list.length === 0 && <p className="card hint">No matches found yet.</p>}
      {config.provider === "stumps" && (
        <section className="card grid gap-2">
          <h2 className="!mb-0">Match not in the list?</h2>
          <TextSave label="Stumps match ID" value="" placeholder="Example: ivtt3518" onSave={(matchId) => { if (matchId) void admin.act({ type: "selectMatch", matchId }); }} />
          <p className="hint">Stumps lists only the latest 20 matches of a club.</p>
        </section>
      )}
    </>
  );
}

const THEME_NAMES: Record<(typeof THEMES)[number], string> = { dark: "Dark professional", minimal: "Minimal compact", modern: "Modern sports broadcast", classic: "Classic cricket scoreboard" };
const FONT_NAMES: Record<(typeof FONTS)[number], string> = { system: "Standard", condensed: "Narrow", rounded: "Rounded", serif: "Serif" };

function LookTab({ state, admin }: TabProps) {
  const { look, animations } = state.config;
  type Look = typeof look;
  const set = <K extends keyof Look>(key: K) => (value: Look[K]) => admin.save({ look: { [key]: value } });
  return (
    <>
      <Preview state={state} />
      <section className="card grid gap-3">
        <h2 className="!mb-0">Scoreboard</h2>
        <Select label="Theme" value={look.theme} options={THEME_NAMES} onChange={set("theme")} />
        <Select label="Font" value={look.font} options={FONT_NAMES} onChange={set("font")} />
        <div className="grid grid-cols-2 gap-3">
          <Colour label="Main colour" value={look.primary} onChange={set("primary")} />
          <Colour label="Second colour" value={look.secondary} onChange={set("secondary")} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Position" value={look.position} options={{ bottom: "Bottom", top: "Top" }} onChange={set("position")} />
          <Select label="Side" value={look.align} options={{ left: "Left", center: "Middle", right: "Right" }} onChange={set("align")} />
        </div>
        <Range label="Size" min={0.6} max={1.05} step={0.05} value={look.scale} onChange={set("scale")} />
        <Range label="Background strength" min={0.3} max={1} step={0.05} value={look.opacity} onChange={set("opacity")} />
        <Range label="Space from the edge, portrait" unit="%" min={0} max={45} step={1} value={look.safePortrait} onChange={set("safePortrait")} />
        <Range label="Space from the edge, landscape" unit="%" min={0} max={45} step={1} value={look.safeLandscape} onChange={set("safeLandscape")} />
        <p className="hint">Facebook shows comments and buttons at the bottom in portrait. The space keeps the score above them.</p>
      </section>
      <section className="card grid gap-2">
        <h2 className="!mb-0">Animations</h2>
        <Toggle label="Show animations" checked={animations.enabled} onChange={(enabled) => admin.save({ animations: { enabled } })} />
        <Range label="Time" unit=" seconds" min={1} max={10} step={0.5} value={animations.seconds} onChange={(seconds) => admin.save({ animations: { seconds } })} />
      </section>
    </>
  );
}

function LogosTab({ state, admin }: TabProps) {
  const { branding } = state.config;
  const save = (change: Partial<typeof branding>) => admin.save({ branding: change });
  const teams = new Map(state.matches.filter((m) => !state.tournamentId || m.tournamentId === state.tournamentId).flatMap((m) => m.teams).flatMap((t) => (t.id ? [[t.id, t.name ?? t.id]] : [])));
  const [name, setName] = useState("");
  return (
    <>
      <section className="card grid gap-3">
        <h2 className="!mb-0">Tournament and teams</h2>
        <LogoPicker label="Tournament" logo={branding.tournamentLogo} onUpload={admin.upload} onChange={(tournamentLogo) => save({ tournamentLogo })} />
        {[...teams].map(([id, teamName]) => (
          <LogoPicker key={id} label={teamName} logo={branding.teamLogos[id] ?? null} onUpload={admin.upload} onChange={(logo) => {
            const { [id]: _old, ...rest } = admin.latest.current!.config.branding.teamLogos;
            void save({ teamLogos: logo ? { ...rest, [id]: logo } : rest });
          }} />
        ))}
        <p className="hint">Stumps does not send logos, so add them here.</p>
      </section>
      <section className="card grid gap-3">
        <h2 className="!mb-0">Sponsors</h2>
        {branding.sponsors.map((s, i) => (
          <div key={`${i}-${s.name}`} className="grid gap-1 border-b border-slate-200 pb-3">
            <LogoPicker label={s.name} logo={s.logo} onUpload={admin.upload} onChange={(logo) => save({ sponsors: admin.latest.current!.config.branding.sponsors.map((o, n) => (n === i ? { ...o, logo } : o)) })} />
            <button className="min-h-11 justify-self-start text-sm font-medium text-red-700" onClick={() => save({ sponsors: branding.sponsors.filter((_, n) => n !== i) })}>Remove {s.name}</button>
          </div>
        ))}
        {branding.sponsors.length < 10 && (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void save({ sponsors: [...branding.sponsors, { name: name.trim(), logo: null }] }); setName(""); }}>
            <input className="field" aria-label="Sponsor name" placeholder="Sponsor name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn" disabled={!name.trim()}>Add</button>
          </form>
        )}
        <Range label="Change sponsor every" unit=" seconds" min={3} max={120} step={1} value={branding.sponsorSeconds} onChange={(sponsorSeconds) => save({ sponsorSeconds })} />
      </section>
    </>
  );
}

function SetupTab({ state, admin }: TabProps) {
  const { config } = state;
  const tournaments = new Map(state.matches.flatMap((m) => (m.tournamentId ? [[m.tournamentId, m.tournamentName ?? m.tournamentId] as const] : [])));
  if (config.tournamentId && !tournaments.has(config.tournamentId)) tournaments.set(config.tournamentId, config.tournamentId);
  return (
    <section className="card grid gap-4">
      <h2 className="!mb-0">Where the scores come from</h2>
      <Select label="Source" value={config.provider} options={{ demo: "Demo (not real)", stumps: "Stumps app" }} onChange={(provider) => admin.save({ provider })} />
      {config.provider === "stumps" && (
        <>
          <p className="hint">Stumps API key: <b className={state.stumpsKeySet ? "text-green-700" : "text-red-700"}>{state.stumpsKeySet ? "Set on the server" : "Missing"}</b></p>
          {state.error && <p className="text-sm text-red-700">{ERRORS[state.error.code]}</p>}
          <TextSave label="Stumps club ID" value={config.clubId ?? ""} placeholder="Example: bgu538" onSave={(clubId) => admin.save({ clubId: clubId || null })} />
          <Select label="Tournament" value={config.tournamentId ?? ""} options={{ "": "Choose a tournament", ...Object.fromEntries(tournaments) }} onChange={(id) => admin.save({ tournamentId: id || null })} />
          {config.clubId && tournaments.size === 0 && <p className="hint">No tournament found in the latest 20 matches of this club.</p>}
        </>
      )}
    </section>
  );
}
