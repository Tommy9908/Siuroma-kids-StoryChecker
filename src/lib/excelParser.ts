import * as XLSX from "xlsx";
import type {
  ExcelParseResult,
  FrameCount,
  ParsedStory,
  SegmentKey,
  StoryContent,
} from "../types";
import {
  EMPTY_STORY_CONTENT,
  FRAME_SEGMENTS,
  SEGMENT_LABELS,
} from "../types";

const SEGMENT_PREFIX_RE =
  /^\s*(起|承\s*[1一Aa]|承\s*[2二Bb]|承|轉\s*[1一Aa]|轉\s*[2二Bb]|轉|转\s*[1一Aa]|转\s*[2二Bb]|转|合)\s*[：:]\s*(.*)$/;

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\u00a0/g, " ").trim();
}

function normalizeHeaderText(value: string): string {
  return value.replace(/[\s\u00a0]/g, "").toLowerCase();
}

function includesAny(text: string, words: string[]): boolean {
  return words.some((word) => text.includes(word));
}

interface HeaderInfo {
  rowIndex: number;
  personCol: number;
  titleCol: number;
  contentCol: number;
  categoryCol: number;
}

function findHeader(rows: string[][]): HeaderInfo | null {
  const limit = Math.min(rows.length, 40);
  for (let rowIndex = 0; rowIndex < limit; rowIndex += 1) {
    const row = rows[rowIndex];
    let personCol = -1;
    let titleCol = -1;
    let contentCol = -1;
    let categoryCol = -1;

    row.forEach((raw, col) => {
      const text = normalizeHeaderText(raw);
      if (!text) return;
      if (
        personCol === -1 &&
        includesAny(text, [
          "人物名稱",
          "人物名称",
          "主題",
          "主题",
          "角色",
          "語速",
          "语速",
          "對應字詞",
          "对应字词",
          "引導大人",
          "引导大人",
          "核心工具",
          "主角",
        ])
      ) {
        personCol = col;
      }
      if (
        titleCol === -1 &&
        includesAny(text, [
          "故事標題",
          "故事标题",
          "故事重點",
          "故事重点",
          "故事主题",
          "故事名稱",
          "故事名称",
        ])
      ) {
        titleCol = col;
      }
      if (
        contentCol === -1 &&
        (text.includes("起承轉合") ||
          text.includes("起承转合") ||
          text.includes("六格") ||
          text.includes("故事內容") ||
          text.includes("故事内容"))
      ) {
        contentCol = col;
      }
      if (
        categoryCol === -1 &&
        includesAny(text, [
          "細分類別",
          "细分类别",
          "分類",
          "分类",
          "類別",
          "类别",
          "課題",
          "课题",
          "類型",
          "类型",
          "堂數",
          "堂数",
          "課程",
          "课程",
          "標點符號",
          "标点符号",
          "部首",
        ])
      ) {
        categoryCol = col;
      }
    });

    if (personCol !== -1 && titleCol !== -1 && contentCol !== -1) {
      return { rowIndex, personCol, titleCol, contentCol, categoryCol };
    }
  }
  return null;
}

function segmentKeyFromLabel(label: string): SegmentKey | null {
  const text = label.replace(/\s+/g, "").replace(/转/g, "轉");
  if (text === "起") return "start";
  if (text === "合") return "ending";
  if (text === "承") return "development";
  if (text === "轉") return "turn";
  if (text.startsWith("承")) {
    const suffix = text.slice(1);
    if (/[1一Aa]/.test(suffix)) return "development1";
    if (/[2二Bb]/.test(suffix)) return "development2";
  }
  if (text.startsWith("轉")) {
    const suffix = text.slice(1);
    if (/[1一Aa]/.test(suffix)) return "turn1";
    if (/[2二Bb]/.test(suffix)) return "turn2";
  }
  return null;
}

function parseSegment(text: string): { segment: SegmentKey; body: string } | null {
  const match = SEGMENT_PREFIX_RE.exec(text);
  if (!match) return null;
  const label = match[1];
  const segment = segmentKeyFromLabel(label);
  if (!segment) return null;
  const body = match[2].trim();
  if (!body) return null;
  return { segment, body };
}

function isSummaryRow(row: string[]): boolean {
  return row.some((cell) => {
    const text = cell.replace(/[\s\u00a0]/g, "").toLowerCase();
    return (
      text.includes("總計") ||
      text.includes("总计") ||
      text.includes("合計") ||
      text.includes("合计") ||
      text.includes("統計") ||
      text.includes("统计") ||
      text.includes("總句數") ||
      text.includes("总句数")
    );
  });
}

function parseSheet(
  sheetName: string,
  sheet: XLSX.WorkSheet,
  warnings: string[],
): ParsedStory[] {
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });
  const rows = rawRows.map((row) => row.map((cell) => cellText(cell)));
  const header = findHeader(rows);
  if (!header) {
    return [];
  }

  const stories: ParsedStory[] = [];
  let currentPerson = "";
  let currentCategory = "";
  let current: {
    personName: string;
    storyTitle: string;
    category: string;
    segments: Partial<Record<SegmentKey, string>>;
    firstRow: number;
  } | null = null;

  const finalize = () => {
    if (!current) return;
    const segments = current.segments;
    const sixSpecificKeys: SegmentKey[] = [
      "development1",
      "development2",
      "turn1",
      "turn2",
    ];
    const frameCount: FrameCount = sixSpecificKeys.some((key) =>
      Boolean(segments[key]?.trim()),
    )
      ? 6
      : 4;
    const missing = FRAME_SEGMENTS[frameCount].filter(
      (key) => !segments[key]?.trim(),
    );
    if (missing.length > 0) {
      warnings.push(
        `「${current.personName} / ${current.storyTitle}」缺少段落：${missing
          .map((key) => SEGMENT_LABELS[key])
          .join("、")}`,
      );
    }
    const content: StoryContent = {
      ...EMPTY_STORY_CONTENT,
      start: segments.start ?? "",
      development: segments.development ?? "",
      development1: segments.development1 ?? "",
      development2: segments.development2 ?? "",
      turn: segments.turn ?? "",
      turn1: segments.turn1 ?? "",
      turn2: segments.turn2 ?? "",
      ending: segments.ending ?? "",
    };
    stories.push({
      personName: current.personName,
      storyTitle: current.storyTitle,
      category: current.category,
      content,
      frameCount,
      sheetName,
      firstRow: current.firstRow,
    });
    current = null;
  };

  for (let rowIndex = header.rowIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    if (isSummaryRow(row)) {
      finalize();
      break;
    }
    const person = header.personCol >= 0 ? row[header.personCol] ?? "" : "";
    const rawTitle = header.titleCol >= 0 ? row[header.titleCol] ?? "" : "";
    // 有些表格會把「轉：…」之類的段落誤放進標題欄，這種情況不應當成新故事標題。
    const titleSegment = rawTitle ? parseSegment(rawTitle) : null;
    const title = titleSegment ? "" : rawTitle;
    const content = header.contentCol >= 0 ? row[header.contentCol] ?? "" : "";
    const category =
      header.categoryCol >= 0 ? row[header.categoryCol] ?? "" : "";

    if (person) currentPerson = person;
    if (category) currentCategory = category;

    let parsed = content ? parseSegment(content) : null;
    if (!parsed && titleSegment) {
      parsed = titleSegment;
    }

    if (!current && !title && !parsed && !person) {
      continue;
    }

    if (current) {
      const titleStartsNewStory =
        Boolean(title) && Boolean(current.storyTitle) && title !== current.storyTitle;
      const startStartsNewStory =
        parsed?.segment === "start" && Boolean(current.segments.start);
      const personStartsNewStory =
        Boolean(person) &&
        current.personName !== person &&
        Object.keys(current.segments).length > 0;

      if (titleStartsNewStory || startStartsNewStory || personStartsNewStory) {
        finalize();
      }
    }

    if (!current) {
      current = {
        personName: currentPerson,
        storyTitle: title,
        category: currentCategory,
        segments: {},
        firstRow: rowIndex + 1,
      };
    } else if (title && !current.storyTitle) {
      current.storyTitle = title;
    }

    if (parsed) {
      if (current.segments[parsed.segment]) {
        warnings.push(
          `「${current.personName} / ${current.storyTitle || "（未命名）"}」重複出現段落「${SEGMENT_LABELS[parsed.segment]}」。`,
        );
      }
      current.segments[parsed.segment] = parsed.body;
    } else if (content) {
      warnings.push(
        `「${current.personName} / ${current.storyTitle || "（未命名）"}」有無法辨識的段落文字（第 ${rowIndex + 1} 行），已略過。`,
      );
    }
  }
  finalize();

  return stories;
}

export function parseWorkbook(data: ArrayBuffer): ExcelParseResult {
  const warnings: string[] = [];
  const workbook = XLSX.read(data, { type: "array", cellDates: false });
  const sheets = workbook.SheetNames;
  const stories: ParsedStory[] = [];
  let usedSheetName: string | null = null;

  for (const sheetName of sheets) {
    const sheet = workbook.Sheets[sheetName];
    const parsed = parseSheet(sheetName, sheet, warnings);
    if (parsed.length > 0 && usedSheetName === null) {
      usedSheetName = sheetName;
    }
    stories.push(...parsed);
  }

  if (stories.length === 0) {
    warnings.push("沒有從任何工作表解析出故事資料，請確認 Excel 內容。");
  }

  return { stories, warnings, sheets, usedSheetName };
}

export function parseWorkbookFile(file: File): Promise<ExcelParseResult> {
  return file.arrayBuffer().then((buffer) => parseWorkbook(buffer));
}
