import "server-only";
import type { Title, TitleDetail } from "@reelhouse/core/types";

/** Accepts either a v4 read token (long, starts with "ey") or a v3 API key. */
const KEY = process.env.TMDB_API_KEY?.trim();
export const tmdbEnabled = Boolean(KEY);

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  if (!KEY) return null;
  const v4 = KEY.startsWith("ey");
  const qs = new URLSearchParams({ language: "en-US", ...params, ...(v4 ? {} : { api_key: KEY }) });
  try {
    const res = await fetch(`https://api.themoviedb.org/3${path}?${qs}`, {
      headers: v4 ? { Authorization: `Bearer ${KEY}` } : {},
      next: { revalidate: 60 * 60 * 6 },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error(`TMDB ${path} answered ${res.status}`);
      return null;
    }
    return await res.json();
  } catch {
    console.error(`TMDB ${path} could not be reached`);
    return null;
  }
}

type Raw = {
  id: number; title?: string; name?: string; media_type?: string; overview: string; genre_ids?: number[];
  release_date?: string; first_air_date?: string; backdrop_path: string | null; poster_path: string | null; adult?: boolean;
};

const GENRES: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama", 10751: "Family",
  14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Sci-Fi", 53: "Thriller",
  10752: "War", 37: "Western", 10759: "Action & Adventure", 10762: "Kids", 10765: "Sci-Fi & Fantasy",
};

const img = (path: string | null, size: string) => (path ? `https://image.tmdb.org/t/p/${size}${path}` : null);

function toTitle(r: Raw, type: "movie" | "tv"): Title {
  return {
    id: `tmdb-${type}-${r.id}`,
    name: r.title ?? r.name ?? "Untitled",
    year: Number((r.release_date || r.first_air_date || "0").slice(0, 4)),
    synopsis: r.overview,
    genres: (r.genre_ids ?? []).map((g) => GENRES[g]).filter(Boolean).slice(0, 3),
    rating: null,
    backdrop: img(r.backdrop_path, "w780"),
    poster: img(r.poster_path, "w342"),
    kind: type === "movie" ? "tmdb-movie" : "tmdb-tv",
  };
}

const usable = (r: Raw) => Boolean(r.backdrop_path) && !r.adult;

async function list(path: string, type: "movie" | "tv", params?: Record<string, string>): Promise<Title[]> {
  const data = await tmdb<{ results: Raw[] }>(path, params);
  return (data?.results ?? []).filter(usable).map((r) => toTitle(r, type));
}

export type Row = { name: string; titles: Title[] };

/** Kids profiles only get family-certified films. */
const KIDS = { certification_country: "US", "certification.lte": "PG", with_genres: "10751", include_adult: "false" };

export async function tmdbRows(kids: boolean): Promise<Row[]> {
  if (!tmdbEnabled) return [];
  const rows = kids
    ? await Promise.all([list("/discover/movie", "movie", KIDS).then((titles) => ({ name: "Family trailers", titles }))])
    : await Promise.all([
        list("/trending/movie/week", "movie").then((titles) => ({ name: "Trending trailers", titles })),
        list("/trending/tv/week", "tv").then((titles) => ({ name: "Series people are watching", titles })),
        list("/movie/top_rated", "movie").then((titles) => ({ name: "All-time greats", titles })),
        list("/movie/upcoming", "movie").then((titles) => ({ name: "Coming to cinemas", titles })),
      ]);
  return rows.filter((r) => r.titles.length);
}

export async function tmdbSearch(q: string, kids: boolean): Promise<Title[]> {
  if (kids) return []; // search results carry no certificate, so we can't vouch for them
  const data = await tmdb<{ results: Raw[] }>("/search/multi", { query: q, include_adult: "false" });
  return (data?.results ?? [])
    .filter((r) => (r.media_type === "movie" || r.media_type === "tv") && usable(r))
    .map((r) => toTitle(r, r.media_type as "movie" | "tv"));
}

export function parseTmdbId(id: string) {
  const m = /^tmdb-(movie|tv)-(\d{1,9})$/.exec(id);
  return m ? { type: m[1] as "movie" | "tv", num: m[2] } : null;
}

type RawDetail = Raw & {
  runtime?: number; genres: { name: string }[]; similar?: { results: Raw[] };
  credits?: { cast: { name: string }[]; crew: { job: string; name: string }[] };
  videos?: { results: { site: string; type: string; key: string; official: boolean }[] };
  release_dates?: { results: { iso_3166_1: string; release_dates: { certification: string }[] }[] };
};

export async function tmdbDetail(id: string): Promise<TitleDetail | null> {
  const p = parseTmdbId(id);
  if (!p) return null;
  const extra = p.type === "movie" ? "credits,videos,similar,release_dates" : "credits,videos,similar";
  const r = await tmdb<RawDetail>(`/${p.type}/${p.num}`, { append_to_response: extra });
  if (!r) return null;
  const clips = (r.videos?.results ?? []).filter((v) => v.site === "YouTube");
  const trailer = clips.find((v) => v.type === "Trailer" && v.official) ?? clips.find((v) => v.type === "Trailer") ?? clips[0];
  const us = r.release_dates?.results.find((x) => x.iso_3166_1 === "US");
  return {
    ...toTitle(r, p.type),
    genres: r.genres.map((g) => g.name).slice(0, 3),
    rating: us?.release_dates.find((d) => d.certification)?.certification ?? null,
    duration: r.runtime ? r.runtime * 60 : null,
    cast: (r.credits?.cast ?? []).slice(0, 4).map((c) => c.name),
    director: r.credits?.crew.find((c) => c.job === "Director")?.name ?? null,
    trailerKey: trailer?.key ?? null,
    license: null,
    source: `https://www.themoviedb.org/${p.type}/${p.num}`,
    similar: (r.similar?.results ?? []).filter(usable).slice(0, 6).map((s) => toTitle(s, p.type)),
  };
}
