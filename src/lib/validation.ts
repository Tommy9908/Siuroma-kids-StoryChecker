import type { StoryContent } from "../types";

export function hasCompleteContent(content: StoryContent): boolean {
  return Boolean(
    content.start.trim() &&
      content.development.trim() &&
      content.turn.trim() &&
      content.ending.trim(),
  );
}
