import type { ParsedFileName } from "../types";

export function parseImageFileName(fileName: string, maxNumber = 8): ParsedFileName {
  const cleaned = fileName.trim();
  const dotIndex = cleaned.lastIndexOf(".");
  const base = dotIndex > 0 ? cleaned.slice(0, dotIndex) : cleaned;
  const parts = base.split("_").map((part) => part.trim()).filter((part) => part.length > 0);

  if (parts.length < 3) {
    return {
      bigTopic: parts[0] ?? "",
      smallTopic: parts[1] ?? "",
      description: "",
      number: null,
      valid: false,
      error: "檔名不符合「BigTopic_SmallTopic_編號」格式",
    };
  }

  const last = parts[parts.length - 1];
  const number = Number(last);
  if (!Number.isInteger(number) || number < 1 || number > maxNumber) {
    return {
      bigTopic: "",
      smallTopic: "",
      description: "",
      number: null,
      valid: false,
      error: `無法從檔名辨識圖片編號「${last}」，請使用 1–${maxNumber}`,
    };
  }

  return {
    bigTopic: parts[0],
    smallTopic: parts[1],
    description: parts.slice(2, parts.length - 1).join("_"),
    number,
    valid: true,
    error: null,
  };
}
