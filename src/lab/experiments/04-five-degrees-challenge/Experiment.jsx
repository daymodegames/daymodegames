import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import "./game.css";
import "./share.css";
import { CHALLENGES } from "./challenges";

// CHALLENGE MODE — a lab variant of Five Degrees.
// Get from movie A to movie B, but your path MUST pass through a
// checkpoint: a required movie (or a required actor).
// Sandbox only. Nothing proven here flows back to the live game
// automatically — the drift rule, see src/lab/README.md.

const API_KEY = import.meta.env.VITE_TMDB_CONNECTION;
const BASE_URL = "https://api.themoviedb.org/3";
const IMG_URL = "https://image.tmdb.org/t/p/w300";
const W185 = "https://image.tmdb.org/t/p/w185";
const W92 = "https://image.tmdb.org/t/p/w92";

const MAX_HOPS = 10;
const PREVIEW_COUNT = 20;

// One challenge per day; cycles through the list as it grows.
const CHALLENGE =
  CHALLENGES[Math.floor(Date.now() / 86400000) % CHALLENGES.length];
const VIA_LABEL =
  CHALLENGE.via.type === "movie" ? CHALLENGE.via.title : CHALLENGE.via.name;

async function fetchMovieCredits(movieId) {
  const res = await fetch(
    BASE_URL + "/movie/" + movieId + "/credits?api_key=" + API_KEY
  );
  const data = await res.json();
  return data.cast.slice(0, 100);
}

async function fetchActorMovies(actorId) {
  const res = await fetch(
    BASE_URL + "/person/" + actorId + "/movie_credits?api_key=" + API_KEY
  );
  const data = await res.json();
  return data.cast
    .filter((m) => m.poster_path)
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 200);
}

async function fetchMoviePoster(movieId) {
  const res = await fetch(
    BASE_URL + "/movie/" + movieId + "?api_key=" + API_KEY
  );
  const data = await res.json();
  return data.poster_path;
}

// ─── Share result ──────────────────────────────────────────────────
function buildShareText(chain, hops, didWin) {
  const steps = chain
    .map((step) => (step.type === "movie" ? "🎬" : "👤"))
    .join("");
  const result = didWin
    ? hops + "/" + MAX_HOPS + " hops"
    : "X/" + MAX_HOPS + " hops";
  return [
    "Five Degrees Challenge: " +
      CHALLENGE.start.title +
      " → " +
      CHALLENGE.goal.title +
      " (must pass through " +
      VIA_LABEL +
      ") — " +
      result,
    steps,
    "Can you take the long way? https://daymodegames.com/lab",
  ].join("\n");
}

function ShareButtons({ text }) {
  const [copied, setCopied] = useState(false);
  const canNativeShare = typeof navigator !== "undefined" && !!navigator.share;

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable — do nothing
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ text });
    } catch {
      // user cancelled — do nothing
    }
  }

  return (
    <div className="share-row">
      {canNativeShare && (
        <button className="share-btn" onClick={nativeShare}>
          Share
        </button>
      )}
      <button className="share-btn" onClick={copyResult}>
        {copied ? "Copied!" : "Copy result"}
      </button>
    </div>
  );
}

export default function Game() {
  const [screen, setScreen] = useState("title"); // title | game | win | lose
  const [posterA, setPosterA] = useState(null);
  const [posterB, setPosterB] = useState(null);

  const [currentMovieId, setCurrentMovieId] = useState(null);
  const [currentMovieTitle, setCurrentMovieTitle] = useState("");
  const [cast, setCast] = useState([]);
  const [actorMovies, setActorMovies] = useState([]);
  const [selectedActor, setSelectedActor] = useState(null);

  const [hops, setHops] = useState(0);
  const [chain, setChain] = useState([]);
  const [usedMovieIds, setUsedMovieIds] = useState(new Set());
  const [usedActorIds, setUsedActorIds] = useState(new Set());
  const [stones, setStones] = useState([]);

  const [loading, setLoading] = useState(false);
  const [view, setView] = useState("cast"); // cast | movies
  const [query, setQuery] = useState("");

  // Challenge state
  const [checkpointHit, setCheckpointHit] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetchMoviePoster(CHALLENGE.start.id).then(setPosterA);
    fetchMoviePoster(CHALLENGE.goal.id).then(setPosterB);
  }, []);

  async function startGame() {
    setLoading(true);
    const credits = await fetchMovieCredits(CHALLENGE.start.id);
    setCast(credits);
    setCurrentMovieId(CHALLENGE.start.id);
    setCurrentMovieTitle(CHALLENGE.start.title);
    setUsedMovieIds(new Set([CHALLENGE.start.id]));
    setChain([{ type: "movie", label: CHALLENGE.start.title }]);
    setHops(0);
    setStones([]);
    setView("cast");
    setSelectedActor(null);
    setActorMovies([]);
    setQuery("");
    setCheckpointHit(false);
    setNotice("");
    setLoading(false);
    setScreen("game");
  }

  async function pickActor(actor) {
    if (usedActorIds.has(actor.id)) return;
    setLoading(true);
    setSelectedActor(actor);
    const movies = await fetchActorMovies(actor.id);
    setActorMovies(movies);
    setUsedActorIds((prev) => new Set([...prev, actor.id]));
    setChain((prev) => [...prev, { type: "actor", label: actor.name }]);
    // Actor checkpoint: casting this actor satisfies it
    if (CHALLENGE.via.type === "actor" && actor.id === CHALLENGE.via.id) {
      setCheckpointHit(true);
    }
    setView("movies");
    setQuery("");
    setLoading(false);
  }

  async function pickMovie(movie) {
    if (usedMovieIds.has(movie.id)) return;

    // Movie checkpoint: landing on this movie satisfies it
    const viaMovieHit =
      CHALLENGE.via.type === "movie" && movie.id === CHALLENGE.via.id;
    const nextCheckpoint = checkpointHit || viaMovieHit;

    const newHops = hops + 1;
    setHops(newHops);
    setUsedMovieIds((prev) => new Set([...prev, movie.id]));
    setChain((prev) => [...prev, { type: "movie", label: movie.title }]);
    setStones((prev) => [...prev, movie.poster_path]);
    setCheckpointHit(nextCheckpoint);

    // Win condition: goal reached AND checkpoint visited
    if (movie.id === CHALLENGE.goal.id) {
      if (nextCheckpoint) {
        setScreen("win");
        return;
      }
      // Goal reached, but the checkpoint was skipped. Keep playing
      // from the goal movie — the player must loop back through it.
      setNotice(
        "You reached " +
          CHALLENGE.goal.title +
          ", but your path skipped " +
          VIA_LABEL +
          "! Keep going from here and come back through it."
      );
    }

    if (newHops >= MAX_HOPS) {
      setScreen("lose");
      return;
    }

    setLoading(true);
    const credits = await fetchMovieCredits(movie.id);
    setCast(credits);
    setCurrentMovieId(movie.id);
    setCurrentMovieTitle(movie.title);
    setSelectedActor(null);
    setActorMovies([]);
    setView("cast");
    setQuery("");
    setLoading(false);
  }

  function resetGame() {
    setScreen("title");
    setChain([]);
    setHops(0);
    setUsedMovieIds(new Set());
    setUsedActorIds(new Set());
    setStones([]);
    setSelectedActor(null);
    setCast([]);
    setActorMovies([]);
    setQuery("");
    setCheckpointHit(false);
    setNotice("");
  }

  const q = query.trim().toLowerCase();
  const castMatches = q
    ? cast.filter((a) => a.name.toLowerCase().includes(q))
    : [];
  const movieMatches = q
    ? actorMovies.filter((m) => m.title.toLowerCase().includes(q))
    : [];
  const castVisible = q ? castMatches : cast.slice(0, PREVIEW_COUNT);
  const moviesVisible = q ? movieMatches : actorMovies.slice(0, PREVIEW_COUNT);

  const stoneGap = 0.4;
  const revealDone = 0.4 + stones.length * stoneGap + 0.5;

  // ─── TITLE SCREEN ────────────────────────────────────────────────
  if (screen === "title") {
    return (
      <div className="app title-screen">
        <Link className="back-link" to="/lab">← Back to the lab</Link>
        <h1 className="game-title">Five Degrees: Challenge</h1>
        <p className="subtitle">Challenge #{CHALLENGE.id}</p>

        <div className="movie-pair">
          <div className="movie-card">
            {posterA && (
              <img src={IMG_URL + posterA} alt={CHALLENGE.start.title} />
            )}
            <span>{CHALLENGE.start.title}</span>
          </div>

          <div className="connector-dots">
            {Array.from({ length: MAX_HOPS }).map((_, i) => (
              <div key={i} className="dot" />
            ))}
          </div>

          <div className="movie-card">
            {posterB && (
              <img src={IMG_URL + posterB} alt={CHALLENGE.goal.title} />
            )}
            <span>{CHALLENGE.goal.title}</span>
          </div>
        </div>

        <div className="challenge-banner">
          🎯 Reach the goal, but your path <strong>must pass through</strong>{" "}
          {VIA_LABEL}
          {CHALLENGE.via.type === "actor" ? " (cast them at any hop)" : ""}
          .
        </div>

        <button className="start-btn" onClick={startGame}>
          Start
        </button>
      </div>
    );
  }

  // ─── WIN SCREEN ───────────────────────────────────────────────────
  if (screen === "win") {
    return (
      <div className="app result-screen win">
        <div className="reveal-bridge">
          {posterA && (
            <img
              className="stone used reveal end-poster"
              src={IMG_URL + posterA}
              alt={CHALLENGE.start.title}
              style={{ animationDelay: "0.1s" }}
            />
          )}
          <div className="bridge-stones reveal-stones">
            {stones.map((s, i) =>
              s ? (
                <img
                  key={i}
                  className={"stone used reveal" + (i === stones.length - 1 ? " final-stone" : "")}
                  src={IMG_URL + s}
                  alt=""
                  style={{ animationDelay: (0.4 + i * stoneGap) + "s" }}
                />
              ) : null
            )}
          </div>
        </div>

        <h1 className="reveal-text" style={{ animationDelay: revealDone + "s" }}>
          Challenge cleared!
        </h1>
        <p className="result-hops fade-in" style={{ animationDelay: revealDone + 0.2 + "s" }}>
          Connected in <strong>{hops}</strong> hop{hops !== 1 ? "s" : ""}, via{" "}
          <strong>{VIA_LABEL}</strong>.
        </p>
        <div className="fade-in" style={{ animationDelay: revealDone + 0.4 + "s" }}>
          <ShareButtons text={buildShareText(chain, hops, true)} />
        </div>

        <div className="chain-log fade-in" style={{ animationDelay: revealDone + 0.6 + "s" }}>
          {chain.map((step, i) => (
            <div key={i} className={"chain-step " + step.type}>
              {step.type === "actor" ? "👤" : "🎬"} {step.label}
            </div>
          ))}
        </div>
        <button className="start-btn fade-in" style={{ animationDelay: revealDone + 0.8 + "s" }} onClick={resetGame}>
          Play Again
        </button>
      </div>
    );
  }

  // ─── LOSE SCREEN ───────────────────────────────────────────────────
  if (screen === "lose") {
    return (
      <div className="app result-screen lose">
        <h1>So close...</h1>
        <p className="result-hops">You used all {MAX_HOPS} hops.</p>
        <ShareButtons text={buildShareText(chain, hops, false)} />
        <div className="chain-log">
          {chain.map((step, i) => (
            <div key={i} className={"chain-step " + step.type}>
              {step.type === "actor" ? "👤" : "🎬"} {step.label}
            </div>
          ))}
        </div>
        <button className="start-btn" onClick={resetGame}>Try Again</button>
      </div>
    );
  }

  // ─── GAME SCREEN ───────────────────────────────────────────────────
  return (
    <div className="app game-screen">
      <div className="game-header">
        <div className="bridge">
          {posterA && (
            <img className="bridge-thumb" src={IMG_URL + posterA} alt={CHALLENGE.start.title} />
          )}
          <div className="bridge-stones">
            {Array.from({ length: MAX_HOPS }).map((_, i) =>
              stones[i] ? (
                <img key={i} className="stone used" src={IMG_URL + stones[i]} alt="" />
              ) : (
                <div key={i} className="stone pebble" />
              )
            )}
          </div>
          {posterB && (
            <img className="bridge-thumb goal-thumb" src={IMG_URL + posterB} alt={CHALLENGE.goal.title} />
          )}
        </div>
        <p className="bridge-count">
          <strong>{stones.length}</strong>/{MAX_HOPS} hops · {MAX_HOPS - stones.length} left
        </p>
      </div>

      <div className="current-movie">
        <span className="current-label">Now in:</span>
        <strong>{currentMovieTitle}</strong>
      </div>

      <div className={"checkpoint-pill " + (checkpointHit ? "met" : "unmet")}>
        {checkpointHit
          ? "✅ Checkpoint reached: " + VIA_LABEL
          : "⛔ You still have to pass through " + VIA_LABEL}
      </div>

      {notice && <div className="notice-banner">⚠️ {notice}</div>}

      {loading && <div className="loading">Loading...</div>}

      {!loading && view === "cast" && (
        <div className="list-section">
          <p className="list-hint">
            {q
              ? castMatches.length + " result" + (castMatches.length !== 1 ? "s" : "") + " in the full cast"
              : "Top " + Math.min(PREVIEW_COUNT, cast.length) + " of " + cast.length + " cast members — search to find anyone"}
          </p>
          <input
            className="search-box"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the whole cast…"
          />
          {q && castMatches.length === 0 && (
            <p className="list-hint">No one in this cast matches "{query}"</p>
          )}
          <div className="item-list">
            {castVisible.map((actor) => (
              <button
                key={actor.id}
                className={"item-btn " + (usedActorIds.has(actor.id) ? "used" : "")}
                onClick={() => pickActor(actor)}
                disabled={usedActorIds.has(actor.id)}
              >
                {actor.profile_path ? (
                  <img className="actor-photo" src={W185 + actor.profile_path} alt={actor.name} />
                ) : (
                  <div className="actor-placeholder">{actor.name.charAt(0)}</div>
                )}
                <div className="item-info">
                  <span className="item-name">{actor.name}</span>
                  <span className="item-sub">{actor.character}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {!loading && view === "movies" && (
        <div className="list-section">
          <p className="list-hint">
            {q
              ? movieMatches.length + " result" + (movieMatches.length !== 1 ? "s" : "") + " in " + (selectedActor ? selectedActor.name : "") + "'s filmography"
              : "Pick a movie featuring "}
            {!q && <strong>{selectedActor ? selectedActor.name : ""}</strong>}
          </p>
          <input
            className="search-box"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search their whole filmography…"
          />
          {q && movieMatches.length === 0 && (
            <p className="list-hint">No movie in this filmography matches "{query}"</p>
          )}
          <div className="item-list">
            {moviesVisible.map((movie) => (
              <button
                key={movie.id}
                className={"item-btn " + (usedMovieIds.has(movie.id) ? "used" : "") + (movie.id === CHALLENGE.goal.id ? " target" : "")}
                onClick={() => pickMovie(movie)}
                disabled={usedMovieIds.has(movie.id)}
              >
                {movie.poster_path ? (
                  <img className="movie-thumb" src={W92 + movie.poster_path} alt={movie.title} />
                ) : (
                  <div className="movie-thumb-placeholder">🎬</div>
                )}
                <div className="item-info">
                  <span className="item-name">{movie.title}</span>
                  <span className="item-sub">{movie.release_date ? movie.release_date.slice(0, 4) : ""}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
