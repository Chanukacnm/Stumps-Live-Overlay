import { z } from "zod";

/** Stumps shows IDs such as "bgu538". No path characters are allowed, because the ID goes into a URL. */
export const stumpsId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, "Use only letters, numbers, - and _");
export const logoId = z.string().regex(/^[a-f0-9]{32}$/);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour such as #0ea5e9");
const name = z.string().trim().min(1).max(60);

export const THEMES = ["dark", "minimal", "modern", "classic"] as const;
export const FONTS = ["system", "condensed", "rounded", "serif"] as const;

const look = z.strictObject({
  theme: z.enum(THEMES),
  font: z.enum(FONTS),
  primary: colour,
  secondary: colour,
  scale: z.number().min(0.6).max(1.05),
  opacity: z.number().min(0.3).max(1),
  position: z.enum(["top", "bottom"]),
  align: z.enum(["left", "center", "right"]),
  /** Empty space, in percent of the page height, between the board and the screen edge. */
  safePortrait: z.number().min(0).max(45),
  safeLandscape: z.number().min(0).max(45),
});

const animations = z.strictObject({ enabled: z.boolean(), seconds: z.number().min(1).max(10) });

const branding = z.strictObject({
  tournamentLogo: logoId.nullable(),
  teamLogos: z.record(stumpsId, logoId).refine((v) => Object.keys(v).length <= 40, "Too many team logos"),
  sponsors: z.array(z.strictObject({ name, logo: logoId.nullable() })).max(10),
  sponsorSeconds: z.number().int().min(3).max(120),
});

const editable = {
  /** Off: the overlay page is empty, but scores still update. */
  visible: z.boolean(),
  provider: z.enum(["demo", "stumps"]),
  clubId: stumpsId.nullable(),
  tournamentId: stumpsId.nullable(),
  autoSwitch: z.boolean(),
  resultSeconds: z.number().int().min(5).max(600),
  look,
  animations,
  branding,
};

/** What the dashboard may change. Any other field is refused. */
export const configPatchSchema = z.strictObject({
  ...editable, look: look.partial(), animations: animations.partial(), branding: branding.partial(),
}).partial();
export type ConfigPatch = z.infer<typeof configPatchSchema>;

/** Changes only the given fields, so two admins do not overwrite each other. */
export function applyPatch(config: ChannelConfig, patch: ConfigPatch): ChannelConfig {
  return {
    ...config, ...patch,
    look: { ...config.look, ...patch.look },
    animations: { ...config.animations, ...patch.animations },
    branding: { ...config.branding, ...patch.branding },
  };
}

export const configSchema = z.object({
  ...editable,
  visible: z.boolean().default(true), // Settings saved by an older version do not have this field.
  selection: z.object({ matchId: stumpsId.nullable(), rev: z.number().int() }),
  resetRev: z.number().int(),
  refreshRev: z.number().int(),
  demoStartedAt: z.number(),
});

export type ChannelConfig = z.infer<typeof configSchema>;

export function defaultConfig(now: number): ChannelConfig {
  return {
    visible: true,
    provider: "demo",
    clubId: null,
    tournamentId: null,
    autoSwitch: true,
    resultSeconds: 20,
    look: {
      theme: "dark", font: "system", primary: "#0ea5e9", secondary: "#f59e0b", scale: 1, opacity: 0.92,
      position: "bottom", align: "center", safePortrait: 22, safeLandscape: 5,
    },
    animations: { enabled: true, seconds: 3 },
    branding: { tournamentLogo: null, teamLogos: {}, sponsors: [], sponsorSeconds: 10 },
    selection: { matchId: null, rev: 0 },
    resetRev: 0,
    refreshRev: 0,
    demoStartedAt: now,
  };
}
