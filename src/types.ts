export type SegmentKey =
  | "start"
  | "development"
  | "development1"
  | "development2"
  | "development3"
  | "turn"
  | "turn1"
  | "turn2"
  | "turn3"
  | "ending";

export type FrameCount = 4 | 6 | 8;

export const FRAME_SEGMENTS: Record<FrameCount, SegmentKey[]> = {
  4: ["start", "development", "turn", "ending"],
  6: ["start", "development1", "development2", "turn1", "turn2", "ending"],
  8: [
    "start",
    "development1",
    "development2",
    "development3",
    "turn1",
    "turn2",
    "turn3",
    "ending",
  ],
};

// 舊程式沿用的四格順序
export const SEGMENT_KEYS: SegmentKey[] = FRAME_SEGMENTS[4];

export const SEGMENT_LABELS: Record<SegmentKey, string> = {
  start: "起",
  development: "承",
  development1: "承1",
  development2: "承2",
  development3: "承3",
  turn: "轉",
  turn1: "轉1",
  turn2: "轉2",
  turn3: "轉3",
  ending: "合",
};

export interface StoryContent {
  start: string;
  development: string;
  development1: string;
  development2: string;
  development3: string;
  turn: string;
  turn1: string;
  turn2: string;
  turn3: string;
  ending: string;
}

export const EMPTY_STORY_CONTENT: StoryContent = {
  start: "",
  development: "",
  development1: "",
  development2: "",
  development3: "",
  turn: "",
  turn1: "",
  turn2: "",
  turn3: "",
  ending: "",
};

export interface StoryImage {
  slot: number;
  segment: SegmentKey;
  description: string;
  originalFileName: string;
  storagePath: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface ExcelSource {
  fileName: string;
  sheetName: string;
  storagePath: string;
}

export type StoryStatus = "draft" | "published";

export interface StoryRecord {
  id?: string;
  schemaVersion: number;
  frameCount?: FrameCount;
  personName: string;
  storyTitle: string;
  category: string;
  tags: string[];
  content: StoryContent;
  images: StoryImage[];
  sourceExcel?: ExcelSource;
  status: StoryStatus;
  version: number;
  isDeleted: boolean;
  hasUncheckedComments?: boolean;
  checked?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdBy: string;
  updatedBy: string;
}

export type HistoryEventType = "UPLOAD" | "EDIT" | "COMMENT";

export interface StorySnapshot {
  frameCount?: FrameCount;
  personName: string;
  storyTitle: string;
  category: string;
  tags: string[];
  content: StoryContent;
  images: StoryImage[];
}

export interface HistoryRecord {
  id?: string;
  type: HistoryEventType;
  version?: number;
  summary: string;
  changedFields?: string[];
  comment?: string;
  checked?: boolean;
  snapshot?: StorySnapshot;
  createdAt?: unknown;
  createdBy: string;
}

export interface ParsedStory {
  personName: string;
  storyTitle: string;
  category: string;
  content: StoryContent;
  frameCount: FrameCount;
  sheetName: string;
  firstRow: number;
}

export interface ExcelParseResult {
  stories: ParsedStory[];
  warnings: string[];
  sheets: string[];
  usedSheetName: string | null;
}

export interface ParsedFileName {
  bigTopic: string;
  smallTopic: string;
  description: string;
  number: number | null;
  valid: boolean;
  error: string | null;
}

export interface MatchCandidate {
  story: ParsedStory;
  score: number;
  personExact: boolean;
  titleExact: boolean;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
