import { expect, it } from "vitest";
import { DEMO_FRAMES } from "@/lib/demo/script";

it("the demo has one win by wickets and one win by runs, inside four overs", () => {
  const last = DEMO_FRAMES.at(-1)!.matches;
  const [one, two] = [last["demo-match-1"]!, last["demo-match-2"]!];
  expect([one.matchResult, two.matchResult]).toEqual([expect.stringMatching(/^Demo Tigers won by \d+ wickets$/), expect.stringMatching(/^Demo Eagles won by \d+ runs$/)]);
  for (const m of [one, two]) for (const i of m.innings) expect(Number(i.overs)).toBeLessThanOrEqual(4);
});
