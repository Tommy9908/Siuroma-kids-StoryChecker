import { sha256 } from "js-sha256";

export async function sha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  return sha256(buffer);
}
