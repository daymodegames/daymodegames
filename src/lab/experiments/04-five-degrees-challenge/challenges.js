// ─── Challenge Mode puzzle definitions ───────────────────────────
// Each challenge: get from 'start' to 'goal', but the path MUST pass
// through the checkpoint in 'via'.
//   via.type === "movie" → that movie must appear in your path
//   via.type === "actor" → you must cast that actor at some hop
// One challenge per day, picked by date; the list cycles as it grows.
// TMDB ids are checked against themoviedb.org.

export const CHALLENGES = [
  {
    id: "001",
    start: { id: 238, title: "The Godfather" },
    goal: { id: 10720, title: "Down with Love" },
    via: {
      type: "movie",
      id: 120,
      title: "The Lord of the Rings: The Fellowship of the Ring",
    },
  },
  // add more challenges here — the list rotates daily
];
