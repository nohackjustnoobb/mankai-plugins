import type {
  MangaUpdateRequest,
  MangaUpdateResponse,
} from "../utils/models.ts";
import { getMangaMetadata, toManga } from "./utils.ts";

async function getMangaUpdates(
  mangas: MangaUpdateRequest[],
): Promise<MangaUpdateResponse[]> {
  const metadata = new Map(
    (await getMangaMetadata(mangas.map((manga) => manga.id))).map((data) => [
      data.id,
      toManga(data),
    ]),
  );

  return mangas.flatMap((manga) => {
    const data = metadata.get(manga.id);

    return data
      ? [
          {
            id: manga.id,
            updates:
              data.latestChapter !== undefined &&
              data.latestChapter.id !== manga.latestChapter.id,
            manga: data,
          },
        ]
      : [];
  });
}

export default getMangaUpdates;
