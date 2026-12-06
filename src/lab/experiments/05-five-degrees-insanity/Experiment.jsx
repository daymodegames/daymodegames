import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import "./game.css";
import "./share.css";
import { getDailyPuzzle } from "./puzzles";

// INSANITY MODE — a lab variant of Five Degrees.
// The cast is NEVER shown. You must remember who was in the current
// movie, search for that actor by name, and only then see their
// filmography. Guess an actor who isn't in the movie and you get
// nothing but an error message. Same daily pair as the live game.
// Sandbox only. Nothing proven here flows back to the live game
// automatically — the drift rule, see src/lab/README.md.

const API_KEY = import.meta.env.VITE_TMDB_CONNECTION;
const BASE_URL = "https://api.themoviedb.org/3";
const IMG_URL = "https://image.tmdb.org/t/p/w300";
const W185 = "https://image.tmdb.org/t/p/w185";
const W92 = "https://image.tmdb.org/t/p/w92";

const DAILY_PUZZLE = getDailyPuzzle();

const MAX_HOPS = 10;
const PREVIEW_COUNT = 20;

async function fetchMovieCredits(movieId) {
  const res = await fetch(
    BASE_URL + "/movie/" + movieId + "/credits?api_key=" + API_KEY
  );
  const data = await res.json();
  return data.cast || [];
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

async function searchPeople(query) {
  const res = await fetch(
    BASE_URL +
      "/search/person?api_key=" +
      API_KEY +
      "&query=" +
      encodeURIComponent(query)
  );
  const data = await res.json();
  return (data.results || []).slice(0, 10);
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
    "Five Degrees INSANITY #" + DAILY_PUZZLE.number + " — " + result,
    steps,
    "No cast. No mercy. " + DAILY_PUZZLE.siteUrl + "/lab",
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
  const [screen, setScreen] = useState("title");
  const [posterA, setPosterA] = useState(null);
  const [posterB, setPosterB] = useState(null);

  const [currentMovieId, setCurrentMovieId] = useState(null);
  const [currentMovieTitle, setCurrentMovieTitle] = useState("");

  const [hops, setHops] = useState(0);
  const [chain, setChain] = useState([]);
  const [usedMovieIds, setUsedMovieIds] = useState(new Set());
  const [usedActorIds, setUsedActorIds] = useState(new Set());
  const [stones, setStones] = useState([]);

  const [loading, setLoading] = useState(false);
  const [view, setView] = useState("search"); // search | movies
  const [query, setQuery] = useState("");
  const [actorResults, setActorResults] = useState(null);
  const [selectedActor, setSelectedActor] = useState(null);
  const [actorMovies, setActorMovies] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchMoviePoster(DAILY_PUZZLE.movieA.id).then(setPosterA);
    fetchMoviePoster(DAILY_PUZZLE.movieB.id).then(setPosterB);
  }, []);

  async function startGame() {
    setCurrentMovieId(DAILY_PUZZLE.movieA.id);
    setCurrentMovieTitle(DAILY_PUZZLE.movieA.title);
    setUsedMovieIds(new Set([DAILY_PUZZLE.movieA.id]));
    setChain([{ type: "movie", label: DAILY_PUZZLE.movieA.title }]);
    setHops(0);
    setStones([]);
    setView("search");
    setSelectedActor(null);
    setActorMovies([]);
    setActorResults(null);
    setQuery("");
    setError("");
    setScreen("game");
  }

  async function runSearch(e) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setError("");
    const people = await searchPeople(q);
    setActorResults(people);
    setLoading(false);
  }

  async function pickActor(actor) {
    if (usedActorIds.has(actor.id)) return;
    setLoading(true);
    setError("");

    // The insanity tax: the actor must be in the CURRENT movie,
    // but no cast is ever shown. You have to know it.
    const credits = await fetchMovieCredits(currentMovieId);
    const inCast = credits.some((c) => c.id === actor.id);
    if (!inCast) {
      setError(
        "Nope, " + actor.name + " is not in " + currentMovieTitle + ". Think harder."
      );
      setLoading(false);
      return;
    }

    setSelectedActor(actor);
    const movies = await fetchActorMovies(actor.id);
    setActorMovies(movies);
    setUsedActorIds((prev) => new Set([...prev, actor.id]));
    setChain((prev) => [...prev, { type: "actor", label: actor.name }]);
    setView("movies");
    setQuery("");
    setLoading(false);
  }

  async function pickMovie(movie) {
    if (usedMovieIds.has(movie.id)) return;

    const newHops = hops + 1;
    setHops(newHops);
    setUsedMovieIds((prev) => new Set([...prev, movie.id]));
    setChain((prev) => [...prev, { type: "movie", label: movie.title }]);
    setStones((prev) => [...prev, movie.poster_path]);

    if (movie.id === DAILY_PUZZLE.movieB.id) {
      setScreen("win");
      return;
    }

    if (newHops >= MAX_HOPS) {
      setScreen("lose");
      return;
    }

    setCurrentMovieId(movie.id);
    setCurrentMovieTitle(movie.title);
    setSelectedActor(null);
    setActorMovies([]);
    setActorResults(null);
    setView("search");
    setQuery("");
    setError("");
  }

  function resetGame() {
    setScreen("title");
    setChain([]);
    setHops(0);
    setUsedMovieIds(new Set());
    setUsedActorIds(new Set());
    setStones([]);
    setSelectedActor(null);
    setActorMovies([]);
    setActorResults(null);
    setQuery("");
    setError("");
  }

  const q = query.trim().toLowerCase();
  const movieMatches = q
    ? actorMovies.filter((m) => m.title.toLowerCase().includes(q))
    : [];
  const moviesVisible = q ? movieMatches : actorMovies.slice(0, PREVIEW_COUNT);

  const stoneGap = 0.4;
  const revealDone = 0.4 + stones.length * stoneGap + 0.5;

  // ─── TITLE SCREEN ────────────────────────────────────────────────
  if (screen === "title") {
    return (
      <div className="app title-screen">
        <Link className="back-link" to="/lab">← Back to the lab</Link>
        <h1 className="game-title">Five Degrees: Insanity</h1>
        <p className="subtitle">Daily Puzzle #{DAILY_PUZZLE.number}</p>

        <div className="movie-pair">
          <div className="movie-card">
            {posterA && (
              <img src={IMG_URL + posterA} alt={DAILY_PUZZLE.movieA.title} />
            )}
            <span>{DAILY_PUZZLE.movieA.title}</span>
          </div>

          <div className="connector-dots">
            {Array.from({ length: MAX_HOPS }).map((_, i) => (
              <div key={i} className="dot" />
            ))}
          </div>

          <div className="movie-card">
            {posterB && (
              <img src={IMG_URL + posterB} alt={DAILY_PUZZLE.movieB.title} />
            )}
            <span>{DAILY_PUZZLE.movieB.title}</span>
          </div>
        </div>

        <div className="challenge-banner">
          🤯 <strong>Insanity rules:</strong> the cast is never shown. You must
          remember who was in each movie, search for them by name, and their
          filmography appears only after you cast them. Guess wrong and you get
          nothing.
        </div>

        <button className="start-btn" onClick={startGame}>
          Start (if you dare)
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
              alt={DAILY_PUZZLE.movieA.title}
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
          You're insane!
        </h1>
        <p className="result-hops fade-in" style={{ animationDelay: revealDone + 0.2 + "s" }}>
          Connected in <strong>{hops}</strong> hop{hops !== 1 ? "s" : ""}, from memory.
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

  // ─── LOSE SCREEN ──────────────────────────────────────────────────
  if (screen === "lose") {
    return (
      <div className="app result-screen lose">
        <h1>Insanity wins this time...</h1>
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
            <img className="bridge-thumb" src={IMG_URL + posterA} alt={DAILY_PUZZLE.movieA.title} />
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
            <img className="bridge-thumb goal-thumb" src={IMG_URL + posterB} alt={DAILY_PUZZLE.movieB.title} />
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

      <p className="insanity-hint">
        🤯 No cast list. Who was in <strong>{currentMovieTitle}</strong>? Search
        for an actor you remember:
      </p>

      {error && <div className="notice-banner">⚠️ {error}</div>}

      {loading && <div className="loading">Loading...</div>}

      {/* Actor search — the ONLY way forward */}
      {!loading && view === "search" && (
        <div className="list-section">
          <form className="search-form" onSubmit={runSearch}>
            <input
              className="search-box"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type any actor's name…"
            />
            <button className="search-go-btn" type="submit">
              Search
            </button>
          </form>

          {actorResults && actorResults.length === 0 && (
            <p className="list-hint">TMDB doesn't know anyone called "{query}".</p>
          )}

          <div className="item-list">
            {(actorResults || []).map((actor) => (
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
                  <span className="item-sub">
                    {actor.known_for_department || "Acting"}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filmography — the reward for remembering correctly */}
      {!loading && view === "movies" && (
        <div className="list-section">
          <p className="list-hint">
            {q
              ? movieMatches.length + " result" + (movieMatches.length !== 1 ? "s" : "") + " in the filmography"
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
                className={"item-btn " + (usedMovieIds.has(movie.id) ? "used" : "") + (movie.id === DAILY_PUZZLE.movieB.id ? " target" : "")}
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
          <button
            className="back-link"
            onClick={() => {
              setView("search");
              setSelectedActor(null);
              setActorMovies([]);
              setActorResults(null);
              setQuery("");
            }}
          >
            ← Back to search
          </button>
        </div>
      )}
    </div>
  );
}
