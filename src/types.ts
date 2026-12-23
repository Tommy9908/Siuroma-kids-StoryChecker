export type SegmentKey = "start" | "development" | "turn" | "ending";

export const SEGMENT_KEYS: SegmentKey[] = [
  "start",
  "development",
  "turn",
  "ending",
];

export const SEGMENT_LABELS: Record<SegmentKey, string> = {
  start: "起",
  development: "承",
  turn: "轉",
  ending: "合",
};

export interface StoryContent {
  start: string;
  development: string;
  turn: string;
  ending: string;
}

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
