import { expect, it } from "vitest";
import { enqueue, takeNew, type OverlayEvent } from "@/components/overlay/event-queue";

const e = (seq: number, type: OverlayEvent["type"] = "FOUR", ageMs = 0): OverlayEvent => ({ seq, type, detail: null, ageMs });

it("plays nothing on the first answer, and each event once after it", () => {
  expect(takeNew(null, { seq: 7, events: [e(6), e(7)] })).toEqual({ seen: 7, fresh: [] });
  expect(takeNew(7, { seq: 8, events: [e(7), e(8)] }).fresh.map((x) => x.seq)).toEqual([8]);
  expect(takeNew(8, { seq: 8, events: [e(7), e(8)] }).fresh).toEqual([]);
});
it("skips old events after a long disconnection", () => {
  expect(takeNew(1, { seq: 3, events: [e(2, "SIX", 45_000), e(3, "FOUR", 1000)] }).fresh.map((x) => x.seq)).toEqual([3]);
});
it("starts again when the numbers go back", () => expect(takeNew(9, { seq: 2, events: [e(2)] })).toEqual({ seen: 2, fresh: [] }));
it("match events do not wait for old ball events", () => {
  expect(enqueue([e(1), e(2, "SIX"), e(3)], [e(4, "WICKET"), e(5, "MATCH_COMPLETED"), e(6, "WINNER")]).map((x) => x.seq)).toEqual([1, 5, 6]);
});
it("drops small events when the queue is long", () => {
  expect(enqueue([e(1)], [e(2, "WIDE"), e(3, "WICKET"), e(4, "OVER_COMPLETED")]).map((x) => x.seq)).toEqual([1, 3]);
});
