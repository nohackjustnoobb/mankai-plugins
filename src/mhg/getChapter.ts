import type { Chapter, ChapterImage, DetailedManga } from "../utils/models.ts";
import { parseChapterUrls, requestHtml } from "./utils.ts";

async function getChapter(
  manga: DetailedManga,
  chapter: Chapter,
): Promise<ChapterImage[]> {
  const html = await requestHtml(`/comic/${manga.id}/${chapter.id}.html`);
  return parseChapterUrls(html).map((url) => ({ url }));
}

export default getChapter;
