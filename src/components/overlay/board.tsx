"use client";
/* Logos come from our own API at their final size, so the Next.js image service is not needed. */
import { useEffect, useState } from "react";
import { ballsToOvers } from "@/lib/cricket";
import type { OverlayPayload } from "@/lib/payload";

type Match = NonNullable<OverlayPayload["match"]>;
type Current = NonNullable<Match["current"]>;
type Team = Match["teams"][number];

const name = (value: string | null | undefined) => value || "—";
const rate = (value: number) => value.toFixed(2);

function Logo({ src, className = "logo" }: { src: string | null | undefined; className?: string }) {
  return src ? <img className={className} src={src} alt="" /> : null;
}

function ballText(ball: Match["recentBalls"][number]): [label: string, kind: string] {
  const runs = ball.runs === 0 ? "" : String(ball.runs);
  if (ball.wicket) return ["W", "wicket"];
  switch (ball.type) {
    case "wide": return [`${ball.runs > 1 ? runs : ""}wd`, "extra"];
    case "no_ball": case "no_ball_bye": case "no_ball_leg_bye": return [`${ball.runs > 1 ? runs : ""}nb`, "extra"];
    case "bye": return [`${runs}b`, "extra"];
    case "leg_bye": return [`${runs}lb`, "extra"];
    default: return [runs || "•", ball.runs === 4 ? "four" : ball.runs === 6 ? "six" : "plain"];
  }
}

function inningsLabel(c: Current): string {
  if (c.isSuperOver) return "Super over";
  return ["1st", "2nd", "3rd", "4th"][c.inningsNo - 1] ? `${["1st", "2nd", "3rd", "4th"][c.inningsNo - 1]} innings` : "";
}

function Sponsor({ data }: { data: OverlayPayload }) {
  const [index, setIndex] = useState(0);
  const { sponsors, sponsorSeconds } = data;
  useEffect(() => {
    if (sponsors.length < 2) return;
    const timer = setInterval(() => setIndex((i) => i + 1), sponsorSeconds * 1000);
    return () => clearInterval(timer);
  }, [sponsors.length, sponsorSeconds]);
  const sponsor = sponsors[index % Math.max(1, sponsors.length)];
  if (!sponsor) return null;
  return (
    <div className="sponsor" data-testid="sponsor">
      <div key={sponsor.name} className="fade">
        <Logo src={sponsor.logo} className="sponsor-logo" />
        {!sponsor.logo && <b>{sponsor.name}</b>}
      </div>
    </div>
  );
}

function Versus({ teams }: { teams: Team[] }) {
  const [a, b] = teams;
  return (
    <div className="versus">
      <Logo src={a?.logo} /><b>{name(a?.name)}</b><i>v</i><b>{name(b?.name)}</b><Logo src={b?.logo} />
    </div>
  );
}

function Live({ match, c }: { match: Match; c: Current }) {
  return (
    <>
      <div className="score">
        <Logo src={c.batting.logo} />
        <div className="team">
          <b>{name(c.batting.name)}</b>
          {c.bowling && <span>v {name(c.bowling.name)}</span>}
        </div>
        <div className="runs" data-testid="score">{c.runs}<i>/{c.wickets}</i></div>
        <div className="overs"><b data-testid="overs">{ballsToOvers(c.balls)}</b><span>{!c.isSuperOver && match.maxOvers ? `of ${match.maxOvers} overs` : "overs"}</span></div>
      </div>
      <div className="players">
        <div className="batters">
          {c.batters.map((b, i) => (
            <div key={i} className={b.onStrike ? "on-strike" : ""}><span>{name(b.name)}</span><b>{b.runs}<i> ({b.balls})</i></b></div>
          ))}
        </div>
        {c.bowler && <div className="bowler"><span>{name(c.bowler.name)}</span><b>{c.bowler.wickets}-{c.bowler.runs}<i> ({c.bowler.overs})</i></b></div>}
      </div>
      <div className="bottom">
        <div className="chase" data-testid="chase">
          {c.target !== null && c.runsNeeded !== null
            ? <>Target <b>{c.target}</b> · Need <b>{c.runsNeeded}</b>{c.ballsRemaining !== null && <> from <b>{c.ballsRemaining}</b></>}</>
            : inningsLabel(c)}
        </div>
        <div className="rates">
          {c.runRate !== null && <span>CRR <b>{rate(c.runRate)}</b></span>}
          {c.requiredRate !== null && <span>RRR <b>{rate(c.requiredRate)}</b></span>}
        </div>
        <div className="balls" data-testid="balls">
          {match.recentBalls.map((ball, i) => {
            const [label, kind] = ballText(ball);
            return <span key={i} className={`ball ${kind}`}>{label}</span>;
          })}
        </div>
      </div>
    </>
  );
}

function Finished({ match }: { match: Match }) {
  return (
    <div className="finished">
      <div className="totals">
        {match.innings.map((i) => (
          <div key={i.no}><Logo src={i.team.logo} /><span>{name(i.team.name)}</span><b>{i.runs}/{i.wickets}</b><i>({ballsToOvers(i.balls)})</i></div>
        ))}
      </div>
      <div className="result" data-testid="result">{match.result ?? "Match completed"}</div>
    </div>
  );
}

export function Board({ data, stale }: { data: OverlayPayload; stale: boolean }) {
  const { match, upNext } = data;
  const showNext = data.phase === "waiting" && upNext !== null;
  let body = null;
  let label = "";
  if (showNext) {
    label = "Next match";
    body = <Versus teams={upNext.teams} />;
  } else if (match?.status === "completed") {
    label = "Result";
    body = <Finished match={match} />;
  } else if (match?.current) {
    label = match.current.target !== null ? inningsLabel(match.current) : "Live";
    body = <Live match={match} c={match.current} />;
  } else if (match) {
    label = match.status === "scheduled" ? "Starting soon" : "Starting now";
    body = <Versus teams={match.teams} />;
  }
  // With no match there is nothing true to show, so only the demo label can appear.
  if (!body && !data.demo) return null;

  return (
    <section className="board" data-testid="board">
      <header>
        <Logo src={data.tournamentLogo} className="cup" />
        <span className="cup-name">{data.tournament}</span>
        {data.demo && <em className="demo">DEMO</em>}
        {stale && <em className="stale" data-testid="stale">Score delayed</em>}
        <span className="label">{label}</span>
      </header>
      {body}
      <Sponsor data={data} />
    </section>
  );
}
