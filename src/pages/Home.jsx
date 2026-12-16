import { Link } from "react-router-dom";
import "./hub.css";
import { getDailyPuzzle } from "../games/five-degrees/puzzles";

// Today's puzzle pair — same for every player, changes at midnight UTC
const DAILY = getDailyPuzzle();

export default function Home() {
  return (
    <main className="home">
      <section className="hero">
        <h1>Two minutes.<br />One puzzle.<br />Every day.</h1>
        <p className="hero-sub">
          You're two clicks into a puzzle before most sites finish loading
          their cookie banner. Free browser games, no logins, no tricks.
        </p>
      </section>

      <section className="lineup">
        <h2>Today's lineup</h2>

        <Link to="/five-degrees" className="fd-card">
          <img className="fd-logo" src="/fivedegrees-cover.png" alt="Five Degrees — connect the films" />
          <div className="fd-copy">
            <div className="pair">TODAY: {DAILY.movieA.title} → {DAILY.movieB.title}</div>
            <p>Connect the two movies through the actors they share. Fresh pair every day.</p>
            <span className="play">▶ Play today's puzzle</span>
          </div>
        </Link>

        <Link to="/mini-murder" className="mm-row">
          <span>
            <b>Mini Murder</b> — one small crime, solved over coffee, daily.{" "}
            <i>In the case file now…</i>
          </span>
          <span className="soon">COMING SOON</span>
        </Link>
      </section>

      <section className="band dark">
        <h2>The demo is here <span className="sun-word">and I need your help </span></h2>
        <p>One of the most important parts of an RPG is the battle mechanic. Take some time to evaluate it and give us your feedback</p>
        <a className="band-cta" href="https://www.daymodegames.com/demo/playtest.html">Play the demo →</a>
      </section>

      <div className="support-line">
        Daymode is free, and tips keep it that way.
        <Link to="/support">Support the studio →</Link>
      </div>
    </main>
  );
}
