import type { Media } from "../types";
export type Category = "movie" | "tv" | "anime";
export type Result = { id: number; title: string; description: string };
const properties = { movie: "P4947", tv: "P4983", anime: "P8729" };
const starters: Record<Category, [number, string, string][]> = {
  movie: [
    [157336, "Interstellar", "2014"],
    [27205, "Inception", "2010"],
    [155, "The Dark Knight", "2008"],
    [603, "The Matrix", "1999"],
    [438631, "Dune", "2021"],
    [693134, "Dune: Part Two", "2024"],
    [129, "Spirited Away", "2001"],
    [550, "Fight Club", "1999"],
    [680, "Pulp Fiction", "1994"],
    [278, "The Shawshank Redemption", "1994"],
    [19995, "Avatar", "2009"],
    [597, "Titanic", "1997"],
    [13, "Forrest Gump", "1994"],
    [872585, "Oppenheimer", "2023"],
    [496243, "Parasite", "2019"],
    [299534, "Avengers: Endgame", "2019"],
  ],
  tv: [
    [1396, "Breaking Bad", "2008"],
    [66732, "Stranger Things", "2016"],
    [1399, "Game of Thrones", "2011"],
    [1668, "Friends", "1994"],
    [2316, "The Office", "2005"],
  ],
  anime: [
    [16498, "Attack on Titan", "2013"],
    [1535, "Death Note", "2006"],
    [20, "Naruto", "2002"],
    [21, "One Piece", "1999"],
  ],
};
export function suggestions(category: Category, q: string) {
  return starters[category]
    .filter(([, title]) => title.toLowerCase().includes(q.trim().toLowerCase()))
    .map(([id, title, description]) => ({ id, title, description }));
}
type Entity = { id: string; label: string; description?: string };
type Claims = {
  claims: Record<string, { mainsnak: { datavalue?: { value: string } } }[]>;
};
async function query<T>(
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch(
    "https://www.wikidata.org/w/api.php?" +
      new URLSearchParams({ ...params, origin: "*", format: "json" }),
    { signal, referrerPolicy: "no-referrer" },
  );
  if (!response.ok) throw Error("Search unavailable");
  const body = await response.json();
  if (body.error) throw Error("Search unavailable");
  return body;
}
// Keep compact results only. Full entity claims can be several MB.
const cache = new Map<
  string,
  { at: number; items: Record<Category, Result[]> }
>();
export function cached(category: Category, q: string) {
  const entry = cache.get(q.trim().toLowerCase());
  return entry && Date.now() - entry.at < 600000
    ? entry.items[category]
    : undefined;
}
export async function search(
  category: Category,
  q: string,
  signal: AbortSignal,
) {
  const hit = cached(category, q);
  if (hit) return hit;
  const { search: matches } = await query<{ search: Entity[] }>(
    { action: "wbsearchentities", language: "en", search: q, limit: "18" },
    signal,
  );
  const ids = matches.map((x) => x.id).join("|");
  if (!ids) return [];
  const { entities } = await query<{ entities: Record<string, Claims> }>(
    { action: "wbgetentities", ids, props: "claims" },
    signal,
  );
  const items: Record<Category, Result[]> = { movie: [], tv: [], anime: [] };
  for (const x of matches) {
    if (!x.label) continue;
    for (const key of Object.keys(properties) as Category[]) {
      const id = Number(
        entities[x.id]?.claims?.[properties[key]]?.[0]?.mainsnak.datavalue
          ?.value,
      );
      if (Number.isSafeInteger(id) && id > 0 && id <= 4294967295)
        items[key].push({
          id,
          title: x.label.slice(0, 120),
          description: x.description ?? "",
        });
    }
  }
  if (cache.size >= 40) cache.delete(cache.keys().next().value!);
  cache.set(q.trim().toLowerCase(), { at: Date.now(), items });
  return items[category];
}
export function selection(
  kind: Category,
  result: Result,
  season: number,
  episode: number,
): Media {
  return {
    kind,
    id: result.id,
    title: result.title,
    season: kind === "tv" ? season : 1,
    episode: kind === "movie" ? 1 : episode,
  };
}
