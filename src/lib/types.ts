export const MOODS = ["tense", "funny", "heartfelt", "adventurous", "spooky", "mindbending"] as const;
export type Mood = (typeof MOODS)[number];
export type Moods = Record<Mood, number>;

export const MOOD_LABEL: Record<Mood, string> = {
  tense: "Tense",
  funny: "Funny",
  heartfelt: "Heartfelt",
  adventurous: "Adventurous",
  spooky: "Spooky",
  mindbending: "Mind-bending",
};

/** One shape for both the playable open films and TMDB titles. */
export type Title = {
  id: string;
  name: string;
  year: number;
  synopsis: string;
  genres: string[];
  rating: string | null;
  backdrop: string | null;
  poster: string | null;
  kind: "film" | "tmdb-movie" | "tmdb-tv";
  duration?: number | null;
  /** Streamable file, used for the muted hover preview. */
  video?: string;
};

/** A film we can actually stream start to finish. Durations are in seconds. */
export type Film = Title & {
  kind: "film";
  rating: string;
  duration: number;
  moods: Moods;
  director: string;
  cast: string[];
  video: string;
  source: string;
  license: string;
};

export type TitleDetail = Title & {
  duration: number | null;
  cast: string[];
  director: string | null;
  trailerKey: string | null;
  license: string | null;
  source: string | null;
  similar: Title[];
};

export type LineupFilm = Pick<Film, "id" | "name" | "year" | "duration" | "moods" | "backdrop" | "genres" | "rating" | "synopsis">;
