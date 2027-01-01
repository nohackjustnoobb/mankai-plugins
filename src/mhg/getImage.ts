import type { ImageProxyRequest } from "../utils/models.ts";
import { IMAGE_HEADERS } from "./utils.ts";

async function getImage(imageUrl: string): Promise<ImageProxyRequest> {
  return { url: imageUrl, headers: IMAGE_HEADERS };
}

export default getImage;
