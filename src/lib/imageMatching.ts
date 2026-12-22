import type { MatchCandidate, ParsedFileName, ParsedStory } from "../types";
import { containsNormalized, normalizeForMatch } from "./normalize";

export function scoreCandidate(
  fileName: Pick<ParsedFileName, "bigTopic" | "smallTopic">,
  story: ParsedStory,
): MatchCandidate {
  const imgPerson = normalizeForMatch(fileName.bigTopic);
  const imgTitle = normalizeForMatch(fileName.smallTopic);
  const storyPerson = normalizeForMatch(story.personName);
  const storyTitle = normalizeForMatch(story.storyTitle);

  const personExact = imgPerson.length > 0 && imgPerson === storyPerson;
  const titleExact = imgTitle.length > 0 && imgTitle === storyTitle;
  const personPartial =
    !personExact &&
    ((imgPerson.length > 0 && storyPerson.includes(imgPerson)) ||
      (storyPerson.length > 0 && imgPerson.includes(storyPerson)));
  const titlePartial =
    !titleExact &&
    ((imgTitle.length > 0 && storyTitle.includes(imgTitle)) ||
      (storyTitle.length > 0 && imgTitle.includes(storyTitle)));

  let score = 0;
  if (personExact) score += 45;
  else if (personPartial) score += 30;
  else if (
    containsNormalized(fileName.bigTopic, story.personName) ||
    containsNormalized(story.personName, fileName.bigTopic)
  ) {
    score += 22;
  }

  if (titleExact) score += 45;
  else if (titlePartial) score += 30;
  else if (
    containsNormalized(fileName.smallTopic, story.storyTitle) ||
    containsNormalized(story.storyTitle, fileName.smallTopic)
  ) {
    score += 22;
  }

  return { story, score, personExact, titleExact };
}

export function rankCandidates(
  fileName: Pick<ParsedFileName, "bigTopic" | "smallTopic">,
  stories: ParsedStory[],
): MatchCandidate[] {
  return stories
    .map((story) => scoreCandidate(fileName, story))
    .filter((candidate) => candidate.score > 0)
    .sort((a, b) => b.score - a.score);
}

export function findBestMatch(
  fileName: Pick<ParsedFileName, "bigTopic" | "smallTopic">,
  stories: ParsedStory[],
): { story: ParsedStory | null; unique: boolean; candidates: MatchCandidate[] } {
  const candidates = rankCandidates(fileName, stories);
  if (candidates.length === 0) return { story: null, unique: false, candidates };
  const best = candidates[0];
  const second = candidates[1];
  const unique =
    best.score >= 65 &&
    (second === undefined || second.score < best.score) &&
    best.titleExact;
  return { story: best.story, unique, candidates };
}
