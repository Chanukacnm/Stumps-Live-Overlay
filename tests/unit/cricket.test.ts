import { describe, expect, it } from "vitest";
import { ballsRemaining, ballsToOvers, oversToBalls, requiredRate, runRate, runsNeeded } from "@/lib/cricket";

describe("cricket maths", () => {
  it.each([["3.2", 20], ["0.0", 0], ["4.", 24], ["4", 24], ["20.0", 120], ["0.6", 6]])("reads %s overs as %i balls", (text, balls) => {
    expect(oversToBalls(text)).toBe(balls);
  });
  it.each(["", "abc", "3.7", "-1.0", "3.22"])("refuses the invalid overs value %j", (text) => {
    expect(() => oversToBalls(text)).toThrow(/Invalid overs/);
  });
  it("writes balls as overs", () => expect(ballsToOvers(20)).toBe("3.2"));

  it("is correct for a 4-over chase", () => {
    const left = ballsRemaining(24, oversToBalls("3.2"));
    const need = runsNeeded(45, 38);
    expect(left).toBe(4);
    expect(need).toBe(7);
    expect(requiredRate(need, left)).toBe(10.5);
    expect(runRate(38, 20)).toBeCloseTo(11.4);
  });
  it("gives no rate when it does not exist", () => {
    expect(runRate(0, 0)).toBeNull();
    expect(requiredRate(5, 0)).toBeNull();
    expect(requiredRate(null, 10)).toBeNull();
    expect(ballsRemaining(null, 10)).toBeNull();
  });
  it("never goes below zero", () => {
    expect(ballsRemaining(24, 30)).toBe(0);
    expect(runsNeeded(45, 48)).toBe(0);
  });
});
