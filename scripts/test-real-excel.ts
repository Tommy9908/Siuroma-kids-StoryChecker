import { readFileSync } from "node:fs";
import { parseWorkbook } from "../src/lib/excelParser";
import { findBestMatch } from "../src/lib/imageMatching";
import { FRAME_SEGMENTS, SEGMENT_LABELS } from "../src/types";

const filePath = process.argv[2];
if (!filePath) {
  console.error("請提供 Excel 路徑：npx tsx scripts/test-real-excel.ts <path>");
  process.exit(1);
}

const buffer = readFileSync(filePath);
const arrayBuffer = buffer.buffer.slice(
  buffer.byteOffset,
  buffer.byteOffset + buffer.byteLength,
) as ArrayBuffer;

const result = parseWorkbook(arrayBuffer);

console.log("==== 工作表 ====");
console.log(result.sheets.join("、"));
console.log(`使用的工作表：${result.usedSheetName ?? "無"}`);
console.log("");

console.log(`==== 解析結果 ====`);
console.log(`故事數：${result.stories.length}`);
const persons = Array.from(new Set(result.stories.map((story) => story.personName)));
console.log(`人物數：${persons.length}`);
console.log(`段落數：${result.stories.reduce((sum, story) => {
  return (
    sum +
    FRAME_SEGMENTS[story.frameCount].filter((key) => story.content[key].trim()).length
  );
}, 0)}`);
console.log("");

console.log("==== 人物清單 ====");
persons.forEach((person) => console.log(`- ${person}`));
console.log("");

console.log("==== 警告 ====");
if (result.warnings.length === 0) {
  console.log("（無警告）");
} else {
  result.warnings.forEach((warning) => console.log(`! ${warning}`));
}
console.log("");

const target = result.stories.find(
  (story) =>
    story.storyTitle === "幫天空的雲改名字" &&
    story.personName.includes("盧克"),
);
if (target) {
  console.log("==== 目標故事：盧克・霍華德 / 幫天空的雲改名字 ====");
  console.log(`人物：${target.personName}`);
  console.log(`分類：${target.category}`);
  FRAME_SEGMENTS[target.frameCount].forEach((key) => {
    console.log(`${SEGMENT_LABELS[key]}：${target.content[key]}`);
  });
  console.log("");

  const match = findBestMatch(
    { bigTopic: "盧克霍華德", smallTopic: "幫天空的雲改名字" },
    result.stories,
  );
  console.log("==== 圖片檔名匹配測試 ====");
  console.log(`檔名：盧克霍華德_幫天空的雲改名字_1.jpg`);
  console.log(`唯一匹配：${match.unique}`);
  console.log(`匹配到：${match.story?.personName} / ${match.story?.storyTitle}`);
} else {
  console.log("!! 找不到目標故事「幫天空的雲改名字」");
}
