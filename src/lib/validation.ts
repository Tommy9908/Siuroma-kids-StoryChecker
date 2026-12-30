import { FRAME_SEGMENTS } from "../types";
import type { FrameCount, StoryContent, StoryRecord } from "../types";

export function hasCompleteContent(
  content: StoryContent,
  frameCount: FrameCount = 4,
): boolean {
  return FRAME_SEGMENTS[frameCount].every((key) =>
    Boolean((content[key] ?? "").trim()),
  );
}

export function isStoryPublishable(story: StoryRecord): boolean {
  const frameCount = story.frameCount ?? 4;
  return story.images.length >= frameCount && hasCompleteContent(story.content, frameCount);
}
