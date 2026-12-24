/** Cricket maths. Everything works on whole legal balls, never on decimal overs. */

export const BALLS_PER_OVER = 6;

/** "3.2" -> 20. Accepts the trailing dot that Stumps can send, such as "4.". */
export function oversToBalls(overs: string): number {
  const match = /^(\d{1,4})(?:\.([0-6])?)?$/.exec(overs.trim());
  if (!match) throw new Error(`Invalid overs value: "${overs}"`);
  return Number(match[1]) * BALLS_PER_OVER + Number(match[2] ?? 0);
}

export function ballsToOvers(balls: number): string {
  return `${Math.floor(balls / BALLS_PER_OVER)}.${balls % BALLS_PER_OVER}`;
}

/** Runs per over. Null when no ball is bowled, because the rate does not exist yet. */
export function runRate(runs: number, balls: number): number | null {
  return balls > 0 ? (runs * BALLS_PER_OVER) / balls : null;
}

export function ballsRemaining(maxBalls: number | null, bowled: number): number | null {
  return maxBalls === null ? null : Math.max(0, maxBalls - bowled);
}

export function runsNeeded(target: number | null, runs: number): number | null {
  return target === null ? null : Math.max(0, target - runs);
}

/** Null when it cannot be worked out, including when no balls are left. */
export function requiredRate(needed: number | null, remaining: number | null): number | null {
  if (needed === null || remaining === null || remaining === 0) return null;
  return (needed * BALLS_PER_OVER) / remaining;
}
