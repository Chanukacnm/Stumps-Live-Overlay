import { describe, expect, it } from "vitest";
import { normalize } from "@/lib/normalize";
import { clubMatchSchema, liveSchema } from "@/lib/stumps/schema";
import docs from "../stumps-doc-examples.json";
import { ball, live, over } from "../fixtures";

const read = (value: unknown) => liveSchema.parse(value);

describe("published Stumps examples", () => {
  it("chase", () => {
    const s = normalize(read(docs.chase), null, null, 1);
    expect(s.current).toMatchObject({ runs: 98, wickets: 3, balls: 76, target: 166, runsNeeded: 68, ballsRemaining: 44 });
    expect(s.current!.requiredRate).toBeCloseTo((68 * 6) / 44);
    expect(s.current!.batting.name).toBe("Tigers");
    expect(s.current!.bowling?.name).toBe("Lions");
    expect(s.current!.batters[0]).toMatchObject({ name: "Arun", onStrike: true, runs: 41, balls: 29 });
    expect(s.recentBalls).toHaveLength(5);
  });
  it("super over uses six balls and its own score", () => {
    const s = normalize(read(docs.superOver), null, null, 1);
    expect(s.current).toMatchObject({ isSuperOver: true, runs: 7, balls: 3, target: 15, runsNeeded: 8, ballsRemaining: 3 });
  });
  it("completed", () => {
    const s = normalize(read(docs.completed), null, null, 1);
    expect(s).toMatchObject({ status: "completed", result: "LIONS won by 5 runs" });
    expect(s.current).toMatchObject({ target: null, runsNeeded: null });
    expect(s.current!.batters).toHaveLength(1);
  });
  it("scheduled has no score at all, not zero", () => {
    const s = normalize(read(docs.scheduled), null, null, 1);
    expect(s.current).toBeNull();
    expect(s.innings).toEqual([]);
  });
  it("club match list", () => expect(clubMatchSchema.parse(docs.clubMatch).matchId).toBe("ivtt3518"));
});

describe("normalize", () => {
  it("does not invent a bowling team when only one team is known", () => {
    expect(normalize(live({ balls: over(1) }), null, null, 1).current!.bowling).toBeNull();
  });
  it("takes the bowling team from the match list", () => {
    const meta = { title: null, tournamentName: null, teams: [{ id: "t1", name: "Team 1" }, { id: "t2", name: "Team 2" }] };
    expect(normalize(live({ balls: over(1) }), meta, null, 1).current!.bowling?.name).toBe("Team 2");
  });
  it.each([["test", null], ["hundred_ball", 20]])("shows no balls left for %s", (matchFormat, totalOvers) => {
    const s = normalize({ ...live({ overs: "2.0", target: 50 }), matchFormat, totalOvers }, null, null, 1);
    expect(s.current).toMatchObject({ ballsRemaining: null, requiredRate: null });
  });
  it("accepts new codes and extra fields, but not a missing score", () => {
    const next = live({ balls: [ball(1)] }) as unknown as Record<string, any>;
    next.newField = 1;
    next.current.currentOver.balls[0].ballType = "future_type";
    expect(read(next).current!.currentOver!.balls[0]!.ballType).toBe("other");
    delete next.innings[0].runs;
    expect(liveSchema.safeParse(next).success).toBe(false);
  });
});

describe("last six balls", () => {
  const step = (prev: ReturnType<typeof normalize> | null, overNo: number, balls: ReturnType<typeof over>) =>
    normalize(live({ overNo, balls }), null, prev, 1);

  it("crosses the end of an over", () => {
    const s = step(step(null, 1, over(1, 2, 3, 4, 0, 6)), 2, over(1, 0));
    expect(s.recentBalls.map((b) => b.runs)).toEqual([3, 4, 0, 6, 1, 0]);
  });
  it("leaves out an over that was only partly seen", () => {
    const s = step(step(null, 1, over(1, 2, 3)), 2, over(5));
    expect(s.recentBalls.map((b) => b.runs)).toEqual([5]);
  });
  it("leaves out older balls when an over was missed", () => {
    const s = step(step(null, 1, over(1, 2, 3, 4, 0, 6)), 3, over(5));
    expect(s.recentBalls.map((b) => b.runs)).toEqual([5]);
  });
  it("uses the corrected copy of an over", () => {
    const s = step(step(null, 1, over(1, 4)), 1, over(1, 6));
    expect(s.recentBalls.map((b) => b.runs)).toEqual([1, 6]);
  });
});
