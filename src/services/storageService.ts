import {
  deleteObject,
  getMetadata,
  listAll,
  ref,
  uploadBytes,
} from "firebase/storage";
import { storage } from "../firebase";
import { sha256Hex } from "../lib/sha256";

export const STORAGE_ROOT = "story-gallery";

export function storyImagePath(
  storyId: string,
  version: number,
  slot: number,
): string {
  return `${STORAGE_ROOT}/${storyId}/v${version}/image_${slot}.webp`;
}

export async function uploadStoryImage(
  storyId: string,
  version: number,
  slot: number,
  blob: Blob,
): Promise<string> {
  const path = storyImagePath(storyId, version, slot);
  const fileRef = ref(storage, path);
  await uploadBytes(fileRef, blob, { contentType: "image/webp" });
  return path;
}

export async function deleteStoryImages(storyId: string): Promise<void> {
  const folderRef = ref(storage, `${STORAGE_ROOT}/${storyId}`);
  const list = await listAll(folderRef);
  await Promise.all(list.items.map((item) => deleteObject(item)));
}

export async function uploadExcelIfNeeded(file: File): Promise<{
  storagePath: string;
  fileName: string;
  skipped: boolean;
}> {
  const hash = await sha256Hex(file);
  const path = `${STORAGE_ROOT}/excel/${hash}.xlsx`;
  const fileRef = ref(storage, path);
  try {
    await getMetadata(fileRef);
    return { storagePath: path, fileName: file.name, skipped: true };
  } catch {
    await uploadBytes(fileRef, file, {
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    return { storagePath: path, fileName: file.name, skipped: false };
  }
}
