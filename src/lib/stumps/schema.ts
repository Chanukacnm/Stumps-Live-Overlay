/**
 * Response schemas for Stumps API v2.
 * Written from https://api.stumpsapp.com/docs/openapi-v2.yaml (read on 2026-12-24).
 * Unknown fields are ignored. Unknown codes become null, as the API documentation advises.
 */
import { z } from "zod";

const text = z.string().max(300).nullable();
const id = z.string().max(100).nullable();
const count = z.number().int();

export const matchStatus = z.enum(["scheduled", "in_progress", "completed"]);
const ballType = z.enum([
  "bye", "leg_bye", "wide", "no_ball", "no_ball_bye", "no_ball_leg_bye", "bonus", "retired_hurt", "undelivered",
]);

export const clubMatchSchema = z.object({
  matchId: id,
  matchTitle: text,
  matchFormat: z.string().nullable(),
  tournamentName: text,
  tournamentId: id,
  matchDateTime: z.string().nullable(),
  matchStatus: matchStatus.nullable().catch(null),
  matchResult: text,
  teams: z.array(z.object({ teamId: id, teamName: text, teamScore: text })),
});

export const liveSchema = z.object({
  matchId: z.string(),
  matchStatus,
  matchResult: text,
  matchFormat: z.string().nullable(),
  totalOvers: count.positive().nullable(),
  innings: z.array(
    z.object({
      inningsNo: count,
      battingTeamId: id,
      battingTeamName: text,
      runs: count,
      wickets: count,
      overs: z.string(),
    }),
  ),
  current: z
    .object({
      inningsNo: count,
      superOver: z
        .object({ battingTeamId: id, battingTeamName: text, runs: count, wickets: count, overs: z.string() })
        .nullable(),
      target: count.nullable(),
      batters: z.array(
        z.object({
          profileId: id,
          playerName: text,
          isOnStrike: z.boolean(),
          runs: count,
          balls: count,
          fours: count,
          sixes: count,
        }),
      ),
      bowler: z
        .object({
          profileId: id,
          playerName: text,
          overs: z.string(),
          maidens: count,
          runsConceded: count,
          wickets: count,
        })
        .nullable(),
      currentOver: z
        .object({
          overNo: count,
          balls: z.array(
            z.object({
              ballNo: count,
              runs: count,
              // An unknown type must not look like an ordinary ball, so it becomes "other".
              ballType: z.union([ballType, z.null()]).catch("other" as never) as z.ZodType<BallType | null>,
              wicket: z.object({ profileId: id, playerName: text, dismissal: z.string().nullable() }).nullable(),
            }),
          ),
        })
        .nullable(),
    })
    .nullable(),
});

export type BallType = z.infer<typeof ballType> | "other";

export const squadSchema = z.array(z.object({ teamId: id, teamName: text }));

export const scorecardInfoSchema = z.object({ matchTitle: text, tournamentName: text, tournamentId: id });

export type ClubMatch = z.infer<typeof clubMatchSchema>;
export type LiveData = z.infer<typeof liveSchema>;
export type LiveBall = NonNullable<NonNullable<LiveData["current"]>["currentOver"]>["balls"][number];
export type MatchStatus = z.infer<typeof matchStatus>;
