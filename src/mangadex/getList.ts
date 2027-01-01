import type { FilterValue, Manga } from "../utils/models.ts";
import type { Collection, MangaData } from "./types.ts";
import {
  apiGet,
  LIMIT,
  mangaParams,
  MAX_RESULTS,
  pageOffset,
  toManga,
} from "./utils.ts";

async function getList(
  page: number = 1,
  filters: FilterValue[] = [],
): Promise<Manga[]> {
  if (pageOffset(page) + LIMIT > MAX_RESULTS) return [];

  const params = mangaParams(page, filters);
  params.set("order[latestUploadedChapter]", "desc");

  const result = await apiGet<Collection<MangaData>>("/manga", params);

  return result.data.map((data) => {
    const manga = toManga(data);

    // List results can display a chapter number without an upload ID.
    if (!manga.latestChapter && data.attributes.lastChapter) {
      manga.latestChapter = {
        id: data.attributes.lastChapter,
        title: `Ch. ${data.attributes.lastChapter}`,
      };
    }

    return manga;
  });
}

export default getList;
