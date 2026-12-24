import type { StoryContent, StoryRecord } from "../types";

export function hasCompleteContent(content: StoryContent): boolean {
  return Boolean(
    content.start.trim() &&
      content.development.trim() &&
      content.turn.trim() &&
      content.ending.trim(),
  );
}

export function isStoryPublishable(story: StoryRecord): boolean {
  return story.images.length >= 4 && hasCompleteContent(story.content);
}
