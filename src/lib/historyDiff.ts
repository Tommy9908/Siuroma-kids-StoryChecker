import type {
  SegmentKey,
  StoryContent,
  StoryImage,
} from "../types";

export interface DiffSummary {
  summary: string;
  changedFields: string[];
}

interface StoryLike {
  frameCount?: number;
  personName: string;
  storyTitle: string;
  category: string;
  tags: string[];
  content: StoryContent;
  images: StoryImage[];
}

function imageSignature(image: StoryImage | undefined): string {
  if (!image) return "missing";
  return [
    image.storagePath,
    image.segment,
    image.description,
    image.originalFileName,
  ].join("|");
}

const SEGMENT_ORDER: SegmentKey[] = [
  "start",
  "development",
  "development1",
  "development2",
  "development3",
  "turn",
  "turn1",
  "turn2",
  "turn3",
  "ending",
];

export function diffStory(
  before: StoryLike,
  after: StoryLike,
): DiffSummary {
  const labels: string[] = [];
  const changedFields: string[] = [];

  if ((before.frameCount ?? 4) !== (after.frameCount ?? 4)) {
    labels.push("格數");
    changedFields.push("frameCount");
  }
  if (before.personName !== after.personName) {
    labels.push("人物名稱");
    changedFields.push("personName");
  }
  if (before.storyTitle !== after.storyTitle) {
    labels.push("故事標題");
    changedFields.push("storyTitle");
  }
  if (before.category !== after.category) {
    labels.push("細分類別");
    changedFields.push("category");
  }
  if (JSON.stringify(before.tags) !== JSON.stringify(after.tags)) {
    labels.push("Tag");
    changedFields.push("tags");
  }

  const contentChanged = SEGMENT_ORDER.some(
    (key) => (before.content[key] ?? "") !== (after.content[key] ?? ""),
  );
  if (contentChanged) {
    labels.push("故事內容");
    changedFields.push("content");
  }

  const changedImageLabels: string[] = [];
  const changedImageFields: string[] = [];
  for (let slot = 1; slot <= 8; slot += 1) {
    const beforeImage = before.images.find((image) => image.slot === slot);
    const afterImage = after.images.find((image) => image.slot === slot);
    if (imageSignature(beforeImage) !== imageSignature(afterImage)) {
      changedImageLabels.push(`圖${slot}`);
      changedImageFields.push(`images.${slot}`);
    }
  }
  labels.push(...changedImageLabels);
  changedFields.push(...changedImageFields);

  return {
    summary: labels.length > 0 ? `修改了：${labels.join("、")}` : "沒有變更",
    changedFields,
  };
}
