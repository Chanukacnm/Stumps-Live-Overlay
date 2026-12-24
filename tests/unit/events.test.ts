import { describe, expect, it } from "vitest";
import { detectEvents } from "@/lib/events";
import { normalize } from "@/lib/normalize";
import { ball, live, out, over, type LiveOptions } from "../fixtures";

/** Runs a list of polls, 3 seconds apart, and returns the event types of every poll. */
function polls(...steps: LiveOptions[]) {
  let prev: ReturnType<typeof normalize> | null = null;
  return steps.map((step, i) => {
    const next = normalize(live(step), null, prev, i * 3000);
    const events = detectEvents(prev, next);
    prev = next;
    return events;
  });
}
const types = (events: { type: string }[]) => events.map((e) => e.type);
const last = (...steps: LiveOptions[]) => types(polls(...steps).at(-1)!);

describe("ball events", () => {
  it("FOUR and SIX", () => {
    expect(last({ balls: over(1) }, { balls: over(1, 4), fours: 1 })).toEqual(["FOUR"]);
    expect(last({ balls: over(1) }, { balls: over(1, 6), sixes: 1 })).toEqual(["SIX"]);
  });
  it("four all-run is not a FOUR", () => expect(last({ balls: over(1) }, { balls: over(1, 4) })).toEqual([]));
  it("WICKET with the batter's name", () => {
    const [, events] = polls({ balls: over(1) }, { balls: [...over(1), out("Batter Z")], wickets: 1 });
    expect(events).toMatchObject([{ type: "WICKET", detail: "Batter Z" }]);
  });
  it("WIDE and NO BALL", () => {
    expect(last({ balls: [] }, { balls: [ball(1, { ballType: "wide" }), ball(1, { ballType: "no_ball_bye" })] })).toEqual(["WIDE", "NO_BALL"]);
  });
  it("over completed, in the same poll or one poll late", () => {
    expect(last({ balls: over(1, 1, 1, 1, 1) }, { balls: over(1, 1, 1, 1, 1, 0) })).toEqual(["OVER_COMPLETED"]);
    expect(last({ balls: over(1, 1, 1, 1, 1) }, { overNo: 2, balls: over(0) })).toEqual(["OVER_COMPLETED"]);
    expect(last({ balls: over(1, 1, 1, 1, 1, 0) }, { overNo: 2, balls: over(0) })).toEqual([]);
  });
});

describe("no duplicates and no replay", () => {
  it("same state twice", () => expect(last({ balls: over(4), fours: 1 }, { balls: over(4), fours: 1 })).toEqual([]));
  it("first state of a session", () => expect(last({ balls: over(4, 6), fours: 1, sixes: 1 })).toEqual([]));
  it("undone ball", () => expect(last({ balls: over(1, 4), fours: 1 }, { balls: over(1) })).toEqual([]));
  it("edited ball", () => expect(last({ balls: over(1, 4), fours: 1 }, { balls: over(1, 6), sixes: 1 })).toEqual([]));
  it("undo into the previous over", () => expect(last({ overNo: 2, balls: over(1) }, { overNo: 1, balls: over(1, 1, 1, 1, 1) })).toEqual([]));
  it("the same ball entered again has the same ID", () => {
    const four = { balls: over(1, 4), fours: 1 };
    const result = polls({ balls: over(1) }, four, { balls: over(1) }, four);
    expect(result[3]![0]!.id).toBe(result[1]![0]!.id);
  });
  it("balls after a long gap", () => {
    const before = normalize(live({ balls: over(1) }), null, null, 0);
    const after = normalize(live({ balls: over(1, 4), fours: 1 }), null, before, 61_000);
    expect(detectEvents(before, after)).toEqual([]);
  });
});

describe("match events", () => {
  it("match started", () => expect(last({ status: "scheduled" }, {})).toEqual(["MATCH_STARTED"]));
  it("innings break and target", () => {
    const [, events] = polls({ balls: over(1, 1, 1, 1, 1, 1) }, { inningsNo: 2, target: 41 });
    expect(events).toMatchObject([{ type: "INNINGS_BREAK" }, { type: "TARGET", detail: "41" }]);
  });
  it("a break that happened long ago is not played, but a break that is still on is", () => {
    const first = normalize(live({ balls: over(1) }), null, null, 0);
    const later = (overs: string) => detectEvents(first, normalize(live({ inningsNo: 2, target: 41, overs }), null, first, 2_400_000));
    expect(later("3.0")).toEqual([]);
    expect(types(later("0.0"))).toEqual(["INNINGS_BREAK", "TARGET"]);
  });
  it("no TARGET when a completed match is opened again", () => {
    expect(last({ inningsNo: 2, status: "completed", result: "Team 2 won" }, { inningsNo: 2, target: 41, overs: "3.1" })).toEqual([]);
  });
  it("winner, when the result text comes one poll later", () => {
    const [, done, text] = polls({ inningsNo: 2 }, { inningsNo: 2, status: "completed" }, { inningsNo: 2, status: "completed", result: "Team 2 won" });
    expect([types(done!), types(text!)]).toEqual([["MATCH_COMPLETED"], ["WINNER"]]);
  });
  it("a boundary on the first ball of an innings counts", () => {
    expect(last({ inningsNo: 1, balls: over(1, 1, 1, 1, 1, 1) }, { inningsNo: 2, target: 41, balls: over(6), sixes: 1 })).toContain("SIX");
  });
  it("completed and winner, and no winner for a tie", () => {
    expect(last({ inningsNo: 2 }, { inningsNo: 2, status: "completed", result: "Team 2 won by 3 wickets" })).toEqual(["MATCH_COMPLETED", "WINNER"]);
    expect(last({ inningsNo: 2 }, { inningsNo: 2, status: "completed", result: "Match tied" })).toEqual(["MATCH_COMPLETED"]);
  });
});
