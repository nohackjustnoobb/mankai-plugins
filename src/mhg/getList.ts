import type { FilterValue, Genre, Manga } from "../utils/models.ts";
import { GENRE_SLUGS, parseListResults, requestHtml } from "./utils.ts";

async function getList(
  page: number = 1,
  filters: FilterValue[] = [],
): Promise<Manga[]> {
  const genreValue = filters.find((f) => f.key === "genre")?.value;
  const statusValue = filters.find((f) => f.key === "status")?.value;

  const genreSlug =
    typeof genreValue === "string"
      ? (GENRE_SLUGS[genreValue as Genre] ?? "")
      : "";
  if (typeof genreValue === "string" && !genreSlug) return [];

  const statusSlug =
    statusValue === "ongoing"
      ? "lianzai"
      : statusValue === "completed"
        ? "wanjie"
        : "";
  const filter = [genreSlug, statusSlug].filter(Boolean).join("_");
  const path = `/list/${filter ? `${filter}/` : ""}index_p${String(page)}.html`;

  return parseListResults(await requestHtml(path));
}

export default getList;
