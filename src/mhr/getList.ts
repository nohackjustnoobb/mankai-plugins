import { Status } from "../utils/models.ts";
import type { FilterValue, Genre, Manga } from "../utils/models.ts";
import { BASE_URL, genreId, get, LIMIT, toManga } from "./utils.ts";

async function getList(
  page: number = 1,
  filters: FilterValue[] = [],
): Promise<Manga[]> {
  const genreValue = filters.find((f) => f.key === "genre")?.value;
  const statusValue = filters.find((f) => f.key === "status")?.value;

  const categoryId =
    typeof genreValue === "string" && Object.hasOwn(genreId, genreValue)
      ? genreId[genreValue as Genre]
      : 0;
  const status =
    statusValue === "ongoing"
      ? Status.OnGoing
      : statusValue === "completed"
        ? Status.Completed
        : Status.Unknown;

  const params: Record<string, string> = {
    subCategoryType: "0",
    subCategoryId: categoryId.toString(),
    start: ((page - 1) * LIMIT).toString(),
    status: status.toString(),
    limit: LIMIT.toString(),
    sort: "0",
  };

  const resp = await get(`${BASE_URL}/v2/manga/getCategoryMangas`, params);
  if (!resp.ok)
    throw new Error(`Failed to fetch manga list: ${resp.statusText}`);

  const json = await resp.json();

  return Promise.all(
    json.response.mangas.map((data: unknown) => toManga(data)),
  );
}

export default getList;
