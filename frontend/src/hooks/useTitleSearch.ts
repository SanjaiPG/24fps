import { useEffect, useState } from "react";
import {
  cached,
  search,
  suggestions,
  type Category,
  type Result,
} from "../services/search";

export function useTitleSearch(mode: string, kind: Category, q: string) {
  const [picked, setPicked] = useState<Result>();
  const [results, setResults] = useState<Result[]>([]);
  const [note, setNote] = useState("");
  const term = q.trim();
  useEffect(() => {
    if (mode !== "Search") return;
    const links = ["https://www.wikidata.org", "https://embed.cinelite.st"].map(
      (origin) => {
        const link = document.createElement("link");
        link.rel = "preconnect";
        link.href = origin;
        if (origin.includes("wikidata")) link.crossOrigin = "anonymous";
        document.head.append(link);
        return link;
      },
    );
    return () => links.forEach((link) => link.remove());
  }, [mode]);

  useEffect(() => {
    setNote("");
    setResults([]);
    setPicked(undefined);
    if (term.length < 2 || mode !== "Search") return;
    const hit = cached(kind, term);
    if (hit) {
      setResults(hit);
      return;
    }
    const controller = new AbortController();
    const deadline = window.setTimeout(() => {
      controller.abort();
      setNote("Search timed out. Showing local matches.");
    }, 10000);
    const timer = setTimeout(async () => {
      setNote("Searching Wikidata…");
      try {
        const found = await search(kind, term, controller.signal);
        if (!controller.signal.aborted) {
          setResults(found);
          setNote("");
        }
      } catch {
        if (!controller.signal.aborted)
          setNote("Online search failed. Showing local matches.");
      } finally {
        clearTimeout(deadline);
      }
    }, 220);
    return () => {
      clearTimeout(deadline);
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, kind, mode]);

  const matches = [
    ...new Map(
      [...suggestions(kind, term), ...results].map((x) => [x.id, x]),
    ).values(),
  ].slice(0, 12);

  return { term, picked, setPicked, matches, note, setNote };
}
