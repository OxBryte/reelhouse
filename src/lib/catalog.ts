import data from "@/data/films.json";
import type { Film, LineupFilm, Title } from "./types";

export const FILMS = data as unknown as Film[];
const bySlug = new Map(FILMS.map((f) => [f.id, f]));

export const getFilm = (id: string) => bySlug.get(id) ?? null;
export const FILM_GENRES = [...new Set(FILMS.flatMap((f) => f.genres))].sort();

const KIDS_RATINGS = new Set(["G", "PG"]);
export const filmsFor = (kids: boolean) => (kids ? FILMS.filter((f) => KIDS_RATINGS.has(f.rating)) : FILMS);

/** Drops the fields a card doesn't need, to keep page payloads small. */
export const toTitle = ({ id, name, year, synopsis, genres, rating, backdrop, poster, kind, duration, video }: Title): Title => ({
  id, name, year, synopsis, genres, rating, backdrop, poster, kind, duration, video,
});

export function similarFilms(film: Film, kids: boolean, n = 6): Film[] {
  const score = (f: Film) =>
    f.genres.filter((g) => film.genres.includes(g)).length * 2 +
    Object.entries(f.moods).reduce((s, [m, v]) => s + Math.min(v, film.moods[m as keyof Film["moods"]]), 0);
  return filmsFor(kids).filter((f) => f.id !== film.id).sort((a, b) => score(b) - score(a)).slice(0, n);
}

export function searchFilms(q: string, kids: boolean): Film[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return filmsFor(kids).filter((f) => {
    const text = [f.name, f.year, f.director, ...f.cast, ...f.genres].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export const toLineupFilm = ({ id, name, year, duration, moods, backdrop, genres, rating, synopsis }: Film): LineupFilm => ({
  id, name, year, duration, moods, backdrop, genres, rating, synopsis,
});
