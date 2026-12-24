import type { LiveData } from "./stumps/schema";
import type { MatchMeta, MatchSummary, SyncErrorCode } from "./types";

/** A source of matches. The Stumps API and the demo script both give this shape. */
export interface MatchProvider {
  listMatches(clubId: string): Promise<MatchSummary[]>;
  live(matchId: string): Promise<LiveData>;
  meta(matchId: string): Promise<MatchMeta>;
}

export class ProviderError extends Error {
  constructor(readonly code: SyncErrorCode, message: string, readonly retryAfterMs: number | null = null) {
    super(message);
    this.name = "ProviderError";
  }
}
